import { commonUtil, logger, translate } from "@common";
import { DateTime } from "luxon";
import { computed, reactive, ref } from "vue";
import { useDataDocument } from "@/composables/useDataDocument";
import { type UserLogin, useUserLoginSearch } from "@/composables/useUserLoginSearch";
import { useUserStore } from "@/store/user";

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
  const { reportPage } = useDataDocument();
  const { loginsForParties } = useUserLoginSearch();
  const filters = ref(initialFilters());
  const user = useUserStore();
  const reportDrill = ref(false);
  const sort = ref<keyof typeof sortOptions>("newest");
  const rows = ref<Variance[]>([]);
  const loading = ref(false);
  const failure = ref<"missing" | "request" | null>(null);
  let retryAppend = false;
  const hasMore = ref(false);
  const invalidDates = computed(() => Boolean(filters.value.createdStamp_thru && filters.value.createdStamp_from > filters.value.createdStamp_thru));
  const pageSize = Number(import.meta.env.VITE_VIEW_SIZE) || 20;
  type Source = { params: Record<string, string | number>; nextPage: number; pending: Variance[]; done: boolean };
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
    const { userLoginId, reasonEnumId, createdStamp_from: from, createdStamp_thru: through, ...rest } = filters.value;
    const params: Record<string,string | number> = Object.fromEntries(Object.entries(rest).filter(([, value]) => value));
    const zone = user.current.userTimeZone || undefined;
    if(from) {params.createdStamp_from = reportDrill.value ? DateTime.fromISO(from, { zone }).startOf("day").toMillis() : from;}
    if(through) {params.createdStamp_thru = reportDrill.value ? DateTime.fromISO(through, { zone }).endOf("day").toMillis() : through;}
    let reasons: Record<string, string>[] = reasonEnumId ? [{ reasonEnumId }] : [{}];
    if(reportDrill.value) {
      Object.assign(params, { quantityOnHandVar: "0", quantityOnHandVar_not: "Y" });
      if(reasonEnumId === "__unrecorded__") {
        reasons = [{ reasonEnumId_op: "empty", varianceReasonId_op: "empty" }];
      } else if(reasonEnumId) {
        reasons.push({ reasonEnumId_op: "empty", varianceReasonId: reasonEnumId });
      }
    }
    const users: Record<string, string>[] = userLoginId ? [{ changeByUserLoginId: userLoginId }] : [{}];
    if(userLoginId && selectedPartyId) {
      await resolvePartyLogins([selectedPartyId]);
      if(partyLogins.get(selectedPartyId) === userLoginId) {
        users.push({ adjustmentPartyId: selectedPartyId, changeByUserLoginId_op: "empty" });
      }
    }

    return reasons.flatMap(reason => users.map(login => ({
      params: { ...params, ...reason, ...login }, nextPage: 0, pending: [], done: false
    })));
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
        const batch: Variance[] = await reportPage<Variance>({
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

  function openReport(query: Record<string,unknown>) {
    reportDrill.value = true;
    selectedPartyId = undefined;
    const string = (k:string) => typeof query[k]==="string" ? query[k] as string : "";
    filters.value = { ...initialFilters(), productId:string("productId"),facilityId:string("facilityId"),reasonEnumId: query.report==="reason" ? string("reason") || "__unrecorded__" : "",createdStamp_from:string("from"),createdStamp_thru:string("through") };

    return load();
  }

  function clear() {
    reportDrill.value = false;
    selectedPartyId = undefined;
    filters.value = initialFilters();

    return load();
  }

  return { openReport, reportDrill, rows, filters, sort, sortOptions, setSort, setUser, failure, loading, hasMore, invalidDates, load, setFilter, clear, recordedBy, retry: () => load(retryAppend, true) };
}
