<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-menu-button slot="start" />
        <ion-title>{{ translate("Dashboard") }}</ion-title>
        <ion-buttons slot="end">
          <ion-button data-testid="dashboard-refresh-btn" :disabled="isLoading" @click="load()">
            <ion-icon slot="icon-only" :icon="refreshOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <main>
        <ion-item lines="none" class="store-filter">
          <ion-select data-testid="dashboard-store-select" :label="translate('Product Store')" interface="popover" :value="productStoreId" @ion-change="productStoreId = $event.detail.value; load()">
            <ion-select-option value="">
              {{ translate("All") }}
            </ion-select-option>
            <ion-select-option v-for="store in productStores" :key="store.productStoreId" :value="store.productStoreId">
              {{ store.storeName || store.productStoreId }}
            </ion-select-option>
          </ion-select>
          <ion-note v-if="refreshedAt" slot="end">
            {{ translate("Updated at", { time: formatTime(refreshedAt) }) }}
          </ion-note>
        </ion-item>

        <div v-if="hasError" class="empty-state">
          <p>{{ translate("Failed to load the dashboard.") }}</p>
          <ion-button fill="outline" @click="load()">
            {{ translate("Retry") }}
          </ion-button>
        </div>

        <template v-else>
          <section class="stages">
            <ion-card v-for="stage in stages" :key="stage.id" :data-testid="`dashboard-stage-${stage.id}`" button @click="openStage(stage)">
              <ion-card-header>
                <ion-card-subtitle>{{ translate(stage.label) }}</ion-card-subtitle>
                <ion-card-title>
                  <ion-skeleton-text v-if="isLoading && !refreshedAt" animated />
                  <template v-else>
                    {{ stage.count }}
                  </template>
                </ion-card-title>
              </ion-card-header>
              <ion-item lines="none">
                <ion-label>
                  <ion-text :color="stage.overdue ? 'danger' : 'medium'">
                    {{ translate("overdue", { count: stage.overdue, days: stage.overdueDays }) }}
                  </ion-text>
                  <p v-if="stage.oldestDays !== undefined">
                    {{ stage.oldestDays ? translate("Oldest", { days: stage.oldestDays }) : translate("Oldest is less than a day old") }}
                  </p>
                </ion-label>
                <ion-icon slot="end" :icon="chevronForwardOutline" color="medium" />
              </ion-item>
            </ion-card>
          </section>

          <section class="details">
            <ion-list data-testid="dashboard-attention-list">
              <ion-list-header>
                <ion-label>
                  {{ translate("Needs attention") }}
                  <p>{{ translate("Oldest overdue transfer orders in each stage") }}</p>
                </ion-label>
              </ion-list-header>
              <ion-item v-if="!attention.length && !isLoading" lines="none">
                <ion-icon slot="start" :icon="checkmarkCircleOutline" color="success" />
                <ion-label>{{ translate("Nothing is overdue.") }}</ion-label>
              </ion-item>
              <ion-item v-for="order in attention" :key="`${order.stageId}-${order.orderId}`" button :detail="false" @click="router.push(`/transfers/orders/${order.orderId}`)">
                <ion-label>
                  {{ order.orderName || order.orderId }}
                  <p>{{ translate(stageLabel(order.stageId)) }}</p>
                  <p>
                    {{ facilityName(order.originFacilityId) }}<template v-if="order.destinationFacilityId">
                      &rarr; {{ facilityName(order.destinationFacilityId) }}
                    </template>
                  </p>
                </ion-label>
                <ion-note slot="end">
                  {{ translate("days", { days: order.ageDays }) }}
                </ion-note>
              </ion-item>
            </ion-list>

            <ion-list data-testid="dashboard-location-list">
              <ion-list-header>
                <ion-label>
                  {{ translate("Open work by location") }}
                  <p>{{ translate("Approval and fulfillment at the origin, receipt at the destination") }}</p>
                </ion-label>
              </ion-list-header>
              <ion-item v-if="!backlog.length && !isLoading" lines="none">
                <ion-label>{{ translate("No open transfer orders.") }}</ion-label>
              </ion-item>
              <ion-item v-for="location in backlog.slice(0, 10)" :key="location.facilityId">
                <ion-label>
                  {{ facilityName(location.facilityId) }}
                  <p>{{ translate("Location backlog", { approval: location.approval, fulfillment: location.fulfillment, receipt: location.receipt }) }}</p>
                </ion-label>
                <ion-chip v-if="location.fulfillment" slot="end" outline @click="openLocation(location.facilityId, 'originFacilityId')">
                  <ion-icon :icon="sendOutline" />
                  <ion-label>{{ location.fulfillment }}</ion-label>
                </ion-chip>
                <ion-chip v-if="location.receipt" slot="end" outline @click="openLocation(location.facilityId, 'destinationFacilityId')">
                  <ion-icon :icon="downloadOutline" />
                  <ion-label>{{ location.receipt }}</ion-label>
                </ion-chip>
              </ion-item>
            </ion-list>
          </section>
        </template>
      </main>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonButton, IonButtons, IonCard, IonCardHeader, IonCardSubtitle, IonCardTitle, IonChip, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton, IonNote, IonPage, IonSelect, IonSelectOption, IonSkeletonText, IonText, IonTitle, IonToolbar, onIonViewWillEnter } from "@ionic/vue";
import { checkmarkCircleOutline, chevronForwardOutline, downloadOutline, refreshOutline, sendOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, ref } from "vue";
import { useTransferDashboard } from "@/composables/useTransferDashboard";
import router from "@/router";
import { useOrderStore } from "@/store/order";
import { useProductStore } from "@/store/productStore";
import { STAGES, StageDefinition, StageId } from "@/utils/transferDashboard";

const orderStore = useOrderStore();
const productStore = useProductStore();
const { attention, backlog, hasError, isLoading, refresh, refreshedAt, stages } = useTransferDashboard();

const productStoreId = ref("");
const productStores = computed(() => productStore.productStores);
const facilities = computed(() => productStore.facilities);

onIonViewWillEnter(async () => {
  await Promise.allSettled([productStore.fetchAllFacilities(), productStore.fetchAllProductStores(), load()]);
});

function load() {
  return refresh(productStoreId.value);
}

function facilityName(facilityId?: string) {
  if(!facilityId) {return "";}
  const facility = facilities.value?.find((facility: any) => facility.facilityId === facilityId);

  return facility?.facilityName || facilityId;
}

function stageLabel(stageId: StageId) {
  return STAGES.find((stage) => stage.id === stageId)?.label || stageId;
}

function formatTime(timestamp: number) {
  return DateTime.fromMillis(timestamp).toLocaleString(DateTime.TIME_SIMPLE);
}

// Opens the Transfers list with only this stage's filters (and the selected product store).
function openStage(stage: StageDefinition) {
  orderStore.replaceAppliedFilters({ ...stage.listQuery, productStoreId: productStoreId.value });
  router.push("/transfers/orders");
}

// Outbound opens the orders awaiting fulfillment at this origin, inbound the orders awaiting receipt here.
function openLocation(facilityId: string, filterName: "originFacilityId" | "destinationFacilityId") {
  const itemStatusId = filterName === "originFacilityId" ? "ITEM_PENDING_FULFILL" : "ITEM_PENDING_RECEIPT";
  orderStore.replaceAppliedFilters({ [filterName]: facilityId, itemStatusId, productStoreId: productStoreId.value });
  router.push("/transfers/orders");
}
</script>

<style scoped>
main {
  padding: var(--spacer-sm);
  padding-bottom: var(--spacer-3xl);
}

.store-filter {
  max-width: 560px;
}

.stages {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
}

.details {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(320px, 1fr));
  gap: var(--spacer-base);
  margin-top: var(--spacer-base);
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: var(--spacer-lg);
}
</style>
