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
        :model-value="orderStore.filters.orderName"
        :placeholder="translate('Search transfer orders')"
        search-test-id="transfers-search-input"
        @search="orderStore.setFilter('orderName', $event)"
        @clear="orderStore.clearFilters()"
      >
        <TransferFiltersContent />
      </FindFilterCard>
      <ion-progress-bar v-if="orderStore.isFetching" type="indeterminate" data-testid="transfers-loading" />
      <ion-item v-if="progress" lines="none" role="status">
        <ion-label>{{ translate("Processing transfer orders ({done}/{total})", progress) }}</ion-label>
      </ion-item>
      <ion-list v-if="failures.length" aria-live="polite" data-testid="transfer-status-failures">
        <ion-list-header>{{ translate("Orders that could not be updated") }}</ion-list-header>
        <ion-item v-for="failure in failures" :key="failure.id">
          <ion-label class="ion-text-wrap">
            {{ failure.id }}<p>{{ failure.reason }}</p>
          </ion-label>
        </ion-item>
      </ion-list>
      <ion-list class="find-results">
        <ion-list-header v-if="orderStore.orders.length" class="find-results-header">
          <ion-checkbox
            v-if="selectMode && userStore.hasPermission(Actions.APP_TRANSFER_ORDER_UPDATE)"
            :checked="allSelected"
            :indeterminate="someSelected && !allSelected"
            :aria-label="translate('Select all loaded transfer orders')"
            @ion-change="!busy && selectAll($event.detail.checked)"
          />
          <ion-label>{{ translate('{count} transfer orders loaded', { count: orderStore.orders.length }) }}</ion-label>
          <ResultSortPopover :model-value="orderStore.sort" :options="sortOptions" trigger-id="transfers-sort-btn" @update:model-value="orderStore.setSort" />
          <ion-button v-if="userStore.hasPermission(Actions.APP_TRANSFER_ORDER_UPDATE)" fill="clear" size="small" @click="!busy && toggleSelectMode()">
            {{ translate(selectMode ? 'Done' : 'Select') }}
          </ion-button>
        </ion-list-header>
        <ion-item v-if="selectMode && hint" lines="none">
          <ion-note class="ion-text-wrap" role="status" data-testid="transfer-selection-hint">
            {{ hint }}
          </ion-note>
        </ion-item>
        <EmptyState
          v-if="!orderStore.isFetching && !orderStore.orders.length"
          data-testid="transfers-empty"
          :icon="orderStore.hasFilters ? undefined : sendOutline"
          :title="orderStore.hasFilters ? translate('No transfer orders found for the applied filters.') : translate('No transfer orders found')"
          :message="orderStore.hasFilters ? '' : translate('No transfer orders were found in the system. Create a new transfer order to get started.')"
        >
          <template v-if="!orderStore.hasFilters" #actions>
            <ion-button fill="outline" @click="router.push('/transfers/create-order')">
              {{ translate("Create transfer order") }}
            </ion-button>
          </template>
        </EmptyState>
        <template v-else-if="orderStore.orders.length">
          <div
            v-for="order in orderStore.orders"
            :key="order.orderId"
            class="list-item order"
            :data-testid="`orders-row-${order.orderId}`"
            :role="selectMode ? undefined : 'link'"
            :tabindex="selectMode ? undefined : 0"
            @keydown.enter.self="!selectMode && openRow(order.orderId)"
            @click="openRow(order.orderId)"
          >
            <ion-item lines="none">
              <ion-checkbox
                v-if="selectMode"
                slot="start"
                :checked="selected.has(order.orderId)"
                :disabled="busy"
                :data-testid="`transfer-select-${order.orderId}`"
                :aria-label="translate('Select transfer order {id}', { id: order.orderId })"
                @click.stop
                @ion-change="setSelected(order.orderId, $event.detail.checked)"
              />
              <ion-label>
                {{ order.orderName }}
                <p>{{ order.orderId }}</p>
              </ion-label>
            </ion-item>
            <div class="order-route">
              <ion-chip v-if="order.facilityId" outline>
                <ion-icon :icon="sendOutline" />
                <ion-label>{{ seed.facilityName(order.facilityId) }}</ion-label>
              </ion-chip>
              <ion-chip v-if="order.orderFacilityId" class="destination" outline>
                <ion-icon :icon="downloadOutline" />
                <ion-label>{{ seed.facilityName(order.orderFacilityId) }}</ion-label>
              </ion-chip>
            </div>
            <div class="metadata">
              <ion-note>{{ translate("Created on") }} {{ commonUtil.formatUtcDate(order.orderDate, userStore.current.userTimeZone, "dd LLL yyyy") }}</ion-note>
              <ion-badge :color="commonUtil.getStatusColor(order.orderStatusId)">
                {{ order.orderStatusDesc }}
              </ion-badge>
            </div>
          </div>
        </template>
      </ion-list>
      <ion-infinite-scroll v-if="orderStore.hasMoreOrders" data-testid="transfers-infinite-scroll" threshold="100px" @ion-infinite="loadMoreOrders">
        <ion-infinite-scroll-content loading-spinner="crescent" :loading-text="translate('Loading')" />
      </ion-infinite-scroll>
      <ion-fab v-if="!selectMode" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button :aria-label="translate('Create transfer order')" @click="router.push('/transfers/create-order')">
          <ion-icon :icon="addOutline" />
        </ion-fab-button>
      </ion-fab>
    </ion-content>
    <BulkSelectionFooter v-if="selectMode" :count="selected.size" :disabled="busy" :actions="actions" :build-csv="buildCsv" filename="transfer-orders.csv" />
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, translate } from "@common";
import { useSeedData } from "@common/db";
import { IonBadge, IonButton, IonButtons, IonCheckbox, IonChip, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton, IonNote, IonPage, IonProgressBar, IonTitle, IonToolbar, onIonViewWillEnter, onIonViewWillLeave } from "@ionic/vue";
import type { InfiniteScrollCustomEvent } from "@ionic/vue";
import { addOutline, downloadOutline, sendOutline } from "ionicons/icons";
import { watch } from "vue";
import Actions from "@/authorization/actions";
import BulkSelectionFooter from "@/components/common/BulkSelectionFooter.vue";
import ResultSortPopover from "@/components/common/ResultSortPopover.vue";
import EmptyState from "@/components/EmptyState.vue";
import FindFilterCard from "@/components/FindFilterCard.vue";
import TransferFiltersContent from "@/components/TransferFiltersContent.vue";
import { useTransferOrderSelection } from "@/composables/useTransferOrderSelection";
import router from "@/router";
import { useOrderStore } from "@/store/order";

import { useUserStore } from "@/store/user";

const seed = useSeedData();
const sortOptions = [{ value: "orderDate desc", label: "Newest first" }, { value: "orderDate asc", label: "Oldest first" }];
const orderStore = useOrderStore();
const userStore = useUserStore();

const { selectMode, selected, allSelected, someSelected, selectAll, setSelected, toggleSelected, toggleSelectMode, exitSelectMode, actions, busy, progress, hint, failures, buildCsv } = useTransferOrderSelection();
watch([() => orderStore.appliedFilters, () => orderStore.sort], exitSelectMode);
onIonViewWillLeave(exitSelectMode);
onIonViewWillEnter(() => orderStore.findTransferOrders());

function openRow(orderId: string) {
  if(selectMode.value) {
    if(!busy.value) {toggleSelected(orderId);}
  } else {
    router.push(`/transfers/orders/${orderId}`);
  }
}

async function loadMoreOrders(event: InfiniteScrollCustomEvent) {
  await orderStore.findTransferOrders(true);
  await event.target.complete();
}
</script>

<style scoped>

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
