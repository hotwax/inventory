import { api, commonUtil, logger } from "@common";
import { DateTime } from "luxon";
import { refreshAfterMutation } from "@/db/appDbSync";

/** Get all work efforts */
const getWorkEfforts = (params: any): Promise<any> => {
  return api({
    url: "inventory-cycle-count/cycleCounts/workEfforts",
    method: "get",
    params
  });
};

/** Update a work effort */
const updateWorkEffort = async (payload: any): Promise<any> => {
  const response = await api({
    url: `inventory-cycle-count/cycleCounts/workEfforts/${payload.workEffortId}`,
    method: "put",
    data: payload
  });
  if(commonUtil.hasError(response)) {throw response.data;}
  await refreshAfterMutation("cycleCounts", { workEffortId: payload.workEffortId }).catch(() => commonUtil.showToast("Saved. Could not refresh cycle counts."));

  return response;
};

/** System message–level operations (imports, errors, uploads) */
const getCycleCountImportSystemMessages = (payload: any): Promise<any> => {
  return api({
    url: "inventory-cycle-count/cycleCounts/systemMessages",
    method: "get",
    params: payload
  });
};

const cancelCycleCountFileProcessing = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/systemMessages/${payload.systemMessageId}`,
    method: "post",
    data: payload
  });
};

const getCycleCountUploadedFileData = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/systemMessages/${payload.systemMessageId}/downloadFile`,
    method: "get",
    params: payload
  });
};

const getCycleCountImportErrors = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/systemMessages/${payload.systemMessageId}/errors`,
    method: "get",
    data: payload
  });
};

const queueCycleCountsFileExport = (payload: any): Promise<any> => {
  return api({
    url: "inventory-cycle-count/cycleCounts/export",
    method: "post",
    data: payload
  });
}

const getExportedCycleCountsSystemMessages = (payload: any): Promise<any> => {
  return api({
    url: "inventory-cycle-count/cycleCounts/systemMessages",
    method: "get",
    params: payload
  });
};

const getExportedCycleCountsFileData = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/export/${payload.systemMessageId}`,
    method: "get",
    params: payload
  });
};

const submitProductReview = async (payload: any): Promise<any> => {
  const response = await api({
    url: "inventory-cycle-count/cycleCounts/submit",
    method: "post",
    data: payload
  });
  if(commonUtil.hasError(response)) {throw response.data;}
  for(const workEffortId of new Set<string>(payload.inventoryCountProductsList.map((row: any) => row.workEffortId))) {
    await refreshAfterMutation("cycleCountReview", { workEffortId }).catch(() => commonUtil.showToast("Saved. Could not refresh cycle counts."));
  }

  return response;
}

/**
 * Composable for work-effort (cycle count run) level operations
 */
export function useInventoryCountRun() {

  /** Fetch cycle count import system messages (24h window) */
  async function getCycleCntImportSystemMessages() {
    try {
      const twentyFourHoursEarlier = DateTime.now().minus({ hours: 24 });
      const resp = await api({
        url: "inventory-cycle-count/cycleCounts/systemMessages",
        method: "get",
        params: {
          systemMessageTypeId: "ImportInventoryCounts",
          initDate_from: twentyFourHoursEarlier.toMillis(),
          orderByField: "initDate desc, processedDate desc",
          pageSize: 100
        }
      });

      if(!commonUtil.hasError(resp)) {return resp?.data;}
      throw resp?.data;
    } catch (err) {
      logger.error("Error fetching system messages:", err);

      return [];
    }
  }

  async function getCycleCountSessions(params: any): Promise<any> {
    const resp = await api({
      url: `inventory-cycle-count/cycleCounts/workEfforts/${params.workEffortId}/sessions`,
      method: "get",
      params
    });

    return resp;
  }

  async function getDiagnostics(): Promise<any> {
    const resp = await api({
      url: "inventory-cycle-count/diagnostics",
      method: "get"
    });

    return resp;
  }

  return {
    getDiagnostics,
    getWorkEfforts,
    updateWorkEffort,
    getCycleCountImportSystemMessages,
    cancelCycleCountFileProcessing,
    getCycleCountUploadedFileData,
    getCycleCountImportErrors,
    getExportedCycleCountsFileData,
    getExportedCycleCountsSystemMessages,
    submitProductReview,
    getCycleCntImportSystemMessages,
    queueCycleCountsFileExport,
    getCycleCountSessions,
  };
}
