import { describe, expect, it } from "vitest";
import { inventorySummary } from "@/utils/inventoryReports";
import { type Receipt, type ShipmentLine, finalizedReceiptTotals, receivingSummary, reconcileTransfers, transferQueues } from "@/utils/transferAnalytics";

const now = Date.UTC(2026, 4, 6),
  period = { from: now - 14 * 86400000, thru: now, zone: "America/Chicago" };
const line: ShipmentLine = {
  orderId: "O",
  orderItemSeqId: "1",
  shipmentId: "S",
  shipmentItemSeqId: "1",
  quantity: 10,
  productId: "A",
  shipmentTypeId: "OUT_TRANSFER",
  shipmentStatus: "SHIPMENT_SHIPPED",
  statusFlowId: "TO_Fulfill_And_Receive",
  itemStatus: "ITEM_PENDING_RECEIPT",
  originFacilityId: "A",
  destinationFacilityId: "B",
};
const receipt = (id: string, qty: number, extra: Partial<Receipt> = {}): Receipt => ({
  receiptId: id,
  shipmentId: "S",
  shipmentItemSeqId: "1",
  productId: "A",
  quantityAccepted: qty,
  datetimeReceived: now,
  ...extra,
});
const dates = [{ shipmentId: "S", orderId: "O", statusDate: now - 8 * 86400000 }];
describe("shipment reconciliation", () => {
  it("keeps an open six-of-ten receipt outstanding, then reconciles six plus four exactly once", () => {
    const first = receipt("1", 6),
      second = receipt("2", 4);
    const open = reconcileTransfers([line], [first], dates);
    expect(open.lines[0]).toMatchObject({ short: 0, outstanding: 4 });
    expect(transferQueues([], open, period.zone, now).aging).toEqual([["B", [0, 0, 4, 0]]]);
    expect(finalizedReceiptTotals(receivingSummary(open, period).finalized)).toEqual({ shipped: 0, received: 0, hasDiscrepancies: false });
    const rejected = reconcileTransfers([line], [receipt("partial", 4, { quantityRejected: 2 })], dates);
    expect(receivingSummary(rejected, period).openExceptions[0]).toMatchObject({ short: 0, rejected: 2, outstanding: 4 });
    const done = reconcileTransfers([{ ...line, itemStatus: "ITEM_COMPLETED" }], [first, second, first], dates);
    expect(finalizedReceiptTotals(receivingSummary(done, period).finalized)).toEqual({ shipped: 10, received: 10, hasDiscrepancies: false });
    expect(receivingSummary(done, period).finalized).toMatchObject([{ short: 0, over: 0, rejected: 0, wrong: 0 }]);
  });
  it("does not turn carrier delivery or a receipt with a stale line reference into a shortage", () => {
    const delivered = reconcileTransfers([{ ...line, shipmentStatus: "SHIPMENT_DELIVERED" }], [receipt("partial", 6)], dates);
    expect(delivered.lines[0]).toMatchObject({ closed: false, outstanding: 4, short: 0 });
    const unresolved = reconcileTransfers([{ ...line, itemStatus: "ITEM_COMPLETED" }], [receipt("stale", 10, { shipmentItemSeqId: "unknown" })], dates);
    expect(unresolved.lines[0]).toMatchObject({ uncertain: true, short: 0 });
    expect(receivingSummary(unresolved, period)).toMatchObject({ excluded: [{ uncertain: true }], finalized: [] });
  });
  it("counts resolved short, rejected and wrong-item units separately and one affected line", () => {
    const r = reconcileTransfers(
      [{ ...line, itemStatus: "ITEM_COMPLETED" }],
      [receipt("1", 4, { quantityRejected: 2 }), receipt("2", 3, { productId: "B" })],
      dates
    );
    const { finalized } = receivingSummary(r, period);
    expect(finalized).toMatchObject([{ short: 1, rejected: 2, wrong: 3 }]);
    expect(finalizedReceiptTotals(finalized)).toEqual({ shipped: 10, received: 9, hasDiscrepancies: true });
  });
  it("keeps discrepancies visible when a shortage and overage cancel across finalized lines", () => {
    const first = { ...line, itemStatus: "ITEM_COMPLETED" };
    const second = { ...first, shipmentItemSeqId: "2" };
    const r = reconcileTransfers([first, second], [receipt("1", 8), receipt("2", 12, { shipmentItemSeqId: "2" })], dates);
    expect(finalizedReceiptTotals(receivingSummary(r, period).finalized)).toEqual({ shipped: 20, received: 20, hasDiscrepancies: true });
  });
  it("links the legacy receiving leg to the outbound allocation and does not collapse split shipments", () => {
    const legacy = { ...line, shipmentId: "R", externalId: "INTRS", shipmentTypeId: "IN_TRANSFER", shipmentStatus: "PURCH_SHIP_RECEIVED" };
    const split = { ...line, shipmentId: "S2" };
    const r = reconcileTransfers([line, legacy, split], [receipt("1", 11, { shipmentId: "R" })], dates);
    expect(r.lines).toHaveLength(2);
    expect(r.lines[0]).toMatchObject({ over: 1, short: 0, closed: true });
    expect(r.lines[1]).toMatchObject({ outstanding: 10, closed: false });
    const ambiguous = reconcileTransfers(
      [line, split],
      [receipt("3", 4, { orderId: "O", orderItemSeqId: "1", shipmentId: undefined, shipmentItemSeqId: undefined })],
      dates
    );
    expect(ambiguous.unmatched).toHaveLength(1);
    expect(ambiguous.lines.every((l) => l.uncertain)).toBe(true);
  });
});
it("reports missing snapshots, separates signs, and counts distinct adjustments per SKU and facility", () => {
  const base = {
    inventoryItemId: "i",
    physicalInventoryId: "p",
    productId: "a",
    facilityId: "f",
    createdStamp: now,
    quantityOnHandVar: -1,
  };
  const s = inventorySummary(
    [
      { closedAt: now, countedQuantity: 0, systemQuantity: 0, lineCount: 2 },
      { closedAt: now, countedQuantity: 1, lineCount: 1 },
    ],
    [{ facilityId: "f", statusId: "CYCLE_CNT_IN_PRGS", dueAt: now - 1 }],
    [base, { ...base, inventoryItemId: "j", quantityOnHandVar: 2 }, { ...base, physicalInventoryId: "p2" }],
    period,
    now
  );
  expect(s.weeks.at(-1)).toMatchObject({ measured: 2, exact: 2, missing: 1 });
  expect(s.facilities[0].overdue).toBe(1);
  expect(s.reasons[0]).toMatchObject({ added: 2, removed: 2 });
  expect(s.repeat[0].adjustments.size).toBe(2);
});
