import { api, commonUtil, logger, translate } from "@common";
import { defineStore } from "pinia";
import Actions from "@/authorization/actions";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";

import { useUserStore } from "@/store/user";
import { OrderActionValidator, type OrderStatusAction } from "@/utils/orderActionValidator";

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

export interface RouteTransfer {
  orderId: string;
  orderName?: string;
  orderDate?: number;
  orderStatusId: string;
  orderStatusDesc: string;
  shipGroupSeqId: string;
  facilityId: string;
  orderFacilityId: string;
}

export const containsActiveProduct = (items: { productId: string; statusId: string }[], id: string) =>
  items.some(item => item.productId === id && item.statusId !== "ITEM_CANCELLED");

type OrderFilters = typeof defaultFilters;

async function readTransferOrder(orderId: string) {
  try {
    const response = await api({ url: `oms/transferOrders/${encodeURIComponent(orderId)}`, method: "GET" });
    if(commonUtil.hasError(response)) {throw response.data;}
    const order = response.data?.order;
    if(order?.orderId !== orderId || !Array.isArray(order.items)) {throw new Error(translate("Could not verify transfer order details."));}

    return { ...order, items: order.items.map((item: any) => ({
      ...item, shippedQty: item.totalIssuedQuantity, receivedQty: item.totalReceivedQuantity,
    })) };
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

async function readTransferActivity(orderId: string) {
  const [receipts, shipments] = await Promise.all([
    api({ url: `poorti/transferOrders/${encodeURIComponent(orderId)}/receipts`, method: "GET" }),
    api({ url: "poorti/transferShipments", method: "GET", params: { orderId } }),
  ]);
  if(commonUtil.hasError(receipts) || !Array.isArray(receipts.data) || commonUtil.hasError(shipments) || !Array.isArray(shipments.data?.shipments)) {
    throw new Error(translate("Could not verify transfer order details."));
  }

  return { receipts: receipts.data, shipments: shipments.data.shipments, hasReceipts: !!receipts.data.length };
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
    async addProductLine(orderId: string, shipGroupSeqId: string, facilityId: string, productId: string, quantity: number) {
      const costs = await this.fetchProductsAverageCost([productId], facilityId);
      const item = { orderId, shipGroupSeqId, productId, quantity, unitPrice: costs[productId] ?? 0 };
      const response = await this.addOrderItem(item);
      if(commonUtil.hasError(response) || !response.data?.orderItemSeqId) {throw new Error(translate("Could not confirm the added order line. Check the transfer before trying again."));}

      return { ...item, statusId: "ITEM_CREATED", orderItemSeqId: response.data.orderItemSeqId };
    },
    async appendPlannedItem(target: RouteTransfer, move: { from: string; to: string; productId: string; quantity: number }) {
      if(!useUserStore().hasPermission(Actions.APP_TRANSFER_ORDER_UPDATE)) {throw new Error(translate("You do not have permission to update transfer orders."));}
      const order = await readTransferOrder(target.orderId);
      if(!order || !OrderActionValidator.canAddItems(order)) {throw new Error(translate("This transfer is no longer editable."));}
      if(!order.shipGroups?.some((g: RouteTransfer) => g.shipGroupSeqId === target.shipGroupSeqId && g.facilityId === move.from && g.orderFacilityId === move.to)) {
        throw new Error(translate("This transfer no longer matches the route."));
      }
      if(containsActiveProduct(order.items, move.productId)) {throw new Error(translate("This SKU is already on the transfer."));}

      return this.addProductLine(target.orderId, target.shipGroupSeqId, move.from, move.productId, move.quantity);
    },
    async openTransfersTo(destination: string, signal: AbortSignal): Promise<RouteTransfer[]> {
      const pages = await Promise.all(["ORDER_CREATED", "ORDER_APPROVED", "ORDER_HOLD"].map(async orderStatusId => {
        const rows: RouteTransfer[] = [];
        const pageSize = 100;
        for(let pageIndex = 0; ; pageIndex++) {
          const response = await api({ url: "oms/transferOrders/grouped", method: "GET", signal, params: {
            orderFacilityId: destination, orderStatusId, pageSize, pageIndex, orderByField: "-orderDate,orderId,shipGroupSeqId",
            fieldsToSelect: "orderId,orderName,orderDate,orderStatusId,orderStatusDesc,shipGroupSeqId,facilityId,orderFacilityId",
          } });
          const page = response.data?.orders;
          if(commonUtil.hasError(response) || !Array.isArray(page)) {throw new Error(translate("Could not load open transfers."));}
          rows.push(...page);
          if(page.length < pageSize) {return rows;}
        }
      }));

      return pages.flat();
    },
    createOrder(payload: any): Promise<any> {
      return api({ url: "oms/transferOrders", method: "post", data: payload });
    },
    async checkStatusAction(orderId: string, action: OrderStatusAction) {
      const order = await readTransferOrder(orderId);
      if(!order) {throw new Error(translate("Transfer order not found"));}
      let validation = OrderActionValidator.validateOrderAction(order, action);
      if(validation.needsDetails) {
        Object.assign(order, await readTransferActivity(orderId));
        validation = OrderActionValidator.validateOrderAction(order, action);
      }

      return { order, validation };
    },
    async applyStatusAction(orderId: string, action: OrderStatusAction) {
      if(!useUserStore().hasPermission(Actions.APP_TRANSFER_ORDER_UPDATE)) {throw new Error(translate("You do not have permission to update transfer orders."));}
      const { order, validation } = await this.checkStatusAction(orderId, action);
      if(!validation.allowed) {throw new Error(translate(validation.reason || "Could not verify transfer order details."));}
      const operation = action === "CANCEL" ? "cancel" : order.statusFlowId === "TO_Receive_Only" ? "approveWhFulfill" : "approve";
      const response = await api({ url: `oms/transferOrders/${encodeURIComponent(orderId)}/${operation}`, method: "POST" });
      if(commonUtil.hasError(response)) {throw response.data;}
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
    setSort(sort: string) {
      if(sort === this.sort) {return;}
      this.sort = sort;

      return this.findTransferOrders();
    },
    async fetchOrderDetails(orderId: string) {
      this.missingOrderId = "";
      this.current = { items: [] };
      const current = this.current;
      const [header, activity] = await Promise.allSettled([readTransferOrder(orderId), readTransferActivity(orderId)]);
      if(this.current !== current) {return;}
      if(header.status === "rejected") {throw header.reason;}
      const order = header.value;
      if(order === null) {
        this.missingOrderId = orderId;

        return;
      }
      if(activity.status === "rejected") {throw activity.reason;}
      const { receipts, shipments, hasReceipts } = activity.value;
      const { items } = order;
      const receiptsByDate: Record<string, any[]> = {};
      for(const receipt of receipts) {
        if(receipt.datetimeReceived) {(receiptsByDate[receipt.datetimeReceived] ||= []).push(receipt);}
      }
      const [addresses] = await Promise.all([
        useProductStore().fetchFacilityAddresses([order.facilityId, order.orderFacilityId]),
        useProductCatalogStore().fetchProducts(items.map((item: any) => item.productId)),
      ]);
      if(this.current !== current) {return;}
      Object.assign(current, order, {
        items, shipGroupSeqId: items[0]?.shipGroupSeqId, receipts: receiptsByDate, shipments, hasReceipts,
        originFacility: addresses?.find((address: any) => address.facilityId === order.facilityId),
        destinationFacility: addresses?.find((address: any) => address.facilityId === order.orderFacilityId),
      });
    },
  },
});
