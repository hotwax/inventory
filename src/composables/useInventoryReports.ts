import { api, commonUtil, logger } from "@common";
import { computed, reactive, ref } from "vue";
import {
  INVENTORY_REPORT_CATALOG,
  type InventoryReportId,
  type ReportFilterOptions,
  buildDataDocumentPayload,
  buildInventoryDiagnosticsSummary,
  formatReportCsv,
} from "@/utils/inventoryReports";

const TABLE_SIZE = 50;
export const DASHBOARD_SIZE = 200;
type ReportStatus = "loading" | "ready" | "error";
interface ReportResult {
  status: ReportStatus;
  rows: Record<string, any>[];
}

function requestReport(options: ReportFilterOptions) {
  const result = reactive<ReportResult>({ status: "loading", rows: [] });
  async function load() {
    try {
      const response = await api({ url: "oms/dataDocumentView", method: "post", data: buildDataDocumentPayload(options) });
      if(commonUtil.hasError(response) || !Array.isArray(response.data?.entityValueList)) {throw response;}
      result.rows = response.data.entityValueList;
      result.status = "ready";
    } catch (error) {
      result.status = "error";
      logger.error("Failed loading DataDocument report", options.dataDocumentId, error);
    }
  }
  void load();

  return result;
}

export function useInventoryReports() {
  const activeReportId = ref<InventoryReportId>("InvReportInventoryLevels");
  const dashboard = reactive<Partial<Record<InventoryReportId, ReportResult>>>({});
  const filtered = ref<ReportResult>();
  const current = computed(() => filtered.value ?? dashboard[activeReportId.value]);
  const rows = computed(() => current.value?.rows.slice(0, TABLE_SIZE) ?? []);
  const activeDefinition = computed(() => INVENTORY_REPORT_CATALOG.find(report => report.dataDocumentId === activeReportId.value)!);

  function status(...reports: InventoryReportId[]): ReportStatus {
    const states = reports.map(id => dashboard[id]?.status);
    if(states.includes("error")) {return "error";}

    return states.every(state => state === "ready") ? "ready" : "loading";
  }
  const dashboardStatus = computed(() => ({
    inventory: status("InvReportInventoryLevels"),
    movements: status("InvReportInventoryMovements", "InvReportRecordedVariances"),
    accuracy: status("InvReportCycleCountVariance"),
    adjustments: status("InvReportRecordedVariances"),
    weeklyMovements: status("InvReportInventoryMovements"),
    counts: status("InvReportCycleCountVariance", "InvReportRecordedVariances"),
    transfers: status("InvReportOpenTransferShipments"),
    discrepancies: status("InvReportReceivingDiscrepancy"),
    kpis: status("InvReportCycleCountVariance", "InvReportRecordedVariances", "InvReportReceivingDiscrepancy", "InvReportOpenTransferShipments"),
  }));

  function loadDashboard(facilityId: string) {
    for(const { dataDocumentId } of INVENTORY_REPORT_CATALOG) {
      dashboard[dataDocumentId] = requestReport({ dataDocumentId, facilityId, pageSize: DASHBOARD_SIZE });
    }
  }

  function selectReport(reportId: InventoryReportId, facilityId: string, sku: string) {
    activeReportId.value = reportId;
    filtered.value = sku.trim()
      ? requestReport({ dataDocumentId: reportId, facilityId, searchQuery: sku, pageSize: TABLE_SIZE })
      : undefined;
  }

  function getDiagnostics(weekCount: number, facilityName: (id: string) => string) {
    const datasets = Object.fromEntries(Object.entries(dashboard).map(([id, result]) => [id, result.rows]));

    return buildInventoryDiagnosticsSummary(datasets, weekCount, facilityName);
  }

  function buildCsv() {
    return formatReportCsv(activeReportId.value, rows.value);
  }

  return {
    catalog: INVENTORY_REPORT_CATALOG,
    activeReportId,
    activeDefinition,
    rows,
    current,
    dashboardStatus,
    loadDashboard,
    selectReport,
    getDiagnostics,
    buildCsv,
  };
}
