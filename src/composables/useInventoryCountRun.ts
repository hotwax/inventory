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

interface CountReviewItem {
  productId: string;
  facilityId?: string;
  proposedVarianceQuantity: number;
  quantityOnHand: number;
  quantity: number;
}

async function submitReviews(workEffortId: string, facilityId: string, products: CountReviewItem[], outcome: string) {
  const batchSize = 250;
  let saved = false;
  try {
    for(let start = 0; start < products.length; start += batchSize) {
      const inventoryCountProductsList = products.slice(start, start + batchSize).map(product => ({
        workEffortId, productId: product.productId, facilityId: product.facilityId || facilityId,
        varianceQuantity: product.proposedVarianceQuantity,
        systemQuantity: product.quantityOnHand,
        countedQuantity: product.quantity,
        decisionOutcomeEnumId: outcome,
        decisionReasonEnumId: "PARTIAL_SCOPE_POST",
      }));
      const response = await api({ url: "inventory-cycle-count/cycleCounts/submit", method: "post", data: { inventoryCountProductsList } });
      if(commonUtil.hasError(response)) {throw response.data;}
      saved = true;
    }
  } finally {
    // A later batch can fail after the OMS has already accepted earlier decisions.
    if(saved) {
      await refreshAfterMutation("cycleCountReview", { workEffortId }).catch(() => commonUtil.showToast("Saved. Could not refresh cycle counts."));
    }
  }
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

  async function closeAssignedCount(workEffortId: string) {
    const sessions = await api({
      url: `inventory-cycle-count/cycleCounts/workEfforts/${workEffortId}/sessions`,
      method: "GET", params: { pageNoLimit: true },
    });
    if(commonUtil.hasError(sessions) || !Array.isArray(sessions.data)) {throw new Error("Failed to load count sessions");}
    await updateWorkEffort({
      workEffortId, statusId: "CYCLE_CNT_CNCL",
      InventoryCountImport: sessions.data.map(({ inventoryCountImportId }: { inventoryCountImportId: string }) => ({
        inventoryCountImportId, statusId: "SESSION_VOIDED",
      })),
    });
  }

  return {
    getWorkEfforts,
    updateWorkEffort,
    cancelCycleCountFileProcessing,
    getCycleCountUploadedFileData,
    getCycleCountImportErrors,
    getExportedCycleCountsFileData,
    getExportedCycleCountsSystemMessages,
    submitReviews,
    getCycleCntImportSystemMessages,
    queueCycleCountsFileExport,
    closeAssignedCount,
  };
}
