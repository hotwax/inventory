<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" fill="clear" data-testid="multi-facility-cancel" @click="close">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate(single ? "Select facility" : "Select facilities") }}</ion-title>
      <ion-buttons v-if="allowAll && !single" slot="end">
        <ion-button data-testid="facility-filter-clear-all-btn" :disabled="!selectedFacilityIds.length" @click="selectedFacilityIds = []">
          {{ translate("Clear all") }}
        </ion-button>
      </ion-buttons>
    </ion-toolbar>
    <ion-toolbar>
      <ion-searchbar v-model="searchTerm" data-testid="facility-filter-search-input" :placeholder="translate('Search facilities')" />
    </ion-toolbar>
  </ion-header>

  <ion-content>
    <ion-list v-if="single">
      <ion-radio-group v-model="selectedFacilityId">
        <ion-item v-if="allowAll">
          <ion-radio value="" label-placement="end" justify="start" data-testid="facility-filter-all">
            {{ translate("All facilities") }}
          </ion-radio>
        </ion-item>
        <ion-item v-for="facility in filteredFacilities" :key="facility.facilityId">
          <ion-radio :value="facility.facilityId" :disabled="facility.facilityId === disabledFacilityId" label-placement="end" justify="start" :data-testid="'facility-filter-radio-' + facility.facilityId">
            <ion-label>
              {{ facility.facilityName || facility.facilityId }}
              <p>{{ facility.facilityId }}</p>
            </ion-label>
          </ion-radio>
        </ion-item>
      </ion-radio-group>
    </ion-list>
    <ion-list v-else>
      <ion-item v-for="facility in filteredFacilities" :key="facility.facilityId">
        <ion-checkbox :data-testid="'facility-filter-checkbox-' + facility.facilityId" label-placement="end" justify="start" :checked="selectedFacilityIds.includes(facility.facilityId)" @ion-change="toggleFacility(facility.facilityId)">
          <ion-label>
            {{ facility.facilityName || facility.facilityId }}
            <p>{{ facility.facilityId }}</p>
          </ion-label>
        </ion-checkbox>
      </ion-item>
    </ion-list>
    <p v-if="!filteredFacilities.length" class="ion-padding ion-text-center">
      {{ translate("No facilities found") }}
    </p>
    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button
        data-testid="multi-facility-apply"
        :disabled="!allowAll && !selectedFacilityIds.length"
        :aria-label="translate('Apply')"
        @click="apply"
      >
        <ion-icon :icon="checkmarkOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script lang="ts">
export interface FacilityOption {
  facilityId: string;
  facilityName?: string;
}
</script>

<script setup lang="ts">
import { translate } from "@common";
import { IonButton, IonButtons, IonCheckbox, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonRadio, IonRadioGroup, IonSearchbar, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { checkmarkOutline, closeOutline } from "ionicons/icons";
import { computed, ref, toValue } from "vue";

const props = defineProps<{
  currentFacilityIds: string[];
  facilities: FacilityOption[] | (() => FacilityOption[]);
  disabledFacilityId?: string;
  single?: boolean;
  allowAll?: boolean;
}>();

const searchTerm = ref("");
const selectedFacilityIds = ref([...props.currentFacilityIds]);
const selectedFacilityId = computed({
  get: () => selectedFacilityIds.value[0] || "",
  set: (id: string) => { selectedFacilityIds.value = id ? [id] : []; },
});
const filteredFacilities = computed(() => {
  const facilities = toValue(props.facilities);
  const search = searchTerm.value.trim().toLowerCase();
  if(!search) {return facilities;}

  return facilities.filter(facility =>
    `${facility.facilityName || ""} ${facility.facilityId || ""}`.toLowerCase().includes(search));
});

function toggleFacility(facilityId: string) {
  selectedFacilityIds.value = selectedFacilityIds.value.includes(facilityId)
    ? selectedFacilityIds.value.filter((id) => id !== facilityId)
    : [...selectedFacilityIds.value, facilityId];
}

function close() {
  modalController.dismiss();
}

function apply() {
  if(props.allowAll || selectedFacilityIds.value.length) {
    modalController.dismiss({ facilityIds: selectedFacilityIds.value });
  }
}
</script>
