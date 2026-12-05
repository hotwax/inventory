import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { INVENTORY_SEED_TABLES, inventoryDb } from "@/db/inventoryDb";
import { inventorySchema } from "@/db/inventorySchema";

describe("inventory database schema and declaration", () => {
  it("picks 20 seed tables and declares 20 app-own tables for 40 total stores", () => {
    expect(INVENTORY_SEED_TABLES.length).toBe(20);
    expect(inventoryDb.frameworkTables.size).toBe(20);
    expect(Object.keys(inventorySchema.entities).length).toBe(20);
    expect(inventoryDb.tableNames.length).toBe(40);
  });

  it("names the database per OMS instance and rejects blank OMS ids", () => {
    expect(inventoryDb.name("inventory-test")).toBe("inventory-test-InventoryDB");
    expect(() => inventoryDb.name("")).toThrow(/no OMS instance/i);
  });

  it("picks essential framework seed tables including facilities, productStores, statuses, and enums", () => {
    for(const table of [
      "products",
      "facilities",
      "facilityTypes",
      "facilityGroups",
      "groupFacilities",
      "productStores",
      "productStoreFacilities",
      "productStoreFacilityGroups",
      "productStoreShipmentMethods",
      "statuses",
      "statusFlowTransitions",
      "enums",
      "enumTypes",
      "carriers",
      "geos",
    ]) {
      expect(inventoryDb.tableNames).toContain(table);
      expect(inventoryDb.frameworkTables.has(table)).toBe(true);
    }
  });

  it("declares every primary key field and every index member in projected fields", () => {
    for(const [table, entity] of Object.entries(inventorySchema.entities)) {
      for(const field of entity.primaryKeyFields) {
        expect(entity.fields[field], `${table}: pk field ${field} not projected`).toBeTruthy();
      }
      for(const index of entity.indexes) {
        const members = index.startsWith("[") ? index.slice(1, -1).split("+") : [index];
        for(const member of members) {
          expect(entity.fields[member], `${table}: index member ${member} not projected`).toBeTruthy();
        }
      }
    }
  });

  it("supports IndexedDB reads and writes across compound keys", async () => {
    const db = inventoryDb.get("inventory-test");
    await db.open();
    await db.table(inventoryDb.tables.cycleCounts).put({
      workEffortId: "WE-100",
      workEffortName: "Q4 Spot Count",
      statusId: "CYCLE_CNT_CREATED",
      facilityId: "FAC-1",
      createdDate: 1700000000000,
      syncedAt: Date.now(),
    });
    const saved = await db.table(inventoryDb.tables.cycleCounts).get("WE-100");
    expect(saved?.workEffortName).toBe("Q4 Spot Count");
    await db.close();
  });
});
