import { api, commonUtil, logger } from "@common";
import { defineStore } from "pinia";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";

export const transferOrderImportId = "IMP_TRANS_ORD";

export const statusFlows = [
  {
    statusFlowId: "TO_Fulfill_And_Receive",
    description: "Fulfill & Receive"
  },
  {
    statusFlowId: "TO_Fulfill_Only",
    description: "Fulfill only"
  },
  {
    statusFlowId: "TO_Receive_Only",
    description: "Receive only"
  }
];

const pageSize = Number(import.meta.env.VITE_VIEW_SIZE) || 20;

const defaultFilters = {
  orderName: "",
  productStoreId: "",
  originFacilityId: "",
  destinationFacilityId: "",
  orderStatusId: "",
  carrierPartyId: "",
  shipmentMethodTypeId: "",
  statusFlowId: "",
  itemStatusId: "",
};

type OrderFilters = typeof defaultFilters;

async function readTransferOrder(orderId: string) {
  try {
    return await api({ url: `oms/transferOrders/${encodeURIComponent(orderId)}`, method: "GET" });
  } catch (error: any) {
    if(![400, 404].includes(error?.response?.status)) {throw error;}
    // Older OMS versions also return 400 when the header is missing. Confirm using an exact lookup.
    const header = await api({
      url: "oms/orders", method: "GET", params: { orderId, orderTypeId: "TRANSFER_ORDER", pageSize: 1 },
    }).catch(() => undefined);
    if(header && !commonUtil.hasError(header) && Array.isArray(header.data) && !header.data.length) {return null;}
    throw error;
  }
}

export const useOrderStore = defineStore("order", {
  state: () => ({
    orders: [] as any[],
    hasMoreOrders: false,
    isFetching: false,
    filters: { ...defaultFilters },
    sort: "orderDate desc",
    current: {} as any,
    missingOrderId: "",
  }),
  getters: {
    appliedFilters: state => Object.fromEntries(Object.entries(state.filters).filter(([, value]) => value)),
    hasFilters(): boolean {
      return Object.keys(this.appliedFilters).length > 0;
    },
  },
  actions: {
    getInventoryAvailableByFacility(query: any): Promise<any> {
      return api({
        url: "/poorti/getInventoryAvailableByFacility",
        method: "get",
        params: query,
      });
    },
    getDataManagerLogs(payload: any): Promise<any> {
      return api({
        url: "/admin/dataManager/details",
        method: "GET",
        params: payload,
      });
    },
    downloadLogDataManagerFile(payload: any): Promise<any> {
      return api({
        url: "admin/dataManager/downloadDataManagerFile",
        method: "GET",
        params: payload,
      });
    },
    cancelDataManagerFileProcessing(payload: any): Promise<any> {
      return api({
        url: `/admin/dataManager/logs/${payload.logId}`,
        method: "PUT",
        data: payload,
      });
    },
    async fetchProductsAverageCost(productIds: any, facilityId: any): Promise<any> {
      if(!productIds.length) {return {};}
      const requests: any[] = [];
      const productIdList = [...productIds];
      const productAverageCostDetail = {} as any;

      while(productIdList.length) {
        const ids = productIdList.splice(0, 100);
        requests.push({
          customParametersMap: {
            facilityId,
            productId: ids,
            productId_op: "in",
            orderByField: "-fromDate",
            pageIndex: 0,
            pageSize: 100,
          },
          dataDocumentId: "ProductWeightedAverageCost",
          filterByDate: true,
        });
      }

      const responses = await Promise.allSettled(requests.map((data) => api({ url: "/oms/dataDocumentView", method: "POST", data })),);
      if(responses.some((response: any) => response.status !== "fulfilled")) {return {};}

      responses.forEach((response: any) => {
        if(response.value.data?.entityValueList?.length) {
          response.value.data.entityValueList.forEach((item: any) => {
            if(!productAverageCostDetail[item.productId]) {productAverageCostDetail[item.productId] = item.averageCost;}
          });
        }
      });

      return productAverageCostDetail;
    },
    fetchOrderStatusHistory(params: any): Promise<any> {
      return api({
        url: `oms/orders/${params.orderId}/status`,
        method: "get",
        params,
      });
    },
    updateOrderItem(payload: any): Promise<any> {
      return api({
        url: "oms/transferOrders/orderItem",
        method: "PUT",
        data: payload,
      });
    },
    cancelOrderItem(orderId: string, orderItemSeqId: string, cancelOrder: boolean): Promise<any> {
      return api({
        url: `oms/transferOrders/${orderId}/items/${orderItemSeqId}/status`,
        method: "put",
        data: { statusId: "ITEM_CANCELLED", checkCancelCompleteOrder: cancelOrder },
      });
    },
    updateOrderItemShipGroup(payload: any): Promise<any> {
      return api({
        url: "/poorti/updateShipmentCarrierAndMethod",
        method: "PUT",
        data: payload,
      });
    },
    addOrderItem(payload: any): Promise<any> {
      return api({
        url: "oms/transferOrders/orderItem",
        method: "POST",
        data: payload,
      });
    },
    createOrder(payload: any): Promise<any> {
      return api({ url: "oms/transferOrders", method: "post", data: payload });
    },
    approveOrder(payload: any): Promise<any> {
      return api({ url: `oms/transferOrders/${payload.orderId}/approve`, method: "post" });
    },
    approveWarehouseFulfillOrder(payload: any): Promise<any> {
      return api({ url: `oms/transferOrders/${payload.orderId}/approveWhFulfill`, method: "POST" });
    },
    cancelOrder(payload: any): Promise<any> {
      return api({
        url: `oms/transferOrders/${payload.orderId}/cancel`,
        method: "POST",
      });
    },
    receiveTransferOrder(payload: any): Promise<any> {
      return api({ url: `poorti/transferOrders/${payload.orderId}/receipts`, method: "post", data: payload });
    },
    closeFulfillment(payload: any): Promise<any> {
      return api({ url: `poorti/transferOrders/${payload.orderId}/closeFulfillment`, method: "POST", data: payload });
    },
    async hasTransferOrderImporter(): Promise<boolean | null> {
      try {
        const response = await api({ url: "admin/dataManager", method: "GET", params: { configId: transferOrderImportId, pageSize: 1 } });
        if(Array.isArray(response.data)) {return response.data.some(config => config.configId === transferOrderImportId);}
      } catch (error) {
        logger.warn("Unable to verify transfer order import configuration", error);
      }

      return null;
    },
    uploadTransferOrders(payload: any): Promise<any> {
      return api({ url: "admin/uploadDataManagerFile", method: "post", ...payload });
    },
    async fetchReceiptDiscrepancies(category: string, origin: string, destination: string, pageIndex: number) {
      const misShipped = category === "TransferOrderMisshipped";
      const response = await api({
        url: "oms/dataDocumentView",
        method: "POST",
        data: {
          dataDocumentId: "InvReportReceivingDiscrepancy",
          customParametersMap: {
            orderTypeId: "TRANSFER_ORDER",
            orderItemSeqId_op: "empty",
            ...(misShipped ? { shipmentId_op: "empty" } : { orderItemSeqId_not: "Y" }),
            ...(destination ? { facilityId: destination } : {}),
            orderByField: "-datetimeReceived,receiptId",
            pageIndex,
            pageSize,
          },
        },
      });
      if(commonUtil.hasError(response) || !Array.isArray(response.data?.entityValueList)) {throw new Error("Failed to load receipts");}
      const receipts: any[] = response.data.entityValueList;
      const matching = receipts.map(receipt => ({
        ...receipt, varianceQuantity: Number(receipt.quantityAccepted || 0) - Number(receipt.orderedQuantity || 0),
      })).filter(line => misShipped || (category === "TransferOrderOverReceived" ? line.varianceQuantity > 0 : line.varianceQuantity < 0));
      if(!matching.length) {return { rows: [], hasMore: receipts.length === pageSize };}
      // Receipts identify the destination. The transfer ship group owns the origin.
      const ids = [...new Set(matching.map(line => line.orderId))];
      const orders = await api({
        url: "oms/orders", method: "GET", params: { orderId: ids.join(","), orderId_op: "in", pageSize: ids.length },
      });
      if(commonUtil.hasError(orders) || !Array.isArray(orders.data)) {throw new Error("Failed to load receipt orders");}
      const groups = new Map<string, any[]>(orders.data.map((order: any) => [order.orderId, order.shipGroups || []]));
      const rows = matching.map(line => {
        const shipGroups = groups.get(line.orderId) || [];
        const shipGroup = shipGroups.find(group => group.orderFacilityId === line.facilityId);

        return { ...line, originFacilityId: shipGroup?.facilityId };
      }).filter(line => !origin || line.originFacilityId === origin);

      return { rows, hasMore: receipts.length === pageSize };
    },
    async findTransferOrders(append = false) {
      if(append && (this.isFetching || !this.hasMoreOrders)) {return;}
      // A new search owns a fresh result list. A late page must never append to its replacement.
      if(!append) {this.orders = [];}
      const results = this.orders;
      this.isFetching = true;
      try {
        const resp = await api({
          url: "oms/transferOrders",
          method: "GET",
          params: {
            ...this.appliedFilters,
            orderBy: this.sort,
            pageSize,
            limit: pageSize,
            pageIndex: Math.ceil(results.length / pageSize),
            fieldsToSelect: "orderId,orderName,facilityId,orderFacilityId,orderStatusId,orderStatusDesc,orderDate,orderExternalId",
          },
        });
        if(this.orders !== results) {return;}
        if(commonUtil.hasError(resp)) {throw resp.data;}
        const page = resp.data?.orders || [];
        results.push(...page);
        // Some instances report only this page's size in ordersCount.
        this.hasMoreOrders = page.length > 0 && (page.length === pageSize || Number(resp.data?.ordersCount) > results.length);
      } catch (error) {
        if(this.orders === results && !append) {this.hasMoreOrders = false;}
        logger.error(error);
      } finally {
        if(this.orders === results) {this.isFetching = false;}
      }
    },
    replaceAppliedFilters(filters: Partial<OrderFilters> = {}) {
      this.filters = { ...defaultFilters, ...filters };
    },
    setFilter(field: keyof OrderFilters, value: string) {
      this.filters[field] = value;

      return this.findTransferOrders();
    },
    clearFilters() {
      this.replaceAppliedFilters();

      return this.findTransferOrders();
    },
    toggleSort() {
      this.sort = this.sort === "orderDate desc" ? "orderDate asc" : "orderDate desc";

      return this.findTransferOrders();
    },
    async fetchOrderDetails(orderId: string) {
      this.missingOrderId = "";
      this.current = { items: [] };
      const current = this.current;
      const [details, receipts, shipments] = await Promise.all([
        readTransferOrder(orderId),
        api({ url: `poorti/transferOrders/${orderId}/receipts`, method: "GET" }),
        api({ url: "poorti/transferShipments", method: "GET", params: { orderId, shipmentStatusId: "SHIPMENT_SHIPPED" } }),
      ]);
      if(this.current !== current) {return;}
      if(details === null) {
        this.missingOrderId = orderId;

        return;
      }
      for(const response of [details, receipts, shipments]) {
        if(commonUtil.hasError(response)) {throw response.data;}
      }
      const order = details.data?.order;
      if(order?.orderId !== orderId) {throw new Error("Transfer order not found");}
      const items = (order.items || []).map((item: any) => ({
        ...item, shippedQty: item.totalIssuedQuantity, receivedQty: item.totalReceivedQuantity,
      }));
      const receiptsByDate: Record<string, any[]> = {};
      for(const receipt of receipts.data || []) {
        if(receipt.datetimeReceived) {(receiptsByDate[receipt.datetimeReceived] ||= []).push(receipt);}
      }
      const [addresses] = await Promise.all([
        useProductStore().fetchFacilityAddresses([order.facilityId, order.orderFacilityId]),
        useProductCatalogStore().fetchProducts(items.map((item: any) => item.productId)),
      ]);
      if(this.current !== current) {return;}
      Object.assign(current, order, {
        items, shipGroupSeqId: items[0]?.shipGroupSeqId, receipts: receiptsByDate, shipments: shipments.data?.shipments || [],
        originFacility: addresses?.find((address: any) => address.facilityId === order.facilityId),
        destinationFacility: addresses?.find((address: any) => address.facilityId === order.orderFacilityId),
      });
    },
  },
});
