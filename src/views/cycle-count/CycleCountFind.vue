<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button data-testid="settings-menu-btn" />
        </ion-buttons>
        <ion-title :data-testid="prefix + '-page-title'">
          {{ translate(page.title) }}
        </ion-title>
        <ion-buttons v-if="queue === 'closed'" slot="end">
          <ion-button :data-testid="prefix + '-export-history-btn'" @click="router.push('/export-history')">
            <ion-icon slot="start" :icon="downloadOutline" />
            {{ translate("Export history") }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content :data-testid="prefix + '-content'">
      <FindFilterCard
        :model-value="searchQuery"
        :placeholder="translate('Search by count name or ID')"
        :search-test-id="page.searchId"
        :debounce-ms="0"
        @search="search"
        @clear="clearFilters"
      >
        <ion-select v-if="page.statuses.length" :label="translate('Status')" :value="filters.status || ''" label-placement="stacked" fill="outline" interface="popover" placeholder="All" :data-testid="prefix + '-status-select'" @ion-change="updateFilter('status', $event.detail.value)">
          <ion-select-option v-for="option in page.statuses" :key="option.label" :value="option.value">
            {{ translate(option.label) }}
          </ion-select-option>
        </ion-select>
        <ion-select :label="translate('Type')" :value="filters.countType || ''" label-placement="stacked" fill="outline" interface="popover" :data-testid="prefix + '-type-select'" @ion-change="updateFilter('countType', $event.detail.value)">
          <ion-select-option v-for="option in countTypes" :key="option.label" :value="option.value">
            {{ translate(option.label) }}
          </ion-select-option>
        </ion-select>
        <FacilityFilterItem
          :data-testid="page.facilityTestId"
          :facilities="facilities"
          :facility-ids="filters.facilityIds"
          @update:facility-ids="updateFilter('facilityIds', $event)"
        />
        <ion-item v-if="queue === 'closed'" lines="none" button detail :data-testid="prefix + '-more-filters-btn'" @click="openDateFilters">
          <ion-label class="ion-text-wrap">
            {{ translate("Date filters") }}
            <p>{{ dateSummary }}</p>
          </ion-label>
        </ion-item>
      </FindFilterCard>
      <p v-if="syncError" role="status" class="empty-state">
        {{ translate("Could not refresh cycle counts.") }}
      </p>
      <ion-progress-bar v-if="loading" type="indeterminate" />
      <ion-list class="find-results count-results" :class="{ assigned: queue === 'assigned' }" :data-testid="prefix + '-list'">
        <p v-if="!syncError && !loading && !cycleCounts?.length" class="empty-state" :data-testid="prefix + '-empty-state'">
          {{ translate("No cycle counts found") }}
        </p>
        <ion-list-header v-if="cycleCounts.length">
          <ion-label>{{ translate('{shown} of {count} matching counts', { shown: cycleCounts.length, count: total }) }}</ion-label>
        </ion-list-header>
        <div v-for="count in cycleCounts" :key="count.workEffortId" class="list-item" role="link" tabindex="0" :data-testid="prefix + '-item-' + count.workEffortId" @keydown.enter.self="openCount(count.workEffortId)" @click="openCount(count.workEffortId)">
          <ion-item lines="none" :data-testid="prefix + '-item-header'">
            <ion-icon slot="start" :icon="storefrontOutline" />
            <ion-label :data-testid="prefix + '-item-label'">
              <p v-if="count.workEffortPurposeTypeId === 'HARD_COUNT'" class="overline" :data-testid="prefix + '-item-type'">
                {{ translate("HARD COUNT") }}
              </p>
              <h2 :data-testid="prefix + '-item-name'">
                {{ count.workEffortName }}
              </h2>
              <p :data-testid="prefix + '-item-id'">
                {{ count.workEffortId }}
              </p>
            </ion-label>
          </ion-item>

          <ion-chip v-if="count.facilityId || queue !== 'assigned'" outline :data-testid="prefix + '-item-facility-chip'">
            <ion-label :data-testid="prefix + '-item-facility-name'">
              {{ seed.facilityName(count.facilityId) }}
            </ion-label>
          </ion-chip>
          <ion-button v-else fill="outline" size="small" data-testid="assigned-item-assign-facility-btn" @click.stop="assignFacility(count.workEffortId)">
            <ion-icon slot="start" :icon="addOutline" />
            {{ translate("Assign Facility") }}
          </ion-button>

          <ion-label :data-testid="prefix + '-item-created-date'">
            {{ commonUtil.getDateWithOrdinalSuffix(count.createdDate) }}
            <p>{{ translate("Created Date") }}</p>
          </ion-label>

          <ion-label :data-testid="prefix + (queue === 'closed' ? '-item-closed-date' : '-item-due-date')">
            {{ commonUtil.getDateWithOrdinalSuffix(count[page.endDate]) }}
            <p>{{ translate(page.endDateLabel) }}</p>
          </ion-label>
          <ion-item v-if="queue === 'assigned'" lines="none">
            <ion-badge slot="end" :color="commonUtil.getStatusColor(count.statusId)" data-testid="assigned-item-status-badge">
              {{ seed.statusDescription(count.statusId) }}
            </ion-badge>
          </ion-item>
        </div>
      </ion-list>
      <ion-infinite-scroll :disabled="cycleCounts.length >= total" threshold="100px" @ion-infinite="loadMoreCycleCounts($event)">
        <ion-infinite-scroll-content loading-spinner="crescent" :loading-text="translate('Loading')" />
      </ion-infinite-scroll>

      <ion-modal v-if="queue === 'closed'" :is-open="isFilterModalOpen" :data-testid="prefix + '-filters-modal'" @did-dismiss="isFilterModalOpen = false">
        <ion-header>
          <ion-toolbar>
            <ion-buttons slot="start">
              <ion-button :aria-label="translate('Close')" :data-testid="prefix + '-filters-modal-close-btn'" @click="isFilterModalOpen = false">
                <ion-icon slot="icon-only" :icon="closeOutline" />
              </ion-button>
            </ion-buttons>
            <ion-title :data-testid="prefix + '-filters-modal-title'">
              {{ translate("Filters") }}
            </ion-title>
          </ion-toolbar>
        </ion-header>
        <ion-content class="ion-padding" :data-testid="prefix + '-filters-modal-content'">
          <div class="form-fields">
            <ion-input v-for="field in dateFields" :key="field.key" v-model="draftDates[field.key]" fill="outline" :label="translate(field.label)" label-placement="floating" type="date" :data-testid="field.testId" />
          </div>
          <ion-fab slot="fixed" vertical="bottom" horizontal="end">
            <ion-fab-button
              :data-testid="prefix + '-filters-apply-btn'"
              :aria-label="translate('Apply')"
              @click="applyFilters"
            >
              <ion-icon :icon="checkmarkOutline" />
            </ion-fab-button>
          </ion-fab>
        </ion-content>
      </ion-modal>

      <ion-fab v-if="queue === 'closed'" slot="fixed" vertical="bottom" horizontal="end" :data-testid="prefix + '-export-fab'">
        <ion-fab-button :aria-label="translate('Export cycle counts')" :data-testid="prefix + '-export-fab-btn'" @click="exportCycleCounts">
          <ion-icon :icon="downloadOutline" />
        </ion-fab-button>
      </ion-fab>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common";
import { useSeedData } from "@common/db";
import { IonBadge, IonButton, IonButtons, IonChip, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonInput, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton, IonModal, IonPage, IonProgressBar, IonSelect, IonSelectOption, IonTitle, IonToolbar, alertController } from "@ionic/vue";
import { addOutline, checkmarkOutline, closeOutline, downloadOutline, storefrontOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, reactive, ref } from "vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import FindFilterCard from "@/components/FindFilterCard.vue";
import { useCycleCountFind } from "@/composables/useCycleCountFind";
import { useInventoryCountRun } from "@/composables/useInventoryCountRun"
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import router from "@/router";
import type { CountQueue } from "@/types/cycleCount";
import { selectFacilities } from "@/utils/selectFacilities";
import { loader } from "@/utils/uiUtils";

const { queue } = defineProps<{ queue: CountQueue }>();
const seed = useSeedData();
const { facilities } = useInventoryFacilities();
const pages = {
  assigned: {
    prefix: "assigned", title: "Assigned", facilityTestId: "assigned-facility-modal-btn", searchId: "assigned-search-input",
    statuses: [{ label: "All", value: "" }, { label: "Created", value: "CYCLE_CNT_CREATED" }, { label: "In Progress", value: "CYCLE_CNT_IN_PRGS" }],
    endDate: "estimatedCompletionDate", endDateLabel: "due date",
  },
  pendingReview: {
    prefix: "pending-review", title: "Pending review", facilityTestId: "pending-review-facility-chip", searchId: "pending-review-searchbar",
    statuses: [], endDate: "estimatedCompletionDate", endDateLabel: "due date",
  },
  closed: {
    prefix: "closed", title: "Closed", facilityTestId: "closed-facility-chip", searchId: "closed-search-bar",
    statuses: [{ label: "All", value: "" }, { label: "Cancelled", value: "CYCLE_CNT_CNCL" }, { label: "Closed", value: "CYCLE_CNT_CLOSED" }],
    endDate: "actualCompletionDate", endDateLabel: "Closed Date",
  },
};
const page = pages[queue];
const prefix = page.prefix;
const countTypes = [
  { label: "All Types", value: "" },
  { label: "Hard Count", value: "HARD_COUNT" },
  { label: "Directed Count", value: "DIRECTED_COUNT" },
];
const { filters, searchQuery, cycleCounts, total, loading, syncError, search, updateFilter, clearFilters, loadMoreCycleCounts, buildExportFilters } = useCycleCountFind(queue);
const isFilterModalOpen = ref(false);
const dateFields = [
  { key: "createdDateTo", label: "Created before", testId: "closed-filter-created-to-input" },
  { key: "createdDateFrom", label: "Created after", testId: "closed-filter-created-from-input" },
  { key: "closedDateTo", label: "Closed before", testId: "closed-filter-closed-to-input" },
  { key: "closedDate", label: "Closed after", testId: "closed-filter-closed-from-input" },
];
const dateSummary = computed(() => dateFields.filter(({ key }) => filters.value[key])
  .map(({ key, label }) => `${translate(label)} ${filters.value[key]}`).join(", ") || translate("All dates"));
const draftDates = reactive<Record<string, string>>({});

function openCount(workEffortId: string) {
  return router.push(`/${prefix}/${workEffortId}`);
}

function openDateFilters() {
  for(const { key } of dateFields) {draftDates[key] = filters.value[key] || "";}
  isFilterModalOpen.value = true;
}

async function assignFacility(workEffortId: string) {
  const [facilityId] = await selectFacilities({ facilities: () => facilities.value, currentFacilityIds: [], single: true }) || [];
  if(!facilityId) {return;}
  await loader.present("Updating Cycle Count...");
  try {
    await useInventoryCountRun().updateWorkEffort({ workEffortId, facilityId });
    commonUtil.showToast("Updated Cycle Count Successfully");
  } catch (error) {
    logger.error("Error updating cycle count facility", error);
    commonUtil.showToast("Failed to Update Cycle Count");
  } finally {
    loader.dismiss();
  }
}

function validateDateFilters() {
  const today = DateTime.now().startOf("day");

  if(draftDates.createdDateFrom) {
    const createdFrom = DateTime.fromISO(draftDates.createdDateFrom);
    if(createdFrom > today) {
      commonUtil.showToast(translate("Created after date cannot be in the future."));

      return false;
    }
    if(draftDates.createdDateTo) {
      const createdTo = DateTime.fromISO(draftDates.createdDateTo);
      if(createdFrom > createdTo) {
        commonUtil.showToast(translate("Created after date cannot be later than created before date."));

        return false;
      }
    }
  }

  if(draftDates.closedDate && draftDates.closedDateTo) {
    const closedFrom = DateTime.fromISO(draftDates.closedDate);
    const closedTo = DateTime.fromISO(draftDates.closedDateTo);
    if(closedFrom > closedTo) {
      commonUtil.showToast(translate("Closed after date cannot be later than closed before date."));

      return false;
    }
  }

  return true;
}

function applyFilters() {
  if(!validateDateFilters()) {return;}
  for(const { key } of dateFields) {updateFilter(key, draftDates[key] || "");}
  isFilterModalOpen.value = false;
}

async function exportCycleCounts() {
  if(searchQuery.value.trim() || filters.value.status) {
    const alert = await alertController.create({
      header: translate("Export cycle counts"),
      message: translate("The export includes all counts matching the facility, count type, and date filters. Your name, ID, and status filters apply only to the list."),
      buttons: [{ text: translate("Cancel"), role: "cancel" }, { text: translate("Export"), role: "confirm" }],
    });
    await alert.present();
    if((await alert.onDidDismiss()).role !== "confirm") {return;}
  }
  try {
    await loader.present(translate("Requesting export..."));
    const payload = buildExportFilters();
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
.assigned {
  --count-columns: 3;
}

ion-content:has(ion-fab) {
  --padding-bottom: 80px;
}

</style>
