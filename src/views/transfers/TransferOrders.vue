<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button />
        </ion-buttons>
        <ion-title>{{ translate("Transfer orders") }}</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <FindFilterCard
        :model-value="query.orderName"
        :placeholder="translate('Search transfer orders')"
        search-test-id="transfers-search-input"
        @search="updateAppliedFilters($event, 'orderName')"
        @clear="clearFilters"
      >
        <TransferFiltersContent />
      </FindFilterCard>
      <ion-progress-bar v-if="isFetchingOrders" type="indeterminate" data-testid="transfers-loading" />
      <ion-list class="find-results">
        <ion-list-header v-if="ordersList.length">
          <ion-label>{{ translate('Transfer orders') }} · {{ ordersList.length }}</ion-label>
          <ion-button fill="clear" size="small" data-testid="transfers-sort-btn" @click="updateAppliedFilters('', 'sort')">
            {{ translate("Created date") }}
            <ion-icon slot="end" :icon="arrowUpOutline" :class="{ rotate: query.sort === 'orderDate desc' }" />
          </ion-button>
        </ion-list-header>
        <div v-if="!isFetchingOrders && !ordersList.length" class="empty-state" data-testid="transfers-empty">
          <template v-if="isAnyFilterApplied">
            <p>{{ translate("No transfer orders found for the applied filters.") }}</p>
          </template>
          <template v-else>
            <ion-icon :icon="sendOutline" color="medium" />
            <h1>{{ translate("No transfer orders found") }}</h1>
            <p>{{ translate("No transfer orders were found in the system. Create a new transfer order to get started.") }}</p>
            <ion-button fill="outline" @click="router.push('/transfers/create-order')">
              {{ translate("Create transfer order") }}
            </ion-button>
          </template>
        </div>
        <template v-else-if="ordersList?.length">
          <div v-for="order in ordersList" :key="order.orderId" class="list-item order" :data-testid="`orders-row-${order.orderId}`" role="link" tabindex="0" @keydown.enter="router.push(`/transfers/orders/${order.orderId}`)" @click="router.push(`/transfers/orders/${order.orderId}`)">
            <ion-item lines="none">
              <ion-label>
                {{ order.orderName }}
                <p>{{ order.orderId }}</p>
              </ion-label>
            </ion-item>
            <div class="order-route">
              <ion-chip v-if="order.facilityId" outline>
                <ion-icon :icon="sendOutline" />
                <ion-label>{{ getFacilityName(order.facilityId) }}</ion-label>
              </ion-chip>
              <ion-chip v-if="order.orderFacilityId" class="destination" outline>
                <ion-icon :icon="downloadOutline" />
                <ion-label>{{ getFacilityName(order.orderFacilityId) }}</ion-label>
              </ion-chip>
            </div>
            <div class="metadata">
              <ion-note>{{ translate("Created on") }} {{ commonUtil.formatUtcDate(order.orderDate, userStore.getUserProfile.userTimeZone, "dd LLL yyyy") }}</ion-note>
              <ion-badge :color="commonUtil.getStatusColor(order.orderStatusId)">
                {{ order.orderStatusDesc }}
              </ion-badge>
            </div>
          </div>
        </template>
      </ion-list>
      <ion-infinite-scroll v-if="isScrollable" data-testid="transfers-infinite-scroll" threshold="100px" @ion-infinite="loadMoreOrders($event)">
        <ion-infinite-scroll-content loading-spinner="crescent" :loading-text="translate('Loading')" />
      </ion-infinite-scroll>
      <ion-fab slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button :aria-label="translate('Create transfer order')" @click="router.push('/transfers/create-order')">
          <ion-icon :icon="addOutline" />
        </ion-fab-button>
      </ion-fab>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, translate } from "@common";
import { IonBadge, IonButton, IonButtons, IonChip, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton, IonNote, IonPage, IonProgressBar, IonTitle, IonToolbar, onIonViewWillEnter } from "@ionic/vue";
import { addOutline, arrowUpOutline, downloadOutline, sendOutline } from "ionicons/icons";
import { computed } from "vue";
import FindFilterCard from "@/components/FindFilterCard.vue";
import TransferFiltersContent from "@/components/TransferFiltersContent.vue";
import router from "@/router";
import { useOrderStore } from "@/store/order";
import { useProductStore } from "@/store/productStore";
import { useUserStore } from "@/store/user";
import { useUtilStore } from "@/store/util";

const orderStore = useOrderStore();
const utilStore = useUtilStore();
const userStore = useUserStore();

const isFetchingOrders = computed(() => orderStore.isFetching);
const query = computed(() => orderStore.getQuery)
const ordersList = computed(() => orderStore.getOrders)
const isScrollable = computed(() => orderStore.isScrollable)

const pageSize = Number(import.meta.env.VITE_VIEW_SIZE) || 20;

const isAnyFilterApplied = computed(() => {
  const { orderName, productStoreId, originFacilityId, destinationFacilityId, orderStatusId, carrierPartyId, shipmentMethodTypeId, statusFlowId, itemStatusId } = query.value;

  return !!(orderName || productStoreId || originFacilityId || destinationFacilityId || orderStatusId || carrierPartyId || shipmentMethodTypeId || statusFlowId || itemStatusId);
})

onIonViewWillEnter(async () => {
  await Promise.allSettled([orderStore.findTransferOrders({ pageSize, pageIndex: 0 }), utilStore.fetchStatusDesc(), utilStore.fetchCarriersDetail(), utilStore.fetchShipmentMethodTypeDesc()])
})

async function updateAppliedFilters(value: string | boolean, filterName: string) {
  if(filterName === "sort") {value = query.value.sort === "orderDate desc" ? "orderDate asc" : "orderDate desc"}
  await orderStore.updateAppliedFilters({ value, filterName })
}

function clearFilters() {
  orderStore.replaceAppliedFilters({});

  return orderStore.findTransferOrders({ pageSize, pageIndex: 0 });
}

async function loadMoreOrders(event: any) {
  await orderStore.findTransferOrders({
    pageSize,
    pageIndex: Math.ceil(ordersList.value.length / pageSize)
  }).then(async () => {
    await event.target.complete();
  })
}

function getFacilityName(facilityId: string) {
  const facility = useProductStore().productStoreFacilities?.find((facility: any) => facility.facilityId === facilityId)

  return facility ? facility.facilityName || facility.facilityId : facilityId
}
</script>

<style scoped>

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: var(--spacer-lg);
}

.empty-state ion-icon {
  font-size: 72px;
  margin-bottom: var(--spacer-base);
}

.empty-state h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}

.empty-state p {
  color: var(--ion-color-medium);
  max-width: 400px;
  margin-bottom: var(--spacer-lg);
}

.rotate {
  transform: rotate(180deg);
}

.order {
  grid-template-columns: minmax(0, 1fr) auto;
  cursor: pointer;
}

.order .metadata {
  grid-column: -2 / -1;
  grid-row: 1;
}

.order .order-route {
  display: grid;
  grid-column: 1 / -1;
  grid-row: 2;
  width: 100%;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: var(--spacer-xs);
  justify-items: start;
  align-items: center;
}

.order-route ion-chip {
  max-width: 100%;
  height: auto;
  min-height: 32px;
  margin: 0;
}

.order-route .destination {
  grid-column: 2;
}

.order-route ion-label {
  white-space: normal;
}

.order-route ion-icon {
  flex-shrink: 0;
}

@container (min-width: 44rem) {
  .order {
    grid-template-columns: minmax(0, 1fr) minmax(0, 2fr) minmax(10rem, 1fr);
  }

  .order .order-route {
    grid-column: 2;
    grid-row: 1;
  }
}
</style>
