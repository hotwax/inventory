import "fake-indexeddb/auto";
import { expect, it } from "vitest";
import { inventoryDb } from "@/db/inventoryDb";

it("isolates cached reviews by OMS, count and facility", async () => {
  const key = ["count-1", "sku-1", "facility-1"];
  const table = inventoryDb.get("first").table(inventoryDb.tables.cycleCountReviews);
  await table.put({ workEffortId: key[0], productId: key[1], facilityId: key[2], quantity: 4 });
  expect((await table.get(key)).quantity).toBe(4);
  expect(await table.get(["count-2", ...key.slice(1)])).toBeUndefined();
  expect(await table.get(["count-1", "sku-1", "facility-2"])).toBeUndefined();
  expect(await inventoryDb.get("second").table(inventoryDb.tables.cycleCountReviews).get(key)).toBeUndefined();
});
