<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-menu-button slot="start" /><ion-title>{{ t("Transfer Dashboard") }}</ion-title>
        <ion-buttons slot="end">
          <ion-button
            data-testid="dashboard-refresh-btn"
            :aria-label="t('Refresh')"
            @click="load"
          >
            <ion-icon slot="icon-only" :icon="refreshOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-item>
        <ion-select v-model="productStoreId" data-testid="dashboard-store-select" :label="t('Product Store')" interface="popover">
          <ion-select-option value="">
            {{ t("All") }}
          </ion-select-option>
          <ion-select-option v-for="s in productStores" :key="s.productStoreId" :value="s.productStoreId">
            {{
              s.storeName || s.productStoreId
            }}
          </ion-select-option>
        </ion-select>
      </ion-item>
      <ion-progress-bar v-if="loading" type="indeterminate" :aria-label="t('Loading reports')" />
      <ion-item
        v-if="currentFailed || receivingFailed"
        role="alert"
      >
        <ion-label>{{ t("The complete report could not be loaded.") }}</ion-label><ion-button slot="end" @click="load">
          {{ t("Retry") }}
        </ion-button>
      </ion-item>
      <ion-grid v-if="current">
        <ion-row>
          <ion-col
            size="12"
            size-lg="6"
          >
            <ion-card>
              <ion-card-header>
                <ion-card-title>{{ t("Open transfers by stage") }}</ion-card-title><ion-card-subtitle>
                  {{
                    t("Current orders in each queue. An order can have items in more than one stage.")
                  }}
                </ion-card-subtitle>
              </ion-card-header>
              <ReportBars :rows="stageRows" interactive test-prefix="dashboard-stage-" @drill-down="openStage" />
            </ion-card>
          </ion-col>
          <ion-col
            size="12"
            size-lg="6"
          >
            <ion-card>
              <ion-card-header>
                <ion-card-title>{{ t("Unreceived units by destination") }}</ion-card-title><ion-card-subtitle>
                  {{
                    t("Age since dispatch for transfers that require receipt. Partial receipts reduce the balance.")
                  }}
                </ion-card-subtitle>
              </ion-card-header>
              <ReportBars v-if="ageRows.length" :rows="ageRows" />
              <ion-card-content v-else>
                {{ t("No dated shipments with outstanding units.") }}
              </ion-card-content>
              <ion-card-content v-if="current.unknownDispatch">
                {{ current.unknownDispatch }} {{ t("outstanding units have no dispatch date.") }}
              </ion-card-content>
            </ion-card>
          </ion-col>
        </ion-row>
      </ion-grid>
      <section ref="receiving" aria-labelledby="receiving-title">
        <ion-card>
          <ion-card-header>
            <ion-card-title id="receiving-title">
              {{ t("Receiving discrepancies") }}
            </ion-card-title>
            <ion-card-subtitle>
              {{
                t("Check completed receipts for differences between shipped and received quantities. Dates refer to dispatch.")
              }}
            </ion-card-subtitle>
          </ion-card-header>
          <ion-card-content>
            <ion-segment v-model="dispatchWindow" :aria-label="t('Dispatch period')">
              <ion-segment-button v-for="w in [2, 6, 12]" :key="w" :value="String(w)">
                <ion-label>{{ t("{weeks} weeks", { weeks: w }) }}</ion-label>
              </ion-segment-button>
              <ion-segment-button value="custom">
                <ion-label>{{ t("Custom") }}</ion-label>
              </ion-segment-button>
            </ion-segment>
            <ReportPeriodFields v-if="dispatchWindow === 'custom'" v-model:from="from" v-model:through="through" />
            <p v-else>
              {{ t("Dispatched {from} through {through}", { from, through }) }}
            </p>
            <p v-if="!period" role="alert">
              {{ t("Choose a valid date range.") }}
            </p>
            <ion-item lines="none">
              <ion-select v-model="issueType" :label="t('Discrepancy Type')" interface="popover">
                <ion-select-option value="">
                  {{ t("All") }}
                </ion-select-option>
                <ion-select-option v-for="(label, key) in issueLabels" :key="key" :value="key">
                  {{ label }}
                </ion-select-option>
              </ion-select>
            </ion-item>
            <ion-row>
              <ion-col
                size="12"
                size-md="6"
              >
                <FacilityFilterItem
                  v-model:facility-id="origin"
                  :facilities="facilities"
                  :disabled-facility-id="dest"
                  :label="t('Origin')"
                  data-testid="discrepancies-origin-select"
                />
              </ion-col>
              <ion-col
                size="12"
                size-md="6"
              >
                <FacilityFilterItem
                  v-model:facility-id="dest"
                  :facilities="facilities"
                  :disabled-facility-id="origin"
                  :label="t('Destination')"
                  data-testid="discrepancies-destination-select"
                />
              </ion-col>
            </ion-row>
          </ion-card-content>
          <ion-card-content v-if="excluded.length">
            {{ excluded.length }} {{ t("finalized lines excluded because receipt attribution is uncertain.") }}
          </ion-card-content>
          <ion-card-content v-if="result" role="status" data-testid="receiving-summary">
            <p v-if="!finalized.length">
              {{ t("No finalized shipment lines for these filters.") }}
            </p>
            <p v-else-if="!affected.length">
              {{ t("No matching discrepancies. Finalized lines checked: {count}.", { count: finalized.length }) }}
            </p>
            <p v-else>
              {{ t("Shipment lines with a matching discrepancy: {affected} of {total} finalized.", { affected: affected.length, total: finalized.length }) }}
            </p>
          </ion-card-content>
          <ion-list v-if="affected.length">
            <ion-item
              v-for="e in affected.slice(0, detailLimit)"
              :key="JSON.stringify([e.line.orderId, e.line.orderItemSeqId, e.line.shipmentId, e.line.shipmentItemSeqId])"
              detail
              :router-link="lineHref(e.line)"
              :data-testid="'discrepancy-row-' + e.line.orderId"
            >
              <ion-label class="ion-text-wrap">
                <h2>{{ catalog.primaryIdentifier(e.line.productId) || e.line.productId }}</h2>
                <p>{{ t("From {origin} to {destination}", { origin: name(e.line.originFacilityId || ""), destination: name(e.line.destinationFacilityId || "") }) }}</p>
                <p>{{ t("Order {order}, line {line}", { order: e.line.orderName || e.line.orderId, line: e.line.orderItemSeqId }) }}</p>
                <p>{{ t("Shipment") }} {{ e.line.shipmentId }}</p>
                <p>{{ t("{shipped} shipped, {accepted} accepted", { shipped: e.shipped, accepted: e.accepted }) }}</p>
              </ion-label>
              <div slot="end">
                <p v-for="issue in issues(e)" :key="issue.label">
                  {{ issue.label }} {{ issue.value }}
                </p>
              </div>
            </ion-item>
            <ion-button v-if="affected.length > detailLimit" fill="clear" @click="detailLimit += 20">
              {{ t("Show more lines") }}
            </ion-button>
          </ion-list>
        </ion-card>
        <ion-card v-if="openIssues.length">
          <ion-card-header>
            <ion-card-title>{{ t("Exceptions on open shipments") }}</ion-card-title>
            <ion-card-subtitle>{{ t("These receipts already show an exception. Shortages are assessed when receiving is final.") }}</ion-card-subtitle>
          </ion-card-header>
          <ion-list>
            <ion-item v-for="e in openIssues" :key="JSON.stringify([e.line.orderId, e.line.orderItemSeqId, e.line.shipmentId, e.line.shipmentItemSeqId])" detail :router-link="lineHref(e.line)">
              <ion-label class="ion-text-wrap">
                {{ e.line.orderName || e.line.orderId }}<p>{{ t("Product ID") }} {{ e.line.productId }}</p>
                <p>{{ t("From {origin} to {destination}", { origin: name(e.line.originFacilityId || ""), destination: name(e.line.destinationFacilityId || "") }) }}</p><p v-for="issue in issues(e)" :key="issue.label">
                  {{ issue.label }} {{ issue.value }}
                </p>
              </ion-label>
            </ion-item>
          </ion-list>
        </ion-card>
        <ion-card v-if="unmatched.length">
          <ion-card-header>
            <ion-card-title>{{ t("Receipts needing a shipment match") }}</ion-card-title>
            <ion-card-subtitle>
              {{
                t("Received during this period. Excluded from finalized shipment lines until matched.")
              }}
            </ion-card-subtitle>
          </ion-card-header>
          <ion-item
            v-for="r in unmatched"
            :key="r.receiptId"
            :button="!!r.orderId"
            :detail="!!r.orderId"
            @click="r.orderId && openOrder(r.orderId)"
          >
            <ion-label>
              {{ t("Receipt") }} {{ r.receiptId }}
              <p>{{ t("Order") }} {{ r.orderId }}</p><p>{{ t("Product ID") }} {{ r.productId }}</p><p>{{ commonUtil.formatDateTimeValue(r.datetimeReceived) }}</p>
              <p>{{ t("{accepted} accepted, {rejected} rejected", { accepted: r.quantityAccepted || 0, rejected: r.quantityRejected || 0 }) }}</p>
            </ion-label>
          </ion-item>
        </ion-card>
      </section>
    </ion-content>
  </ion-page>
</template>
<script setup lang="ts">
import { commonUtil, translate as t } from "@common";
import { useLiveEntity, useSeedData } from "@common/db";
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonMenuButton,
  IonPage,
  IonProgressBar,
  IonRow,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToolbar,
  onIonViewDidEnter
} from "@ionic/vue";
import { refreshOutline } from "ionicons/icons";
import { computed, nextTick, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import ReportBars from "@/components/analytics/ReportBars.vue";
import ReportPeriodFields from "@/components/analytics/ReportPeriodFields.vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import { useTransferDashboard } from "@/composables/useTransferDashboard";
import { inventoryDb } from "@/db/inventoryDb";
import { useOrderStore } from "@/store/order";
import { useProductCatalogStore } from "@/store/productCatalog";
import { type ShipmentLine, ageBuckets } from "@/utils/transferAnalytics";
import { STAGES } from "@/utils/transferDashboard";

const { result, current, currentFailed, receivingFailed, loading, load, productStoreId, from, through, period, setWeeks } = useTransferDashboard();
const seed = useSeedData();
const { records: productStores } = useLiveEntity(inventoryDb.tables.productStores);
const { facilities } = useInventoryFacilities();
const router = useRouter(),
  route = useRoute(),
  orderStore = useOrderStore();
const origin = ref(""),
  dest = ref(""),
  dispatchWindow = ref("6"),
  detailLimit = ref(20),
  receiving = ref<HTMLElement>();
const name = (id: string) => seed.facilityName(id) || t("Unknown facility");
const stageRows = computed(() =>
  STAGES.map((s) => {
    const dates = current.value?.stages[s.id],
      count = dates?.size || 0;
    const oldest = dates ? [...dates.values()].reduce((a, b) => Math.min(a, b), Infinity) : Infinity;

    return {
      id: s.id,
      label: t(s.label),
      metrics: [{ label: t("Orders"), value: count },
        ...(Number.isFinite(oldest) ? [{ label: s.id === "inTransit" ? t("Oldest dispatch") : t("Oldest order"),
          value: t("{count} days ago", { count: Math.max(0, Math.floor((Date.now() - oldest) / 86400000)) }) }] : [])],
      bars: [{ value: count, color: "primary" }]
    };
  }));
const ageRows = computed(() =>
  (current.value?.aging || []).map(([id, units]) => ({
    id,
    label: name(id),
    metrics: ageBuckets.map((b, i) => ({ label: t(b), value: units[i] })),
    bars: units.map((value, i) => ({ value, color: ["primary", "secondary", "warning", "danger"][i] }))
  })));
const issueLabels = computed(() => ({ short: t("Short"), over: t("Over"), rejected: t("Rejected"), wrong: t("Wrong item") }));
type Issue = keyof typeof issueLabels.value;
const issueType = ref<Issue | "">("");
const matchesFacility = (from?: string, to?: string) => (!origin.value || origin.value === from) && (!dest.value || dest.value === to);
const byFacility = (e: { line: ShipmentLine }) => matchesFacility(e.line.originFacilityId, e.line.destinationFacilityId);
const finalized = computed(() => result.value?.finalized.filter(byFacility) ?? []);
const excluded = computed(() => result.value?.excluded.filter(byFacility) ?? []);
const affected = computed(() => finalized.value.filter(e => issues(e).length).sort((a, b) => b.shippedAt! - a.shippedAt!));
const catalog = useProductCatalogStore();
watch(() => affected.value.slice(0, detailLimit.value).map(e => e.line.productId), ids => { void catalog.fetchProducts(ids); });
watch(dispatchWindow, value => { if(value !== "custom") {setWeeks(Number(value));} });
const unmatched = computed(() => (result.value?.unmatched || []).filter(r =>
  !origin.value && (!dest.value || r.facilityId === dest.value) && !issueType.value));
const openIssues = computed(() => (result.value?.openExceptions || []).filter(e =>
  matchesFacility(e.line.originFacilityId, e.line.destinationFacilityId) && (!issueType.value || e[issueType.value] > 0)));
function issues(l: Record<Issue, number>) {
  const keys = issueType.value ? [issueType.value] : Object.keys(issueLabels.value) as Issue[];

  return keys.filter(k => l[k]).map(k => ({ label: issueLabels.value[k], value: l[k] }));
}
watch([origin, dest, issueType, result], () => { detailLimit.value = 20; });
function lineHref(line: ShipmentLine) {
  return router.resolve({ name: "TransferOrderDetail", params: { orderId: line.orderId }, query: { orderItemSeqId: line.orderItemSeqId } }).href;
}
function openStage(id: string) {
  const s = STAGES.find((s) => s.id === id);
  if(s) {
    orderStore.replaceAppliedFilters({ ...s.listQuery, productStoreId: productStoreId.value });
    void router.push("/transfers/orders");
  }
}
function openOrder(id: string) {
  void router.push(`/transfers/orders/${ encodeURIComponent(id)}`);
}
function scrollToReceiving() {
  if(route.hash === "#receiving") {
    void nextTick(() => receiving.value?.scrollIntoView({ block: "start" }));
  }
}
onIonViewDidEnter(scrollToReceiving);
watch([() => route.hash, result], scrollToReceiving);
</script>
