import { api, commonUtil, translate } from "@common";
import { alertController } from "@ionic/vue";
import { ref } from "vue";
import Actions from "@/authorization/actions";
import { useSalesOrder } from "@/composables/useSalesOrder";
import { useUserStore } from "@/store/user";
import { type PurchaseAction, permitsTransition } from "@/utils/purchaseOrders";

export interface PurchaseOrderRow {
  orderId: string;
  orderName?: string;
  supplierName?: string;
  facilityName?: string;
  productStoreId?: string;
  orderStatusId: string;
  orderStatusDesc: string;
  orderDate: number;
  estimatedDeliveryDate?: number;
}
export interface PurchaseLine {
  orderItemSeqId: string;
  productId: string;
  itemDescription?: string;
  quantity: number;
  cancelQuantity?: number;
  unitPrice?: number;
  statusId: string;
  itemStatusDesc?: string;
  estimatedDeliveryDate?: number;
}
interface PurchaseOrder {
  orderId: string;
  orderName?: string;
  externalId?: string;
  statusId: string;
  orderStatusDesc: string;
  orderDate: number;
  originFacilityId?: string;
  facilityId?: string;
  supplierName?: string;
  supplierPartyId?: string;
  currencyUom?: string;
  items: PurchaseLine[];
}
interface Receipt {
  receiptId: string;
  orderItemSeqId: string;
  orderId: string;
  productId: string;
  quantityAccepted: number;
  quantityRejected: number;
  datetimeReceived: number;
  receivedByUserLoginId?: string;
}
const path = "oms/purchaseOrders";
const detailPath = (id: string) => `${path}/${encodeURIComponent(id)}`;
const pageSize = 20;
const revision = ref(0);
export function usePurchaseOrders() {
  const user = useUserStore();
  const { fetchOrderSummaries } = useSalesOrder();
  const busy = ref(false);
  const failures = ref<{ id: string; reason: string }[]>([]);

  async function find(params: { keyword: string; orderStatusId: string; facilityId: string; orderBy: string }, pageIndex: number) {
    const resp = await api({ url: path, method: "get", params: { ...params, pageIndex, limit: pageSize } });
    if(commonUtil.hasError(resp) || !Array.isArray(resp.data?.orders)) {throw new Error(translate("Could not load purchase orders."));}

    const orders = resp.data.orders as PurchaseOrderRow[];
    const summaries = await fetchOrderSummaries(orders.map(order => order.orderId));

    return {
      rows: orders.map(order => ({ ...order, facilityName: summaries[order.orderId]?.facilityName, supplierName: summaries[order.orderId]?.supplierName })),
      total: Number(resp.data.totalOrdersCount),
    };
  }

  async function detail(id: string): Promise<PurchaseOrder> {
    const resp = await api({ url: detailPath(id), method: "get" });
    if(commonUtil.hasError(resp)) {throw new Error(translate("Could not load the purchase order."));}
    const order = resp.data?.order;
    if(order?.orderId !== id || order.orderTypeId !== "PURCHASE_ORDER" || !Array.isArray(order.items)) {
      throw new Error(translate("Purchase order not found."));
    }

    return order;
  }

  async function receipts(id: string, firstOnly = false): Promise<Receipt[]> {
    const limit = firstOnly ? 1 : 100;
    const rows: Receipt[] = [];
    for(let pageIndex = 0; ; pageIndex++) {
      const resp = await api({ url: `${detailPath(id)}/receipts`, method: "get", params: { pageSize: limit, pageIndex, orderByField: "receiptId" } });
      if(commonUtil.hasError(resp) || !Array.isArray(resp.data)) {throw new Error(translate("Could not load receipts."));}
      rows.push(...resp.data);
      if(resp.data.length < limit || firstOnly) {return rows;}
    }
  }

  async function changeStatus(ids: string[], action: PurchaseAction, reload: () => Promise<void>) {
    if(!ids.length || busy.value || !user.hasPermission(Actions.APP_PURCHASE_ORDER_UPDATE)) {return;}
    busy.value = true;
    try {
      const cancel = action.status === "ORDER_CANCELLED";
      const alert = await alertController.create({
        header: translate(cancel ? "Cancel purchase orders" : "Approve purchase orders"),
        message: cancel ? translate("Cancel the selected purchase orders ({count}) and their open lines?", { count: ids.length })
          : translate("Approve the selected purchase orders ({count}) and their open lines?", { count: ids.length }),
        buttons: [{ text: translate("Go back"), role: "cancel" }, { text: translate(action.label), role: "confirm" }],
      });
      await alert.present();
      if((await alert.onDidDismiss()).role !== "confirm") {return;}
      failures.value = [];
      for(const id of ids) {
        try {
          const current = await detail(id);
          if(!permitsTransition(action, current.statusId)) {throw new Error(translate("The order status no longer allows this action."));}
          if(cancel && (await receipts(id, true)).length) {throw new Error(translate("This order already has a receipt."));}
          const resp = await api({ url: `${detailPath(id)}/status`, method: "post", data: { statusId: action.status, setItemStatus: true } });
          if(commonUtil.hasError(resp)) {throw new Error(commonUtil.getErrorMessage(resp) || translate("Could not update the order."));}
        } catch (error) {
          failures.value.push({ id, reason: commonUtil.getErrorMessage(error) || translate("Could not update the order.") });
        }
      }
      if(failures.value.length < ids.length) {revision.value++;}
      await commonUtil.showToast(translate("Updated {updated} of {total} purchase orders.", { updated: ids.length - failures.value.length, total: ids.length }));
      await reload();
    } finally {
      busy.value = false;
    }
  }

  return { find, detail, receipts, changeStatus, failures, busy, revision };
}
