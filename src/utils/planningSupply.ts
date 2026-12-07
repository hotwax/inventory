export const key = (facilityId: string, productId: string) => JSON.stringify([facilityId, productId]);

export interface ModelStock {
  facilityId: string;
  productId: string;
  reorderPoint: number;
}
export interface SupplyLine {
  orderId: string;
  orderItemSeqId: string;
  productId: string;
  orderTypeId: string;
  orderStatusId: string;
  itemStatusId: string;
  facilityId: string;
  orderFacilityId?: string;
  quantity: number;
  cancelQuantity?: number;
}
export interface SupplyReceipt {
  receiptId: string;
  orderId: string;
  orderItemSeqId: string;
  quantityAccepted?: number;
  quantityRejected?: number;
}
export interface ExpectedReturn {
  facilityId: string;
  productId: string;
  needsInventoryReceive?: string;
  itemStatusId?: string;
  returnQuantity: number;
  receivedQuantity?: number;
}

export const confirmedLine = (l: SupplyLine) =>
  (l.orderStatusId === "ORDER_APPROVED" || (l.orderTypeId === "PURCHASE_ORDER" && l.orderStatusId === "ORDER_SENT")) &&
  ["ITEM_APPROVED", "ITEM_PENDING_FULFILL", "ITEM_PENDING_RECEIPT"].includes(l.itemStatusId);

export function outstandingUnitsByLine(receipts: SupplyReceipt[]) {
  const received = new Map<string, number>();
  for(const r of new Map(receipts.map((row) => [row.receiptId, row])).values()) {
    const k = key(r.orderId, r.orderItemSeqId);
    received.set(k, (received.get(k) ?? 0) + Number(r.quantityAccepted ?? 0) + Number(r.quantityRejected ?? 0));
  }

  return (l: SupplyLine) => Math.max(0, Number(l.quantity) - Number(l.cancelQuantity ?? 0) - (received.get(key(l.orderId, l.orderItemSeqId)) ?? 0));
}

export function planningSupply(models: ModelStock[], lines: SupplyLine[], receipts: SupplyReceipt[], returns: ExpectedReturn[]) {
  const model = new Map(models.map((m) => [key(m.facilityId, m.productId), Number(m.reorderPoint)]));
  const inbound = new Map<string, number>(), expected = new Map<string, number>(), outbound = new Set<string>(), drafts = new Map<string, Set<string>>();
  const outstanding = outstandingUnitsByLine(receipts);
  for(const l of lines) {
    const transfer = l.orderTypeId === "TRANSFER_ORDER";
    const destination = transfer ? l.orderFacilityId : l.facilityId;
    if(!destination) {continue;}
    const k = key(destination, l.productId);
    const remaining = outstanding(l);
    if(remaining <= 0) {continue;}
    if(transfer) {outbound.add(key(l.facilityId, l.productId));}
    if(confirmedLine(l)) {
      inbound.set(k, (inbound.get(k) ?? 0) + remaining);
    } else if(transfer) {
      if(!drafts.has(k)) {drafts.set(k, new Set());}
      drafts.get(k)!.add(l.orderId);
    }
  }
  for(const r of returns) {
    if(r.needsInventoryReceive === "N" || (r.itemStatusId && !["RETURN_REQUESTED", "RETURN_ACCEPTED"].includes(r.itemStatusId))) {continue;}
    const k = key(r.facilityId, r.productId);
    expected.set(k, (expected.get(k) ?? 0) + Math.max(0, Number(r.returnQuantity) - Number(r.receivedQuantity ?? 0)));
  }

  return { model, inbound, expected, outbound, drafts };
}
export type PlanningSupply = ReturnType<typeof planningSupply>;

// A configured model is a physical stock target. A broken size is a sellable-stock signal.
export function replenishmentNeed(model: number, qoh: number, inbound: number, broken: boolean, sold: number, sizeInbound: number) {
  const modelGap = model > 0 ? Math.max(0, Math.ceil(model - qoh - inbound)) : 0;
  const salesGap = broken ? Math.max(0, Math.ceil(sold / 4) - sizeInbound) : 0;

  return { belowModel: modelGap > 0, quantity: modelGap || salesGap };
}
