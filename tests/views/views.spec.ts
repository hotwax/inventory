import { mount } from "@vue/test-utils";
import { createPinia } from "pinia";
import { describe, expect, it, vi } from "vitest";

vi.mock("@common", async () => {
  const { ref } = await import("vue");
  const { createPinia: cp } = await import("pinia");

  return {
    api: vi.fn().mockResolvedValue({ status: 200, data: { entityValueList: [], entityValueCount: 0 } }),
    commonUtil: {
      hasError: () => false,
      showToast: vi.fn(),
      showLoader: vi.fn(),
      dismissLoader: vi.fn(),
      formatUtcDate: (v: any) => String(v || ""),
      formatDateTime: (v: any) => String(v || ""),
      formatDateTimeValue: (v: any) => String(v || ""),
      getOMSInstanceName: () => "inventory-test",
      getProductIdentificationValue: (_id: string, p: any) => p?.internalName || "",
      getMaargURL: () => "https://inventory.example.test/rest/s1/",
    },
    cookieHelper: () => ({ get: () => "inventory-test" }),
    isMoquiOmsRef: ref(true),
    translate: (k: string) => k,
    logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
    DbStatusCard: { template: "<div data-testid='db-status-card'>DbStatus</div>" },
    DxpLogsModal: { template: "<div />" },
    DxpShopifyImg: { template: "<img />" },
    FastTravel: { template: "<div />" },
    Login: { template: "<div />" },
    ShopifyImg: { template: "<img />" },
    Sparkline: { props: ["points", "label", "color", "height"], template: "<svg data-testid='sparkline' />" },
    StatCard: { props: ["title", "stat"], template: "<div data-testid='stat-card'><span>{{ title }}</span><span>{{ stat }}</span><slot name='subtitle' /><slot /></div>" },
    useAuth: () => ({
      isAuthenticated: ref(true),
      oms: ref("inventory-test"),
      logout: vi.fn(),
    }),
    useDbStatus: () => ({
      domains: ref([]),
      totalRows: ref(0),
      refreshing: ref(null),
      oldestSyncedAt: ref(null),
      lastSyncedAt: ref(null),
      refreshDomain: vi.fn(),
      refreshAll: vi.fn(),
    }),
    useLiveEntity: () => ({
      records: ref([]),
      first: ref(undefined),
      count: ref(0),
      hydrated: ref(true),
      synced: ref(true),
      error: ref(null),
    }),
    useSeedData: () => ({
      facilities: () => [{ facilityId: "43", facilityName: "San Francisco" }],
      facilityGroups: () => [],
      productStores: () => [{ productStoreId: "STORE", storeName: "Example Store" }],
      statuses: () => [],
      enums: () => [],
      facilityName: (id: string) => id,
      statusDescription: (id: string) => id,
    }),
    _pinia: cp,
  };
});

vi.mock("@/db/inventoryDb", () => ({
  inventoryDb: {
    tables: {
      cycleCounts: "cycleCounts",
      transferOrders: "transferOrders",
      inventoryTransfers: "inventoryTransfers",
      productFacilities: "productFacilities",
      productStores: "productStores",
    },
    statusCatalog: [],
    client: vi.fn(() => ({})),
  },
}));

vi.mock("@/db/appDbSync", () => ({
  activateSyncDomains: vi.fn(),
  deactivateSyncDomains: vi.fn(),
  syncNow: vi.fn(),
  resyncDomain: vi.fn(),
  resyncReferenceData: vi.fn(),
  syncService: vi.fn(() => null),
  refreshAfterMutation: vi.fn(),
  isFirstPassPending: () => ({ value: false }),
}));

import InventoryReports from "@/views/InventoryReports.vue";
import Settings from "@/views/Settings.vue";
import { createTestI18n } from "../setup/i18n";

describe("Core Inventory views", () => {
  it("renders InventoryReports with DataDocument selector and export CSV action", () => {
    const wrapper = mount(InventoryReports, {
      global: {
        plugins: [createPinia(), createTestI18n()],
      },
    });
    expect(wrapper.find("[data-testid='reports-page']").exists()).toBe(true);
    expect(wrapper.find("[data-testid='report-export-csv-btn']").exists()).toBe(true);
  });

  it("renders Settings with DbStatusCard", () => {
    const wrapper = mount(Settings, {
      global: {
        plugins: [createPinia(), createTestI18n()],
      },
    });
    expect(wrapper.find("[data-testid='db-status-card']").exists()).toBe(true);
  });
});
