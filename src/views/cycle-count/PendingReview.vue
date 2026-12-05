<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button data-testid="settings-menu-btn" />
        </ion-buttons>
        <ion-title data-testid="pending-review-page-title">
          {{ translate("Pending review") }}
        </ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <FindFilterCard
        :model-value="searchQuery"
        :placeholder="translate('Search by count name or ID')"
        search-test-id="pending-review-searchbar"
        @search="search"
        @clear="clearFilters"
      >
        <ion-select :label="translate('Type')" :value="filters.countType || ''" label-placement="stacked" fill="outline" interface="popover" data-testid="pending-review-type-select" @ion-change="updateFilter('countType', $event.detail.value)">
          <ion-select-option v-for="option in filterOptions.typeOptions" :key="option.label" :value="option.value" :data-testid="'pending-review-type-option-' + option.value">
            {{ translate(option.label) }}
          </ion-select-option>
        </ion-select>
        <FacilityFilterItem
          data-testid="pending-review-facility-chip"
          :facilities="facilities"
          :facility-ids="filters.facilityIds"
          @update:facility-ids="updateFilter('facilityIds', $event)"
        />
      </FindFilterCard>
      <p v-if="syncError" role="status" class="empty-state">
        {{ translate("Could not refresh cycle counts.") }}
      </p>
      <ion-progress-bar v-if="loading" type="indeterminate" />
      <p v-if="!syncError && !loading && !cycleCounts.length" class="empty-state" data-testid="pending-review-empty-state">
        {{ translate("No cycle counts found") }}
      </p>
      <ion-list class="find-results count-results" data-testid="pending-review-list">
        <ion-list-header v-if="cycleCounts.length">
          <ion-label>{{ translate('{shown} of {count} matching counts', { shown: cycleCounts.length, count: total }) }}</ion-label>
        </ion-list-header>
        <div v-for="count in cycleCounts" :key="count.workEffortId" class="list-item" role="link" tabindex="0" :data-testid="'pending-review-item-' + count.workEffortId" @keydown.enter.self="router.push(`/pending-review/${count.workEffortId}`)" @click="router.push(`/pending-review/${count.workEffortId}`)">
          <ion-item lines="none" data-testid="pending-review-item-header">
            <ion-icon slot="start" :icon="storefrontOutline" />
            <ion-label data-testid="pending-review-item-main-label">
              <p v-if="count.workEffortPurposeTypeId === 'HARD_COUNT'" class="overline" data-testid="pending-review-item-hard-count-badge">
                {{ translate("HARD COUNT") }}
              </p>
              <span data-testid="pending-review-item-name">{{ count.workEffortName }}</span>
              <p data-testid="pending-review-item-id">
                {{ count.workEffortId }}
              </p>
            </ion-label>
          </ion-item>

          <ion-chip outline data-testid="pending-review-item-facility-chip">
            <ion-label data-testid="pending-review-item-facility-label">
              {{ getFacilityName(count?.facilityId) }}
            </ion-label>
          </ion-chip>

          <ion-label data-testid="pending-review-item-created-date">
            {{ commonUtil.getDateWithOrdinalSuffix(count.createdDate) }}
            <p>{{ translate("Created Date") }}</p>
          </ion-label>

          <ion-label data-testid="pending-review-item-due-date">
            {{ commonUtil.getDateWithOrdinalSuffix(count.estimatedCompletionDate) }}
            <p>{{ translate("due date") }}</p>
          </ion-label>
        </div>
      </ion-list>

      <ion-infinite-scroll :disabled="cycleCounts.length >= total" threshold="100px" data-testid="pending-review-infinite-scroll" @ion-infinite="loadMoreCycleCounts($event)">
        <ion-infinite-scroll-content loading-spinner="crescent" :loading-text="translate('Loading')" data-testid="pending-review-infinite-scroll-content" />
      </ion-infinite-scroll>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, translate } from "@common"
import { IonButtons, IonChip, IonContent, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton, IonPage, IonProgressBar, IonSelect, IonSelectOption, IonTitle, IonToolbar } from "@ionic/vue";
import { storefrontOutline } from "ionicons/icons";
import { computed } from "vue"
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import FindFilterCard from "@/components/FindFilterCard.vue";
import { useCycleCountFind } from "@/composables/useCycleCountFind";
import router from "@/router"
import { useProductStore } from "@/store/productStore";

const { filters, searchQuery, cycleCounts, total, loading, syncError, search, updateFilter, clearFilters, loadMoreCycleCounts } = useCycleCountFind("pendingReview");

const productStore = useProductStore();
const facilities = computed(() => productStore.facilities || []);

const filterOptions = {
  typeOptions : [
    { label: "All Types", value: "" },
    { label: "Hard Count", value: "HARD_COUNT" },
    { label: "Directed Count", value: "DIRECTED_COUNT" }
  ]
}

function getFacilityName(id: string) {
  const facilitiesList: any[] = productStore.facilities || [];

  return facilitiesList.find((facility: any) => facility.facilityId === id)?.facilityName || id
}

</script>
