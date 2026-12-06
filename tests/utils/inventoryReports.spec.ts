import { describe, expect, it } from "vitest";
import {
  axisCeiling,
  buildDashboardPayload,
  buildInventoryDiagnosticsSummary,
  weekOverWeek,
} from "@/utils/inventoryReports";

describe("inventoryReports pure helpers", () => {
  it("scopes dashboard requests to the selected facility or inbound destination", () => {
    expect(buildDashboardPayload("InvReportInventoryLevels", "").customParametersMap).toEqual({});
    expect(buildDashboardPayload("InvReportInventoryLevels", "43").customParametersMap).toEqual({ facilityId: "43" });
    expect(buildDashboardPayload("InvReportOpenTransferShipments", "83").customParametersMap).toEqual({ destinationFacilityId: "83" });
  });

  it("aggregates weekly inventory, transfer and count metrics", () => {
    const now = Date.UTC(2026, 5, 10, 12, 0, 0);
    const diag = buildInventoryDiagnosticsSummary(
      {
        InvReportInventoryLevels: [{ productId: "P1", sku: "SKU1", facilityId: "43", quantityOnHand: 10, availableToPromise: 8 }],
        InvReportCycleCountVariance: [{ facilityId: "43", systemQuantityOnHand: 10, countedQuantity: 8, lastUpdatedStamp: now }],
        InvReportOpenTransferShipments: [{ destinationFacilityId: "43", quantity: 5 }],
      },
      6,
      (id) => (id === "43" ? "San Francisco" : id),
      now,
    );
    expect(diag.weeks).toHaveLength(6);
    expect(diag.totals.totalQoh).toBe(10);
    expect(diag.totals.totalAtp).toBe(8);
    expect(diag.totals.openTransferUnits).toBe(5);
    expect(diag.totals.totalCountVar).toBe(2);
    expect(axisCeiling(14)).toBe(20);
    expect(weekOverWeek([10, 15])).toBeCloseTo(0.5);
  });
});
