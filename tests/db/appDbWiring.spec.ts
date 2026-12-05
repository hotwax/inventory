import { readFileSync } from "fs";
import path from "path";
import { checkDomainWiring, checkSyncLifecycle } from "@common/db/testing/appDbWiring";
import { describe, expect, it } from "vitest";
import { inventoryDb } from "@/db/inventoryDb";
import { DOMAIN, appSyncDomains } from "@/workers/appSyncDomains";

const readAppSource = (relativePath: string) =>
  readFileSync(path.resolve(__dirname, "../../", relativePath), "utf8");

describe("Inventory app DB wiring", () => {
  it("keeps every table paired with a sync domain and every domain table valid", () => {
    const errors = checkDomainWiring({
      tables: Object.keys(inventoryDb.tables),
      domains: appSyncDomains,
      filledBy: {
        cycleCountItems: DOMAIN.cycleCountSessions,
        transferOrderShipments: DOMAIN.transferOrderDetail,
      },
      unfilled: {},
    });
    expect(errors).toEqual([]);
  });

  it("wires sync lifecycle hooks cleanly in App.vue and user store", () => {
    const errors = checkSyncLifecycle({
      appVue: readAppSource("src/App.vue"),
      userStore: readAppSource("src/store/user.ts"),
    });
    expect(errors).toEqual([]);
  });
});
