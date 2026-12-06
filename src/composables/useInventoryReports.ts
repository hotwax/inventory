import { api, commonUtil, logger } from "@common";
import { computed, reactive } from "vue";
import {
  INVENTORY_REPORT_IDS,
  type InventoryReportId,
  buildDashboardPayload,
  buildInventoryDiagnosticsSummary,
} from "@/utils/inventoryReports";

type ReportStatus = "loading" | "ready" | "error";
interface ReportResult {
  status: ReportStatus;
  rows: Record<string, any>[];
}

async function fetchInventoryReportRows(data: ReturnType<typeof buildDashboardPayload>) {
  const response = await api({ url: "oms/dataDocumentView", method: "post", data });
  if(commonUtil.hasError(response) || !Array.isArray(response.data?.entityValueList)) {throw response;}

  return response.data.entityValueList;
}

function requestReport(dataDocumentId: InventoryReportId, facilityId: string) {
  const result = reactive<ReportResult>({ status: "loading", rows: [] });
  async function load() {
    try {
      result.rows = await fetchInventoryReportRows(buildDashboardPayload(dataDocumentId, facilityId));
      result.status = "ready";
    } catch (error) {
      result.status = "error";
      logger.error("Failed loading DataDocument report", dataDocumentId, error);
    }
  }
  void load();

  return result;
}

export function useInventoryReports() {
  const dashboard = reactive<Partial<Record<InventoryReportId, ReportResult>>>({});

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
    for(const dataDocumentId of INVENTORY_REPORT_IDS) {
      dashboard[dataDocumentId] = requestReport(dataDocumentId, facilityId);
    }
  }

  function getDiagnostics(weekCount: number, facilityName: (id: string) => string) {
    const datasets = Object.fromEntries(Object.entries(dashboard).map(([id, result]) => [id, result.rows]));

    return buildInventoryDiagnosticsSummary(datasets, weekCount, facilityName);
  }

  return { dashboardStatus, loadDashboard, getDiagnostics, fetchInventoryReportRows };
}
