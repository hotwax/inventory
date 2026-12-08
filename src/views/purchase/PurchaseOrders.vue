<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button />
        </ion-buttons>
        <ion-title>{{ translate("Purchase orders") }}</ion-title>
        <ion-buttons slot="end">
          <ion-button :aria-label="translate('Refresh')" :disabled="loading || busy" @click="load()">
            <ion-icon slot="icon-only" :icon="refreshOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <FindFilterCard :model-value="filters.keyword" :placeholder="translate('Search by purchase order name or ID')" search-test-id="purchase-orders-search" @search="filters.keyword = $event" @clear="clear">
        <FacilityFilterItem v-model:facility-id="filters.facilityId" :label="translate('Receiving facility')" :facilities="facilities" />
        <ion-select v-model="filters.orderStatusId" :label="translate('Status')" fill="outline" label-placement="stacked" interface="popover">
          <ion-select-option value="">
            {{ translate("All") }}
          </ion-select-option>
          <ion-select-option v-for="status in seed.statusItemsByType('ORDER_STATUS')" :key="status.statusId" :value="status.statusId">
            {{ status.description }}
          </ion-select-option>
        </ion-select>
      </FindFilterCard>
      <ion-progress-bar v-if="loading" type="indeterminate" />
      <ion-item v-for="failure in failures" :key="failure.id">
        <ion-label role="alert">
          {{ failure.id }}<p>{{ failure.reason }}</p>
        </ion-label>
      </ion-item>
      <ion-list>
        <ion-list-header v-if="rows.length" class="find-results-header">
          <ion-checkbox
            v-if="selectMode && !busy"
            :checked="allSelected"
            :indeterminate="someSelected && !allSelected"
            :aria-label="translate('Select all loaded purchase orders')"
            @ion-change="selectAll($event.detail.checked)"
          />
          <ion-label>{{ translate('{loaded} of {total} purchase orders', { loaded: rows.length, total }) }}</ion-label>
          <ResultSortPopover v-model="filters.orderBy" :options="sortOptions" trigger-id="purchase-order-sort" />
          <ion-button v-if="!busy" fill="clear" size="small" @click="toggleSelectMode">
            {{ translate(selectMode ? 'Done' : 'Select') }}
          </ion-button>
        </ion-list-header>
        <ion-item
          v-for="row in rows"
          :key="row.orderId + (selectMode ? '-select' : '-open')"
          v-bind="selectMode ? {} : { routerLink: '/purchase-orders/' + encodeURIComponent(row.orderId) }"
          :button="selectMode"
          :detail="!selectMode"
          :data-testid="'purchase-order-row-' + row.orderId"
          @click="selectMode && !busy && setSelected(row.orderId, !selected.has(row.orderId))"
        >
          <ion-checkbox v-if="selectMode" slot="start" :checked="selected.has(row.orderId)" :disabled="busy" :aria-label="row.orderId" @click.stop @ion-change="setSelected(row.orderId, $event.detail.checked)" />
          <ion-label class="ion-text-wrap">
            {{ row.orderName || row.orderId }}<p v-if="row.orderName">
              {{ row.orderId }}
            </p>
            <p v-if="row.supplierName">
              {{ row.supplierName }}
            </p>
            <p v-if="row.facilityName">
              {{ row.facilityName }}
            </p>
          </ion-label>
          <ion-label class="purchase-date">
            {{ formatTransferDateTime(row.orderDate) }}<p>{{ translate("Ordered") }}</p>
          </ion-label>
          <ion-label v-if="row.estimatedDeliveryDate" class="purchase-date">
            {{ formatTransferDateTime(row.estimatedDeliveryDate) }}<p>{{ translate("Expected arrival") }}</p>
          </ion-label>
          <ion-badge slot="end" :color="commonUtil.getStatusColor(row.orderStatusId)">
            {{ row.orderStatusDesc }}
          </ion-badge>
        </ion-item>
      </ion-list>
      <EmptyState v-if="error" :title="error" role="alert">
        <template #actions>
          <ion-button fill="outline" @click="load(rows.length > 0)">
            {{ translate("Retry") }}
          </ion-button>
        </template>
      </EmptyState>
      <EmptyState v-else-if="!loading && !rows.length" :icon="fileTrayFullOutline" :title="translate('No purchase orders found')" />
      <ion-infinite-scroll v-if="rows.length && rows.length < total && !error" @ion-infinite="loadMore">
        <ion-infinite-scroll-content loading-spinner="crescent" />
      </ion-infinite-scroll>
    </ion-content>
    <BulkSelectionFooter v-if="selectMode" :count="selected.size" :disabled="busy" :actions="actions" :build-csv="buildCsv" filename="purchase-orders.csv" />
  </ion-page>
</template>
<script setup lang="ts">
import { commonUtil, translate } from "@common";
import { useSeedData } from "@common/db";
import { type InfiniteScrollCustomEvent, IonBadge, IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton, IonPage, IonProgressBar, IonSelect, IonSelectOption, IonTitle, IonToolbar, onIonViewWillEnter, onIonViewWillLeave } from "@ionic/vue";
import { fileTrayFullOutline, refreshOutline } from "ionicons/icons";
import Papa from "papaparse";
import { computed, reactive, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import Actions from "@/authorization/actions";
import BulkSelectionFooter from "@/components/common/BulkSelectionFooter.vue";
import ResultSortPopover from "@/components/common/ResultSortPopover.vue";
import EmptyState from "@/components/EmptyState.vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import FindFilterCard from "@/components/FindFilterCard.vue";
import { useFindSelection } from "@/composables/useFindSelection";
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import { type PurchaseOrderRow, usePurchaseOrders } from "@/composables/usePurchaseOrders";
import { useUserStore } from "@/store/user";
import { formatTransferDateTime } from "@/utils/dateTime";
import { permitsTransition, purchaseActions } from "@/utils/purchaseOrders";

const { facilities } = useInventoryFacilities();
const seed = useSeedData();
const user = useUserStore();
const { find, changeStatus, failures, busy, revision } = usePurchaseOrders();
const sortOptions = [{ value: "-orderDate,-orderId", label: "Newest first" }, { value: "orderDate,orderId", label: "Oldest first" }];
const defaults = { keyword: "", facilityId: "", orderStatusId: "", orderBy: sortOptions[0].value };
const route = useRoute();
const router = useRouter();
const queryValue = (key: string) => typeof route.query[key] === "string" ? String(route.query[key]) : "";
function routeFilters() {
  const sort = sortOptions.find(option => option.value === queryValue("orderBy"));

  return { keyword: queryValue("keyword"), facilityId: queryValue("facilityId"), orderStatusId: queryValue("orderStatusId"), orderBy: sort?.value || defaults.orderBy };
}
const keys = Object.keys(defaults) as (keyof typeof defaults)[];
const filters = reactive(routeFilters());
let loadedRevision = -1;
const rows = ref<PurchaseOrderRow[]>([]);
const total = ref(0);
const loading = ref(false);
const error = ref("");
let generation = 0;
let nextPage = 0;
const { selectMode, selected, allSelected, someSelected, selectAll, toggleSelectMode, setSelected, exitSelectMode } = useFindSelection(computed(() => rows.value.map(row => row.orderId)));
const selectedRows = computed(() => rows.value.filter(row => selected.value.has(row.orderId)));
const actions = computed(() => user.hasPermission(Actions.APP_PURCHASE_ORDER_UPDATE) && selectedRows.value.length
  ? purchaseActions.filter(action => selectedRows.value.every(row => permitsTransition(action, row.orderStatusId))).map(action => ({
    id: action.status, label: translate(action.label), destructive: action.status === "ORDER_CANCELLED",
    run: () => changeStatus(selectedRows.value.map(row => row.orderId), action, () => load()),
  })) : []);
function buildCsv() {
  return Papa.unparse(selectedRows.value.map(row => ({ orderId: row.orderId, orderName: row.orderName, status: row.orderStatusDesc, supplier: row.supplierName, facility: row.facilityName, orderDate: formatTransferDateTime(row.orderDate) })), { escapeFormulae: true });
}
async function load(append = false) {
  if(append && loading.value) {return;}
  const request = ++generation;
  if(!append) {rows.value = []; nextPage = 0; exitSelectMode();}
  loading.value = true;
  error.value = "";
  try {
    const result = await find({ ...filters }, nextPage);
    if(request !== generation) {return;}
    rows.value = append ? [...rows.value, ...result.rows] : result.rows;
    total.value = result.rows.length ? result.total : rows.value.length;
    loadedRevision = revision.value;
    nextPage++;
  } catch {
    if(request === generation) {error.value = translate("Could not load purchase orders.");}
  } finally {
    if(request === generation) {loading.value = false;}
  }
}
function clear() {Object.assign(filters, defaults);}
async function loadMore(event: InfiniteScrollCustomEvent) {
  try {await load(true);} finally {await event.target.complete();}
}
watch(filters, () => {
  if(route.name !== "PurchaseOrders") {return;}
  const query = { ...route.query };
  for(const key of keys) {
    if(filters[key] === defaults[key]) {delete query[key];} else {query[key] = filters[key];}
  }
  void router.replace({ query });
  failures.value = [];
  void load();
});
onIonViewWillEnter(() => {
  const restored = routeFilters();
  if(keys.some(key => restored[key] !== filters[key])) {
    Object.assign(filters, restored);
  } else if(loadedRevision !== revision.value || error.value) {
    void load();
  }
});
onIonViewWillLeave(exitSelectMode);
</script>

<style scoped>
@media (max-width: 575px) {
  .purchase-date { display: none; }
}
</style>
