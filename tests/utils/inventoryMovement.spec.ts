import { cashOutline } from "ionicons/icons";
import { describe, expect, it } from "vitest";
import { classifyMovement, previousRecordedCosts } from "@/utils/inventoryMovement";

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
