import { describe, expect, it } from "vitest";
import { outstandingPurchaseUnits, permitsTransition, purchaseActions } from "@/utils/purchaseOrders";

describe("purchase order management", () => {
  it("applies the same header transitions to held, created and approved purchase orders", () => {
    const [approve, cancel] = purchaseActions;
    for(const status of ["ORDER_CREATED", "ORDER_HOLD"]) {
      expect(permitsTransition(approve, status)).toBe(true);
      expect(permitsTransition(cancel, status)).toBe(true);
    }
    expect(permitsTransition(approve, "ORDER_APPROVED")).toBe(false);
    expect(permitsTransition(cancel, "ORDER_APPROVED")).toBe(true);
    for(const status of ["ORDER_COMPLETED", "ORDER_CANCELLED", "ORDER_REJECTED"]) {
      expect(purchaseActions.some(action => permitsTransition(action, status))).toBe(false);
    }
  });
  it("subtracts accepted, rejected and cancelled units and closes terminal lines", () => {
    const line = { statusId: "ITEM_APPROVED", quantity: 10, cancelQuantity: 2 };
    const receipts = { accepted: 3, rejected: 1 };
    expect(outstandingPurchaseUnits("ORDER_APPROVED", line, receipts)).toBe(4);
    expect(outstandingPurchaseUnits("ORDER_COMPLETED", line, receipts)).toBe(0);
    expect(outstandingPurchaseUnits("ORDER_HOLD", { ...line, statusId: "ITEM_CANCELLED" }, undefined)).toBe(0);
    expect(outstandingPurchaseUnits("ORDER_APPROVED", line, { accepted: 12, rejected: 0 })).toBe(0);
  });
});
