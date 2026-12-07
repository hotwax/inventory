import { describe, expect, it } from "vitest";
import { incomingOrderRows, isOpenInbound } from "@/utils/incomingStock";
import { OrderActionValidator } from "@/utils/orderActionValidator";
import { getPrimaryProductIdentifier, getSecondaryProductIdentifier } from "@/utils/productIdentifier";
import { buildTrendPoints, calculateSalesVelocityBreakdown, replenishmentChanges } from "@/utils/replenishmentMetrics";
import { receiptQuantity, remainingFulfillment } from "@/utils/transferQuantities";

describe("OrderActionValidator", () => {
  it("allows ADD_ITEMS and CANCEL only in ORDER_CREATED or un-impacted ORDER_APPROVED", () => {
    const created = { statusId: "ORDER_CREATED", items: [] };
    expect(OrderActionValidator.validateFooterAction(created, "ADD_ITEMS", new Set(), false).allowed).toBe(true);
    expect(OrderActionValidator.validateFooterAction(created, "CANCEL", new Set(), false).allowed).toBe(true);

    const received = {
      statusId: "ORDER_APPROVED",
      statusFlowId: "TO_Fulfill_And_Receive",
      items: [{ orderItemSeqId: "001", receivedQty: 2, statusId: "ITEM_COMPLETED" }],
      shipments: [],
    };
    expect(OrderActionValidator.validateFooterAction(received, "CANCEL", new Set(), true).allowed).toBe(false);
  });

  it("uses the same whole-order transitions in the find and detail views", () => {
    const validate = (order: any, action: "CANCEL" | "APPROVE") => {
      const check = OrderActionValidator.validateOrderAction(order, action);
      expect(OrderActionValidator.validateFooterAction(order, action, new Set(), false)).toEqual(check);

      return check;
    };
    expect(validate({ statusId: "ORDER_CREATED" }, "APPROVE").allowed).toBe(true);
    expect(validate({ statusId: "ORDER_APPROVED" }, "CANCEL")).toMatchObject({ allowed: false, needsDetails: true });
    const approved = { statusId: "ORDER_APPROVED", statusFlowId: "TO_Fulfill_And_Receive", items: [], shipments: [], hasReceipts: false };
    expect(validate(approved, "APPROVE").allowed).toBe(false);
    expect(validate(approved, "CANCEL").allowed).toBe(true);
    expect(validate({ ...approved, hasReceipts: true }, "CANCEL").allowed).toBe(false);
    expect(validate({ ...approved, items: [{ totalIssuedQuantity: "1" }] }, "CANCEL").allowed).toBe(false);
    for(const shipmentStatusId of ["SHIPMENT_PACKED", "SHIPMENT_SHIPPED"]) {
      expect(validate({ ...approved, statusFlowId: "TO_Receive_Only", shipments: [{ shipmentTypeId: "OUT_TRANSFER", shipmentStatusId }] }, "CANCEL").allowed).toBe(false);
    }
    for(const statusId of ["ORDER_COMPLETED", "ORDER_CANCELLED", "ORDER_REJECTED"]) {
      for(const action of ["APPROVE", "CANCEL"] as const) {expect(validate({ statusId }, action).allowed).toBe(false);}
    }
  });

  it("only acts on eligible items included in the selection", () => {
    const open = { orderItemSeqId: "1", statusId: "ITEM_PENDING_FULFILL", quantity: "10", totalIssuedQuantity: "3" };
    const done = { orderItemSeqId: "2", statusId: "ITEM_COMPLETED" };
    const order = { statusId: "ORDER_APPROVED", statusFlowId: "TO_Fulfill_And_Receive", items: [open, done] };
    expect(OrderActionValidator.bulkItems(order, new Set(["2"]), "CLOSE_FULFILLMENT")).toEqual([]);
    expect(OrderActionValidator.bulkItems(order, new Set(), "CLOSE_FULFILLMENT")).toEqual([open]);
    const approved = { ...open, statusId: "ITEM_APPROVED" };
    expect(OrderActionValidator.bulkItems({ ...order, statusFlowId: "TO_Receive_Only", items: [approved] }, new Set(["1"]), "RECEIVE")).toEqual([approved]);
  });

  it("computes remaining quantities numerically for each receipt mode", () => {
    const item = { quantity: "12", receivedQty: "3", totalIssuedQuantity: "10" };
    expect(remainingFulfillment(item)).toBe(2);
    expect(receiptQuantity(item, "ORDERED")).toBe(9);
    expect(receiptQuantity(item, "ISSUED")).toBe(7);
    expect(receiptQuantity(item, "CLOSE")).toBe(0);
    expect(receiptQuantity({ ...item, receivedQty: 14 }, "ORDERED")).toBe(0);
  });

  it("blocks RECEIVE for TO_Fulfill_Only orders", () => {
    const order = { statusId: "ORDER_APPROVED", statusFlowId: "TO_Fulfill_Only" };
    const item = { statusId: "ITEM_PENDING_FULFILL" };
    expect(OrderActionValidator.validateItemAction(order, item, "RECEIVE").allowed).toBe(false);
    expect(OrderActionValidator.validateItemAction(order, item, "FULFILL").allowed).toBe(true);
  });
});

describe("replenishmentMetrics & productIdentifier helpers", () => {
  it("calculates sales velocity across POS, store-ship-to-home, and online orders", () => {
    const now = Date.UTC(2026, 5, 15);
    const breakdown = calculateSalesVelocityBreakdown(
      [
        { orderId: "O1", quantityOnHandDiff: -3, createdStamp: now - 86400000, lastAvailableToPromise: 10, availableToPromiseDiff: -3 },
        { orderId: "O2", quantityOnHandDiff: -2, createdStamp: now - 2 * 86400000, lastAvailableToPromise: 7, availableToPromiseDiff: -2 },
      ],
      {
        O1: { orderId: "O1", orderTypeId: "SALES_ORDER", shipmentMethodTypeId: "POS_COMPLETED" },
        O2: { orderId: "O2", orderTypeId: "SALES_ORDER", salesChannelEnumId: "WEB_SALES_CHANNEL" },
      },
      now,
      10
    );
    expect(breakdown.inStoreUnits).toBe(3);
    expect(breakdown.onlineUnits).toBe(2);
    expect(breakdown.totalUnits).toBe(5);
    expect(breakdown.unitsPerDay).toBe(0.5);

    const points = buildTrendPoints([
      { effectiveDate: now - 1000, lastAvailableToPromise: 10, availableToPromiseDiff: -3 },
    ]);
    expect(points).toHaveLength(1);
    expect(points[0].atp).toBe(7);
  });

  it("resolves SKU fallback identifiers cleanly", () => {
    const product = { productId: "P-1", internalName: "GOLD-RING-6", productName: "Parker Ring" };
    expect(getPrimaryProductIdentifier({}, product)).toBe("GOLD-RING-6");
    expect(getSecondaryProductIdentifier({}, product)).toBe("P-1");
    expect(getSecondaryProductIdentifier({ secondaryId: "" }, product)).toBe("");
  });
});

describe("replenishment configuration", () => {
  const current = { reorderPoint: 0, minimumStock: 7, maximumStock: 10, reorderQuantity: 3 };

  it("writes only the dedicated reorder point and preserves zero", () => {
    expect(replenishmentChanges(current, { ...current, reorderPoint: "2.5" })).toEqual({ reorderPoint: 2.5 });
    expect(replenishmentChanges({ ...current, reorderPoint: null }, current)).toEqual({ reorderPoint: 0 });
    expect(replenishmentChanges(current, current)).toBeNull();
  });

  it("rejects an invalid draft as a whole", () => {
    expect(replenishmentChanges(current, { ...current, reorderPoint: 2.5, maximumStock: 3.5 })).toBeNull();
  });
});

describe("incoming inventory", () => {
  const line = { orderId: "P1", orderItemSeqId: "01", productId: "sku", orderTypeId: "PURCHASE_ORDER",
    orderStatusId: "ORDER_CREATED", itemStatusId: "ITEM_CREATED", facilityId: "store", quantity: 24 };

  it("subtracts each receipt once and keeps open lines on the same PO separate", () => {
    const receipt = { receiptId: "R1", orderId: "P1", orderItemSeqId: "01", quantityAccepted: 21 };
    const orders = [line, { ...line, orderItemSeqId: "02", quantity: 12, cancelQuantity: 2, itemStatusId: "ITEM_HOLD" }];
    const receipts = [receipt, receipt, { ...receipt, receiptId: "R2", quantityAccepted: 3 },
      { ...receipt, receiptId: "R3", orderItemSeqId: "02", quantityAccepted: 2, quantityRejected: 1 }];

    expect(incomingOrderRows(orders, receipts)).toMatchObject([
      { kind: "purchase", id: "P1", lineId: "02", statusId: "ITEM_HOLD", units: 7 },
    ]);
  });

  it("only includes open lines destined for the selected facility", () => {
    const transfer = { ...line, orderTypeId: "TRANSFER_ORDER", orderFacilityId: "destination" };
    expect(isOpenInbound(line, "store")).toBe(true);
    expect(isOpenInbound({ ...line, orderStatusId: "ORDER_CANCELLED" }, "store")).toBe(false);
    expect(isOpenInbound({ ...line, itemStatusId: "ITEM_COMPLETED" }, "store")).toBe(false);
    expect(isOpenInbound(transfer, "store")).toBe(false);
    expect(isOpenInbound(transfer, "destination")).toBe(true);
  });
});
