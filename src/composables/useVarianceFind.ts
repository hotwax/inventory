import { api, commonUtil, logger, translate } from "@common";
import { computed, reactive, ref } from "vue";
import { useInventoryReports } from "@/composables/useInventoryReports";

interface Variance {
  inventoryItemId: string;
  physicalInventoryId: string;
  productId?: string;
  sku?: string;
  facilityId?: string;
  reasonEnumId?: string;
  varianceReasonId?: string;
  legacyReasonDescription?: string;
  quantityOnHandVar?: number;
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

function initialFilters() {
  return { physicalInventoryId: "", productId: "", facilityId: "", reasonEnumId: "", createdStamp_from: "", createdStamp_thru: "" };
}

export function useVarianceFind() {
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
  let nextPage = 0;
  let generation = 0;

  const partyLogins = reactive(new Map<string, string>());

  function recordedBy(row: Variance) {
    if(row.changeByUserLoginId) {return row.changeByUserLoginId;}
    if(!row.adjustmentPartyId) {return translate("User not recorded");}

    return partyLogins.get(row.adjustmentPartyId) || `${translate("Party ID")} ${row.adjustmentPartyId}`;
  }

  async function loadAdjustmentUsers(result: Variance[]) {
    const parties = new Set<string>();
    for(const { changeByUserLoginId, adjustmentPartyId } of result) {
      if(!changeByUserLoginId && adjustmentPartyId && !partyLogins.has(adjustmentPartyId)) {parties.add(adjustmentPartyId);}
    }
    if(!parties.size) {return;}

    const users = new Map<string, Set<string>>();
    const size = 100;
    for(let pageIndex = 0; ; pageIndex++) {
      const response = await api({ url: "oms/users", method: "GET", params: {
        partyId: [...parties].join(","), partyId_op: "in", pageIndex, pageSize: size, orderByField: "partyId,userLoginId",
        fieldsToSelect: "partyId,userLoginId",
      } });
      if(commonUtil.hasError(response) || !Array.isArray(response.data)) {throw response;}
      for(const { partyId, userLoginId } of response.data) {
        if(!users.has(partyId)) {users.set(partyId, new Set());}
        if(userLoginId) {users.get(partyId)!.add(userLoginId);}
      }
      if(response.data.length < size) {break;}
    }
    // A party with multiple logins identifies the person but cannot identify the account used.
    for(const party of parties) {
      const logins = users.get(party);
      partyLogins.set(party, logins?.size === 1 ? [...logins][0] : "");
    }
  }

  async function load(append = false, keepRows = false) {
    if(append && (loading.value || !hasMore.value)) {return;}
    if(!append) {
      generation++;
      nextPage = 0;
      if(!keepRows) {rows.value = [];}
      hasMore.value = false;
    }
    const request = generation;
    failure.value = null;
    loading.value = !invalidDates.value;
    if(invalidDates.value) {return;}
    try {
      const params = Object.fromEntries(Object.entries(filters.value).filter(([, value]) => value));
      const result: Variance[] = await fetchInventoryReportRows({
        dataDocumentId: "InvReportRecordedVariances", pageIndex: nextPage, pageSize,
        customParametersMap: { ...params, orderByField: `${sortOptions[sort.value].order},physicalInventoryId,inventoryItemId` }
      });
      if(generation !== request) {return;}
      rows.value = append ? [...rows.value, ...result] : result;
      hasMore.value = result.length === pageSize;
      nextPage++;
      await loadAdjustmentUsers(result).catch(error => logger.error("Could not resolve variance adjustment users", error));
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

  function setSort(value: keyof typeof sortOptions) {
    if(value === sort.value) {return;}
    sort.value = value;

    return load();
  }

  function clear() {
    filters.value = initialFilters();

    return load();
  }

  return { rows, filters, sort, sortOptions, setSort, failure, loading, hasMore, invalidDates, load, setFilter, clear, recordedBy, retry: () => load(retryAppend, true) };
}
