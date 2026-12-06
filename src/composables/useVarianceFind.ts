import { commonUtil, logger } from "@common";
import { computed, ref } from "vue";
import { useInventoryReports } from "@/composables/useInventoryReports";

interface Variance {
  inventoryItemId: string;
  physicalInventoryId: string;
  productId?: string;
  sku?: string;
  facilityId?: string;
  reasonEnumId?: string;
  varianceReasonId?: string;
  quantityOnHandVar?: number;
  changeByUserLoginId?: string;
  createdStamp?: number;
}

function initialFilters() {
  return { physicalInventoryId: "", productId: "", facilityId: "", reasonEnumId: "", createdStamp_from: "", createdStamp_thru: "" };
}

export function useVarianceFind() {
  const { fetchInventoryReportRows } = useInventoryReports();
  const filters = ref(initialFilters());
  const rows = ref<Variance[]>([]);
  const loading = ref(false);
  const failure = ref<"missing" | "request" | null>(null);
  let retryAppend = false;
  const hasMore = ref(false);
  const invalidDates = computed(() => Boolean(filters.value.createdStamp_thru && filters.value.createdStamp_from > filters.value.createdStamp_thru));
  const pageSize = Number(import.meta.env.VITE_VIEW_SIZE) || 20;
  let nextPage = 0;
  let generation = 0;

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
        customParametersMap: { ...params, orderByField: "-createdStamp,physicalInventoryId,inventoryItemId" }
      });
      if(generation !== request) {return;}
      rows.value = append ? [...rows.value, ...result] : result;
      hasMore.value = result.length === pageSize;
      nextPage++;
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

  function clear() {
    filters.value = initialFilters();

    return load();
  }

  return { rows, filters, failure, loading, hasMore, invalidDates, load, setFilter, clear, retry: () => load(retryAppend, true) };
}
