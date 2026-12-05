import { api, commonUtil, logger } from "@common";
import { DateTime } from "luxon";

/** Get all work efforts */
const getWorkEfforts = (params: any): Promise<any> => {
  return api({
    url: "inventory-cycle-count/cycleCounts/workEfforts",
    method: "get",
    params
  });
};

/** Get specific work effort detail */
const getWorkEffort = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/workEfforts/${payload.workEffortId}`,
    method: "get"
  });
};

/** Get cycle count review details for work effort */
const getProductReviewDetail = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/workEfforts/${payload.workEffortId}/reviews`,
    method: "get",
    params: payload
  });
};

const getProductReviewDetailCount = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/workEfforts/${payload.workEffortId}/reviews/count`,
    method: "get",
    params: payload
  });
};

/** Get cycle count review summary */
const getCycleCount = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/workEfforts/${payload.workEffortId}/reviews`,
    method: "get",
    params: payload
  });
};

/** Get sessions under a work effort */
const getSessionsCount = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/workEfforts/${payload.workEffortId}/count`,
    method: "get",
    params: payload
  });
};

/** Update a work effort */
const updateWorkEffort = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/workEfforts/${payload.workEffortId}`,
    method: "put",
    data: payload
  });
};

/** Create a session under a work effort */
const createSessionOnServer = (payload: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/workEfforts/${payload.workEffortId}/sessions`,
    method: "post",
    data: payload
  });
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

const submitProductReview = (payload: any): Promise<any> => {
  return api({
    url: "inventory-cycle-count/cycleCounts/submit",
    method: "post",
    data: payload
  })
}

const getCycleCountStatusDesc = (): Promise<any> => {
  return api({
    url: "oms/statuses",
    method: "GET",
    params: {
      statusTypeId: "CYCLE_CNT_STATUS",
      pageSize: 20
    }
  })
}

/**
 * Composable for work-effort (cycle count run) level operations
 */
export function useInventoryCountRun() {


  async function getCreatedAndAssignedWorkEfforts(params: any) {
    let workEfforts: any[] = [];
    let total = 0;
    let isScrollable: boolean;

    try {
      const resp = await api({
        url: "inventory-cycle-count/cycleCounts/workEfforts",
        method: "get",
        params: {
          pageSize: params.pageSize || import.meta.env.VITE_VIEW_SIZE,
          pageIndex: params.pageIndex || 0,
          facilityId: params.facilityId,
          statusId: params.statusId,
          statusId_op: params.statusId_op
        }
      });

      if(!commonUtil.hasError(resp) && resp?.data?.cycleCounts?.length > 0) {
        const fetched = resp?.data.cycleCounts;
        const totalCount = resp?.data.cycleCountsCount || 0;

        workEfforts = fetched.map((we: any) => ({
          ...we,
          sessions: we.sessions || []
        }));

        total = totalCount;
        isScrollable = workEfforts.length < totalCount;
      } else {
        isScrollable = !(params.pageIndex > 0);
        workEfforts = [];
        throw resp?.data;
      }
    } catch (err) {
      logger.error("Error fetching work efforts:", err);
      isScrollable = false;
    }

    return { workEfforts, total, isScrollable };
  }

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

  /** Fetch generic cycle counts list */
  async function getCycleCounts(params: any) {
    let cycleCounts: any[] = [];
    let total = 0;
    let isScrollable: boolean;

    try {
      const resp = await api({
        url: "inventory-cycle-count/cycleCounts/workEfforts",
        method: "get",
        params
      });

      if(!commonUtil.hasError(resp) && resp?.data?.cycleCounts?.length > 0) {
        cycleCounts = resp?.data.cycleCounts;
        total = resp?.data.cycleCountsCount || 0;
        isScrollable = cycleCounts.length < total;
      } else {
        isScrollable = !(params.pageIndex > 0);
        cycleCounts = [];
        throw resp?.data;
      }
    } catch (err) {
      logger.error("Error fetching cycle counts:", err);
      isScrollable = false;
    }

    return { cycleCounts, total, isScrollable };
  }

  async function getAssignedCycleCounts(params: any): Promise<{ data: any[]; total: number }> {
    try {
      const resp = await api({
        url: "inventory-cycle-count/cycleCounts/workEfforts",
        method: "get",
        params: {
          pageSize: params.pageSize || Number(import.meta.env.VITE_VIEW_SIZE) || 20,
          pageIndex: params.pageIndex || 0,
          statusId: params.statusId || "CYCLE_CNT_CREATED,CYCLE_CNT_IN_PRGS",
          statusId_op: params.statusId_op || "in",
          ...(params.keyword ? { keyword: params.keyword } : {}),
          ...(params.countType ? { countType: params.countType }: {}),
          ...(params.facilityId ? { facilityId: params.facilityId } : {}),
          ...(params.facilityId_op ? { facilityId_op: params.facilityId_op } : {})
        }
      })

      if(!commonUtil.hasError(resp) && resp?.data?.cycleCounts?.length > 0) {
        return {
          data: resp?.data.cycleCounts,
          total: resp?.data.cycleCountsCount || 0
        }
      } else {
        return { data: [], total: 0 }
      }
    } catch (err) {
      logger.error("Error fetching cycle counts:", err)

      return { data: [], total: 0 }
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
  /** Clear list utility */
  function clearCycleCountList() {
    return { cycleCounts: [], total: 0, isScrollable: false };
  }

  return {
    getDiagnostics,
    getWorkEfforts,
    getWorkEffort,
    getProductReviewDetail,
    getProductReviewDetailCount,
    getCycleCount,
    getCycleCountStatusDesc,
    getSessionsCount,
    updateWorkEffort,
    createSessionOnServer,
    getCycleCountImportSystemMessages,
    cancelCycleCountFileProcessing,
    getCycleCountUploadedFileData,
    getCycleCountImportErrors,
    getExportedCycleCountsFileData,
    getExportedCycleCountsSystemMessages,
    submitProductReview,
    getCreatedAndAssignedWorkEfforts,
    getCycleCntImportSystemMessages,
    getAssignedCycleCounts,
    getCycleCounts,
    clearCycleCountList,
    queueCycleCountsFileExport,
    getCycleCountSessions,
  };
}
