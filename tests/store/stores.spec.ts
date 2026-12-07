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

import { useOrderQueue } from "@/composables/useOrderQueue";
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
    expect(store.fetchStatus.permissions).toBe("pending");
    await store.setPermissions(["COMMON_ADMIN"]);
    expect(store.fetchStatus.permissions).toBe("success");
    expect(store.permissions).toContain("COMMON_ADMIN");

    await store.setPermissions(["SOME_OTHER_PERM"]);
    expect(store.fetchStatus.permissions).toBe("error");
  });

  it("resets permissionsStatus on postLogin and restarts appDb sync", async () => {
    const store = useUserStore();
    await store.postLogin({
      user: { userLoginId: "inventory.tester", permissions: ["INVCOUNT_APP_VIEW"] },
      token: "tok-123",
      oms: "inventory-test",
    });
    expect(mockStopSync).toHaveBeenCalled();
    expect(store.fetchStatus.permissions).toBe("success");
  });

  it("continues a full transfer order page when OMS returns a page-local count", async () => {
    const store = useOrderStore();
    const pageSize = Number(import.meta.env.VITE_VIEW_SIZE) || 20;
    const orders = Array.from({ length: pageSize }, (_, i) => ({ orderId: String(i) }));
    mockApi.mockResolvedValueOnce({ data: { orders, ordersCount: pageSize } });
    await store.setFilter("originFacilityId", "WH");
    expect(store.hasMoreOrders).toBe(true);

    mockApi.mockResolvedValueOnce({ data: { orders: [{ orderId: "last" }], ordersCount: 1 } });
    await store.findTransferOrders(true);
    expect(mockApi.mock.lastCall?.[0].params).toMatchObject({ pageIndex: 1, originFacilityId: "WH" });
    expect(store.orders).toEqual([...orders, { orderId: "last" }]);
    expect(store.hasMoreOrders).toBe(false);
  });

  it.each([true, false])("preserves a detail error unless an exact lookup confirms absence (lookup succeeds: %s)", async (headerReadable) => {
    const store = useOrderStore();
    const detailError = { response: { status: 400 } };
    mockApi.mockImplementation(({ url }) => {
      if(url === "oms/transferOrders/A") {return Promise.reject(detailError);}
      if(url === "oms/orders") {
        if(!headerReadable) {return Promise.reject(new Error("Order lookup unavailable"));}

        return Promise.resolve({ data: [{ orderId: "A" }] });
      }

      return Promise.resolve({ data: [] });
    });

    await expect(store.fetchOrderDetails("A")).rejects.toBe(detailError);
    expect(store.missingOrderId).toBe("");
  });

  it("rechecks status and permission before posting a transfer order action", async () => {
    const store = useOrderStore();
    await expect(store.applyStatusAction("A", "CANCEL")).rejects.toThrow("permission");
    expect(mockApi).not.toHaveBeenCalled();
    await useUserStore().setPermissions(["COMMON_ADMIN"]);
    const order = { orderId: "A", statusId: "ORDER_CREATED", statusFlowId: "TO_Receive_Only", items: [] };
    const shipments: any[] = [];
    mockApi.mockImplementation(({ url, method }) => {
      if(method === "POST") {return { data: {} };}
      if(url.endsWith("/receipts")) {return { data: [] };}
      if(url === "poorti/transferShipments") {return { data: { shipments } };}

      return { data: { order } };
    });
    expect((await store.checkStatusAction("A", "CANCEL")).validation.allowed).toBe(true);
    await store.applyStatusAction("A", "APPROVE");
    expect(mockApi.mock.lastCall?.[0].url).toBe("oms/transferOrders/A/approveWhFulfill");
    order.statusId = "ORDER_APPROVED";
    shipments.push({ shipmentTypeId: "OUT_TRANSFER", shipmentStatusId: "SHIPMENT_PACKED" });
    await expect(store.applyStatusAction("A", "CANCEL")).rejects.toThrow(/packed or shipped/);
    expect(mockApi.mock.calls.filter(([r]) => r.method === "POST")).toHaveLength(1);
    expect(store.current).toEqual({});
  });

  it("appends the recommended quantity only to a still-editable group on the exact route", async () => {
    const store = useOrderStore();
    const group = { orderId: "A", shipGroupSeqId: "00009", facilityId: "SRC", orderFacilityId: "DEST", orderStatusId: "ORDER_CREATED", orderStatusDesc: "Created" };
    const move = { productId: "shoe", quantity: 3, from: "SRC", to: "DEST" };
    const order = { orderId: "A", statusId: "ORDER_CREATED", items: [{ productId: "shoe", statusId: "ITEM_CANCELLED" }], shipGroups: [group] };
    mockApi.mockResolvedValue({ data: { order } });
    const add = vi.spyOn(store, "addOrderItem").mockResolvedValue({ data: { orderItemSeqId: "02" } });
    vi.spyOn(store, "fetchProductsAverageCost").mockResolvedValue({ shoe: 12.5 });
    await expect(store.appendPlannedItem(group, move)).rejects.toThrow(/permission/);
    await useUserStore().setPermissions(["COMMON_ADMIN"]);
    await expect(store.appendPlannedItem(group, { ...move, to: "OTHER" })).rejects.toThrow(/route/);
    await expect(store.appendPlannedItem({ ...group, shipGroupSeqId: "00001" }, move)).rejects.toThrow(/route/);
    order.statusId = "ORDER_APPROVED";
    await expect(store.appendPlannedItem(group, move)).rejects.toThrow(/editable/);
    order.statusId = "ORDER_CREATED";
    order.items[0].statusId = "ITEM_CREATED";
    await expect(store.appendPlannedItem(group, move)).rejects.toThrow(/already/);
    expect(add).not.toHaveBeenCalled();
    order.items[0].statusId = "ITEM_CANCELLED";
    await store.appendPlannedItem(group, move);
    expect(add).toHaveBeenCalledWith({ orderId: "A", shipGroupSeqId: "00009", productId: "shoe", quantity: 3, unitPrice: 12.5 });
    expect(store.current).toEqual({});
  });

  it("discards a late response after another order search", async () => {
    const store = useOrderStore();
    let respond!: (response: any) => void;
    mockApi.mockImplementationOnce(() => new Promise(resolve => { respond = resolve; }));
    const first = store.setFilter("orderName", "Old");
    mockApi.mockResolvedValueOnce({ data: { orders: [{ orderId: "new" }] } });
    await store.clearFilters();
    respond({ data: { orders: [{ orderId: "old" }] } });
    await first;
    expect(store.orders).toEqual([{ orderId: "new" }]);
    expect(store.hasFilters).toBe(false);
    expect(store.isFetching).toBe(false);
  });

  it("queues each product once and keeps completed items on the order that requested them", async () => {
    const orders = useOrderStore();
    orders.current = { orderId: "A", facilityId: "WH", items: [] };
    vi.spyOn(orders, "fetchProductsAverageCost").mockResolvedValue({});
    let finish!: (result: any) => void;
    const add = vi.spyOn(orders, "addOrderItem")
      .mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValue({ data: { orderItemSeqId: "2" } });
    const queue = useOrderQueue();
    const first = queue.addProduct({ productId: "P1" });
    queue.addProduct({ productId: "P1" });
    const second = queue.addProduct({ productId: "P2" });
    await vi.waitFor(() => expect(add).toHaveBeenCalledTimes(1));
    orders.current = { orderId: "B", items: [] };
    finish({ data: { orderItemSeqId: "1" } });
    await Promise.all([first, second]);
    expect(add.mock.calls.map(([item]) => [item.orderId, item.productId])).toEqual([["A", "P1"], ["A", "P2"]]);
    expect(orders.current.items).toEqual([]);
    expect(queue.pendingProductIds.size).toBe(0);
  });

  it("keeps the selected store's identifiers when an earlier preference read finishes later", async () => {
    const stores = useProductStore();
    let finish!: (response: any) => void;
    const response = (primaryId: string) => ({ data: { entityValueList: [{ settingValue: JSON.stringify({ primaryId }) }] } });
    mockApi.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }))
      .mockResolvedValueOnce(response("sku-B"));

    const first = stores.setCurrentProductStore({ productStoreId: "A" });
    await stores.setCurrentProductStore({ productStoreId: "B" });
    finish(response("sku-A"));
    await first;

    expect(stores.currentProductStore).toEqual({ productStoreId: "B" });
    expect(stores.identifierSettings.productIdentificationPref.primaryId).toBe("sku-B");
  });

  it.each([["B", "B"], ["obsolete", "A"]])("resolves preferred store %s against the local directory", async (preferred, expected) => {
    const stores = useProductStore();
    mockApi.mockResolvedValueOnce({ data: [{ preferenceValue: preferred }] });
    vi.spyOn(stores, "fetchIdentifierPreference").mockResolvedValue();
    await stores.fetchProductStorePreference("user", ["A", "B"]);
    expect(stores.currentProductStore.productStoreId).toBe(expected);
  });

  it("shares hydrated product records across count and transfer views", async () => {
    const catalog = useProductCatalogStore();
    catalog.rememberProducts([{ productId: "A", sku: "sku-A" }]);
    mockQuery.mockResolvedValueOnce({ data: { response: { docs: [{ productId: "B", sku: "sku-B" }] } } });
    await catalog.fetchProducts(["A", "B", "B"]);
    await catalog.fetchProducts(["B"]);
    expect(catalog.getProduct("B").sku).toBe("sku-B");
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
