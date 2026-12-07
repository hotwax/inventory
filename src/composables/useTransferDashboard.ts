import { computed, ref } from "vue";
import { useDataDocument } from "@/composables/useDataDocument";
import { useReportData } from "@/composables/useReportData";
import { useReportPeriod } from "@/composables/useReportPeriod";
import {
  type Dispatch,
  type Receipt,
  type ShipmentLine,
  type StageItem,
  receivingSummary,
  reconcileTransfers,
  transferQueues,
} from "@/utils/transferAnalytics";

export function useTransferDashboard() {
  const { allRows, batches } = useDataDocument();
  const dates = useReportPeriod();
  const productStoreId = ref("");
  const scope = () => ({ ...(productStoreId.value ? { productStoreId: productStoreId.value } : {}), orderTypeId: "TRANSFER_ORDER" });
  const flow = () => ({ ...scope(), statusFlowId: "TO_Fulfill_And_Receive" });
  const dispatched = () => ({
    ...flow(),
    statusId: "SHIPMENT_SHIPPED,PURCH_SHIP_SHIPPED",
    statusId_op: "in",
    shipmentTypeId: "OUT_TRANSFER,IN_TRANSFER",
    shipmentTypeId_op: "in",
  });

  async function reconcile(orders: (string | undefined)[], signal: AbortSignal) {
    const [lines, receipts] = await Promise.all([
      batches<ShipmentLine>(
        "InvOpsTransferShipped",
        "orderId",
        orders,
        flow(),
        "orderId,orderItemSeqId,shipGroupSeqId,shipmentId,shipmentItemSeqId", signal
      ),
      batches<Receipt>("InvOpsTransferReceipts", "orderId", orders, flow(), "receiptId", signal),
    ]);
    const shipments = lines.map((l) => l.shipmentId);
    const [history, noOrder] = await Promise.all([
      batches<Dispatch>("InvOpsTransferDispatch", "shipmentId", shipments, dispatched(), "shipmentStatusId", signal),
      batches<Receipt>("InvOpsTransferReceipts", "shipmentId", shipments, { orderId_op: "empty" }, "receiptId", signal),
    ]);

    return reconcileTransfers(lines, [...receipts, ...noOrder], history);
  }

  const current = useReportData(productStoreId, async (signal) => {
    const items = await allRows<StageItem>(
      "InvOpsTransferStages",
      { ...scope(), itemStatus: "ITEM_CREATED,ITEM_PENDING_FULFILL,ITEM_PENDING_RECEIPT", itemStatus_op: "in" },
      "orderId,orderItemSeqId",
      signal
    );
    const orders = items.filter((i) => i.statusFlowId === "TO_Fulfill_And_Receive").map((i) => i.orderId);

    return transferQueues(items, await reconcile(orders, signal), dates.zone.value, Date.now());
  });
  const receiving = useReportData(
    () => [productStoreId.value, dates.period.value],
    async (signal) => {
      const p = dates.period.value;
      if(!p) {
        return;
      }
      const [recent, orphans] = await Promise.all([
        allRows<Dispatch>(
          "InvOpsTransferDispatch",
          { ...dispatched(), statusDate_from: p.from, statusDate_thru: p.thru },
          "shipmentStatusId",
          signal
        ),
        allRows<Receipt>(
          "InvOpsTransferReceipts",
          { ...scope(), shipmentId_op: "empty", datetimeReceived_from: p.from, datetimeReceived_thru: p.thru },
          "receiptId",
          signal
        ),
      ]);
      const orders = [...recent.map((d) => d.orderId), ...orphans.filter(r => r.statusFlowId === "TO_Fulfill_And_Receive").map(r => r.orderId)];

      const reconciled = await reconcile(orders, signal);
      // Receive-only orders have no dispatch. An unplanned receipt still needs review.
      reconciled.unmatched.push(...orphans.filter(r => r.statusFlowId !== "TO_Fulfill_And_Receive" && !r.orderItemSeqId));

      return receivingSummary(reconciled, p);
    }
  );

  return {
    ...dates,
    productStoreId,
    current: current.result,
    result: receiving.result,
    currentFailed: current.failed,
    receivingFailed: receiving.failed,
    loading: computed(() => current.loading.value || receiving.loading.value),
    load: () => Promise.all([current.load(), receiving.load()]),
  };
}
