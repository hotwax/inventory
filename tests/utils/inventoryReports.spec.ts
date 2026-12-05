import { describe, expect, it } from "vitest";
import {
  INVENTORY_REPORT_CATALOG,
  buildDataDocumentPayload,
  computeReportSummary,
  formatReportCsv,
} from "@/utils/inventoryReports";

describe("inventoryReports pure helpers", () => {
  it("defines all 6 Tathya-derived customer inventory reports mapped to Moqui DataDocuments", () => {
    const ids = INVENTORY_REPORT_CATALOG.map((r) => r.dataDocumentId);
    expect(ids).toEqual([
      "InvReportCycleCountVariance",
      "InvReportRecordedVariances",
      "InvReportOpenTransferShipments",
      "InvReportReceivingDiscrepancy",
      "InvReportInventoryLevels",
      "InvReportInventoryMovements",
    ]);
  });

  it("builds oms/dataDocumentView query payload with facility, search, and pagination filters", () => {
    const payload = buildDataDocumentPayload({
      dataDocumentId: "InvReportInventoryLevels",
      facilityId: "43",
      searchQuery: "051-0221",
      pageIndex: 1,
      pageSize: 50,
    });
    expect(payload.dataDocumentId).toBe("InvReportInventoryLevels");
    expect(payload.pageIndex).toBe(1);
    expect(payload.pageSize).toBe(50);
    expect(payload.customParametersMap).toEqual({
      facilityId: "43",
      sku: "051-0221",
    });
  });

  it("computes KPI summaries for negative stock, open shipment units, and variance rows", () => {
    const levelSummary = computeReportSummary("InvReportInventoryLevels", [
      { quantityOnHand: 10, availableToPromise: 8, facilityId: "43" },
      { quantityOnHand: -2, availableToPromise: -2, facilityId: "44" },
    ]);
    expect(levelSummary.totalRows).toBe(2);
    expect(levelSummary.negativeStockRows).toBe(1);
    expect(levelSummary.totalUnits).toBe(8);

    const discrepancySummary = computeReportSummary("InvReportReceivingDiscrepancy", [
      { orderedQuantity: 10, quantityAccepted: 7, quantityRejected: 1 },
      { orderedQuantity: 5, quantityAccepted: 5, quantityRejected: 0 },
    ]);
    expect(discrepancySummary.discrepancyRows).toBe(1);
    expect(discrepancySummary.totalShortageUnits).toBe(3);
  });

  it("escapes commas and quotes accurately when exporting report rows to CSV", () => {
    const csv = formatReportCsv("InvReportRecordedVariances", [
      {
        facilityId: "43",
        sku: "SKU-\"001\", GOLD",
        quantityOnHandVar: -3,
        comments: "Damaged, broken clasp",
      },
    ]);
    expect(csv).toContain("\"SKU-\"\"001\"\", GOLD\"");
    expect(csv).toContain("\"Damaged, broken clasp\"");
    expect(csv.split("\n").length).toBeGreaterThanOrEqual(2);
  });
});
