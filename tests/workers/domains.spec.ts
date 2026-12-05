import { describe, expect, it } from "vitest";
import { inventoryDb } from "@/db/inventoryDb";
import { DOMAIN, appSyncDomains } from "@/workers/appSyncDomains";

describe("Inventory worker sync domain registry", () => {
  it("exports distinct domain name constants matching every registered domain", () => {
    const registeredNames = new Set(appSyncDomains.map((d) => d.name));
    for(const domainName of Object.values(DOMAIN)) {
      expect(registeredNames.has(domainName)).toBe(true);
    }
    expect(appSyncDomains.length).toBe(registeredNames.size);
  });

  it("registers Class A live domains, Class B reference domains, and Class C action/log domains", () => {
    const byName = new Map(appSyncDomains.map((d) => [d.name, d]));
    expect(byName.get(DOMAIN.cycleCounts)?.syncClass).toBe("A");
    expect(byName.get(DOMAIN.cycleCountReview)?.syncClass).toBe("A");
    expect(byName.get(DOMAIN.transferOrders)?.syncClass).toBe("A");
    expect(byName.get(DOMAIN.transferOrderDetail)?.syncClass).toBe("A");
    expect(byName.get(DOMAIN.inventoryTransfers)?.syncClass).toBe("A");
    expect(byName.get(DOMAIN.inventoryReports)?.syncClass).toBe("A");
    expect(byName.get(DOMAIN.productFacilities)?.syncClass).toBe("A");
    expect(byName.get(DOMAIN.inventoryMovements)?.syncClass).toBe("A");
    expect(byName.get(DOMAIN.systemMessages)?.syncClass).toBe("C");
    expect(byName.get(DOMAIN.systemMessageErrors)?.syncClass).toBe("C");
    expect(byName.get(DOMAIN.dataManagerLogs)?.syncClass).toBe("C");
    expect(byName.get(DOMAIN.serviceJobs)?.syncClass).toBe("C");
    expect(byName.get(DOMAIN.facilities)?.syncClass).toBe("B");
  });

  it("ensures every domain declares a valid primary table present in inventoryDb", () => {
    const validTables = new Set(Object.keys(inventoryDb.tables));
    for(const domain of appSyncDomains) {
      if(domain.table) {
        expect(validTables.has(domain.table), `Unknown table "${domain.table}" in domain "${domain.name}"`).toBe(true);
      }
    }
  });
});
