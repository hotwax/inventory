import { describe, expect, it, vi } from "vitest";
import { useInventory } from "@/composables/useInventory";
import { useInventoryCountRun } from "@/composables/useInventoryCountRun";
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

it("uses each organization's accounting currency for WAC and keeps amounts when the lookup fails", async () => {
  const costs = [
    { organizationPartyId: "US", averageCost: 7.94 },
    { organizationPartyId: "US", averageCost: 8 },
    { organizationPartyId: "US", averageCost: 5, currencyUomId: "CAD" },
    { organizationPartyId: "JP", averageCost: 950 },
    { organizationPartyId: "UNKNOWN", averageCost: 2 },
  ];
  mockApi.mockReset().mockResolvedValueOnce({ data: { list: costs } })
    .mockResolvedValueOnce({ data: { accountingPreference: { baseCurrencyUomId: "USD" } } })
    .mockResolvedValueOnce({ data: { accountingPreference: { baseCurrencyUomId: "JPY" } } })
    .mockRejectedValueOnce(new Error("unavailable"));
  const rows = await useInventory().fetchAverageCostHistory("P", "F");
  expect(rows?.map(row => row.currencyUomId)).toEqual(["USD", "USD", "CAD", "JPY", undefined]);
  expect(rows?.map(row => row.averageCost)).toEqual(costs.map(row => row.averageCost));
  expect(mockApi.mock.calls.slice(1).map(([request]) => request.url)).toEqual(["admin/organizations/US", "admin/organizations/JP", "admin/organizations/UNKNOWN"]);
});
