import { beforeEach, describe, expect, it, vi } from "vitest";
import { useInventoryCountRun } from "@/composables/useInventoryCountRun";
import { useInventoryReports } from "@/composables/useInventoryReports";
import { useTransferDashboard } from "@/composables/useTransferDashboard";
import { useTransferItemBatch } from "@/composables/useTransferItemBatch";
import { refreshAfterMutation } from "@/db/appDbSync";

const mockApi = vi.fn();
vi.mock("@/db/appDbSync", () => ({ refreshAfterMutation: vi.fn().mockResolvedValue(undefined) }));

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

  it("shares dashboard rows with the unfiltered report and exports only the current selection", async () => {
    const response = (sku: string) => ({ status: 200, data: { entityValueList: [{ sku }] } });
    mockApi.mockResolvedValue(response("WAREHOUSE"));
    const reports = useInventoryReports();
    reports.loadDashboard("43");
    await vi.waitFor(() => expect(reports.rows.value).toHaveLength(1));
    reports.selectReport("InvReportRecordedVariances", "43", "");
    expect(mockApi).toHaveBeenCalledTimes(reports.catalog.length);
    expect(reports.buildCsv()).toContain("WAREHOUSE");
    let finish!: (value: ReturnType<typeof response>) => void;
    mockApi.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    reports.selectReport("InvReportRecordedVariances", "43", "OLD");
    mockApi.mockResolvedValueOnce(response("CURRENT"));
    reports.selectReport("InvReportInventoryLevels", "43", "CURRENT");
    await vi.waitFor(() => expect(reports.buildCsv()).toContain("CURRENT"));
    finish(response("OLD"));
    await Promise.resolve();
    expect(reports.rows.value).toEqual([{ sku: "CURRENT" }]);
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

describe("submitting count review batches", () => {
  it("refreshes accepted decisions even if a later batch fails", async () => {
    mockApi.mockReset().mockResolvedValueOnce({ status: 200 }).mockRejectedValueOnce(new Error("offline"));
    const review = { productId: "P", facilityId: "A", proposedVarianceQuantity: 0, quantityOnHand: 1, quantity: 1 };
    const products = Array.from({ length: 251 }, (_, index) => ({ ...review, productId: String(index) }));
    await expect(useInventoryCountRun().submitReviews("C", "A", products, "APPLIED")).rejects.toThrow("offline");
    expect(mockApi.mock.calls.map(([request]) => request.data.inventoryCountProductsList.length)).toEqual([250, 1]);
    expect(refreshAfterMutation).toHaveBeenCalledTimes(1);
    expect(refreshAfterMutation).toHaveBeenCalledWith("cycleCountReview", { workEffortId: "C" });
  });
});

it("prevents duplicate transfer submissions and preserves partial batch results", async () => {
  let finish!: (response: any) => void;
  const send = vi.fn().mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
    .mockResolvedValueOnce({ status: 409, data: {} });
  const batch = useTransferItemBatch();
  const items = Array.from({ length: 201 }, (_, index) => index);
  const submission = batch.submit(items, send);
  await batch.submit(items, send);
  expect(send).toHaveBeenCalledTimes(1);
  finish({ status: 200, data: {} });
  await submission;
  await batch.submit(items, send);
  expect(send.mock.calls.map(([rows]) => rows.length)).toEqual([200, 1]);
  expect(batch.state).toEqual({ succeeded: 200, failed: 1, running: false, finished: true });
});
