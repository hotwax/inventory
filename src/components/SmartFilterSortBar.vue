<template>
  <div class="smart-controls" data-testid="smart-filter-controls">
    <ion-list lines="full" class="filters" data-testid="smart-filter-list">
      <ion-searchbar
        v-model="search"
        inputmode="search"
        :placeholder="t('Search product name')"
        data-testid="smart-filter-search-input"
      />

      <ion-item v-if="queue !== 'assigned'">
        <ion-select
          :value="filters.status"
          :label="t('Status')"
          placeholder="All"
          interface="popover"
          data-testid="smart-filter-status-select"
          @ion-change="updateFilter('status', $event.detail.value)"
        >
          <ion-select-option value="all">
            {{ t("All") }}
          </ion-select-option>
          <ion-select-option
            v-for="opt in statusOptions"
            :key="opt.value"
            :value="opt.value"
          >
            {{ t(opt.label) }}
          </ion-select-option>
        </ion-select>
      </ion-item>

      <ion-item v-if="queue !== 'assigned'">
        <ion-select
          :value="filters.compliance"
          :label="`${t('Compliance')} (${thresholdLabel})`"
          placeholder="All"
          interface="popover"
          data-testid="smart-filter-compliance-select"
          @ion-change="handleComplianceChange($event.detail.value)"
        >
          <ion-select-option value="all">
            {{ t("All") }}
          </ion-select-option>
          <ion-select-option value="acceptable">
            {{ t("Compliant") }} (≤ {{ thresholdLabel }})
          </ion-select-option>
          <ion-select-option value="rejectable">
            {{ t("Uncompliant") }} (> {{ thresholdLabel }})
          </ion-select-option>
          <ion-select-option value="configure">
            {{ t("Configure threshold") }}
          </ion-select-option>
        </ion-select>
      </ion-item>
    </ion-list>

    <ion-item-divider color="light" class="sort-row" data-testid="smart-filter-sort-bar">
      <div v-if="queue === 'pendingReview'" class="select-left">
        <ion-checkbox
          class="checkbox"
          :checked="isAllSelected"
          data-testid="smart-filter-select-all-checkbox"
          @ion-change="emit('select-all', $event.detail.checked)"
        />
        <span v-if="selectedItems?.length" class="selected-count">
          {{ selectedItems?.length }} {{ t("selected") }}
        </span>
      </div>

      <div v-else />

      <ion-select
        slot="end"
        :value="filters.sort"
        :label="t('Sort By')"
        interface="popover"
        data-testid="smart-filter-sort-select"
        @ion-change="updateFilter('sort', $event.detail.value)"
      >
        <ion-select-option
          v-for="opt in sortOptions"
          :key="opt.value"
          :value="opt.value"
        >
          {{ t(opt.label) }}
        </ion-select-option>
      </ion-select>
    </ion-item-divider>

    <ion-modal :is-open="isThresholdModalOpen" data-testid="smart-filter-threshold-modal" @did-dismiss="closeThresholdModal">
      <ion-header>
        <ion-toolbar>
          <ion-buttons slot="start">
            <ion-button :aria-label="t('Close')" data-testid="smart-filter-threshold-close-btn" @click="closeThresholdModal">
              <ion-icon slot="icon-only" :icon="closeOutline" />
            </ion-button>
          </ion-buttons>
          <ion-title>{{ t("Configure Threshold") }}</ion-title>
        </ion-toolbar>
      </ion-header>

      <ion-content>
        <ion-list>
          <ion-item>
            <ion-select v-model="tempThreshold.unit" label="Unit" interface="popover" data-testid="smart-filter-threshold-unit-select">
              <ion-select-option value="units">
                {{ t("Units") }}
              </ion-select-option>
              <ion-select-option value="percent">
                {{ t("Percent") }}
              </ion-select-option>
            </ion-select>
          </ion-item>
        </ion-list>
        <div class="ion-padding">
          <ion-input
            v-model.number="tempThreshold.value"
            fill="outline"
            type="number"
            min="0"
            label="Threshold"
            label-placement="floating"
            data-testid="smart-filter-threshold-value-input"
          />
        </div>

        <ion-fab slot="fixed" vertical="bottom" horizontal="end">
          <ion-fab-button data-testid="smart-filter-threshold-save-btn" @click="saveThreshold">
            <ion-icon :icon="checkmarkDoneOutline" />
          </ion-fab-button>
        </ion-fab>
      </ion-content>
    </ion-modal>
  </div>
</template>

<script setup lang="ts">
import { translate as t } from "@common";
import {
  IonButton, IonButtons, IonCheckbox, IonContent, IonFab, IonFabButton,
  IonHeader, IonIcon, IonInput, IonItem, IonItemDivider, IonList,
  IonModal, IonSearchbar, IonSelect, IonSelectOption, IonTitle, IonToolbar
} from "@ionic/vue";

import { checkmarkDoneOutline, closeOutline } from "ionicons/icons";
import { computed, reactive, ref } from "vue";
import { useUserStore } from "@/store/user";
import type { CountQueue } from "@/types/cycleCount";

const userProfile = useUserStore();

const props = defineProps<{ queue: CountQueue; selectedItems?: any[]; visibleItems?: any[] }>();
const emit = defineEmits<{ "select-all": [checked: boolean] }>();
const search = defineModel<string>("search", { required: true });
const filters = computed(() => userProfile.uiFilters.reviewDetail);
const sortOptions = [
  { label: "Alphabetic", value: "alphabetic" },
  { label: "Variance (Low → High)", value: "variance-asc" },
  { label: "Variance (High → Low)", value: "variance-desc" },
];
const statusOptions = computed(() => [
  ...(props.queue === "pendingReview" ? [{ label: "Open", value: "open" }] : []),
  { label: "Accepted", value: "accepted" },
  { label: "Rejected", value: "rejected" },
]);
const thresholdLabel = computed(() => {
  const { value, unit } = filters.value.threshold;

  return unit === "percent" ? `${value}%` : `${value} ${t("units")}`;
});

/* THRESHOLD MODAL */
const isThresholdModalOpen = ref(false);
const tempThreshold = reactive({ unit: "units", value: 0 });

function openThresholdModal() {
  Object.assign(tempThreshold, filters.value.threshold);
  isThresholdModalOpen.value = true;
}

function closeThresholdModal() {
  isThresholdModalOpen.value = false;
}

function saveThreshold() {
  updateFilter("threshold", { ...tempThreshold });
  closeThresholdModal();
}

function updateFilter(key: string, value: unknown) {
  userProfile.updateUiFilter("reviewDetail", key, value);
}

function handleComplianceChange(value: string) {
  if(value === "configure") {
    openThresholdModal();

    return;
  }

  updateFilter("compliance", value);
}

const isAllSelected = computed(() => {
  const eligible = props.visibleItems?.filter(item => !item.decisionOutcomeEnumId) || [];
  const selected = new Set(props.selectedItems?.map(item => item.productId));

  return eligible.length > 0 && eligible.every(item => selected.has(item.productId));
});
</script>

<style scoped>
.smart-controls {
  position: sticky;
  top: 0;
  background: var(--ion-background-color);
  z-index: 999;
}

.filters {
  display: flex;
  gap: var(--spacer-sm);
  align-items: center;
  padding-inline: var(--spacer-sm);
  padding-block: var(--spacer-xs);
}

.filters > * {
  flex: 1;
}

.filters ion-searchbar {
  padding-inline: 0;
  padding-block: 0;
}

.filters ion-item {
  --inner-padding-end: 0;
  --padding-start: 0;
  --min-height: 40px;
}

@media (max-width: 991px) {
  .filters {
    flex-direction: column;
    align-items: stretch;
    gap: var(--spacer-xs);
    padding-inline: var(--spacer-sm);
    padding-block: var(--spacer-xs);
  }

  .filters ion-searchbar {
    width: 100%;
    padding-inline: 0;
    padding-block: 0;
  }

  .filters ion-item {
    width: 100%;
    --padding-start: 0;
    --inner-padding-end: 0;
  }
}

.sort-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding-inline: var(--spacer-sm);
}

.select-left {
  display: flex;
  align-items: center;
  gap: 8px;
}

.selected-count {
  font-size: 0.9rem;
  color: var(--ion-color-medium);
}
</style>
