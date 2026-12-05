import { api, commonUtil, logger } from "@common";
import { computed, reactive, ref } from "vue";
import {
  INVENTORY_REPORT_CATALOG,
  type InventoryReportId,
  buildDataDocumentPayload,
  buildInventoryDiagnosticsSummary,
  computeReportSummary,
  formatReportCsv,
} from "@/utils/inventoryReports";

export function useInventoryReports() {
  const activeReportId = ref<InventoryReportId>("InvReportInventoryLevels");
  const rows = ref<Record<string, any>[]>([]);
  const totalCount = ref(0);
  const loading = ref(false);
  const error = ref("");
  const lastLoadedAt = ref<number | null>(null);

  const datasets = reactive<Partial<Record<InventoryReportId, Record<string, any>[]>>>({});
  const dashboardStatus = reactive({
    kpis: "idle" as "idle" | "loading" | "ready" | "error",
    movements: "idle" as "idle" | "loading" | "ready" | "error",
    counts: "idle" as "idle" | "loading" | "ready" | "error",
    transfers: "idle" as "idle" | "loading" | "ready" | "error",
    discrepancies: "idle" as "idle" | "loading" | "ready" | "error",
    inventory: "idle" as "idle" | "loading" | "ready" | "error",
  });

  const activeDefinition = computed(() =>
    INVENTORY_REPORT_CATALOG.find((r) => r.dataDocumentId === activeReportId.value) ?? INVENTORY_REPORT_CATALOG[0],);

  const summary = computed(() => computeReportSummary(activeReportId.value, rows.value));

  let reportRequest = 0;
  let dashboardRequest = 0;

  async function fetchDocumentRows(
    reportId: InventoryReportId,
    filters: { facilityId?: string; searchQuery?: string; pageIndex?: number; pageSize?: number } = {},
  ) {
    const payload = buildDataDocumentPayload({
      dataDocumentId: reportId,
      ...filters,
    });
    const resp = await api({
      url: "oms/dataDocumentView",
      method: "post",
      data: payload,
    });
    if(commonUtil.hasError(resp)) {throw resp;}
    const list = Array.isArray(resp.data?.entityValueList) ? resp.data.entityValueList : [];

    return {
      list,
      count: Number(resp.data?.entityValueCount ?? list.length),
    };
  }

  async function loadReport(
    reportId: InventoryReportId = activeReportId.value,
    filters: { facilityId?: string; searchQuery?: string; pageIndex?: number; pageSize?: number } = {},
  ) {
    const active = ++reportRequest;
    activeReportId.value = reportId;
    rows.value = [];
    totalCount.value = 0;
    loading.value = true;
    error.value = "";
    try {
      const { list, count } = await fetchDocumentRows(reportId, filters);
      if(active !== reportRequest) {return [];}
      rows.value = list;
      totalCount.value = count;
      lastLoadedAt.value = Date.now();

      return list;
    } catch (err: any) {
      if(active !== reportRequest) {return [];}
      error.value = err?.message || "Failed to load report";
      logger.error("Failed loading DataDocument report", reportId, err);
      rows.value = [];
      totalCount.value = 0;

      return [];
    } finally {
      if(active === reportRequest) {loading.value = false;}
    }
  }

  async function loadDashboard(filters: { facilityId?: string; pageSize?: number } = {}) {
    const active = ++dashboardRequest;
    dashboardStatus.kpis = "loading";
    dashboardStatus.movements = "loading";
    dashboardStatus.counts = "loading";
    dashboardStatus.transfers = "loading";
    dashboardStatus.discrepancies = "loading";
    dashboardStatus.inventory = "loading";

    const pageSize = filters.pageSize ?? 200;
    const docMapping: Array<{ id: InventoryReportId; key: keyof typeof dashboardStatus }> = [
      { id: "InvReportInventoryLevels", key: "inventory" },
      { id: "InvReportCycleCountVariance", key: "counts" },
      { id: "InvReportRecordedVariances", key: "counts" },
      { id: "InvReportOpenTransferShipments", key: "transfers" },
      { id: "InvReportReceivingDiscrepancy", key: "discrepancies" },
      { id: "InvReportInventoryMovements", key: "movements" },
    ];

    const results = await Promise.allSettled(docMapping.map(({ id }) =>
      fetchDocumentRows(id, { facilityId: filters.facilityId, pageSize })));
    if(active !== dashboardRequest) {return;}
    results.forEach((result, index) => {
      const { id, key } = docMapping[index];
      if(result.status === "fulfilled") {
        datasets[id] = result.value.list;
        if(dashboardStatus[key] !== "error") {dashboardStatus[key] = "ready";}
      } else {
        delete datasets[id];
        dashboardStatus[key] = "error";
        logger.error("Failed loading dashboard DataDocument", id, result.reason);
      }
    });
    dashboardStatus.kpis = results.some(result => result.status === "fulfilled") ? "ready" : "error";
    lastLoadedAt.value = Date.now();
  }

  function getDiagnostics(weekCount: number, facilityNameLookup: (id: string) => string) {
    return buildInventoryDiagnosticsSummary(datasets, weekCount, facilityNameLookup);
  }

  function buildCsv(): string {
    return formatReportCsv(activeReportId.value, rows.value);
  }

  return {
    catalog: INVENTORY_REPORT_CATALOG,
    activeReportId,
    activeDefinition,
    rows,
    totalCount,
    summary,
    loading,
    error,
    lastLoadedAt,
    datasets,
    dashboardStatus,
    loadReport,
    loadDashboard,
    getDiagnostics,
    buildCsv,
  };
}
