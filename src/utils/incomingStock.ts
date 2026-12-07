import { type SupplyLine, type SupplyReceipt, outstandingUnitsByLine } from "@/utils/planningSupply";

export interface IncomingStockRow {
  kind: "purchase" | "transfer" | "request" | "return";
  id: string;
  lineId?: string;
  name?: string | null;
  statusId?: string;
  sourceFacilityId?: string | null;
  units: number;
}

export function isOpenInbound(line: SupplyLine, facilityId: string) {
  if(["ORDER_CANCELLED", "ORDER_COMPLETED", "ORDER_REJECTED"].includes(line.orderStatusId)) {return false;}
  if(line.orderTypeId === "PURCHASE_ORDER") {
    return line.facilityId === facilityId && !["ITEM_CANCELLED", "ITEM_COMPLETED", "ITEM_REJECTED"].includes(line.itemStatusId);
  }

  return line.orderTypeId === "TRANSFER_ORDER" && line.orderFacilityId === facilityId &&
    ["ITEM_CREATED", "ITEM_APPROVED", "ITEM_PENDING_FULFILL", "ITEM_PENDING_RECEIPT"].includes(line.itemStatusId);
}

export function incomingOrderRows(lines: SupplyLine[], receipts: SupplyReceipt[]): IncomingStockRow[] {
  const outstanding = outstandingUnitsByLine(receipts);

  return lines.flatMap((line) => {
    const units = outstanding(line);
    const transfer = line.orderTypeId === "TRANSFER_ORDER";

    return units > 0 ? [{
      kind: transfer ? "transfer" : "purchase", id: line.orderId, lineId: line.orderItemSeqId,
      statusId: line.itemStatusId, sourceFacilityId: transfer ? line.facilityId : undefined, units,
    }] : [];
  });
}
