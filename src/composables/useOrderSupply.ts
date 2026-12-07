import { useDataDocument } from "@/composables/useDataDocument";
import { type SupplyLine, type SupplyReceipt, key } from "@/utils/planningSupply";

export interface OrderSupplyRow extends Omit<SupplyLine, "facilityId" | "orderFacilityId"> {
  shipGroupSeqId?: string;
  purchaseFacilityId?: string;
}
interface OrderRoute {
  orderId: string;
  shipGroupSeqId: string;
  facilityId: string;
  orderFacilityId?: string;
}

export function useOrderSupply() {
  const { batches } = useDataDocument();

  async function routeSupplyLines(lines: OrderSupplyRow[], stores: string[], signal: AbortSignal) {
    const groups = await batches<OrderRoute>("InvPlanRoutes", "orderId", lines.filter((l) => l.orderTypeId === "TRANSFER_ORDER" || !l.purchaseFacilityId).map((l) => l.orderId), {}, "orderId,shipGroupSeqId", signal);
    const routes = new Map(groups.map((group) => [key(group.orderId, group.shipGroupSeqId), group]));
    const relevant: SupplyLine[] = [];
    for(const line of lines) {
      const route = line.shipGroupSeqId && routes.get(key(line.orderId, line.shipGroupSeqId));
      if(line.orderTypeId === "TRANSFER_ORDER") {
        if(route && (stores.includes(route.facilityId) || stores.includes(route.orderFacilityId ?? ""))) {
          relevant.push({ ...line, ...route });
        }
      } else {
        const facilityId = line.purchaseFacilityId || (route && route.facilityId);
        if(facilityId && stores.includes(facilityId)) {relevant.push({ ...line, facilityId });}
      }
    }

    return relevant;
  }

  function readSupplyReceipts(lines: SupplyLine[], signal: AbortSignal) {
    return batches<SupplyReceipt>(
      "InvOpsTransferReceipts", "orderId", lines.map((line) => line.orderId),
      {}, "receiptId", signal, "receiptId,orderId,orderItemSeqId,quantityAccepted,quantityRejected"
    );
  }

  return { routeSupplyLines, readSupplyReceipts };
}
