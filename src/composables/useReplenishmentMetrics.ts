import { api, commonUtil, logger, useSolrSearch } from "@common";
import { reactive } from "vue";
import { useDataDocument } from "@/composables/useDataDocument";
import { type OrderSupplyRow, useOrderSupply } from "@/composables/useOrderSupply";
import { type IncomingStockRow, incomingOrderRows, isOpenInbound } from "@/utils/incomingStock";
import {
  InventoryDetailRow,
  OrderSummary,
  REPLENISHMENT_TREND_WINDOW_DAYS,
  SalesVelocityBreakdown,
  TrendPoint,
  buildTrendPoints,
  calculateSalesVelocityBreakdown,
  toNumber,
} from "@/utils/replenishmentMetrics";

export interface ReplenishmentMetrics {
  loading: boolean;
  incomingUnavailable: boolean;
  incomingRows: IncomingStockRow[];
  salesVelocityBreakdown: SalesVelocityBreakdown;
  salesVelocityUnitsPerDay: number;
  trendPoints: TrendPoint[];
}

export interface RefreshReplenishmentMetricsPayload {
  productId: string;
  facilityId: string;
  inventoryRows?: InventoryDetailRow[];
  now?: string | number;
  days?: number;
}

interface SolrOrderDoc extends OrderSummary {
  orderId: string;
}

interface ReturnShipmentSummary {
  shipmentId?: string | null;
}

interface ReturnShipmentItem {
  productId?: string | null;
  returnQuantity?: string | number | null;
  quantityAccepted?: string | number | null;
}

interface ReturnShipmentDetail {
  items?: ReturnShipmentItem[];
}

interface InventoryTransferRow {
  inventoryTransferId?: string | null;
  facilityId?: string | null;
  productId?: string | null;
  quantity?: string | number | null;
}

const ZERO_SALES_VELOCITY_BREAKDOWN: SalesVelocityBreakdown = {
  inStoreUnits: 0,
  inStoreShipToHomeUnits: 0,
  onlineUnits: 0,
  totalUnits: 0,
  unitsPerDay: 0,
};
const RETURN_SHIPMENT_PAGE_SIZE = 100;

function quoteSolrValue(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, "\\\"")}"`;
}

function searchDocuments(response: any): SolrOrderDoc[] {
  const result = response?.data;
  const groups = result?.grouped?.orderId?.groups;
  if(groups) {return groups.flatMap((group: any) => group.doclist.docs);}

  return result?.response?.docs ?? [];
}

function resetMetrics(metrics: ReplenishmentMetrics) {
  metrics.loading = false;
  metrics.incomingUnavailable = false;
  metrics.incomingRows = [];
  metrics.salesVelocityBreakdown = { ...ZERO_SALES_VELOCITY_BREAKDOWN };
  metrics.salesVelocityUnitsPerDay = 0;
  metrics.trendPoints = [];
}

export function useReplenishmentMetrics() {
  const { routeSupplyLines, readSupplyReceipts } = useOrderSupply();
  const metrics = reactive<ReplenishmentMetrics>({
    loading: false,
    incomingUnavailable: false,
    incomingRows: [],
    salesVelocityBreakdown: { ...ZERO_SALES_VELOCITY_BREAKDOWN },
    salesVelocityUnitsPerDay: 0,
    trendPoints: [],
  });
  let incomingRequest: AbortController | undefined;
  let activeRefreshId = 0;

  async function fetchOrderSummaries(orderIds: string[]): Promise<Record<string, OrderSummary>> {
    const ids = [...new Set(orderIds.filter(Boolean))];
    if(!ids.length) {return {};}

    try {
      const response = await useSolrSearch().runSolrQuery({
        json: {
          params: {
            rows: ids.length,
            group: true,
            "group.field": "orderId",
            "group.limit": 1,
            "group.ngroups": true,
            "q.op": "AND",
            start: 0,
            fl: "orderId,orderName,orderTypeId,salesChannelEnumId,shipmentMethodTypeId",
            defType: "edismax",
          },
          query: "*:*",
          filter: `docType: ORDER AND orderId: (${ids.map(quoteSolrValue).join(" OR ")})`,
        },
      });

      return searchDocuments(response).reduce((summaries, doc) => {
        if(doc.orderId) {
          summaries[doc.orderId] = {
            orderId: doc.orderId,
            orderName: doc.orderName,
            orderTypeId: doc.orderTypeId,
            salesChannelEnumId: doc.salesChannelEnumId,
            shipmentMethodTypeId: doc.shipmentMethodTypeId,
          };
        }

        return summaries;
      }, {} as Record<string, OrderSummary>);
    } catch (error) {
      logger.error("Failed to fetch replenishment order summaries", error);

      return {};
    }
  }

  async function fetchIncomingOrders(productId: string, facilityId: string, signal: AbortSignal) {
    const lines = await useDataDocument().allRows<OrderSupplyRow>("InvPlanOrderSupply", {
      productId, orderTypeId: "PURCHASE_ORDER,TRANSFER_ORDER", orderTypeId_op: "in",
      orderStatusId: "ORDER_COMPLETED,ORDER_CANCELLED,ORDER_REJECTED", orderStatusId_op: "in", orderStatusId_not: "Y",
    }, "orderId,orderItemSeqId", signal);
    const routed = await routeSupplyLines(lines, [facilityId], signal);
    const inbound = routed.filter((line) => isOpenInbound(line, facilityId));
    const rows = incomingOrderRows(inbound, await readSupplyReceipts(inbound, signal));
    const names = await fetchOrderSummaries(rows.map((row) => row.id));

    return rows.map((row) => ({ ...row, name: names[row.id]?.orderName }));
  }

  async function fetchExpectedReturns(productId: string, facilityId: string, signal: AbortSignal): Promise<IncomingStockRow[]> {
    const shipments: ReturnShipmentSummary[] = [];
    let pageIndex = 0;
    let expectedCount: number | null = null;

    for(;;) {
      const response = await api({
        url: "oms/returnShipments", signal,
        method: "GET",
        params: {
          destinationFacilityId: facilityId,
          statusId: "PURCH_SHIP_CREATED",
          pageIndex,
          pageSize: RETURN_SHIPMENT_PAGE_SIZE,
        },
      });
      const data = response?.data ?? response;
      if(commonUtil.hasError(response) || !Array.isArray(data?.returnShipments)) {throw new Error("Unable to read return shipments");}
      const page = data.returnShipments;
      shipments.push(...page);
      const count = toNumber(data?.count);
      expectedCount = count ?? expectedCount;
      if(page.length < RETURN_SHIPMENT_PAGE_SIZE || expectedCount !== null && shipments.length >= expectedCount) {break;}
      pageIndex += 1;
    }

    const uniqueShipmentIds = [...new Set(shipments.map((shipment) => shipment.shipmentId).filter((shipmentId): shipmentId is string => Boolean(shipmentId)))];
    const returns = await Promise.all(uniqueShipmentIds.map(async (id): Promise<IncomingStockRow> => {
      const response = await api({ url: `oms/returnShipments/${id}`, method: "GET", signal });
      const detail: ReturnShipmentDetail = response?.data ?? response;
      if(commonUtil.hasError(response) || !Array.isArray(detail.items)) {throw new Error("Unable to read return shipment items");}
      const units = detail.items.reduce((total, item) => item.productId === productId
        ? total + Math.max(0, (toNumber(item.returnQuantity) ?? 0) - (toNumber(item.quantityAccepted) ?? 0)) : total, 0);

      return { kind: "return", id, units };
    }));

    return returns.filter((row) => row.units > 0);
  }

  async function fetchRequestedTransfers(productId: string, facilityId: string, signal: AbortSignal) {
    const transfers: IncomingStockRow[] = [];
    for(let pageIndex = 0; ; pageIndex++) {
      const response = await api({
        url: "oms/inventoryTransfers", method: "GET", signal,
        params: { productId, facilityIdTo: facilityId, statusId: "IXF_REQUESTED", orderBy: "inventoryTransferId", pageIndex, pageSize: 100 },
      });
      const rows = response?.data ?? response;
      if(commonUtil.hasError(response) || !Array.isArray(rows)) {throw new Error("Unable to read requested transfers");}
      for(const row of rows as InventoryTransferRow[]) {
        const units = toNumber(row.quantity) ?? 0;
        if(row.inventoryTransferId && units > 0) {
          transfers.push({ kind: "request", id: row.inventoryTransferId, sourceFacilityId: row.facilityId, units });
        }
      }
      if(rows.length < 100) {return transfers;}
    }
  }

  async function refreshIncomingUnits(productId: string, facilityId: string, refreshId: number) {
    incomingRequest = new AbortController();
    const { signal } = incomingRequest;
    metrics.incomingUnavailable = false;
    try {
      const sources = await Promise.all([
        fetchIncomingOrders(productId, facilityId, signal),
        fetchRequestedTransfers(productId, facilityId, signal),
        fetchExpectedReturns(productId, facilityId, signal),
      ]);
      if(refreshId === activeRefreshId) {metrics.incomingRows = sources.flat();}
    } catch (error) {
      if(refreshId === activeRefreshId) {
        logger.error("Failed to refresh incoming replenishment units", error);
        metrics.incomingRows = [];
        metrics.incomingUnavailable = true;
      }
    }
  }

  async function refreshReplenishmentMetrics(payload: RefreshReplenishmentMetricsPayload) {
    incomingRequest?.abort();
    const refreshId = ++activeRefreshId;
    if(!payload.productId || !payload.facilityId) {
      resetMetrics(metrics);

      return;
    }

    const inventoryRows = payload.inventoryRows ?? [];
    metrics.loading = true;
    metrics.trendPoints = buildTrendPoints(
      inventoryRows,
      payload.now ?? Date.now(),
      payload.days ?? REPLENISHMENT_TREND_WINDOW_DAYS,
    );
    try {
      const orderSummaries = await fetchOrderSummaries(inventoryRows.map((row) => String(row.orderId ?? "").trim()).filter(Boolean));
      if(refreshId !== activeRefreshId) {return;}
      metrics.salesVelocityBreakdown = calculateSalesVelocityBreakdown(inventoryRows, orderSummaries, payload.now ?? Date.now(), payload.days ?? 30);
      metrics.salesVelocityUnitsPerDay = metrics.salesVelocityBreakdown.unitsPerDay;
      await refreshIncomingUnits(payload.productId, payload.facilityId, refreshId);
    } catch (error) {
      if(refreshId === activeRefreshId) {logger.error("Failed to refresh replenishment metrics", error);}
    } finally {
      if(refreshId === activeRefreshId) {metrics.loading = false;}
    }
  }

  function resetReplenishmentMetrics() {
    incomingRequest?.abort();
    activeRefreshId += 1;
    resetMetrics(metrics);
  }

  return { metrics, refreshReplenishmentMetrics, resetReplenishmentMetrics };
}
