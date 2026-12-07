import { describe, expect, it } from "vitest";
import router from "@/router";

describe("Inventory app router", () => {
  it("round-trips a store and style even when the color includes a slash", () => {
    const params = { styleId: "S1", facilityId: "F1", color: "Navy / Blue" };
    const link = router.resolve({ name: "TransferOpportunity", params });
    expect(router.resolve(link.href).params).toEqual(params);
    expect(router.resolve("/transfers/plan/draft").name).toBe("PlannedTransferOrder");
  });
  it("exposes all four pillars plus settings without store-floor cycle-count routes", () => {
    const paths = router.getRoutes().map((r) => r.path);

    // Core & Reports
    expect(paths).toContain("/reports");
    expect(paths).toContain("/settings");
    expect(paths).toContain("/login");

    // Cycle Count Admin
    expect(paths).toContain("/assigned");
    expect(paths).toContain("/assigned/:workEffortId");
    expect(paths).toContain("/pending-review");
    expect(paths).toContain("/pending-review/:workEffortId");
    expect(paths).toContain("/closed");
    expect(paths).toContain("/closed/:workEffortId");
    expect(paths).toContain("/variances");
    expect(paths).toContain("/create-cycle-count");
    expect(paths).toContain("/cycle-count-bulk-upload");
    expect(paths).toContain("/export-history");
    expect(paths).toContain("/store-permissions");

    // Transfers
    expect(paths).toContain("/transfers/dashboard");
    expect(paths).toContain("/transfers/orders");
    expect(paths).toContain("/transfers/orders/:orderId");
    expect(paths).toContain("/transfers/create-order");
    expect(paths).toContain("/transfers/bulk-upload");
    expect(paths).toContain("/transfers/inventory");
    expect(paths).toContain("/transfers/discrepancies");

    // Inventory Find & Detail
    expect(paths).toContain("/inventory");
    expect(paths).toContain("/inventory/:productId");

    // Named route used by InventoryDetail scope switcher
    const resolvedDetail = router.resolve({
      name: "Inventory detail",
      params: { productId: "10003" },
      query: { facilityId: "100" },
    });
    expect(resolvedDetail.path).toBe("/inventory/10003");
    expect(resolvedDetail.matched.length).toBeGreaterThan(0);

    // Excluded store-floor routes remain exclusively in apps/inventory-count
    expect(paths).not.toContain("/tabs/count");
    expect(paths).not.toContain("/tabs/variance");
    expect(paths).not.toContain("/session-count-detail");
  });
});
