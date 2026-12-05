import { api, commonUtil, logger } from "@common";
import { defineStore } from "pinia";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";
import { useUtilStore } from "@/store/util";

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

export const useOrderStore = defineStore("order", {
  state: () => ({
    orders: [] as any[],
    hasMoreOrders: false,
    isFetching: false,
    filters: { ...defaultFilters },
    sort: "orderDate desc",
    current: {} as any,
  }),
  getters: {
    appliedFilters: state => Object.fromEntries(Object.entries(state.filters).filter(([, value]) => value)),
    hasFilters(): boolean {
      return Object.keys(this.appliedFilters).length > 0;
    },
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
  },
});
