import { commonUtil, logger, translate } from "@common";
import { computed, reactive, ref } from "vue";
import { useInventoryReports } from "@/composables/useInventoryReports";
import { type UserLogin, useUserLoginSearch } from "@/composables/useUserLoginSearch";

export interface Variance {
  inventoryItemId: string;
  physicalInventoryId: string;
  productId?: string;
  sku?: string;
  facilityId?: string;
  reasonEnumId?: string;
  varianceReasonId?: string;
  legacyReasonDescription?: string;
  quantityOnHandVar?: number;
  availableToPromiseVar?: number;
  comments?: string;
  changeByUserLoginId?: string;
  adjustmentPartyId?: string;
  createdStamp?: number;
}

const sortOptions = {
  newest: { label: "Newest first", order: "-createdStamp" },
  oldest: { label: "Oldest first", order: "createdStamp" },
  decreases: { label: "Largest decrease first", order: "quantityOnHandVar,-createdStamp" },
  increases: { label: "Largest increase first", order: "-quantityOnHandVar,-createdStamp" },
} as const;

function compareVariances(a: Variance, b: Variance, order: keyof typeof sortOptions) {
  if(order === "decreases" || order === "increases") {
    // SQL sorts NULL before numbers in ascending order.
    const aq = a.quantityOnHandVar ?? -Infinity, bq = b.quantityOnHandVar ?? -Infinity;
    if(aq !== bq) {return order === "decreases" ? aq - bq : bq - aq;}
  }
  const date = (a.createdStamp ?? 0) - (b.createdStamp ?? 0);

  return (order === "oldest" ? date : -date) || a.physicalInventoryId.localeCompare(b.physicalInventoryId) || a.inventoryItemId.localeCompare(b.inventoryItemId);
}

function initialFilters() {
  return { physicalInventoryId: "", productId: "", facilityId: "", reasonEnumId: "", userLoginId: "", createdStamp_from: "", createdStamp_thru: "" };
}

export function useVarianceFind() {
  const { loginsForParties } = useUserLoginSearch();
  const { fetchInventoryReportRows } = useInventoryReports();
  const filters = ref(initialFilters());
  const sort = ref<keyof typeof sortOptions>("newest");
  const rows = ref<Variance[]>([]);
  const loading = ref(false);
  const failure = ref<"missing" | "request" | null>(null);
  let retryAppend = false;
  const hasMore = ref(false);
  const invalidDates = computed(() => Boolean(filters.value.createdStamp_thru && filters.value.createdStamp_from > filters.value.createdStamp_thru));
  const pageSize = Number(import.meta.env.VITE_VIEW_SIZE) || 20;
  type Source = { params: Record<string, string>; nextPage: number; pending: Variance[]; done: boolean };
  let sources: Source[] = [];
  let generation = 0;
  let selectedPartyId: string | undefined;

  const partyLogins = reactive(new Map<string, string>());

  function recordedBy(row: Variance) {
    if(row.changeByUserLoginId) {return row.changeByUserLoginId;}
    if(!row.adjustmentPartyId) {return translate("User not recorded");}

    return partyLogins.get(row.adjustmentPartyId) || `${translate("Party ID")} ${row.adjustmentPartyId}`;
  }

  async function resolvePartyLogins(ids: (string | undefined)[]) {
    const parties = new Set(ids.filter((id): id is string => !!id && !partyLogins.has(id)));
    if(!parties.size) {return;}

    const users = new Map<string, Set<string>>();
    for(const { partyId, userLoginId } of await loginsForParties([...parties])) {
      if(!partyId) {continue;}
      if(!users.has(partyId)) {users.set(partyId, new Set());}
      if(userLoginId) {users.get(partyId)!.add(userLoginId);}
    }
    // A party with multiple logins identifies the person but cannot identify the account used.
    for(const party of parties) {
      const logins = users.get(party);
      partyLogins.set(party, logins?.size === 1 ? [...logins][0] : "");
    }
  }

  async function querySources(): Promise<Source[]> {
    const { userLoginId, ...filtersByField } = filters.value;
    const params = Object.fromEntries(Object.entries(filtersByField).filter(([, value]) => value));
    const source = (extra: Record<string, string> = {}): Source => ({ params: { ...params, ...extra }, nextPage: 0, pending: [], done: false });
    if(!userLoginId) {return [source()];}

    const result = [source({ changeByUserLoginId: userLoginId })];
    // Older lines have only the header party. Include those only when it identifies this login uniquely.
    const partyId = selectedPartyId;
    if(partyId) {
      await resolvePartyLogins([partyId]);
      if(partyLogins.get(partyId) === userLoginId) {result.push(source({ adjustmentPartyId: partyId, changeByUserLoginId_op: "empty" }));}
    }

    return result;
  }

  async function load(append = false, keepRows = false) {
    if(append && (loading.value || !hasMore.value)) {return;}
    if(!append) {
      generation++;
      sources = [];
      if(!keepRows) {rows.value = [];}
      hasMore.value = false;
    }
    const request = generation;
    failure.value = null;
    loading.value = !invalidDates.value;
    if(invalidDates.value) {return;}
    try {
      const order = sort.value;
      const current = append ? sources : await querySources();
      if(generation !== request) {return;}
      // Each disjoint query must supply a full candidate page before choosing the next rows globally.
      const pages = await Promise.all(current.map(async source => {
        if(source.done || source.pending.length >= pageSize) {return source;}
        const batch: Variance[] = await fetchInventoryReportRows({
          dataDocumentId: "InvReportRecordedVariances", pageIndex: source.nextPage, pageSize,
          customParametersMap: { ...source.params, orderByField: `${sortOptions[order].order},physicalInventoryId,inventoryItemId` }
        });

        return { ...source, nextPage: source.nextPage + 1, done: batch.length < pageSize, pending: [...source.pending, ...batch] };
      }));
      if(generation !== request) {return;}
      const candidates = pages.flatMap(page => page.pending);
      if(pages.length > 1) {candidates.sort((a, b) => compareVariances(a, b, order));}
      const result = candidates.slice(0, pageSize);
      const consumed = new Set(result);
      sources = pages.map(page => ({ ...page, pending: page.pending.filter(row => !consumed.has(row)) }));
      hasMore.value = sources.some(source => !source.done || source.pending.length);
      rows.value = append ? [...rows.value, ...result] : result;
      await resolvePartyLogins(result.filter(row => !row.changeByUserLoginId).map(row => row.adjustmentPartyId))
        .catch(error => logger.error("Could not resolve variance adjustment users", error));
    } catch (error) {
      if(generation === request) {
        retryAppend = append;
        failure.value = commonUtil.getErrorMessage(error).includes("No DataDocument found with ID InvReportRecordedVariances") ? "missing" : "request";
        logger.error("Could not load inventory variances", error);
      }
    } finally {
      if(generation === request) {loading.value = false;}
    }
  }

  function setFilter(field: keyof ReturnType<typeof initialFilters>, value: string) {
    const next = value.trim();
    if(filters.value[field] === next) {return;}
    filters.value[field] = next;

    return load();
  }

  function setUser(user?: UserLogin) {
    selectedPartyId = user?.partyId;

    return setFilter("userLoginId", user?.userLoginId || "");
  }

  function setSort(value: keyof typeof sortOptions) {
    if(value === sort.value) {return;}
    sort.value = value;

    return load();
  }

  function clear() {
    selectedPartyId = undefined;
    filters.value = initialFilters();

    return load();
  }

  return { rows, filters, sort, sortOptions, setSort, setUser, failure, loading, hasMore, invalidDates, load, setFilter, clear, recordedBy, retry: () => load(retryAppend, true) };
}
