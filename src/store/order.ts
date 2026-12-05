import { api, commonUtil, logger } from "@common";
import { defineStore } from "pinia";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";
import { useUtilStore } from "@/store/util";

interface OrderQueryState {
  orderName: string;
  productStoreId: string;
  originFacilityId: string;
  destinationFacilityId: string;
  orderStatusId: string;
  carrierPartyId: string;
  shipmentMethodTypeId: string;
  sort: string;
  statusFlowId: string;
  itemStatusId: string;
}

interface OrderState {
  searchGeneration: number;
  hasMoreOrders: boolean;
  orders: any[];
  ordersCount: number;
  query: OrderQueryState;
  current: any;
  orderReceipts: any[];
  isFetching: boolean;
}

export const useOrderStore = defineStore("order", {
  state: (): OrderState => ({
    searchGeneration: 0,
    hasMoreOrders: false,
    orders: [],
    ordersCount: 0,
    query: {
      orderName: "",
      productStoreId: "",
      originFacilityId: "",
      destinationFacilityId: "",
      orderStatusId: "",
      carrierPartyId: "",
      shipmentMethodTypeId: "",
      sort: "orderDate desc",
      statusFlowId: "",
      itemStatusId: "",
    },
    current: {},
    orderReceipts: [],
    isFetching: false,
  }),
  getters: {
    getOrders: (state) => state.orders,
    isScrollable: (state) => state.hasMoreOrders,
    getQuery: (state) => state.query,
    getCurrent: (state) => state.current,
    getCurrentOrder: (state) => state.current,
    getOrderReceipts: (state) => state.orderReceipts,
  },
  actions: {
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
    createTransferOrderShipment(payload: any): Promise<any> {
      return api({ url: "poorti/transferShipments", method: "post", data: payload });
    },
    shipTransferOrderShipment(payload: any): Promise<any> {
      return api({ url: `poorti/transferShipments/${payload.shipmentId}/ship`, method: "post", data: payload });
    },
    receiveTransferOrder(payload: any): Promise<any> {
      return api({ url: `poorti/transferOrders/${payload.orderId}/receipts`, method: "post", data: payload });
    },
    closeFulfillment(payload: any): Promise<any> {
      return api({ url: `poorti/transferOrders/${payload.orderId}/closeFulfillment`, method: "POST", data: payload });
    },
    uploadTransferOrders(payload: any): Promise<any> {
      return api({ url: "admin/uploadDataManagerFile", method: "post", ...payload });
    },
    async fetchDiscrepancies(payload: any): Promise<any> {
      // Query InvReportReceivingDiscrepancy DataDocument on Moqui instances
      const customParametersMap: Record<string, any> = {};
      if(payload.originFacilityId) {customParametersMap.originFacilityId = payload.originFacilityId;}
      if(payload.destinationFacilityId) {customParametersMap.facilityId = payload.destinationFacilityId;}
      const resp: any = await api({
        url: "oms/dataDocumentView",
        method: "POST",
        data: {
          dataDocumentId: "InvReportReceivingDiscrepancy",
          pageSize: Number(payload.viewSize) || 20,
          pageIndex: Number(payload.viewIndex) || 0,
          customParametersMap,
        },
      });
      const rows = (resp?.data?.entityValueList || []).map((row: any) => {
        const ordered = Number(row.orderedQuantity ?? 0);
        const accepted = Number(row.quantityAccepted ?? 0);
        const varianceQuantity = accepted - ordered;

        return {
          ...row,
          destinationFacilityId: row.destinationFacilityId || row.facilityId,
          varianceQuantity,
        };
      });
      const filtered = rows.filter((row: any) => {
        if(payload.varianceQuantity_op === "greater") {return row.varianceQuantity > 0;}
        if(payload.varianceQuantity_op === "less") {return row.varianceQuantity < 0;}

        return row.varianceQuantity !== 0;
      });

      return { status: 200, data: { discrepancies: filtered } };
    },
    async fetchMisShippedItems(payload: any): Promise<any> {
      try {
        return await api({ url: "poorti/transferOrders/misShippedItems", method: "GET", params: payload });
      } catch {
        return { status: 200, data: { misShippedItems: [] } };
      }
    },
    fetchTransferOrders(params: any = {}) {
      return this.findTransferOrders({
        pageSize: params.pageSize ?? 20,
        pageIndex: params.pageIndex ?? 0,
      });
    },
    async findTransferOrders(params: any) {
      let resp: any;
      let ordersList = [] as any[];
      let ordersCount = 0;
      let hasMore = false;

      const newSearch = Number(params.pageIndex || 0) === 0;
      if(newSearch) {
        this.searchGeneration++;
        this.isFetching = true;
      } else if(this.isFetching) {
        return;
      }
      const generation = this.searchGeneration;

      const payload = {
        orderBy: this.query.sort,
        pageSize: Number(params.pageSize) || 20,
        limit: Number(params.pageSize) || 20,
        pageIndex: params.pageIndex,
        fieldsToSelect: "orderId,orderName,facilityId,orderFacilityId,orderStatusId,orderStatusDesc,orderDate,orderExternalId",
      } as any;

      Object.entries(this.query).forEach(([fieldName, fieldValue]) => {
        if(fieldValue != null && fieldValue !== "" && fieldName !== "sort") {
          payload[fieldName] = fieldValue;
        }
      });

      try {
        resp = await api({ url: "oms/transferOrders", method: "GET", params: payload });
        if(!commonUtil.hasError(resp)) {
          const orders = resp.data?.orders || [];
          ordersList = payload.pageIndex > 0 ? this.orders.concat(orders) : orders;
          // Some OMS versions return the size of this page as ordersCount.
          ordersCount = Math.max(Number(resp.data?.ordersCount) || 0, ordersList.length);
          hasMore = orders.length === payload.limit || ordersCount > ordersList.length;
        } else {
          throw resp.data;
        }
      } catch (error) {
        logger.error(error);
      }

      if(generation !== this.searchGeneration) {return;}
      this.hasMoreOrders = hasMore;
      this.updateOrdersList({ orders: ordersList, ordersCount });

      if(!params.pageIndex || params.pageIndex == 0) {this.isFetching = false;}

      return resp;
    },
    replaceAppliedFilters(filters: Partial<OrderQueryState>) {
      const sort = this.query.sort;
      Object.keys(this.query).forEach((fieldName) => {
        if(fieldName !== "sort") {(this.query as Record<string, any>)[fieldName] = "";}
      });
      Object.assign(this.query, filters, { sort });
    },
    async updateAppliedFilters({ value, filterName }: { value: any; filterName: string }) {
      (this.query as Record<string, any>)[filterName] = value;
      await this.findTransferOrders({ pageSize: import.meta.env.VITE_VIEW_SIZE || 20, pageIndex: 0 });
    },
    async fetchOrderDetails(orderId: string) {
      let orderDetail = {} as any;
      let orderResp: any;
      try {
        this.current = { ...this.current, isFetching: true, loadedItems: 0, totalItems: 0 };
        orderResp = await api({ url: `/oms/transferOrders/${orderId}`, method: "get" });

        if(!commonUtil.hasError(orderResp)) {
          orderDetail = orderResp.data.order || {};
          orderDetail = {
            ...orderDetail,
            shipGroupSeqId: orderDetail.items?.[0]?.shipGroupSeqId,
          };

          const shipmentReceiptResp = await api({ url: `poorti/transferOrders/${orderId}/receipts`, method: "GET", params: { orderId } });
          if(!commonUtil.hasError(shipmentReceiptResp) && shipmentReceiptResp.data?.length) {
            orderDetail.receipts = shipmentReceiptResp.data.reduce((groups: any, receipt: any) => {
              if(!receipt?.datetimeReceived) {return groups;}
              const key = receipt.datetimeReceived;
              (groups[key] ||= []).push(receipt);

              return groups;
            }, {});
          }

          const shipmentResp = await api({ url: "poorti/transferShipments", method: "get", params: { orderId, shipmentStatusId: "SHIPMENT_SHIPPED" } });
          if(!commonUtil.hasError(shipmentResp)) {
            orderDetail = {
              ...orderDetail,
              shipments: shipmentResp.data?.shipments || [],
            };
          }

          if(orderDetail.items && Array.isArray(orderDetail.items)) {
            orderDetail.items = orderDetail.items.map((item: any) => ({
              ...item,
              shippedQty: item.totalIssuedQuantity,
              receivedQty: item.totalReceivedQuantity,
            }));
          }

          const utilStore = useUtilStore();
          const product = useProductCatalogStore();
          const productStore = useProductStore();
          const [facilityAddresses] = await Promise.allSettled([
            productStore.fetchFacilityAddresses([orderDetail.facilityId, orderDetail.orderFacilityId]),
            utilStore.fetchStoreCarrierAndMethods(orderDetail.productStoreId),
          ]);

          if(facilityAddresses.status === "fulfilled" && facilityAddresses.value?.length) {
            facilityAddresses.value.forEach((address: any) => {
              if(address.facilityId === orderDetail.facilityId) {
                orderDetail.originFacility = address;
              } else {
                orderDetail.destinationFacility = address;
              }
            });
          }

          const uniqueProductIds = [...new Set((orderDetail.items || []).map((item: any) => item.productId))] as string[];
          const totalProducts = uniqueProductIds.length;
          this.current = { ...orderDetail, isFetching: true, loadedItems: 0, totalItems: totalProducts };

          const productIds = [...uniqueProductIds];
          const batchSize = 250;
          const productIdBatches = [] as string[][];
          while(productIds.length) {
            productIdBatches.push(productIds.splice(0, batchSize));
          }

          let loadedProducts = 0;
          await Promise.allSettled(productIdBatches.map(async (batchIds) => {
            await product.fetchProducts(batchIds);
            loadedProducts += batchIds.length;
            this.current = { ...orderDetail, isFetching: true, loadedItems: loadedProducts, totalItems: totalProducts };
          }),);

          this.current = { ...orderDetail, isFetching: false };
        } else {
          throw orderResp.data;
        }
      } catch (error: any) {
        this.current = { ...this.current, isFetching: false };
        logger.error("error", error);

        return Promise.reject(error);
      }
    },
    updateCurrent(payload: any) {
      this.current = payload;
    },
    updateOrdersList(payload: { orders: any[]; ordersCount: number }) {
      this.orders = payload.orders;
      this.ordersCount = payload.ordersCount;
    },
    clearOrderState() {
      this.$reset();
    },
    async fetchOrderReceipts(orderId: string) {
      const payload = {
        orderId,
        orderByField: "-datetimeReceived",
        pageSize: Number(import.meta.env.VITE_VIEW_SIZE) || 20,
      };
      let resp: any;
      try {
        resp = await api({ url: `poorti/transferOrders/${payload.orderId}/receipts`, method: "GET", params: payload });
        if(!commonUtil.hasError(resp)) {
          this.orderReceipts = resp.data;
        } else {
          throw resp.data;
        }
      } catch (error: any) {
        this.orderReceipts = [];
        logger.error("error", error);

        return Promise.reject(error);
      }

      return resp;
    },
  },
});
