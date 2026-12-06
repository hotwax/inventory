import "fake-indexeddb/auto";
import { expect, it, vi } from "vitest";
import { effectScope } from "vue";
import { useVarianceReasons } from "@/composables/useVarianceReasons";
import { inventoryDb } from "@/db/inventoryDb";

vi.mock("@common", () => ({ translate: (text: string) => text }));
vi.mock("@/db/appDbSync", () => ({ bootstrapState: { errors: {} } }));

it("prefers configured variance enums, falls back to IID and reports an empty synced cache", async () => {
  inventoryDb.setOmsInstanceResolver(() => "reason-test");
  await inventoryDb.client().ready();
  const db = inventoryDb.get("reason-test");
  const enums = db.table("enums");
  await enums.bulkPut([
    { enumId: "A", enumTypeId: "INV_VARIANCE_REASON", description: "Shrinkage" },
    { enumId: "B", enumTypeId: "INV_VARIANCE_REASON", description: "Damaged" },
    { enumId: "OLD", enumTypeId: "IID_REASON", description: "Legacy reason" },
    { enumId: "OTHER", enumTypeId: "ORDER_TYPE", description: "Other" },
  ]);
  const scope = effectScope();
  try {
    const { reasons, reasonMessage } = scope.run(useVarianceReasons)!;
    await vi.waitFor(() => expect(reasons.value).toEqual([{ value: "B", label: "Damaged" }, { value: "A", label: "Shrinkage" }]));
    await enums.bulkDelete(["A", "B"]);
    await vi.waitFor(() => expect(reasons.value).toEqual([{ value: "OLD", label: "Legacy reason" }]));
    expect(reasonMessage.value).toBe("Using legacy inventory reasons.");
    await enums.delete("OLD");
    await inventoryDb.client().markSyncedThisLogin("enum");
    await vi.waitFor(() => expect(reasonMessage.value).toContain("No inventory variance reasons"));
    expect(reasons.value).toEqual([]);
  } finally {
    scope.stop();
    db.close();
  }
});
