<template>
  <ion-modal :is-open="isOpen" data-testid="facet-filter-modal" @did-dismiss="handleClose" @did-present="initializeModal">
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-button :aria-label="translate('Close')" data-testid="facet-filter-close-btn" @click="handleClose">
            <ion-icon slot="icon-only" :icon="closeOutline" />
          </ion-button>
        </ion-buttons>
        <ion-title data-testid="facet-filter-title">
          {{ translate(title) }}
        </ion-title>
        <ion-buttons slot="end">
          <ion-button :disabled="!selectedIds.length" data-testid="facet-filter-clear-all-btn" @click="clearAll">
            {{ translate("Clear all") }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
      <ion-toolbar>
        <ion-searchbar v-model="queryString" :placeholder="translate(searchPlaceholder)" data-testid="facet-filter-search-input" @ion-focus="selectSearchBarText($event)" @ion-input="findOption()" />
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list data-testid="facet-filter-list">
        <div v-if="isLoading" class="empty-state" data-testid="facet-filter-loading">
          <ion-item lines="none">
            <ion-spinner slot="start" color="secondary" name="crescent" />
            {{ translate("Fetching options") }}
          </ion-item>
        </div>
        <div v-else-if="!filteredOptions.length" class="empty-state" data-testid="facet-filter-empty-state">
          <p>{{ translate("No options found") }}</p>
        </div>
        <div v-else>
          <ion-item v-for="option in filteredOptions" :key="option.value" :data-testid="'facet-filter-item-' + option.value">
            <ion-checkbox
              :checked="selectedIds.includes(option.value)"
              :data-testid="'facet-filter-checkbox-' + option.value"
              @ion-change="toggleSelection(option.value, $event.detail.checked)"
            >
              <ion-label class="ion-text-wrap">
                {{ option.label }}
                <p v-if="option.groupLabel">
                  {{ option.groupLabel }}
                </p>
              </ion-label>
            </ion-checkbox>
          </ion-item>
        </div>
      </ion-list>

      <ion-fab slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button data-testid="facet-filter-apply-btn" @click="applySelection">
          <ion-icon :icon="checkmarkOutline" />
        </ion-fab-button>
      </ion-fab>
    </ion-content>
  </ion-modal>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonButton, IonButtons, IonCheckbox, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonModal, IonSearchbar, IonSpinner, IonTitle, IonToolbar } from "@ionic/vue";
import { checkmarkOutline, closeOutline } from "ionicons/icons";
import { ref, watch } from "vue";
import { FacetOption } from "@/composables/useProductFacets";

const props = withDefaults(defineProps<{
  isOpen: boolean;
  selectedValues: string[];
  options: FacetOption[];
  title?: string;
  searchPlaceholder?: string;
  isLoading?: boolean;
}>(), {
  title: "Select options",
  searchPlaceholder: "Search options",
  isLoading: false
});

const emit = defineEmits<{
  "update:isOpen": [value: boolean];
  "apply": [value: string[]];
}>();

const queryString = ref("");
const filteredOptions = ref<FacetOption[]>([]);
const selectedIds = ref<string[]>([]);

function initializeModal() {
  queryString.value = "";
  filteredOptions.value = props.options || [];
  selectedIds.value = [...props.selectedValues];
}

function handleClose() {
  emit("update:isOpen", false);
  queryString.value = "";
  filteredOptions.value = [];
  selectedIds.value = [];
}

// The options are fetched after the modal is presented, so re-apply the search on every update
watch(() => props.options, () => {
  if(props.isOpen) {findOption();}
});

function findOption() {
  const searchedString = (queryString.value || "").trim().toLowerCase();
  if(searchedString) {
    filteredOptions.value = (props.options || []).filter((option: FacetOption) =>
      option.label?.toLowerCase().includes(searchedString) ||
      option.groupLabel?.toLowerCase().includes(searchedString));
  } else {
    filteredOptions.value = props.options || [];
  }
}

async function selectSearchBarText(event: any) {
  const element = await event.target.getInputElement();
  element.select();
}

function toggleSelection(value: string, checked: boolean) {
  if(checked) {
    if(!selectedIds.value.includes(value)) {
      selectedIds.value.push(value);
    }
  } else {
    selectedIds.value = selectedIds.value.filter((selected: string) => selected !== value);
  }
}

function applySelection() {
  emit("apply", [...selectedIds.value]);
  handleClose();
}

function clearAll() {
  selectedIds.value = [];
}
</script>

<style scoped>
/* Inset via padding, not margin: the ion-searchbar host is width:100%, so a 24px inline margin
   pushes it 24px past each toolbar edge instead of insetting it. */
ion-searchbar {
  padding-inline: var(--spacer-base);
}
</style>
