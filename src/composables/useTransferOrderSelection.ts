import { commonUtil, logger, translate } from "@common";
import { alertController } from "@ionic/vue";
import Papa from "papaparse";
import { computed, ref, watch } from "vue";
import { useFindSelection } from "@/composables/useFindSelection";
import { useOrderStore } from "@/store/order";
import { type ActionValidationResult, OrderActionValidator, type OrderStatusAction } from "@/utils/orderActionValidator";

export function useTransferOrderSelection() {
  const store = useOrderStore();
  const selection = useFindSelection(computed(() => store.orders.map(o => o.orderId)));
  const rows = computed(() => store.orders.filter(o => selection.selected.value.has(o.orderId)));
  const busy = ref(false);
  const progress = ref<{ done: number; total: number }>();
  const failures = ref<{ id: string; reason: string }[]>([]);
  const checks = ref(new Map<string, ActionValidationResult>());
  const fromHeader = (row: { orderStatusId: string }, action: OrderStatusAction) => OrderActionValidator.validateOrderAction({ statusId: row.orderStatusId }, action);
  const eligibility = (row: { orderId: string; orderStatusId: string }, action: OrderStatusAction) => {
    const header = fromHeader(row, action);

    return header.needsDetails ? checks.value.get(row.orderId) ?? header : header;
  };

  // Read fulfillment facts only for selected orders whose header cannot settle cancellation.
  // A changed result set invalidates those facts. Submitting always rechecks the OMS.
  watch([() => store.orders, selection.selectMode], () => { checks.value = new Map(); });
  watch(rows, async (selected, _, onCleanup) => {
    let active = true;
    onCleanup(() => { active = false; });
    if(selected.some(row => fromHeader(row, "CANCEL").reason)) {return;}
    const pending = selected.filter(row => fromHeader(row, "CANCEL").needsDetails && !checks.value.has(row.orderId));
    for(let i = 0; active && i < pending.length; i += 4) {
      await Promise.all(pending.slice(i, i + 4).map(async ({ orderId }) => {
        let result: ActionValidationResult;
        try {
          result = (await store.checkStatusAction(orderId, "CANCEL")).validation;
        } catch (error) {
          logger.error(error);
          result = { allowed: false, reason: "Could not verify transfer order details." };
        }
        if(active) {checks.value.set(orderId, result);}
      }));
    }
  });
  const canApply = (action: OrderStatusAction) => rows.value.length > 0 && rows.value.every(row => eligibility(row, action).allowed);
  const hint = computed(() => {
    let checking = false;
    for(const row of rows.value) {
      const result = eligibility(row, "CANCEL");
      if(result.needsDetails) {checking = true;}
      if(!result.allowed && result.reason) {return `${row.orderName || row.orderId}: ${translate(result.reason)}`;}
    }

    return checking ? translate("Checking cancellation eligibility…") : "";
  });
  async function apply(action: OrderStatusAction) {
    if(busy.value || !canApply(action)) {return;}
    const orders = rows.value.slice();
    const approve = action === "APPROVE";
    busy.value = true;
    try {
      const alert = await alertController.create({
        header: approve ? translate("Approve transfer orders") : translate("Cancel transfer orders"),
        message: approve ? translate("Approve all {count} selected transfer orders?", { count: orders.length })
          : translate("Cancel all {count} selected transfer orders? This cannot be undone.", { count: orders.length }),
        buttons: [
          { text: translate("Go back"), role: "cancel" },
          { text: approve ? translate("Approve") : translate("Cancel orders"), role: "confirm" },
        ],
      });
      await alert.present();
      if((await alert.onDidDismiss()).role !== "confirm" || !canApply(action) || orders.length !== rows.value.length ||
        !orders.every(o => selection.selected.value.has(o.orderId))) {return;}
      failures.value = [];
      progress.value = { done: 0, total: orders.length };
      for(const order of orders) {
        try {
          await store.applyStatusAction(order.orderId, action);
        } catch (error) {
          logger.error(error);
          failures.value.push({ id: order.orderId, reason: commonUtil.getErrorMessage(error) || translate("Failed to update order status.") });
        }
        progress.value.done++;
      }
      await commonUtil.showToast(translate("Updated {updated} of {total} transfer orders.", { updated: orders.length - failures.value.length, total: orders.length }));
      selection.exitSelectMode();
      await store.findTransferOrders();
    } finally {
      progress.value = undefined;
      busy.value = false;
    }
  }
  const actions = computed(() => (["APPROVE", "CANCEL"] as const).filter(canApply).map(id => ({
    id, label: id === "APPROVE" ? translate("Approve orders") : translate("Cancel orders"), destructive: id === "CANCEL",
    run: () => apply(id),
  })));
  function buildCsv() {
    return Papa.unparse(rows.value.map(({ orderId, orderName, orderStatusDesc, facilityId, orderFacilityId }) =>
      ({ orderId, orderName, status: orderStatusDesc, facilityId, orderFacilityId })), { escapeFormulae: true });
  }

  return { ...selection, actions, hint, failures, busy, progress, buildCsv };
}
