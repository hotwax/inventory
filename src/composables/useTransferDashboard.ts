import { api, commonUtil, logger } from "@common";
import { computed, ref } from "vue";
import {
  OPEN_ORDER_STAGE_FILTERS,
  STAGES,
  StageId,
  ageInDays,
  cutoffMillis,
  facilityBacklog,
  oldestTimestamp,
  rowsForStage,
  sumCount
} from "@/utils/transferDashboard";

// Report DataDocuments in the oms component, read through oms/dataDocumentView. Fields with a functionName
// aggregate on the server and the selected fields are the GROUP BY, so each request returns a few grouped rows.
const DOCUMENTS = {
  openOrders: "TransferDashOpenOrders",
  inTransit: "TransferDashInTransit"
};

const ATTENTION_PER_STAGE = 5;

async function queryDocument(dataDocumentId: string, fieldsToSelect: string[], customParametersMap: Record<string, any> = {}, pageSize = 1000) {
  const resp = await api({
    url: "oms/dataDocumentView",
    method: "POST",
    data: { dataDocumentId, pageSize, pageIndex: 0, fieldsToSelect: fieldsToSelect.join(","), customParametersMap }
  }) as any;
  if(commonUtil.hasError(resp)) {throw resp.data;}

  return (resp.data?.entityValueList || []) as any[];
}

export interface AttentionOrder {
  orderId: string;
  orderName: string;
  stageId: StageId;
  originFacilityId?: string;
  destinationFacilityId?: string;
  since: number;
  ageDays: number;
}

export function useTransferDashboard() {
  const isLoading = ref(false);
  const hasError = ref(false);
  const totals = ref<any[]>([]);
  const inTransitTotals = ref<any[]>([]);
  const overdueCounts = ref<Partial<Record<StageId, number>>>({});
  const attention = ref<AttentionOrder[]>([]);
  const laneRows = ref<any[]>([]);
  const refreshedAt = ref<number>();

  const stages = computed(() => STAGES.map((stage) => {
    const rows = stage.id === "inTransit" ? inTransitTotals.value : rowsForStage(totals.value, stage.id);
    const oldest = oldestTimestamp(rows, stage.id === "inTransit" ? "oldestShippedDate" : "oldestOrderDate");

    return {
      ...stage,
      count: sumCount(rows),
      overdue: overdueCounts.value[stage.id] || 0,
      oldestDays: oldest ? ageInDays(oldest) : undefined
    };
  }));

  const backlog = computed(() => facilityBacklog(laneRows.value));

  async function fetchOverdue(stageId: StageId, storeFilter: Record<string, string>) {
    const stage = STAGES.find((definition) => definition.id === stageId)!;
    const cutoff = cutoffMillis(stage.overdueDays);

    if(stageId === "inTransit") {
      const filters = { ...storeFilter, statusDate_thru: cutoff };
      const [countRows, orderRows] = await Promise.all([
        queryDocument(DOCUMENTS.inTransit, ["orderCount"], filters),
        queryDocument(DOCUMENTS.inTransit, ["orderId", "orderName", "originFacilityId", "oldestShippedDate"], { ...filters, orderByField: "oldestShippedDate" }, ATTENTION_PER_STAGE)
      ]);

      return {
        count: sumCount(countRows),
        orders: orderRows.map((row) => ({ ...row, stageId, since: Number(row.oldestShippedDate) }))
      };
    }

    const filters = { ...storeFilter, ...OPEN_ORDER_STAGE_FILTERS[stageId], orderDate_thru: cutoff };
    const [countRows, orderRows] = await Promise.all([
      queryDocument(DOCUMENTS.openOrders, ["orderCount"], filters),
      queryDocument(DOCUMENTS.openOrders, ["orderId", "orderName", "orderDate", "originFacilityId", "destinationFacilityId"], { ...filters, orderByField: "orderDate" }, ATTENTION_PER_STAGE)
    ]);

    return {
      count: sumCount(countRows),
      orders: orderRows.map((row) => ({ ...row, stageId, since: Number(row.orderDate) }))
    };
  }

  async function refresh(productStoreId?: string) {
    const storeFilter: Record<string, string> = productStoreId ? { productStoreId } : {};
    isLoading.value = true;
    hasError.value = false;

    try {
      const [totalRows, transitRows, lanes, ...overdue] = await Promise.all([
        queryDocument(DOCUMENTS.openOrders, ["itemStatusId", "statusFlowId", "orderCount", "oldestOrderDate"], storeFilter),
        queryDocument(DOCUMENTS.inTransit, ["orderCount", "shipmentCount", "oldestShippedDate"], storeFilter),
        queryDocument(DOCUMENTS.openOrders, ["originFacilityId", "destinationFacilityId", "itemStatusId", "orderCount"], storeFilter),
        ...STAGES.map((stage) => fetchOverdue(stage.id, storeFilter))
      ]);

      totals.value = totalRows;
      inTransitTotals.value = transitRows;
      laneRows.value = lanes;
      overdueCounts.value = Object.fromEntries(STAGES.map((stage, index) => [stage.id, overdue[index].count]));
      attention.value = overdue
        .flatMap((result) => result.orders)
        .map((order: any) => ({ ...order, ageDays: ageInDays(order.since) }))
        .sort((first: AttentionOrder, second: AttentionOrder) => first.since - second.since);
      refreshedAt.value = Date.now();
    } catch (error) {
      hasError.value = true;
      logger.error("Failed to load the transfers dashboard", error);
    } finally {
      isLoading.value = false;
    }
  }

  return { attention, backlog, hasError, isLoading, refresh, refreshedAt, stages };
}
