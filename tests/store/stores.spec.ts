import { createPinia, setActivePinia } from "pinia";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mockApi = vi.fn();
const mockQuery = vi.fn();
const mockStopSync = vi.fn();
const mockStartSync = vi.fn();

vi.mock("@common", () => ({
  api: (...args: any[]) => mockApi(...args),
  initApi: vi.fn(),
  commonUtil: {
    showToast: vi.fn(),
    showLoader: vi.fn(),
    dismissLoader: vi.fn(),
    hasError: (r: any) => !r || r.status >= 400,
    formatUtcDate: (v: any) => String(v || ""),
    formatDateTime: (v: any) => String(v || ""),
  },
  translate: (k: string) => k,
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
  useAuth: () => ({
    isAuthenticated: { value: true },
    token: { value: "tok" },
    oms: "inventory-test",
    currentFacility: { value: { facilityId: "FAC1" } },
  }),
  useSolrSearch: () => ({
    runSolrQuery: (...args: any[]) => mockQuery(...args),
  }),
}));

vi.mock("@/db/appDbSync", () => ({
  startAppDbSync: () => mockStartSync(),
  stopAppDbSync: (...args: any[]) => mockStopSync(...args),
  activateSyncDomains: vi.fn(),
  deactivateSyncDomains: vi.fn(),
  refreshAfterMutation: vi.fn(),
  resyncDomain: vi.fn(),
  syncNow: vi.fn(),
}));

import { useCountProducts } from "@/composables/useCountProducts";
import { useOrderStore } from "@/store/order";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";
import { useUserStore } from "@/store/user";

describe("Inventory Pinia stores", () => {
  beforeEach(() => {
    setActivePinia(createPinia());
    mockQuery.mockReset();
    mockApi.mockReset();
    mockStopSync.mockReset();
    mockStartSync.mockReset();
  });

  it("tracks permissionsStatus in userStore across admin & inventory app permissions", async () => {
    const store = useUserStore();
    expect(store.permissionsStatus).toBe("pending");
    await store.setPermissions(["COMMON_ADMIN"]);
    expect(store.permissionsStatus).toBe("success");
    expect(store.permissions).toContain("COMMON_ADMIN");

    await store.setPermissions(["SOME_OTHER_PERM"]);
    expect(store.permissionsStatus).toBe("error");
  });

  it("resets permissionsStatus on postLogin and restarts appDb sync", async () => {
    const store = useUserStore();
    await store.postLogin({
      user: { userLoginId: "inventory.tester", permissions: ["INVCOUNT_APP_VIEW"] },
      token: "tok-123",
      oms: "inventory-test",
    });
    expect(mockStopSync).toHaveBeenCalled();
    expect(store.permissionsStatus).toBe("success");
  });

  it("queries transfer orders and stores totals in orderStore", async () => {
    mockApi.mockResolvedValue({
      status: 200,
      data: { orders: [{ orderId: "ORD1", orderName: "TO-1" }], ordersCount: 1 },
    });
    const orderStore = useOrderStore();
    await orderStore.fetchTransferOrders({ orderTypeId: "TRANSFER_ORDER" });
    expect(orderStore.orders).toHaveLength(1);
    expect(orderStore.ordersCount).toBe(1);
  });

  it("continues a full transfer order page when OMS returns a page-local count", async () => {
    const store = useOrderStore();
    mockApi.mockResolvedValueOnce({ data: { orders: [{ orderId: "A" }, { orderId: "B" }], ordersCount: 2 } });
    await store.findTransferOrders({ pageIndex: 0, pageSize: 2 });
    expect(store.isScrollable).toBe(true);

    mockApi.mockResolvedValueOnce({ data: { orders: [{ orderId: "C" }], ordersCount: 1 } });
    await store.findTransferOrders({ pageIndex: 1, pageSize: 2 });
    expect(store.orders.map(order => order.orderId)).toEqual(["A", "B", "C"]);
    expect(store.isScrollable).toBe(false);
  });

  it("keeps commerce-store selection in one place and ignores a late facility response", async () => {
    const stores = useProductStore();
    const user = useUserStore();
    let finishFirst!: (rows: any[]) => void;
    vi.spyOn(stores, "fetchProductStoreSettings").mockResolvedValue(undefined);
    vi.spyOn(stores, "fetchFacilitiesByProductStore")
      .mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }))
      .mockResolvedValueOnce([{ facilityId: "B1" }]);

    const first = stores.setCurrentProductStore({ productStoreId: "A" });
    await stores.setCurrentProductStore({ productStoreId: "B" });
    finishFirst([{ facilityId: "A1" }]);
    await first;

    expect(stores.currentProductStore).toEqual({ productStoreId: "B", facilities: [{ facilityId: "B1" }] });
    expect(user.$state).not.toHaveProperty("currentEComStore");
  });

  it("shares hydrated product records across count and transfer views", async () => {
    const catalog = useProductCatalogStore();
    catalog.rememberProducts([{ productId: "A", sku: "sku-A" }]);
    mockQuery.mockResolvedValueOnce({ data: { response: { docs: [{ productId: "B", sku: "sku-B" }] } } });
    const products = await useCountProducts().getByIds(["A", "B", "B"]);
    await catalog.fetchProducts(["B"]);
    expect(products.get("B")).toBe(catalog.getProduct("B"));
    expect(mockQuery).toHaveBeenCalledTimes(1);
    expect(mockQuery.mock.calls[0][0].json.params.rows).toBe(1);
  });

  it("discards a catalog response that arrives after logout", async () => {
    const catalog = useProductCatalogStore();
    let respond!: (response: any) => void;
    mockQuery.mockImplementationOnce(() => new Promise(resolve => { respond = resolve; }));
    const fetching = catalog.fetchProducts(["A"]);
    await useUserStore().postLogout();
    respond({ data: { response: { docs: [{ productId: "A" }] } } });
    await fetching;
    expect(catalog.products).toEqual({});
  });

  it("returns an empty object fallback from getProduct when product is not yet cached", () => {
    const productStore = useProductCatalogStore();
    const uncached = productStore.getProduct("UNFETCHED_SKU");
    expect(uncached).toEqual({});
    expect(uncached.mainImageUrl).toBeUndefined();
  });
});
