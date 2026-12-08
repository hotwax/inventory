<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-menu-button slot="start" />
        <ion-title>{{ translate("Variances") }}</ion-title>
        <ion-buttons v-if="userStore.hasPermission(Actions.APP_INV_COUNT_ADMIN)" slot="end">
          <ion-button fill="clear" router-link="/variances/reasons">
            {{ translate("Manage variance reasons") }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <FindFilterCard
        :model-value="filters.physicalInventoryId"
        :placeholder="translate('Search by physical inventory ID')"
        search-test-id="variance-search"
        @search="setFilter('physicalInventoryId', $event)"
        @clear="clear"
      >
        <ProductFilterItem :product-id="filters.productId" test-id="variance-product" @update:product-id="setFilter('productId', $event)" />
        <FacilityFilterItem :facilities="facilities" :facility-id="filters.facilityId" data-testid="variance-facility" @update:facility-id="setFilter('facilityId', $event)" />
        <ion-select
          :value="filters.reasonEnumId"
          :label="translate('Reason')"
          fill="outline"
          label-placement="stacked"
          interface="popover"
          data-testid="variance-reason"
          @ion-change="setFilter('reasonEnumId', $event.detail.value)"
        >
          <ion-select-option value="">
            {{ translate("All") }}
          </ion-select-option>
          <ion-select-option v-if="reportDrill && filters.reasonEnumId && !reasons.some(r => r.value === filters.reasonEnumId)" :value="filters.reasonEnumId">
            {{ filters.reasonEnumId === "__unrecorded__" ? translate("No reason recorded") : seed.enumDescription(filters.reasonEnumId) }}
          </ion-select-option>
          <ion-select-option v-for="reason in reasons" :key="reason.value" :value="reason.value">
            {{ reason.label }}
          </ion-select-option>
        </ion-select>
        <ion-item lines="none" button detail data-testid="variance-user-login" @click="selectUser">
          <ion-label>{{ translate("User login") }}<p>{{ filters.userLoginId || translate("All users") }}</p></ion-label>
        </ion-item>
        <ion-input
          type="date"
          :label="translate('From date')"
          label-placement="stacked"
          fill="outline"
          :value="filters.createdStamp_from"
          :max="filters.createdStamp_thru || undefined"
          data-testid="variance-from"
          @ion-change="setFilter('createdStamp_from', String($event.detail.value || ''))"
        />
        <ion-input
          type="date"
          :label="translate('Through date')"
          label-placement="stacked"
          fill="outline"
          :value="filters.createdStamp_thru"
          :min="filters.createdStamp_from || undefined"
          data-testid="variance-through"
          @ion-change="setFilter('createdStamp_thru', String($event.detail.value || ''))"
        />
      </FindFilterCard>

      <p v-if="reasonMessage" class="ion-padding-horizontal" role="status" data-testid="variance-reasons-status">
        {{ reasonMessage }}
      </p>
      <p v-if="filters.reasonEnumId && !usingLegacy && !reportDrill" class="ion-padding-horizontal">
        {{ translate("On this OMS, use the physical inventory ID to find older variances that used a legacy reason code.") }}
      </p>
      <ion-progress-bar v-if="loading" type="indeterminate" data-testid="variance-loading" />
      <ion-list class="find-results variance-results" data-testid="variance-list">
        <ion-list-header v-if="rows.length" class="find-results-header">
          <ion-checkbox
            v-if="selectMode"
            :checked="allSelected"
            :indeterminate="someSelected && !allSelected"
            :aria-label="translate('Select all loaded variances')"
            @ion-change="selectAll($event.detail.checked)"
          />
          <ion-label>{{ translate('{count} variances loaded', { count: rows.length }) }}</ion-label>
          <ResultSortPopover :model-value="sort" :options="sortChoices" trigger-id="variance-sort" @update:model-value="changeSort" />
          <ion-button fill="clear" size="small" @click="toggleSelectMode">
            {{ translate(selectMode ? 'Done' : 'Select') }}
          </ion-button>
        </ion-list-header>
        <div v-for="row in rows" :key="rowId(row)" class="variance-row">
          <ion-checkbox
            v-if="selectMode"
            :checked="selected.has(rowId(row))"
            :aria-label="translate('Select variance {id} for {product}', { id: row.physicalInventoryId, product: row.sku || row.inventoryItemId })"
            @ion-change="setSelected(rowId(row), $event.detail.checked)"
          />
          <ion-item
            :button="!selectMode"
            :detail="false"
            lines="none"
            :aria-haspopup="selectMode ? undefined : 'dialog'"
            @click="selectMode ? toggleSelected(rowId(row)) : openDetails(row)"
          >
            <div class="list-item">
              <ion-label>
                {{ row.sku || row.productId || row.inventoryItemId }}
                <p>{{ row.physicalInventoryId }}</p>
              </ion-label>
              <ion-label>{{ seed.facilityName(row.facilityId) || '—' }}<p>{{ translate("Facility") }}</p></ion-label>
              <ion-label>{{ varianceReason(row) }}<p>{{ translate("Reason") }}</p></ion-label>
              <ion-label>{{ signedUnits(row.quantityOnHandVar) }}<p>{{ translate("Quantity change") }}</p></ion-label>
              <ion-label class="metadata">
                {{ commonUtil.formatDateTimeValue(row.createdStamp) || '—' }}<p>{{ recordedBy(row) }}</p>
              </ion-label>
            </div>
          </ion-item>
        </div>
      </ion-list>
      <div v-if="failure" class="ion-padding ion-text-center" role="alert" data-testid="variance-error">
        <p>{{ failure === "missing" ? translate("Variances are not configured on this OMS.") : translate("Could not load variances from this OMS.") }}</p>
        <ion-button fill="outline" data-testid="variance-retry" @click="retry">
          {{ translate("Retry") }}
        </ion-button>
      </div>
      <p v-else-if="invalidDates" class="ion-padding ion-text-center" role="alert">
        {{ translate("From date must be on or before through date.") }}
      </p>
      <p v-else-if="!loading && !rows.length" class="ion-padding ion-text-center" data-testid="variance-empty">
        {{ translate("No matching variances") }}
      </p>
      <ion-infinite-scroll v-if="hasMore && !failure" @ion-infinite="loadMore">
        <ion-infinite-scroll-content />
      </ion-infinite-scroll>
    </ion-content>
    <BulkSelectionFooter v-if="selectMode" :count="selected.size" :disabled="loading || !!failure" :build-csv="buildCsv" filename="inventory-variances.csv" />
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, translate } from "@common";
import { useSeedData } from "@common/db";
import type { InfiniteScrollCustomEvent } from "@ionic/vue";
import { IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonInfiniteScroll, IonInfiniteScrollContent, IonInput, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton, IonPage, IonProgressBar, IonSelect, IonSelectOption, IonTitle, IonToolbar, modalController, onIonViewWillEnter } from "@ionic/vue";
import Papa from "papaparse";
import { computed, watch } from "vue";
import { useRoute } from "vue-router";
import Actions from "@/authorization/actions";
import BulkSelectionFooter from "@/components/common/BulkSelectionFooter.vue";
import ResultSortPopover from "@/components/common/ResultSortPopover.vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import FindFilterCard from "@/components/FindFilterCard.vue";
import ProductFilterItem from "@/components/ProductFilterItem.vue";
import UserLoginSearchModal from "@/components/UserLoginSearchModal.vue";
import VarianceDetailModal from "@/components/VarianceDetailModal.vue";
import { useFindSelection } from "@/composables/useFindSelection";
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import { type Variance, useVarianceFind } from "@/composables/useVarianceFind";
import { useVarianceReasons } from "@/composables/useVarianceReasons";
import { useUserStore } from "@/store/user";

const { openReport, reportDrill, rows, filters, sort, sortOptions, setSort, setUser, failure, loading, hasMore, invalidDates, load, setFilter, clear, recordedBy, retry } = useVarianceFind();
const { facilities } = useInventoryFacilities();
const seed = useSeedData();
const userStore = useUserStore();
const { reasons, reasonMessage, usingLegacy } = useVarianceReasons();

const rowId = (row: Variance) => JSON.stringify([row.physicalInventoryId, row.inventoryItemId]);
const { selectMode, selected, allSelected, someSelected, selectAll, setSelected, toggleSelected, toggleSelectMode, exitSelectMode } =
  useFindSelection(computed(() => rows.value.map(rowId)));
const sortChoices = Object.entries(sortOptions).map(([value, option]) => ({ value, label: option.label }));
function changeSort(value: string) {
  if(sortChoices.some(option => option.value === value)) {void setSort(value as keyof typeof sortOptions);}
}
watch([filters, sort], exitSelectMode, { deep: true });
function buildCsv() {
  return Papa.unparse(rows.value.filter(r => selected.value.has(rowId(r))).map(r => ({
    physicalInventoryId: r.physicalInventoryId, inventoryItemId: r.inventoryItemId, productId: r.productId,
    sku: r.sku, facilityId: r.facilityId, reason: varianceReason(r), quantityOnHandVar: r.quantityOnHandVar,
    recordedAt: r.createdStamp == null ? "" : new Date(r.createdStamp).toISOString(), recordedBy: recordedBy(r), comments: r.comments
  })), { escapeFormulae: true });
}
watch(reasons, (next, previous) => {
  const id = filters.value.reasonEnumId;
  if(id && previous.some(option => option.value === id) && !next.some(option => option.value === id)) {
    void setFilter("reasonEnumId", "");
  }
});

const route = useRoute();
onIonViewWillEnter(() => {
  if(route.query.report === "reason" || route.query.report === "product") {void openReport(route.query);} else if(reportDrill.value) {void clear();} else {void load(false, true);}
});

function signedUnits(quantity?: number) {
  if(quantity == null) {return "—";}

  return quantity > 0 ? `+${quantity}` : String(quantity);
}

function varianceReason(row: Variance) {
  const id = row.reasonEnumId || row.varianceReasonId;
  const label = seed.enumDescription(id);
  if(row.reasonEnumId && label && label !== id) {return label;}
  if(!row.reasonEnumId || row.varianceReasonId === row.reasonEnumId) {
    return row.legacyReasonDescription || label || "—";
  }

  return label || id || "—";
}

async function selectUser() {
  const modal = await modalController.create({ component: UserLoginSearchModal, componentProps: { selected: filters.value.userLoginId } });
  await modal.present();
  const { role, data } = await modal.onWillDismiss();
  if(role === "confirm") {await setUser(data);}
}

async function openDetails(row: Variance) {
  const modal = await modalController.create({
    component: VarianceDetailModal,
    componentProps: {
      fields: () => [
        { label: translate("SKU"), value: row.sku || "—" },
        { label: translate("Product ID"), value: row.productId || "—" },
        { label: translate("Inventory item ID"), value: row.inventoryItemId },
        { label: translate("Physical inventory ID"), value: row.physicalInventoryId },
        { label: translate("Facility"), value: seed.facilityName(row.facilityId) || "—" },
        { label: translate("Reason"), value: varianceReason(row) },
        { label: translate("Quantity change"), value: signedUnits(row.quantityOnHandVar) },
        { label: translate("Available to promise change"), value: signedUnits(row.availableToPromiseVar) },
        { label: translate("Recorded at"), value: commonUtil.formatDateTimeValue(row.createdStamp) || "—" },
        { label: translate("Recorded by"), value: recordedBy(row) },
      ],
      comments: row.comments,
    },
    htmlAttributes: { "aria-label": translate("Variance details") },
  });
  await modal.present();
}

async function loadMore(event: InfiniteScrollCustomEvent) {
  await load(true);
  await event.target.complete();
}
</script>

<style scoped>
.variance-row { display: flex; align-items: center; }
.variance-row > ion-checkbox { margin-inline-start: var(--spacer-sm); }
.variance-row > ion-item { flex: 1; min-width: 0; --padding-start: 0; --inner-padding-end: 0; }
.variance-results .list-item {
  width: 100%;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.variance-results .list-item > ion-label {
  display: block;
  overflow-wrap: anywhere;
  white-space: normal;
}
.variance-results .metadata {
  grid-column: 1 / -1;
  text-align: end;
}
@container (min-width: 48rem) {
  .variance-results .list-item {
    grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr) minmax(0, 1.1fr) minmax(0, .7fr) minmax(0, 1.4fr);
  }
  .variance-results .metadata { grid-column: auto; }
}
</style>
