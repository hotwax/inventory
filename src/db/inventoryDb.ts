/**
 * Single IndexedDB database definition for the Inventory app (`{omsInstance}-InventoryDB`).
 * Uses deep @common/db imports only so the Web Worker can import it without pulling Vue.
 */
import { defineAppDb } from "@common/db/model/defineAppDb";
import { mergeSchemas } from "@common/db/model/defineSchema";
import { commonSchema } from "@common/db/schema/commonSchema";
import { inventorySchema } from "./inventorySchema";

export const inventoryDb = defineAppDb({
  suffix: "InventoryDB",
  version: 7,
  schema: mergeSchemas(
    commonSchema.pick(["facilities", "statuses", "enums", "productStores", "productStoreFacilities", "carriers", "shipmentMethodTypes", "productStoreShipmentMethods"])
      .extendEntities({ productStoreShipmentMethods: { fields: { roleTypeId: "text", fromDate: "date", thruDate: "date" } } }),
    inventorySchema,
  ),
});
