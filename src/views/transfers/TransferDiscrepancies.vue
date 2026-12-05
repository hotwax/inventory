<template>
  <ion-page>
    <ion-menu side="end" type="overlay" menu-id="discrepancy-filter" content-id="discrepancy-filter-content">
      <ion-header>
        <ion-toolbar>
          <ion-title>{{ translate("Filters") }}</ion-title>
          <ion-buttons slot="end">
            <ion-button @click="menuController.close('discrepancy-filter')">
              {{ translate("Done") }}
            </ion-button>
          </ion-buttons>
        </ion-toolbar>
      </ion-header>
      <ion-content>
        <DiscrepancyFilters
          v-model:selected-tab="selectedTab"
          v-model:origin-facility-id="originFacilityId"
          v-model:destination-facility-id="destinationFacilityId"
          :facilities="facilities"
          prefix="discrepancy-filter"
        />
      </ion-content>
    </ion-menu>

    <ion-header :translucent="true">
      <ion-toolbar>
        <ion-menu-button slot="start" />
        <ion-title>{{ translate("Discrepancies") }}</ion-title>
        <ion-buttons slot="end">
          <ion-menu-button menu="discrepancy-filter" class="mobile-only">
            <ion-icon :icon="filterOutline" />
          </ion-menu-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content id="discrepancy-filter-content">
      <div class="find">
        <aside class="filters">
          <DiscrepancyFilters
            v-model:selected-tab="selectedTab"
            v-model:origin-facility-id="originFacilityId"
            v-model:destination-facility-id="destinationFacilityId"
            :facilities="facilities"
            prefix="discrepancies"
          />
        </aside>

        <main class="ion-content-scroll-host">
          <div v-if="isLoading && !discrepancies.length" data-testid="discrepancies-loading" class="empty-state">
            <ion-spinner name="crescent" />
            <p>{{ translate("Fetching discrepancies...") }}</p>
          </div>
          <div v-else-if="!discrepancies.length && !loadError && !isScrollable" class="empty-state">
            <ion-icon :icon="checkmarkCircleOutline" color="success" />
            <p>{{ translate("No discrepancies found for this category.") }}</p>
          </div>
          <div v-else>
            <div v-for="item in discrepancies" :key="item.receiptId" class="list-item" :data-testid="`discrepancy-row-${item.orderId}`" @click="viewOrder(item.orderId)">
              <ion-item lines="none">
                <ion-label>
                  {{ item.orderName || item.orderId }}
                  <p>{{ item.orderId }}</p>
                </ion-label>
              </ion-item>
              <ion-item lines="none">
                <ion-thumbnail slot="start">
                  <Image :src="catalog.getProduct(item.productId)?.mainImageUrl" />
                </ion-thumbnail>
                <ion-label class="ion-text-wrap">
                  {{ catalog.primaryIdentifier(item.productId) }}
                  <p>{{ catalog.secondaryIdentifier(item.productId) }}</p>
                </ion-label>
              </ion-item>
              <ion-chip outline>
                <ion-icon :icon="sendOutline" />
                <ion-label>{{ item.originFacilityName || seed.facilityName(item.originFacilityId) }}</ion-label>
              </ion-chip>
              <ion-chip outline>
                <ion-icon :icon="downloadOutline" />
                <ion-label>{{ item.destinationFacilityName || seed.facilityName(item.destinationFacilityId || item.facilityId) }}</ion-label>
              </ion-chip>
              <ion-label>
                {{ formatDate(item.orderDate || item.datetimeReceived) }}
              </ion-label>
              <ion-label class="ion-text-end">
                <ion-badge :color="selectedTab === 'TransferOrderUnderReceived' ? 'danger' : 'warning'">
                  {{ item.varianceQuantity ?? item.quantityAccepted }}
                </ion-badge>
              </ion-label>
            </div>
          </div>
          <div v-if="loadError || (!isLoading && isScrollable && !discrepancies.length)" class="ion-padding">
            <p>{{ loadError ? translate("Could not load receipts.") : translate("No matching discrepancies on this page of receipts.") }}</p>
            <ion-button fill="outline" @click="loadPage()">
              {{ loadError ? translate("Retry") : translate("Search more receipts") }}
            </ion-button>
          </div>
          <ion-infinite-scroll v-if="isScrollable && discrepancies.length && !loadError" data-testid="discrepancies-infinite-scroll" threshold="100px" @ion-infinite="loadMoreDiscrepancies($event)">
            <ion-infinite-scroll-content loading-spinner="crescent" :loading-text="translate('Loading')" />
          </ion-infinite-scroll>
        </main>
      </div>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common";
import { useSeedData } from "@common/db";
import { IonBadge, IonButton, IonButtons, IonChip, IonContent, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonItem, IonLabel, IonMenu, IonMenuButton, IonPage, IonSpinner, IonThumbnail, IonTitle, IonToolbar, menuController, onIonViewWillEnter } from "@ionic/vue";
import { checkmarkCircleOutline, downloadOutline, filterOutline, sendOutline } from "ionicons/icons";
import { ref, watch } from "vue";
import DiscrepancyFilters from "@/components/DiscrepancyFilters.vue";
import Image from "@/components/Image.vue";
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import router from "@/router";
import { useOrderStore } from "@/store/order";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";

import { useUserStore } from "@/store/user";

const seed = useSeedData();
const productStore = useProductStore();

const selectedTab = ref("TransferOrderOverReceived");
const originFacilityId = ref("");
const destinationFacilityId = ref("");
const discrepancies = ref<any[]>([]);
const isLoading = ref(false);
const isScrollable = ref(true);
const orderStore = useOrderStore();
const userStore = useUserStore();

const catalog = useProductCatalogStore();
const { storeFacilities: facilities } = useInventoryFacilities(() => productStore.currentProductStore.productStoreId);

const loadError = ref(false);
let nextPage = 0;
let request = 0;

async function loadPage(reset = false) {
  if(!reset && isLoading.value) {return;}
  if(reset) {
    discrepancies.value = [];
    nextPage = 0;
    isScrollable.value = false;
  }
  const active = ++request;
  const page = nextPage;
  isLoading.value = true;
  loadError.value = false;
  try {
    const { rows, hasMore } = await orderStore.fetchReceiptDiscrepancies(selectedTab.value, originFacilityId.value, destinationFacilityId.value, page);
    if(active !== request) {return;}
    discrepancies.value.push(...rows);
    nextPage = page + 1;
    isScrollable.value = hasMore;
    await catalog.fetchProducts(rows.map(row => row.productId));
  } catch (error) {
    if(active === request) {loadError.value = true;}
    logger.error("Failed to load receipts", error);
  } finally {
    if(active === request) {isLoading.value = false;}
  }
}

async function loadMoreDiscrepancies(event: CustomEvent) {
  try {
    await loadPage();
  } finally {
    await (event.target as EventTarget & { complete: () => Promise<void> }).complete();
  }
}

onIonViewWillEnter(() => loadPage(true));
watch([selectedTab, originFacilityId, destinationFacilityId], () => loadPage(true));

const formatDate = (date: any) => {
  if(!date) {return "-";}

  return commonUtil.formatUtcDate(date, userStore.current.userTimeZone, "dd MMM yyyy");
};


const viewOrder = (orderId: string) => {
  if(orderId) {
    router.push(`/transfers/orders/${orderId}`);
  }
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
  height: 50vh;
}

.empty-state ion-icon {
  font-size: 72px;
  margin-bottom: var(--spacer-base);
}

.empty-state p {
  color: var(--ion-color-medium);
  max-width: 400px;
}

.list-item {
  --columns-desktop: 6;
  --columns-tablet: 6;
  gap: var(--spacer-sm);
  border-bottom: var(--border-medium);
  padding-inline-end: var(--spacer-sm);
  transition: background-color .3s ease;
  cursor: pointer;
}


.list-item ion-item {
  width: 100%;
}

main > div{
  cursor: pointer;
}

.find {
  height: 100%;
  grid-template-rows: auto auto 1fr;
}

.find main {
  height: 100%;
  overflow-y: auto;
  padding-bottom: var(--spacer-lg);
}

.filters h1 {
  margin: 0;
  font-size: 24px;
  font-weight: 600;
}

@media (min-width: 991px) {
  .find {
    margin: 0;
    height: 100%;
    grid-template-rows: auto 1fr;
    display: grid;
    grid-template-columns: 350px 1fr;
    grid-template-areas: "aside main";
  }

  .find .filters {
    grid-area: aside;
    border-right: var(--border-medium);
    margin-inline-start: var(--spacer-xl);
    padding-block-start: var(--spacer-xl);
  }

  .find main {
    grid-area: main;
    height: 100%;
    overflow-y: scroll;
    padding-inline-start: var(--spacer-xl);
    padding-block-start: var(--spacer-xl);
  }

  .list-item {
    padding-inline-end: var(--spacer-xl);
  }
}
</style>
