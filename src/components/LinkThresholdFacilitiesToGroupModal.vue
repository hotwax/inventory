<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" @click="closeModal">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ props.title || translate("Link threshold") }}</ion-title>
    </ion-toolbar>
  </ion-header>

  <ion-content>
    <ion-list v-if="configFacilities.length">
      <ion-radio-group v-model="selectedFacilityId">
        <ion-item v-for="facility in configFacilities" :key="facility.facilityId">
          <ion-radio :value="facility.facilityId">
            <ion-label>
              {{ facility.facilityName }}
              <p>{{ facility.facilityId }}</p>
            </ion-label>
          </ion-radio>
        </ion-item>
      </ion-radio-group>
    </ion-list>

    <div v-else class="empty-state">
      <p>{{ translate("No facility found.") }}</p>
    </div>

    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button :disabled="!isFacilityUpdated()" @click="saveFacility()">
        <ion-icon :icon="saveOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { commonUtil, emitter, logger, translate } from "@common";
import { IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonRadio, IonRadioGroup, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { closeOutline, saveOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { onMounted, ref } from "vue";
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import { useChannelStore } from "@/store/channel";
import { useProductStore } from "@/store/productStore";

const productStore = useProductStore();
const channelStore = useChannelStore();
const selectedFacilityId = ref("");
const props = defineProps<{ group: Record<string, any>; selectedConfigFacility?: { facilityId: string; fromDate?: string }; title: string }>();

const { configFacilities } = useInventoryFacilities(() => productStore.currentProductStore.productStoreId);

onMounted(() => {
  selectedFacilityId.value = props.selectedConfigFacility?.facilityId || "";
})

function closeModal() {
  modalController.dismiss({ dismissed: true });
}

async function saveFacility() {
  if(!selectedFacilityId.value) {
    commonUtil.showToast(translate("Please select a facility to update."))

    return;
  }
  let resp: any;

  emitter.emit("presentLoader");

  try {
    if(props.selectedConfigFacility?.facilityId) {
      resp = await channelStore.updateFacilityAssociationWithGroup({
        facilityGroupId: props.group.facilityGroupId,
        facilityId: props.selectedConfigFacility.facilityId,
        fromDate: props.selectedConfigFacility.fromDate,
        thruDate: DateTime.now().toMillis()
      }) as any;
      if(resp && commonUtil.hasError(resp)) {
        throw resp.data;
      }
    }

    resp = await channelStore.updateFacilityAssociationWithGroup({
      facilityGroupId: props.group.facilityGroupId,
      facilityId: selectedFacilityId.value,
      fromDate: DateTime.now().toMillis()
    }) as any;
    if(resp && !commonUtil.hasError(resp)) {
      commonUtil.showToast(translate("Threshold facility updated successfully."))
      modalController.dismiss();
    } else {
      throw resp ? resp.data : "Failed to update threshold facility.";
    }
  } catch (err: any) {
    logger.error(err)
    const serverError = commonUtil.getErrorMessage(err);
    commonUtil.showToast(`${translate("Failed to update threshold facility.")} ${serverError}`);
  }
  emitter.emit("dismissLoader");
}

function isFacilityUpdated() {
  return props.selectedConfigFacility?.facilityId !== selectedFacilityId.value
}
</script>

<style scoped>
  ion-content {
    --padding-bottom: 80px;
  }
</style>
