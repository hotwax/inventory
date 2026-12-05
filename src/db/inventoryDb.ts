/**
 * Single IndexedDB database definition for the Inventory app (`{omsInstance}-InventoryDB`).
 * Uses deep @common/db imports only so the Web Worker can import it without pulling Vue.
 */
import { defineAppDb } from "@common/db/model/defineAppDb";
import { mergeSchemas } from "@common/db/model/defineSchema";
import { commonSchema } from "@common/db/schema/commonSchema";
import { inventorySchema } from "./inventorySchema";

export const INVENTORY_SEED_TABLES = [
  "productStores",
  "statuses",
  "enums",
  "enumTypes",
  "facilities",
  "facilityTypes",
  "facilityGroups",
  "groupFacilities",
  "geos",
  "carriers",
  "shipmentMethodTypes",
  "paymentMethodTypes",
  "roleTypes",
  "shopifyShops",
  "carrierShipmentMethods",
  "statusFlowTransitions",
  "productStoreFacilities",
  "productStoreFacilityGroups",
  "productStoreShipmentMethods",
  "products",
] as const;

export const inventoryDb = defineAppDb({
  suffix: "InventoryDB",
  version: 1,
  schema: mergeSchemas(
    commonSchema.pick(INVENTORY_SEED_TABLES),
    inventorySchema,
  ),
});
