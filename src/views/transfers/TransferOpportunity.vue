<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/transfers/plan" @click.capture="backToList" />
        </ion-buttons>
        <ion-title>{{ t("Transfer opportunity") }}</ion-title>
        <ion-buttons slot="end">
          <ion-button :aria-label="t('Refresh')" @click="load">
            <ion-icon slot="icon-only" :icon="refreshOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-progress-bar v-if="loading" type="indeterminate" :aria-label="t('Loading planning data')" />
      <ion-item v-if="failed" role="alert">
        <ion-label>{{ t("The complete report could not be loaded.") }}</ion-label>
        <ion-button slot="end" @click="load">
          {{ t("Retry") }}
        </ion-button>
      </ion-item>
      <template v-else-if="result && selected">
        <ion-card>
          <PlanningStyleHeader :name="selected.style.name" :facility="name(selected.pos.store.facilityId)" :photo="photoFor(selected.style)" />
          <ion-card-content>
            {{ result.period }}
            <p>{{ summary(selected.pos) }}</p>
            <p v-if="selected.pos.expectedReturns">
              {{ t("Expected customer returns at this store: {count} units across this style", { count: selected.pos.expectedReturns }) }}
            </p>
            <p>{{ t("Recently selling sizes with no available stock") }} {{ selected.pos.broken.join(", ") || t("None") }}</p>
          </ion-card-content>
          <ion-list>
            <ion-list-header>
              <ion-label>{{ t("Suggested moves") }}</ion-label>
            </ion-list-header>
            <ion-item v-for="m in selected.pos.moves" :key="m.productId">
              <ion-label class="ion-text-wrap">
                <h2>{{ m.size ? t("Size {size}", { size: m.size }) + " (" + m.sku + ")" : m.sku }}</h2>
                <p>{{ m.belowModel && m.brokenSize ? t("Below reorder point and broken size") : m.belowModel ? t("Below reorder point") : t("Broken size") }}</p>
                <p>{{ t("From {origin} to {destination}", { origin: name(m.from), destination: name(m.to) }) }}</p>
                <p>{{ t("Units sold at the destination in the last four weeks") }} {{ m.sold }}</p>
                <p v-if="m.model">
                  {{ t("Destination reorder point: {model}. On hand: {qoh}.", { model: m.model, qoh: m.qoh }) }}
                </p>
                <p>{{ t("Confirmed inbound: {count}", { count: m.inbound }) }}</p>
                <p>{{ t("Expected customer returns: {count} (excluded from supply)", { count: m.expectedReturns }) }}</p>
                <p>{{ t("Suggested quantity") }} {{ m.quantity }}</p>
                <p>{{ t("Source stock would change from {current} to {projected}", { current: m.sourceAtp, projected: m.sourceAtp - m.quantity }) }}</p>
                <p>{{ t("Destination stock would change from {current} to {projected}", { current: m.destinationAtp, projected: m.destinationAtp + m.quantity }) }}</p>
                <p v-if="m.sourceModel">
                  {{ t("Source reorder point: {count}", { count: m.sourceModel }) }}
                </p>
                <p v-if="m.hasDraft">
                  {{ t("An open transfer is awaiting approval for this SKU at the destination.") }}
                </p>
                <ion-button v-if="canCreate" :disabled="preparing || m.hasDraft" fill="outline" @click="draft(m)">
                  {{ t("Draft transfer order") }}
                </ion-button>
              </ion-label>
            </ion-item>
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
        <ion-card>
          <ion-card-header>
            <ion-card-title>{{ t("Stock across stores") }}</ion-card-title>
          </ion-card-header>
          <ion-item v-for="p in selected.style.positions" :key="p.store.facilityId">
            <ion-label class="ion-text-wrap">
              <h2>{{ name(p.store.facilityId) }}</h2>
              <p>{{ t("Available {available}, sold locally {sold}", { available: p.atp ?? t("Unknown"), sold: p.sold }) }}</p>
              <p>{{ summary(p) }}</p>
            </ion-label>
          </ion-item>
        </ion-card>
        <SizeRun :positions="selected.style.positions" />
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
import { IonBackButton, IonButton, IonButtons, IonCard, IonCardContent, IonCardHeader, IonCardTitle, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonPage, IonProgressBar, IonTitle, IonToolbar } from "@ionic/vue";
import { refreshOutline } from "ionicons/icons";
import { computed, ref } from "vue";
import Actions from "@/authorization/actions";
import PlanningMetrics from "@/components/analytics/PlanningMetrics.vue";
import PlanningStyleHeader from "@/components/analytics/PlanningStyleHeader.vue";
import SizeRun from "@/components/analytics/SizeRun.vue";
import { usePlanningPhotos, useTransferPlanning } from "@/composables/useTransferPlanning";
import router from "@/router";
import { useUserStore } from "@/store/user";
import { type Move, key } from "@/utils/transferPlanning";

const props = defineProps<{ styleId: string; facilityId: string; color?: string }>();
const { summary, result, loading, failed, load, prepareDraft } = useTransferPlanning();
const selected = computed(() => {
  const style = result.value?.styles.find((s) => s.id === key(props.styleId, props.color || ""));
  const pos = style?.positions.find((p) => p.store.facilityId === props.facilityId && (p.sold || p.shortages.length));

  return style && pos ? { style, pos } : undefined;
});
const photoFor = usePlanningPhotos(() => selected.value ? [selected.value.style] : []);
const preparing = ref(false);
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
