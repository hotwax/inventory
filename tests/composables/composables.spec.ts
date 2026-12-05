import { beforeEach, describe, expect, it, vi } from "vitest";
import { useInventoryReports } from "@/composables/useInventoryReports";
import { useTransferDashboard } from "@/composables/useTransferDashboard";

const mockApi = vi.fn();

vi.mock("@common", () => ({
  api: (...args: any[]) => mockApi(...args),
  commonUtil: {
    hasError: (r: any) => !r || r.status >= 400,
    showToast: vi.fn(),
  },
  translate: (k: string) => k,
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

describe("useInventoryReports composable", () => {
  beforeEach(() => {
    mockApi.mockReset();
  });

  it("fetches DataDocument rows and builds CSV output cleanly", async () => {
    mockApi.mockResolvedValueOnce({
      status: 200,
      data: {
        entityValueCount: 1,
        entityValueList: [
          {
            inventoryItemId: "II-1",
            facilityId: "43",
            facilityName: "San Francisco",
            sku: "051-0221-G",
            quantityOnHand: -3,
            availableToPromise: -3,
          },
        ],
      },
    });

    const reports = useInventoryReports();
    await reports.loadReport("InvReportInventoryLevels", { facilityId: "43" });
    expect(reports.rows.value).toHaveLength(1);
    expect(reports.totalCount.value).toBe(1);
    expect(reports.summary.value.negativeStockRows).toBe(1);
    expect(reports.buildCsv()).toContain("051-0221-G");
  });
});

describe("useTransferDashboard composable", () => {
  beforeEach(() => {
    mockApi.mockReset();
  });

  it("queries TransferDashOpenOrders and TransferDashInTransit DataDocuments", async () => {
    mockApi.mockResolvedValue({
      status: 200,
      data: {
        entityValueList: [
          { itemStatusId: "ITEM_CREATED", orderCount: "3", originFacilityId: "43", oldestOrderDate: Date.now() - 86400000, oldestShippedDate: Date.now() - 10 * 86400000 },
        ],
      },
    });

    const dash = useTransferDashboard();
    await dash.refresh("");
    const approval = dash.stages.value.find((s) => s.id === "approval");
    expect(approval?.count).toBe(3);
  });
});
