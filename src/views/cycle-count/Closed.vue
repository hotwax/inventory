<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button data-testid="settings-menu-btn" />
        </ion-buttons>
        <ion-title data-testid="closed-page-title">
          {{ translate("Closed") }}
        </ion-title>
        <ion-buttons slot="end">
          <ion-button data-testid="closed-export-history-btn" @click="router.push('/export-history')">
            <ion-icon slot="start" :icon="downloadOutline" />
            {{ translate("Export history") }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content data-testid="closed-content">
      <FindFilterCard
        :model-value="searchQuery"
        :placeholder="translate('Search by count name or ID')"
        search-test-id="closed-search-bar"
        @search="search"
        @clear="clearFilters"
      >
        <ion-select :label="translate('Status')" :value="filters.status || ''" label-placement="stacked" fill="outline" interface="popover" placeholder="All" data-testid="closed-status-select" @ion-change="updateFilter('status', $event.detail.value)">
          <ion-select-option v-for="option in filterOptions.statusOptions" :key="option.label" :value="option.value">
            {{ translate(option.label) }}
          </ion-select-option>
        </ion-select>
        <ion-select :label="translate('Type')" :value="filters.countType || ''" label-placement="stacked" fill="outline" interface="popover" data-testid="closed-type-select" @ion-change="updateFilter('countType', $event.detail.value)">
          <ion-select-option v-for="option in filterOptions.typeOptions" :key="option.label" :value="option.value">
            {{ translate(option.label) }}
          </ion-select-option>
        </ion-select>
        <FacilityFilterItem
          data-testid="closed-facility-chip"
          :facilities="facilities"
          :facility-ids="filters.facilityIds"
          @update:facility-ids="updateFilter('facilityIds', $event)"
        />
        <ion-button color="medium" fill="outline" data-testid="closed-more-filters-btn" @click="isFilterModalOpen = true">
          {{ translate("More filters") }}
          <ion-icon slot="end" :icon="filterOutline" />
        </ion-button>
      </FindFilterCard>
      <p v-if="syncError" role="status" class="empty-state">
        {{ translate("Could not refresh cycle counts.") }}
      </p>
      <ion-progress-bar v-if="loading" type="indeterminate" />
      <ion-list class="find-results count-results" data-testid="closed-list">
        <p v-if="!syncError && !loading && !cycleCounts?.length" class="empty-state" data-testid="closed-empty-state">
          {{ translate("No cycle counts found") }}
        </p>
        <ion-list-header v-if="cycleCounts.length">
          <ion-label>{{ translate('{shown} of {count} matching counts', { shown: cycleCounts.length, count: total }) }}</ion-label>
        </ion-list-header>
        <div v-for="count in cycleCounts" :key="count.workEffortId" class="list-item" role="link" tabindex="0" :data-testid="'closed-item-' + count.workEffortId" @keydown.enter.self="router.push(`/closed/${count.workEffortId}`)" @click="router.push(`/closed/${count.workEffortId}`)">
          <ion-item lines="none" data-testid="closed-item-header">
            <ion-icon slot="start" :icon="storefrontOutline" />
            <ion-label data-testid="closed-item-label">
              <p v-if="count.workEffortPurposeTypeId === 'HARD_COUNT'" class="overline" data-testid="closed-item-type">
                {{ translate("HARD COUNT") }}
              </p>
              <h2 data-testid="closed-item-name">
                {{ count.workEffortName }}
              </h2>
              <p data-testid="closed-item-id">
                {{ count.workEffortId }}
              </p>
            </ion-label>
          </ion-item>

          <ion-chip outline data-testid="closed-item-facility-chip">
            <ion-label data-testid="closed-item-facility-name">
              {{ getFacilityName(count?.facilityId) }}
            </ion-label>
          </ion-chip>

          <ion-label data-testid="closed-item-created-date">
            {{ commonUtil.getDateWithOrdinalSuffix(count.createdDate) }}
            <p>{{ translate("Created Date") }}</p>
          </ion-label>

          <ion-label data-testid="closed-item-closed-date">
            {{ commonUtil.getDateWithOrdinalSuffix(count.actualCompletionDate) }}
            <p>{{ translate("Closed Date") }}</p>
          </ion-label>
        </div>
      </ion-list>
      <ion-infinite-scroll :disabled="cycleCounts.length >= total" threshold="100px" @ion-infinite="loadMoreCycleCounts($event)">
        <ion-infinite-scroll-content loading-spinner="crescent" :loading-text="translate('Loading')" />
      </ion-infinite-scroll>

      <ion-modal :is-open="isFilterModalOpen" data-testid="closed-filters-modal" @did-dismiss="isFilterModalOpen = false">
        <ion-header>
          <ion-toolbar>
            <ion-title data-testid="closed-filters-modal-title">
              {{ translate("Filters") }}
            </ion-title>
            <ion-buttons slot="end">
              <ion-button data-testid="closed-filters-modal-close-btn" @click="isFilterModalOpen = false">
                {{ translate("Close") }}
              </ion-button>
            </ion-buttons>
          </ion-toolbar>
        </ion-header>
        <ion-content class="ion-padding" data-testid="closed-filters-modal-content">
          <ion-item data-testid="closed-filter-start-item">
            <ion-label position="stacked">
              {{ translate("Created before") }}
            </ion-label>
            <ion-input v-model="filters.createdDateTo" type="date" data-testid="closed-filter-created-to-input" />
          </ion-item>
          <ion-item data-testid="closed-filter-end-item">
            <ion-label position="stacked">
              {{ translate("Created after") }}
            </ion-label>
            <ion-input v-model="filters.createdDateFrom" type="date" data-testid="closed-filter-created-from-input" />
          </ion-item>
          <ion-item data-testid="closed-filter-closed-to-item">
            <ion-label position="stacked">
              {{ translate("Closed before") }}
            </ion-label>
            <ion-input v-model="filters.closedDateTo" type="date" data-testid="closed-filter-closed-to-input" />
          </ion-item>
          <ion-item data-testid="closed-filter-closed-from-item">
            <ion-label position="stacked">
              {{ translate("Closed after") }}
            </ion-label>
            <ion-input v-model="filters.closedDate" type="date" data-testid="closed-filter-closed-from-input" />
          </ion-item>
          <ion-button expand="block" class="ion-margin-top" data-testid="closed-filters-apply-btn" @click="applyFilters">
            {{ translate("Apply") }}
          </ion-button>
        </ion-content>
      </ion-modal>

      <ion-fab slot="fixed" vertical="bottom" horizontal="end" data-testid="closed-export-fab">
        <ion-fab-button data-testid="closed-export-fab-btn" @click="exportCycleCounts">
          <ion-icon :icon="downloadOutline" />
        </ion-fab-button>
      </ion-fab>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common";
import { IonButton, IonButtons, IonChip, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonInput, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton, IonModal, IonPage, IonProgressBar, IonSelect, IonSelectOption, IonTitle, IonToolbar } from "@ionic/vue";
import { downloadOutline, filterOutline, storefrontOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, ref } from "vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import FindFilterCard from "@/components/FindFilterCard.vue";
import { useCycleCountFind } from "@/composables/useCycleCountFind";
import { useInventoryCountRun } from "@/composables/useInventoryCountRun"
import router from "@/router";
import { useProductStore } from "@/store/productStore";
import { loader } from "@/utils/uiUtils";

const { filters, searchQuery, cycleCounts, total, loading, syncError, search, updateFilter, clearFilters, loadMoreCycleCounts, refreshList, buildFilterParams } = useCycleCountFind("closed");

const isFilterModalOpen = ref(false);

const filterOptions = {
  typeOptions : [
    { label: "All Types", value: "" },
    { label: "Hard Count", value: "HARD_COUNT" },
    { label: "Directed Count", value: "DIRECTED_COUNT" }
  ],
  statusOptions: [
    { label: "All", value: "" },
    { label: "Cancelled", value: "CYCLE_CNT_CNCL" },
    { label: "Closed", value: "CYCLE_CNT_CLOSED" }
  ]
}

const productStore = useProductStore();
const facilities = computed(() => productStore.facilities || []);


function getFacilityName(id: string) {
  const facilitiesList: any[] = productStore.facilities || [];

  return facilitiesList.find((facility: any) => facility.facilityId === id)?.facilityName || id
}

function validateDateFilters() {
  const today = DateTime.now().startOf("day");

  if(filters.value.createdDateFrom) {
    const createdFrom = DateTime.fromISO(filters.value.createdDateFrom);
    if(createdFrom > today) {
      commonUtil.showToast(translate("Created after date cannot be in the future."));

      return false;
    }
    if(filters.value.createdDateTo) {
      const createdTo = DateTime.fromISO(filters.value.createdDateTo);
      if(createdFrom > createdTo) {
        commonUtil.showToast(translate("Created after date cannot be later than created before date."));

        return false;
      }
    }
  }

  if(filters.value.closedDate && filters.value.closedDateTo) {
    const closedFrom = DateTime.fromISO(filters.value.closedDate);
    const closedTo = DateTime.fromISO(filters.value.closedDateTo);
    if(closedFrom > closedTo) {
      commonUtil.showToast(translate("Closed after date cannot be later than closed before date."));

      return false;
    }
  }

  return true;
}

async function applyFilters() {
  if(!validateDateFilters()) {return;}

  isFilterModalOpen.value = false;
  await refreshList();
}

function buildExportPayload() {
  // Same keys as list filters, but without paging/status fields
  return buildFilterParams();
}

async function exportCycleCounts() {
  try {
    await loader.present(translate("Requesting export..."));
    const payload = buildExportPayload();
    const resp = await useInventoryCountRun().queueCycleCountsFileExport(payload);

    if(!commonUtil.hasError(resp)) {
      commonUtil.showToast(translate("Your export has been queued. You can find it in Export history."), {
        buttons: [{
          text: translate("View"),
          handler: () => {
            router.push("/export-history");
          }
        }]
      });
    } else {
      throw resp.data;
    }
  } catch (err) {
    logger.error("Failed to queue cycle counts export", err);
    commonUtil.showToast(translate("Failed to request export. Please try again."));
  } finally {
    loader.dismiss();
  }
}

</script>

<style scoped>
ion-content {
  --padding-bottom: 80px;
}

</style>
