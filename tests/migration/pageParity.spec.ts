import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "vue/compiler-sfc";
import {
  INVENTORY_REPORT_CATALOG,
  axisCeiling,
  buildInventoryDiagnosticsSummary,
  weekOverWeek,
} from "@/utils/inventoryReports";

const inventoryRoot = resolve(__dirname, "../..");
const accxuiRoot = resolve(inventoryRoot, "../..");

function readAppFile(app: string, relPath: string): string {
  const fullPath = resolve(accxuiRoot, "apps", app, relPath);
  expect(existsSync(fullPath), `Missing file apps/${app}/${relPath}`).toBe(true);

  return readFileSync(fullPath, "utf-8");
}

function extractTemplate(sfc: string): string {
  const start = sfc.indexOf("<template>");
  const end = sfc.lastIndexOf("</template>");

  return start >= 0 && end > start ? sfc.slice(start + 10, end) : "";
}

// These pages gained a way to open the unified app menu in their first toolbar.
const unifiedMenuViews = new Set([
  "src/views/transfers/TransferDashboard.vue",
  "src/views/transfers/TransferDiscrepancies.vue",
  "src/views/cycle-count/CreateCycleCount.vue",
]);

function expectedTemplate(source: string, sourceApp: string, targetPath: string): string {
  let template = extractTemplate(source);
  if(unifiedMenuViews.has(targetPath)) {
    template = template.replace("<ion-toolbar>", "<ion-toolbar>\n        <ion-menu-button slot=\"start\" />");
  }
  // IndexedDB supplies the whole review snapshot. Count details show sync failures and an
  // indeterminate first-load indicator in place of the server page counter.
  if(sourceApp === "inventory-count" && targetPath.endsWith("Detail.vue")) {
    template = template.replace(/<ion-content[^>]*>/, "$&<p role=\"status\"></p>")
      .replace(/<ProgressBar[^>]*\/>/, "<ion-progress-bar type=\"indeterminate\" />");
  }
  if(sourceApp === "transfers") {
    template = template
      .replaceAll("/tabs/transfers", "/transfers/orders")
      .replaceAll("/order-detail/", "/transfers/orders/")
      .replaceAll("/create-order", "/transfers/create-order")
      .replaceAll("/bulk-upload'", "/transfers/bulk-upload'");
  }

  return template;
}

function templateOutline(template: string) {
  const ast = parse(`<template>${template}</template>`).descriptor.template!.ast!;
  function elements(node: any): any[] {
    return (node.children || []).filter((child: any) => child.type === 1).map((child: any) => {
      const pickerId = (n: any) => n.props?.find((prop: any) => prop.name === "data-testid" &&
        /^discrepancies-(origin|destination)-select$/.test(prop.value?.content))?.value.content;
      const facility = pickerId(child) || (child.tag === "ion-item" && child.children.map(pickerId).find(Boolean));

      return facility || [child.tag, elements(child)];
    });
  }

  return elements(ast);
}

const PORTED_VIEW_SPECS = [
  // Transfers (apps/transfers -> apps/inventory)
  {
    sourceApp: "transfers",
    sourcePath: "src/views/Dashboard.vue",
    targetPath: "src/views/transfers/TransferDashboard.vue",
    requiredTokens: ["class=\"stages\"", "class=\"details\"", "dashboard-stage-", "useTransferDashboard"],
  },
  {
    sourceApp: "transfers",
    sourcePath: "src/views/OrderDetail.vue",
    targetPath: "src/views/transfers/TransferOrderDetail.vue",
    requiredTokens: ["<StreamingLoader", "<ProgressBar", "<DynamicScroller", "class=\"timeline\"", "class=\"summary\""],
  },
  {
    sourceApp: "transfers",
    sourcePath: "src/views/CreateOrder.vue",
    targetPath: "src/views/transfers/CreateTransferOrder.vue",
    requiredTokens: ["class=\"find\"", "AddProductModal", "SelectFacilityModal", "OrderItemActionsPopover"],
  },
  {
    sourceApp: "transfers",
    sourcePath: "src/views/Discrepancies.vue",
    targetPath: "src/views/transfers/TransferDiscrepancies.vue",
    requiredTokens: ["<DiscrepancyFilters", "class=\"find\"", "data-testid=\"discrepancies-type-select\"", "class=\"list-item\""],
  },
  {
    sourceApp: "transfers",
    sourcePath: "src/views/BulkUpload.vue",
    targetPath: "src/views/transfers/TransferBulkUpload.vue",
    requiredTokens: ["class=\"field-mappings\"", "data-testid=\"bulk-upload-submit-btn\"", "data-testid=\"bulk-upload-systemmessages\""],
  },

  // Cycle Count Admin (apps/inventory-count -> apps/inventory)
  {
    sourceApp: "inventory-count",
    sourcePath: "src/views/AssignedDetail.vue",
    targetPath: "src/views/cycle-count/AssignedDetail.vue",
    requiredTokens: ["<SmartFilterSortBar", "<DynamicScroller", "<ion-progress-bar", "class=\"list-item count-item-rollup\""],
  },
  {
    sourceApp: "inventory-count",
    sourcePath: "src/views/PendingReviewDetail.vue",
    targetPath: "src/views/cycle-count/PendingReviewDetail.vue",
    requiredTokens: ["<SmartFilterSortBar", "<DynamicScroller", "<ion-progress-bar", "class=\"list-item count-item-rollup\"", "submitProductReview"],
  },
  {
    sourceApp: "inventory-count",
    sourcePath: "src/views/ClosedDetail.vue",
    targetPath: "src/views/cycle-count/ClosedDetail.vue",
    requiredTokens: ["<SmartFilterSortBar", "<DynamicScroller", "class=\"list-item count-item-rollup\""],
  },
  {
    sourceApp: "inventory-count",
    sourcePath: "src/views/CreateCycleCount.vue",
    targetPath: "src/views/cycle-count/CreateCycleCount.vue",
    requiredTokens: ["<FacetFilterModal", "data-testid=\"create-count-submit-btn\"", "useProductFacets"],
  },
  {
    sourceApp: "inventory-count",
    sourcePath: "src/views/BulkUpload.vue",
    targetPath: "src/views/cycle-count/CycleCountBulkUpload.vue",
    requiredTokens: ["class=\"field-mappings\"", "data-testid=\"bulk-upload-submit-btn\"", "data-testid=\"bulk-upload-recent-list\""],
  },
  {
    sourceApp: "inventory-count",
    sourcePath: "src/views/ExportHistory.vue",
    targetPath: "src/views/cycle-count/ExportHistory.vue",
    requiredTokens: ["data-testid=\"export-history-list\"", "class=\"list-item\"", "getExportedCycleCountsSystemMessages"],
  },
  {
    sourceApp: "inventory-count",
    sourcePath: "src/views/StorePermissions.vue",
    targetPath: "src/views/cycle-count/StorePermissions.vue",
    requiredTokens: ["useSecurity", "getSecurityGroupAndPermissions"],
  },

  // Order Routing Inventory (apps/order-routing -> apps/inventory)
  {
    sourceApp: "order-routing",
    sourcePath: "src/views/Inventory.vue",
    targetPath: "src/views/inventory/Inventory.vue",
    requiredTokens: ["FacilitySelectModal", "ProductSearchModal", "LinkThresholdFacilitiesToGroupModal", "useProductFacility", "useChannelInventory"],
  },
  {
    sourceApp: "order-routing",
    sourcePath: "src/views/InventoryDetail.vue",
    targetPath: "src/views/inventory/InventoryDetail.vue",
    requiredTokens: ["FacilitySwitcherModal", "ChannelSwitcherModal", "<ReplenishmentCard", "ProductInventoryEdit", "useReplenishmentMetrics"],
  },
];

describe("Page-by-page drop-in migration parity checklist", () => {
  it.each(PORTED_VIEW_SPECS)("renders the migrated controls in $targetPath", ({ targetPath, requiredTokens }) => {
    const target = readAppFile("inventory", targetPath);
    for(const token of requiredTokens) {expect(target).toContain(token);}
    expect(target).not.toMatch(/\bawait\s+api\s*\(/);
  });

  if(process.env.INVENTORY_COMPARE_SOURCE_APPS) {
    it.each(PORTED_VIEW_SPECS)("matches the source control hierarchy for $targetPath", ({ sourceApp, sourcePath, targetPath }) => {
      const source = readAppFile(sourceApp, sourcePath);
      const target = readAppFile("inventory", targetPath);
      expect(templateOutline(extractTemplate(target))).toEqual(templateOutline(expectedTemplate(source, sourceApp, targetPath)));
    });
  }

  it.each([
    "src/views/transfers/TransferOrders.vue",
    "src/views/transfers/InventoryTransfers.vue",
    "src/views/cycle-count/Assigned.vue",
    "src/views/cycle-count/PendingReview.vue",
    "src/views/cycle-count/Closed.vue",
  ])("uses the Inventory find pattern on %s", path => {
    const template = extractTemplate(readAppFile("inventory", path));
    const card = template.match(/<FindFilterCard\b[^>]+>/)?.[0];
    expect(card).toBeDefined();
    expect(card).toContain("@search=");
    expect(card).toContain("@clear=");
    expect(template.indexOf("</FindFilterCard>")).toBeLessThan(template.indexOf("<ion-list"));
    expect(template).toContain("<ion-list-header");
    expect(template).toContain("<ion-infinite-scroll");
  });

  it("matches Company Settings layout cleanly in apps/inventory/src/views/Settings.vue", () => {
    const inventorySettings = readAppFile("inventory", "src/views/Settings.vue");

    for(const marker of ["class=\"user-profile\"", "class=\"section-header\"", "<DxpAppVersionInfo", "Data Fetch Status", "Local cache"]) {
      expect(inventorySettings).toContain(marker);
    }
    expect(inventorySettings).toContain("<DxpProductIdentifier");
  });

  it("renders InventoryReports in Order Routing Dashboard style backed by all 6 Tathya DataDocuments", () => {
    const reportsView = readAppFile("inventory", "src/views/InventoryReports.vue");
    expect(reportsView).toContain("class=\"diagnostics\"");
    expect(reportsView).toContain("class=\"kpis\"");
    expect(reportsView).toContain("class=\"routing-row\"");
    expect(reportsView).toContain("<StatCard");
    expect(reportsView).toContain("<WeeklyLineChart");
    expect(reportsView).toContain("<WeeklyBarChart");
    expect(reportsView).toContain("<StackedBarList");

    const docIds = INVENTORY_REPORT_CATALOG.map((c) => c.dataDocumentId);
    expect(docIds).toEqual([
      "InvReportCycleCountVariance",
      "InvReportRecordedVariances",
      "InvReportOpenTransferShipments",
      "InvReportReceivingDiscrepancy",
      "InvReportInventoryLevels",
      "InvReportInventoryMovements",
    ]);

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

  it("preserves parameterized i18n keys used by Transfers and DxpAppVersionInfo", () => {
    const enLocale = JSON.parse(readAppFile("inventory", "src/locales/en.json"));
    expect(enLocale.days).toContain("{days}");
    expect(enLocale["Updated at"]).toContain("{time}");
    expect(enLocale["View more results"]).toContain("{count}");
    expect(enLocale["Built:"]).toContain("{builtTime}");
  });
});
