import { api, commonUtil, logger } from "@common";
import { defineStore } from "pinia";

export type InventoryTransferFilters = {
  inventoryTransferId: string;
  orderId: string;
  orderItemSeqId: string;
  productId: string;
  facilityId: string;
  facilityIdTo: string;
  statusId: string;
};

const defaultFilters = (): InventoryTransferFilters => ({
  inventoryTransferId: "",
  orderId: "",
  orderItemSeqId: "",
  productId: "",
  facilityId: "",
  facilityIdTo: "",
  statusId: "IXF_REQUESTED",
});

function responseRows(data: any) {
  return Array.isArray(data) ? data : data?.inventoryTransfers ?? data?.docs ?? data?.list ?? [];
}

export const useInventoryTransferStore = defineStore("inventoryTransfer", {
  state: () => ({
    transfers: [] as any[],
    searchGeneration: 0,
    filters: defaultFilters(),
    isFetching: false,
    hasMore: false,
  }),
  actions: {
    async searchSalesOrders(query: string) {
      const response: any = await api({
        url: "oms/orders",
        method: "GET",
        params: { orderId: query, orderId_op: "contains", orderTypeId: "SALES_ORDER", pageSize: 20 },
      });

      if(commonUtil.hasError(response)) {throw response.data;}

      return Array.isArray(response.data) ? response.data : response.data?.orders ?? response.data?.docs ?? [];
    },
    async fetchInventoryTransfers({ pageIndex = 0, pageSize = 20, append = false } = {}) {
      if(pageIndex === 0) {
        this.searchGeneration++;
        this.transfers = [];
        this.hasMore = false;
      } else if(this.isFetching || !this.hasMore) {
        return [];
      }
      this.isFetching = true;
      const generation = this.searchGeneration;
      const params: Record<string, any> = { orderBy: "-createdStamp", pageIndex, pageSize };
      Object.entries(this.filters).forEach(([field, value]) => {
        if(value !== "") {params[field] = value;}
      });

      try {
        const response: any = await api({ url: "oms/inventoryTransfers", method: "GET", params });
        if(commonUtil.hasError(response)) {throw response.data;}
        const rows = responseRows(response.data);
        if(generation !== this.searchGeneration) {return [];}
        this.transfers = append ? [...this.transfers, ...rows] : rows;
        this.hasMore = rows.length === pageSize;

        return rows;
      } catch (error) {
        logger.error("Failed to fetch inventory transfers", error);
        throw error;
      } finally {
        if(generation === this.searchGeneration) {this.isFetching = false;}
      }
    },
    setFilter(field: keyof InventoryTransferFilters, value: string) {
      this.filters[field] = value;
    },
    resetFilters() {
      this.filters = defaultFilters();
    },
    createInventoryTransfer(transfer: Record<string, any>) {
      return api({
        url: "oms/inventoryTransfers",
        method: "POST",
        data: {
          ...transfer,
          statusId: "IXF_REQUESTED",
          sourceId: "TRANSFERS_APP",
          sourceReferenceId: transfer.sourceReferenceId || `TRANSFERS_APP-${Date.now()}`,
        },
      });
    },
    executeInventoryTransfer(inventoryTransferId: string) {
      return api({
        url: `oms/inventoryTransfers/${inventoryTransferId}/execute`,
        method: "POST",
        data: { inventoryTransferId },
      });
    },
    cancelInventoryTransfer(inventoryTransferId: string) {
      return api({
        url: `oms/inventoryTransfers/${inventoryTransferId}/cancel`,
        method: "POST",
        data: { inventoryTransferId, statusReasonEnumId: "IXF_USER_CANCEL" },
      });
    },
  },
});
