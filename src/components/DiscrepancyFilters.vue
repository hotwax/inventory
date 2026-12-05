<template>
  <ion-menu side="end" type="overlay">
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ translate("Filters") }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-list data-testid="discrepancy-filters-list">
        <ion-item lines="none">
          <ion-label>
            <h1>{{ translate("Type") }}</h1>
          </ion-label>
        </ion-item>
        <ion-item lines="none">
          <ion-select data-testid="discrepancy-filter-type-select" :label="translate('Discrepancy Type')" interface="popover" :value="selectedTab" @ion-change="$emit('update:selectedTab', $event.detail.value)">
            <ion-select-option value="TransferOrderOverReceived">
              {{ translate("Over") }}
            </ion-select-option>
            <ion-select-option value="TransferOrderUnderReceived">
              {{ translate("Under") }}
            </ion-select-option>
            <ion-select-option value="TransferOrderMisshipped">
              {{ translate("Mis-shipped") }}
            </ion-select-option>
          </ion-select>
        </ion-item>

        <ion-item lines="none">
          <ion-label>
            <h1>{{ translate("Location") }}</h1>
          </ion-label>
        </ion-item>
        <FacilityFilterItem
          data-testid="discrepancy-filter-origin-select"
          :label="translate('Origin')"
          :facilities="facilities"
          :disabled="selectedTab === 'TransferOrderMisshipped'"
          :facility-id="originFacilityId"
          @update:facility-id="$emit('update:originFacilityId', $event)"
        />
        <FacilityFilterItem
          data-testid="discrepancy-filter-destination-select"
          :label="translate('Destination')"
          :facilities="facilities"
          :disabled="selectedTab === 'TransferOrderMisshipped'"
          :facility-id="destinationFacilityId"
          @update:facility-id="$emit('update:destinationFacilityId', $event)"
        />
      </ion-list>
    </ion-content>
  </ion-menu>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonContent, IonHeader, IonItem, IonLabel, IonList, IonMenu, IonSelect, IonSelectOption, IonTitle, IonToolbar } from "@ionic/vue";
import type { PropType } from "vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import type { FacilityOption } from "@/components/FacilitySelectModal.vue";

defineProps({
  selectedTab: { type: String, default: "" },
  originFacilityId: { type: String, default: "" },
  destinationFacilityId: { type: String, default: "" },
  facilities: { type: Array as PropType<FacilityOption[]>, default: () => [] }
});

defineEmits(["update:selectedTab", "update:originFacilityId", "update:destinationFacilityId"]);
</script>
