<template>
  <ion-list :data-testid="`${prefix}-list`">
    <ion-item lines="none">
      <ion-label>
        <h1>{{ translate("Type") }}</h1>
      </ion-label>
    </ion-item>
    <ion-item lines="none">
      <ion-select v-model="selectedTab" :data-testid="`${prefix}-type-select`" :label="translate('Discrepancy Type')" interface="popover">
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
      v-model:facility-id="originFacilityId"
      :data-testid="`${prefix}-origin-select`"
      :label="translate('Origin')"
      :facilities="facilities"
      :disabled="selectedTab === 'TransferOrderMisshipped'"
    />
    <FacilityFilterItem
      v-model:facility-id="destinationFacilityId"
      :data-testid="`${prefix}-destination-select`"
      :label="translate('Destination')"
      :facilities="facilities"
      :disabled="selectedTab === 'TransferOrderMisshipped'"
    />
  </ion-list>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonItem, IonLabel, IonList, IonSelect, IonSelectOption } from "@ionic/vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import type { FacilityOption } from "@/components/FacilitySelectModal.vue";

defineProps<{ prefix: string; facilities: FacilityOption[] }>();
const selectedTab = defineModel<string>("selectedTab", { required: true });
const originFacilityId = defineModel<string>("originFacilityId", { required: true });
const destinationFacilityId = defineModel<string>("destinationFacilityId", { required: true });
</script>
