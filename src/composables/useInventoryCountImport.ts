import { api } from "@common";
import Papa from "papaparse";
import { getUploadFileParamName } from "@/utils/uiUtils";

const bulkUploadInventoryCounts = (payload: any): Promise<any> => {
  return api({
    url: "inventory-cycle-count/cycleCounts/upload",
    method: "post",
    ...payload,
  });
};

const createCycleCountFromProducts = (payload: {
  countName: string;
  purposeType: string;
  facilityId: string;
  startDate: string;
  dueDate: string;
  products: any[];
}): Promise<any> => {
  const rows = payload.products.map((product: any) => ({
    countImportName: payload.countName,
    purposeType: payload.purposeType,
    facilityId: payload.facilityId,
    productId: product.productId,
    idType: "SKU",
    idValue: product.internalName || product.sku || "",
    estimatedStartDate: payload.startDate,
    estimatedCompletionDate: payload.dueDate,
  }));

  const fileName = `${(payload.countName || "CycleCount").trim().replace(/[^\w-]+/g, "_")}.csv`;
  const blob = new Blob([Papa.unparse(rows)], { type: "text/csv;charset=utf-8;" });
  const formData = new FormData();
  formData.append(getUploadFileParamName(), blob, fileName);
  formData.append("fileName", fileName.replace(".csv", ""));

  return bulkUploadInventoryCounts({
    data: formData,
    headers: { "Content-Type": "multipart/form-data;" },
  });
};

const getSessionItemsByImportId = (params: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/sessions/${params.inventoryCountImportId}/items`,
    method: "GET",
    params,
  });
};

const updateSessionItem = (params: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/sessions/${params.inventoryCountImportId}/items`,
    method: "PUT",
    data: params,
  });
};

const deleteSessionItem = (params: any): Promise<any> => {
  return api({
    url: `inventory-cycle-count/cycleCounts/sessions/${params.inventoryCountImportId}/items`,
    method: "DELETE",
    data: params.data,
  });
};

const getServiceJobDetail = (jobName: string) => {
  return api({
    url: `admin/serviceJobs/${jobName}`,
    method: "GET",
  });
};

export function useInventoryCountImport() {
  return {
    bulkUploadInventoryCounts,
    createCycleCountFromProducts,
    getSessionItemsByImportId,
    updateSessionItem,
    deleteSessionItem,
    getServiceJobDetail,
  };
}
