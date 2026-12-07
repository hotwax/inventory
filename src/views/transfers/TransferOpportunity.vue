<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/transfers/plan" @click.capture="backToList" />
        </ion-buttons>
        <ion-title>{{ t("Transfer opportunity") }}</ion-title>
        <ion-buttons slot="end">
          <ion-button :aria-label="t('Refresh')" @click="refresh">
            <ion-icon slot="icon-only" :icon="refreshOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-progress-bar v-if="loading" type="indeterminate" :aria-label="t('Loading planning data')" />
      <ion-item v-if="failed" role="alert">
        <ion-label>{{ t("The complete report could not be loaded.") }}</ion-label>
        <ion-button slot="end" @click="refresh">
          {{ t("Retry") }}
        </ion-button>
      </ion-item>
      <template v-else-if="result && selected">
        <ion-card>
          <PlanningStyleHeader :name="selected.style.name" :facility="name(selected.pos.store.facilityId)" :photo="photoFor(selected.style)" />
        </ion-card>
        <TransferMoveCard
          v-for="move in selected.pos.moves"
          :key="move.productId"
          :move="move"
          :origin="name(move.from)"
          :destination="name(move.to)"
          :period="result.period"
          :route="routeFor(move)"
          :locations-loading="locationsLoading"
          :locations-failed="locationsFailed"
          :transfers="(openTransfers || []).filter(o => o.facilityId === move.from && o.orderFacilityId === move.to)"
          :busy="preparing || loading"
          :loading="ordersLoading || (!openTransfers && !ordersFailed)"
          :failed="ordersFailed"
          @retry-locations="loadLocations"
          @retry="loadTransfers"
          @append="append(move, $event)"
          @draft="draft(move)"
        />
        <ion-card v-if="unfilled.length || !selected.pos.moves.length">
          <ion-list>
            <ion-item v-for="short in unfilled" :key="short.productId">
              <ion-label class="ion-text-wrap">
                <h2>{{ short.sku }}</h2>
                <p>{{ t("{count} units below reorder point with no available source", { count: short.gap }) }}</p>
                <p>{{ t("Confirmed inbound: {count}", { count: short.inbound }) }}</p>
                <p>{{ t("Expected customer returns: {count} (excluded from supply)", { count: short.expected }) }}</p>
              </ion-label>
            </ion-item>
            <ion-item v-if="!selected.pos.moves.length && !unfilled.length">
              <ion-label class="ion-text-wrap">
                {{
                  t(
                    "No store can supply a move after inbound orders and source stock protection are considered."
                  )
                }}
              </ion-label>
            </ion-item>
          </ion-list>
        </ion-card>
        <ion-accordion-group>
          <ion-accordion value="stores">
            <ion-item slot="header">
              <ion-label>{{ t("Stock across stores") }}</ion-label>
            </ion-item>
            <div slot="content">
              <ion-item v-for="p in selected.style.positions" :key="p.store.facilityId">
                <ion-label class="ion-text-wrap">
                  <h2>{{ name(p.store.facilityId) }}</h2>
                  <p>{{ t("Available {available}, sold locally {sold}", { available: p.atp ?? t("Unknown"), sold: p.sold }) }}</p>
                  <p>{{ summary(p) }}</p>
                </ion-label>
              </ion-item>
              <SizeRun :positions="selected.style.positions" />
            </div>
          </ion-accordion>
        </ion-accordion-group>
        <PlanningMetrics />
      </template>
      <ion-item v-else-if="result">
        <ion-label>{{ t("This opportunity is no longer in the current plan.") }}</ion-label>
      </ion-item>
    </ion-content>
  </ion-page>
</template>
<script setup lang="ts">
import { commonUtil, translate as t } from "@common";
import { IonAccordion, IonAccordionGroup, IonBackButton, IonButton, IonButtons, IonCard, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonProgressBar, IonTitle, IonToolbar, alertController } from "@ionic/vue";
import { refreshOutline } from "ionicons/icons";
import { computed, ref } from "vue";
import Actions from "@/authorization/actions";
import PlanningMetrics from "@/components/analytics/PlanningMetrics.vue";
import PlanningStyleHeader from "@/components/analytics/PlanningStyleHeader.vue";
import SizeRun from "@/components/analytics/SizeRun.vue";
import TransferMoveCard from "@/components/analytics/TransferMoveCard.vue";
import { useReportData } from "@/composables/useReportData";
import { useStoreLocations } from "@/composables/useStoreLocations";
import { usePlanningPhotos, useTransferPlanning } from "@/composables/useTransferPlanning";
import router from "@/router";
import { type RouteTransfer, useOrderStore } from "@/store/order";
import { useUserStore } from "@/store/user";
import { type Move, key } from "@/utils/transferPlanning";
import { routeBetween } from "@/utils/transferRoute";

const props = defineProps<{ styleId: string; facilityId: string; color?: string }>();
const { summary, result, loading, failed, load, canDraft, prepareDraft } = useTransferPlanning();
const selected = computed(() => {
  const style = result.value?.styles.find((s) => s.id === key(props.styleId, props.color || ""));
  const pos = style?.positions.find((p) => p.store.facilityId === props.facilityId && (p.sold || p.shortages.length));

  return style && pos ? { style, pos } : undefined;
});
const photoFor = usePlanningPhotos(() => selected.value ? [selected.value.style] : []);
const preparing = ref(false);
const orders = useOrderStore();
const { result: openTransfers, loading: ordersLoading, failed: ordersFailed, load: loadTransfers } =
  useReportData(() => props.facilityId, signal => orders.openTransfersTo(props.facilityId, signal));
const readLocations = useStoreLocations();
const routeStores = computed(() => [...new Set(selected.value?.pos.moves.flatMap(m => [m.from, m.to]))].sort());
const { result: locations, loading: locationsLoading, failed: locationsFailed, load: loadLocations } =
  useReportData(() => JSON.stringify(routeStores.value), signal => readLocations(routeStores.value, signal));
function routeFor(move: Move) {
  const from = locations.value?.get(move.from), to = locations.value?.get(move.to);

  return from && to ? routeBetween(from, to) : undefined;
}
function refresh() {
  void loadLocations();
  void loadTransfers();
  void load();
}
// Ionic's in-memory back stack is empty after refresh. The browser still owns the original list entry.
function backToList(event: Event) {
  if(window.history.state?.back === "/transfers/plan") {
    event.stopImmediatePropagation();
    event.preventDefault();
    router.back();
  }
}
const unfilled = computed(() => {
  const pos = selected.value?.pos;
  const suggested = new Set(pos?.moves.map((m) => m.productId));

  return pos?.shortages.filter((s) => !suggested.has(s.productId)) ?? [];
});
const user = useUserStore();
const canCreate = computed(() => user.hasPermission(Actions.APP_TRANSFER_ORDER_CREATE));
const name = (id: string) => result.value?.stores.find((s) => s.facilityId === id)?.facilityName || id;
async function append(m: Move, order: RouteTransfer) {
  if(preparing.value || !user.hasPermission(Actions.APP_TRANSFER_ORDER_UPDATE)) {return;}
  preparing.value = true;
  try {
    const alert = await alertController.create({
      header: t("Add to {order}", { order: order.orderId }),
      message: t("Add {quantity} × {sku} to the transfer from {origin} to {destination}?", { quantity: m.quantity, sku: m.sku, origin: name(m.from), destination: name(m.to) }),
      buttons: [{ text: t("Cancel"), role: "cancel" }, { text: t("Add to transfer"), role: "confirm" }],
    });
    await alert.present();
    if((await alert.onDidDismiss()).role !== "confirm") {return;}
    if(!await canDraft(m)) {throw new Error(t("This move has changed. Refresh the plan before drafting."));}
    await orders.appendPlannedItem(order, m);
    commonUtil.showToast(t("Added to transfer {order}.", { order: order.orderId }));
    refresh();
    await router.push({ name: "TransferOrderDetail", params: { orderId: order.orderId } });
  } catch (error) {
    commonUtil.showToast(error instanceof Error ? error.message : t("Could not verify this move. Try again."));
    refresh();
  } finally {
    preparing.value = false;
  }
}
async function draft(m: Move) {
  if(preparing.value || !selected.value || !canCreate.value) {
    return;
  }
  preparing.value = true;
  try {
    const outcome = await prepareDraft(m);
    if(outcome.plan) {
      await router.push({ name: "PlannedTransferOrder", state: { plan: outcome.plan } });
    } else {
      commonUtil.showToast(t(outcome.error));
    }
  } catch {
    commonUtil.showToast(t("Could not verify this move. Try again."));
  } finally {
    preparing.value = false;
  }
}
</script>
