import { cashOutline } from "ionicons/icons";
import { describe, expect, it } from "vitest";
import { classifyMovement, formatUnitAmount, previousRecordedCosts, weightedCostHistory } from "@/utils/inventoryMovement";

describe("inventory history cost entries", () => {
  it("distinguishes cost-only entries including zero from quantity changes and linked receipts", () => {
    const row = { unitCost: 0, quantityOnHandDiff: 0, availableToPromiseDiff: 0 };
    expect(classifyMovement(row)).toMatchObject({ typeKey: "UNIT_COST", icon: cashOutline });
    expect(classifyMovement({ ...row, quantityOnHandDiff: 1 }).typeKey).toBe("ADJUSTMENT");
    expect(classifyMovement({ ...row, physicalInventoryId: "p" }).typeKey).toBe("MANUAL_VARIANCE");
  });
  it("compares recorded costs in effective order on the same item, skipping quantity-only entries", () => {
    const rows = [[5, 81], [4, null], [3, 0], [2, 72]].map(([date, unitCost]) => ({ inventoryItemId: "A", effectiveDate: date!, unitCost }));
    const other = { ...rows[0], inventoryItemId: "B" };
    const previous = previousRecordedCosts([...rows, other]);
    expect(previous.get(rows[0])).toBe(0);
    expect(previous.get(rows[2])).toBe(72);
    expect(previous.has(rows[3])).toBe(false);
    expect(previous.has(other)).toBe(false);
    expect(previousRecordedCosts([...rows, { ...rows[2], unitCost: 30 }]).has(rows[0])).toBe(false);
  });
});

describe("weighted average cost history", () => {
  it("pairs consecutive costs within the same product, facility and organization", () => {
    const first = { productId: "P", facilityId: "F", organizationPartyId: "A", fromDate: 1, averageCost: 0 };
    const last = { ...first, fromDate: 4, averageCost: 7.94, receiptId: "R", orderId: "PO" };
    const rows = weightedCostHistory([last, { ...first, organizationPartyId: "B", fromDate: 3, averageCost: 99 }, first], { PO: { orderId: "PO", orderName: "51350" } });
    expect(rows[0].cost.before).toBeUndefined();
    expect(rows[1].cost.before).toBeUndefined();
    expect(rows[2]).toMatchObject({ icon: cashOutline, referenceLabel: "51350", cost: { before: 0, after: 7.94 }, raw: { receiptId: "R" } });
  });

  it("formats order and unit costs in their actual currency without losing fractional cents", () => {
    expect(formatUnitAmount(7.0115, "USD", "en-US")).toBe("$7.0115");
    expect(formatUnitAmount(25, "USD", "en-US")).toBe("$25.00");
    expect(formatUnitAmount(1234, "JPY", "en-US")).toBe("¥1,234");
    expect(formatUnitAmount(1234.5, undefined, "en-US")).toBe("1,234.50");
  });
});
