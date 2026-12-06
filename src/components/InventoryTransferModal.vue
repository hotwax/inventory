<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" @click="modalController.dismiss()">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate('Create inventory transfer') }}</ion-title>
    </ion-toolbar>
  </ion-header>
  <ion-content class="ion-padding">
    <ion-list lines="full">
      <ion-item>
        <ion-select v-model="facilityId" :label="translate('Source facility')" label-placement="stacked" interface="popover">
          <ion-select-option v-for="facility in facilities" :key="facility.facilityId" :value="facility.facilityId" :disabled="facility.facilityId === facilityIdTo">
            {{ facility.facilityName || facility.facilityId }}
          </ion-select-option>
        </ion-select>
      </ion-item>
      <ion-item>
        <ion-select v-model="facilityIdTo" :label="translate('Destination facility')" label-placement="stacked" interface="popover">
          <ion-select-option v-for="facility in facilities" :key="facility.facilityId" :value="facility.facilityId" :disabled="facility.facilityId === facilityId">
            {{ facility.facilityName || facility.facilityId }}
          </ion-select-option>
        </ion-select>
      </ion-item>
    </ion-list>
    <div class="form-fields">
      <ion-input v-model="productId" fill="outline" :label="translate('Product ID')" label-placement="floating" />
      <ion-input v-model.number="quantity" fill="outline" type="number" inputmode="decimal" :min="0" :label="translate('Quantity')" label-placement="floating" />
      <ion-input v-model="orderId" fill="outline" :label="translate('Order ID')" label-placement="floating" />
      <ion-input v-model="orderItemSeqId" fill="outline" :label="translate('Order item sequence ID')" label-placement="floating" />
      <ion-textarea v-model="comments" fill="outline" :label="translate('Comments')" label-placement="floating" :rows="3" />
    </div>
    <ion-note v-if="validationMessage" color="danger">
      {{ validationMessage }}
    </ion-note>
    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button :disabled="submitting || !canSubmit" :aria-label="translate('Create inventory transfer')" @click="submit">
        <ion-icon :icon="sendOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common";
import {
  IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInput,
  IonItem, IonList, IonNote, IonSelect, IonSelectOption, IonTextarea, IonTitle, IonToolbar,
  modalController,
} from "@ionic/vue";
import { closeOutline, sendOutline } from "ionicons/icons";
import { computed, ref } from "vue";
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import { useInventoryTransferStore } from "@/store/inventoryTransfer";

const transferStore = useInventoryTransferStore();
const facilityId = ref("");
const facilityIdTo = ref("");
const productId = ref("");
const quantity = ref<number | null>(null);
const orderId = ref("");
const orderItemSeqId = ref("");
const comments = ref("");
const submitting = ref(false);
const submitFailed = ref(false);
const submitErrorMessage = ref("");
const { facilities } = useInventoryFacilities();
const sameFacility = computed(() => Boolean(facilityId.value && facilityId.value === facilityIdTo.value));
const canSubmit = computed(() => Boolean(facilityId.value && facilityIdTo.value && productId.value.trim() && Number(quantity.value) > 0 && !sameFacility.value));
const validationMessage = computed(() => {
  if(submitFailed.value) {return submitErrorMessage.value || translate("Failed to create inventory transfer.");}
  if(sameFacility.value) {return translate("Source and destination must be different.");}

  return "";
});

async function submit() {
  if(submitting.value || !canSubmit.value) {return;}
  submitting.value = true;
  submitFailed.value = false;
  submitErrorMessage.value = "";
  try {
    const response: any = await transferStore.createInventoryTransfer({
      facilityId: facilityId.value,
      facilityIdTo: facilityIdTo.value,
      productId: productId.value.trim(),
      quantity: Number(quantity.value),
      orderId: orderId.value.trim() || undefined,
      orderItemSeqId: orderItemSeqId.value.trim() || undefined,
      comments: comments.value.trim() || undefined,
    });
    if(commonUtil.hasError(response)) {throw response.data;}
    await modalController.dismiss({ inventoryTransferId: response.data?.inventoryTransferId }, "confirm");
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    submitErrorMessage.value = `${translate("Failed to create inventory transfer.")} ${serverError}`;
    submitFailed.value = true;
  } finally {
    submitting.value = false;
  }
}
</script>

<style scoped>ion-content { --padding-bottom: 80px; }</style>
