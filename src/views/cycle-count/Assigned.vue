<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button data-testid="settings-menu-btn" />
        </ion-buttons>
        <ion-title data-testid="assigned-page-title">
          {{ translate("Assigned") }}
        </ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content data-testid="assigned-content">
      <FindFilterCard
        :model-value="searchQuery"
        :placeholder="translate('Search by count name or ID')"
        search-test-id="assigned-search-input"
        @search="search"
        @clear="clearFilters"
      >
        <ion-select :label="translate('Status')" :value="filters.status || ''" label-placement="stacked" fill="outline" interface="popover" placeholder="All" data-testid="assigned-status-select" @ion-change="updateFilter('status', $event.detail.value)">
          <ion-select-option v-for="option in filterOptions.statusOptions" :key="option.label" :value="option.value">
            {{ translate(option.label) }}
          </ion-select-option>
        </ion-select>
        <ion-select :label="translate('Type')" :value="filters.countType || ''" label-placement="stacked" fill="outline" interface="popover" data-testid="assigned-type-select" @ion-change="updateFilter('countType', $event.detail.value)">
          <ion-select-option v-for="option in filterOptions.typeOptions" :key="option.label" :value="option.value">
            {{ translate(option.label) }}
          </ion-select-option>
        </ion-select>
        <FacilityFilterItem
          data-testid="assigned-facility-modal-btn"
          :facilities="facilities"
          :facility-ids="filters.facilityIds"
          @update:facility-ids="updateFilter('facilityIds', $event)"
        />
      </FindFilterCard>
      <p v-if="syncError" role="status" class="empty-state">
        {{ translate("Could not refresh cycle counts.") }}
      </p>
      <ion-progress-bar v-if="loading" type="indeterminate" />
      <p v-if="!syncError && !loading && !cycleCounts?.length" class="empty-state" data-testid="assigned-empty-state">
        {{ translate("No cycle counts found") }}
      </p>
      <ion-list v-else class="find-results count-results" data-testid="assigned-list">
        <ion-list-header v-if="cycleCounts.length">
          <ion-label>{{ translate('{shown} of {count} matching counts', { shown: cycleCounts.length, count: total }) }}</ion-label>
        </ion-list-header>
        <div v-for="count in cycleCounts" :key="count.workEffortId" class="list-item" role="link" tabindex="0" :data-testid="'assigned-item-' + count.workEffortId" @keydown.enter.self="router.push(`/assigned/${count.workEffortId}`)" @click="router.push(`/assigned/${count.workEffortId}`)">
          <ion-item lines="none">
            <ion-icon slot="start" :icon="storefrontOutline" />
            <ion-label data-testid="assigned-item-label">
              <p v-if="count.workEffortPurposeTypeId === 'HARD_COUNT'" class="overline" data-testid="assigned-item-type-badge">
                {{ translate("HARD COUNT") }}
              </p>
              <h2 data-testid="assigned-item-name">
                {{ count.workEffortName }}
              </h2>
              <p data-testid="assigned-item-id">
                {{ count.workEffortId }}
              </p>
            </ion-label>
          </ion-item>

          <ion-chip v-if="count?.facilityId" outline data-testid="assigned-item-facility-chip">
            <ion-label>{{ getFacilityName(count?.facilityId) }}</ion-label>
          </ion-chip>
          <ion-button v-else fill="outline" size="small" data-testid="assigned-item-assign-facility-btn" @click="openFacilityModal(count, $event)">
            <ion-icon slot="start" :icon="addOutline" />
            {{ translate("Assign Facility") }}
          </ion-button>

          <ion-label data-testid="assigned-item-created-date">
            {{ commonUtil.getDateWithOrdinalSuffix(count.createdDate) }}
            <p>{{ translate("Created Date") }}</p>
          </ion-label>

          <ion-label data-testid="assigned-item-due-date">
            {{ commonUtil.getDateWithOrdinalSuffix(count.estimatedCompletionDate) }}
            <p>{{ translate("due date") }}</p>
          </ion-label>

          <ion-item lines="none">
            <ion-badge slot="end" :color="commonUtil.getStatusColor(count.statusId)" class="status-badge" data-testid="assigned-item-status-badge">
              {{ seed.statusDescription(count.statusId) }}
            </ion-badge>
          </ion-item>
        </div>
      </ion-list>

      <ion-infinite-scroll :disabled="cycleCounts.length >= total" threshold="100px" data-testid="assigned-infinite-scroll" @ion-infinite="loadMoreCycleCounts($event)">
        <ion-infinite-scroll-content loading-spinner="crescent" :loading-text="translate('Loading')" />
      </ion-infinite-scroll>
      <ion-modal
        ref="facilityModal"
        data-testid="assigned-facility-modal"
        @did-present="loadFacilities()"
        @did-dismiss="closeModal"
      >
        <ion-header>
          <ion-toolbar>
            <ion-buttons slot="start">
              <ion-button data-testid="assigned-facility-modal-close-btn" @click="closeModal">
                <ion-icon slot="icon-only" :icon="closeOutline" />
              </ion-button>
            </ion-buttons>
            <ion-title data-testid="assigned-facility-modal-title">
              {{ translate("Select Facility") }}
            </ion-title>
          </ion-toolbar>
        </ion-header>
        <ion-content>
          <ion-searchbar
            v-model="facilityQueryString"
            :placeholder="translate('Search facilities')"
            data-testid="assigned-facility-modal-search-input"
            @ion-focus="selectSearchBarText($event)"
            @ion-input="findFacility($event)"
            @keydown="preventSpecialCharacters($event)"
          />
          <ion-radio-group v-model="selectedFacilityId">
            <ion-list data-testid="assigned-facility-modal-list">
              <!-- Loading state -->
              <div v-if="isLoading" class="empty-state" data-testid="assigned-facility-modal-loading">
                <ion-item lines="none">
                  <ion-spinner slot="start" color="secondary" name="crescent" />
                  {{ translate("Fetching facilities") }}
                </ion-item>
              </div>
              <!-- Empty state -->
              <div v-else-if="!filteredFacilities.length" class="empty-state" data-testid="assigned-facility-modal-empty-state">
                <p>{{ translate("No facilities found") }}</p>
              </div>
              <div v-else>
                <ion-item v-for="facility in filteredFacilities" :key="facility.facilityId" :data-testid="'assigned-facility-modal-item-' + facility.facilityId">
                  <ion-radio label-placement="end" justify="start" :value="facility.facilityId" :data-testid="'assigned-facility-modal-radio-' + facility.facilityId">
                    <ion-label>
                      {{ facility.facilityName }}
                      <p>{{ facility.facilityId }}</p>
                    </ion-label>
                  </ion-radio>
                </ion-item>
              </div>
            </ion-list>
          </ion-radio-group>

          <ion-fab slot="fixed" vertical="bottom" horizontal="end">
            <ion-fab-button :disabled="!selectedFacilityId" data-testid="assigned-facility-modal-save-btn" @click="updateFacilityOnCycleCount">
              <ion-icon :icon="saveOutline" />
            </ion-fab-button>
          </ion-fab>
        </ion-content>
      </ion-modal>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common"
import { useSeedData } from "@common/db";
import { IonBadge, IonButton, IonButtons, IonChip, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton, IonModal, IonPage, IonProgressBar, IonRadio, IonRadioGroup, IonSearchbar, IonSelect, IonSelectOption, IonSpinner, IonTitle, IonToolbar } from "@ionic/vue";
import { addOutline, closeOutline, saveOutline, storefrontOutline } from "ionicons/icons";
import { computed, ref } from "vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import FindFilterCard from "@/components/FindFilterCard.vue";
import { useCycleCountFind } from "@/composables/useCycleCountFind";
import { useInventoryCountRun } from "@/composables/useInventoryCountRun"
import router from "@/router"
import { useProductStore } from "@/store/productStore";
import { loader } from "@/utils/uiUtils";


const seed = useSeedData();
const { filters, searchQuery, cycleCounts, total, loading, syncError, search, updateFilter, clearFilters, loadMoreCycleCounts } = useCycleCountFind("assigned");

const productStore = useProductStore();

const filterOptions = {
  typeOptions : [
    { label: "All Types", value: "" },
    { label: "Hard Count", value: "HARD_COUNT" },
    { label: "Directed Count", value: "DIRECTED_COUNT" }
  ],
  statusOptions: [
    { label: "All", value: "" },
    { label: "Created", value: "CYCLE_CNT_CREATED" },
    { label: "In Progress", value: "CYCLE_CNT_IN_PRGS" }
  ]
}


const facilities = computed(() => productStore.facilities || [])


const facilityModal = ref()
const facilityQueryString = ref("")
const isLoading = ref(true);
const filteredFacilities = ref([]) as any
const selectedFacilityId = ref("")
const selectedCount = ref() as any;

async function openFacilityModal(count: any, event: Event) {
  event.stopPropagation();
  if(!facilityModal.value) {return;}
  selectedCount.value = count;
  await facilityModal.value.$el?.present?.();
}

function loadFacilities() {
  facilityQueryString.value = "";
  selectedFacilityId.value = "";
  filteredFacilities.value = facilities.value;
  isLoading.value = false;
}

const closeModal = async () => {
  if(!facilityModal.value) {return;}
  await facilityModal.value?.$el?.dismiss?.();
  clearSearch();
}

const findFacility = (event?: any) => {
  const query = event ? event.target.value : facilityQueryString.value;
  const searchedString = (query || "").trim().toLowerCase();
  if(searchedString) {
    filteredFacilities.value = facilities.value.filter((facility: any) =>
      facility.facilityName?.toLowerCase().includes(searchedString) ||
      facility.facilityId?.toLowerCase().includes(searchedString));
  } else {
    filteredFacilities.value = facilities.value;
  }
}

async function selectSearchBarText(event: any) {
  const element = await event.target.getInputElement()
  element.select();
}

function preventSpecialCharacters($event: any) {
  // Searching special characters fails the API, hence, they must be omitted
  if(/[`!@#$%^&*()_+\-=\\|,.<>?~]/.test($event.key)) {$event.preventDefault();}
}

async function updateFacilityOnCycleCount() {
  await loader.present("Updating Cycle Count...");
  try {
    const resp = await useInventoryCountRun().updateWorkEffort({
      workEffortId: selectedCount.value?.workEffortId,
      facilityId: selectedFacilityId.value
    });

    if(resp?.status === 200) {
      selectedCount.value.facilityId = selectedFacilityId.value;
      commonUtil.showToast("Updated Cycle Count Successfully");
    } else {
      throw resp;
    }
  } catch (error) {
    logger.error("Error Updating Cycle Count: ", error);
    commonUtil.showToast("Failed to Update Cycle Count");
  }
  loader.dismiss();
  closeModal();
}

function clearSearch() {
  facilityQueryString.value = ""
  filteredFacilities.value = []
  selectedFacilityId.value = "";
  selectedCount.value = null;
  isLoading.value = true
}

function getFacilityName(id: string) {
  const facilitiesList: any[] = productStore.facilities || [];

  return facilitiesList.find((facility: any) => facility.facilityId === id)?.facilityName || id
}

</script>

<style scoped>
.count-results {
  --count-columns: 3;
}
</style>
