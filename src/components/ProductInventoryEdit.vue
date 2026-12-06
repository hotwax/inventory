<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" @click="closeModal()">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate("Adjust inventory") }}</ion-title>
    </ion-toolbar>
  </ion-header>

  <ion-content>
    <ion-item lines="none">
      <ion-select v-model="selectedVarianceReason" :label="translate('Reason')" label-placement="fixed" placeholder="Select" interface="popover">
        <ion-select-option v-for="reason in reasons" :key="reason.value" :value="reason.value">
          {{ translate(reason.label) }}
        </ion-select-option>
      </ion-select>
    </ion-item>

    <p v-if="reasonMessage" class="ion-padding-horizontal" role="status">
      {{ reasonMessage }}
    </p>

    <ion-segment :value="varianceAction" @ion-change="varianceAction = ($event.detail.value as any)">
      <ion-segment-button value="ADD">
        <ion-label>{{ translate("Add") }}</ion-label>
      </ion-segment-button>
      <ion-segment-button value="REMOVE">
        <ion-label>{{ translate("Remove") }}</ion-label>
      </ion-segment-button>
    </ion-segment>

    <div class="form-fields ion-padding">
      <ion-input v-model="variance" fill="outline" label-placement="floating" type="number" min="0" inputmode="numeric" :label="translate('Variance')" />
      <ion-textarea
        v-model="comment"
        fill="outline"
        :label="translate('Comment (optional)')"
        label-placement="floating"
        :helper-text="selectedProducts.length > 1 ? translate('Applies to every selected product.') : undefined"
        :maxlength="255"
        :counter="true"
        :rows="3"
      />
    </div>

    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button :disabled="saving || !validReason || !(Number(variance) > 0)" :aria-label="translate('Save')" @click="updateInventory()">
        <ion-icon :icon="saveOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common";
import { IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInput, IonSegment, IonSegmentButton, IonSelect, IonSelectOption, IonTextarea, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { closeOutline, saveOutline } from "ionicons/icons";
import { computed, ref } from "vue";
import { useInventory } from "@/composables/useInventory";
import { useVarianceReasons } from "@/composables/useVarianceReasons";
import { useUserStore } from "@/store/user";

const { recordVariance } = useInventory();
const { reasons, reasonMessage } = useVarianceReasons();

const props = defineProps<{ selectedProducts: Record<string, any>[]; selectedFacility: string; currentConfig?: Record<string, any> }>()

const variance = ref<number | string>(0);
const comment = ref("");
const saving = ref(false);
const varianceAction = ref("ADD")
const selectedVarianceReason = ref("")
const validReason = computed(() => reasons.value.some(reason => reason.value === selectedVarianceReason.value));

function closeModal() {
  modalController.dismiss();
}

async function updateInventory() {
  if(saving.value || !Number.isFinite(Number(variance.value)) || Number(variance.value) <= 0) {return;}
  if(!validReason.value) {
    commonUtil.showToast(translate("Please select a variance reason."));

    return;
  }
  saving.value = true;
  try {
    const reasonEnumId = selectedVarianceReason.value;
    const comments = comment.value.trim() || undefined;
    const varianceList = props.selectedProducts
      .map((item: any) => {
        return {
          inventoryItemId: props.currentConfig?.inventoryItemId ?? item.inventoryItemId,
          productId: item.productId,
          facilityId: props.selectedFacility,
          reasonEnumId,
          quantity: Number(variance.value) * (varianceAction.value === "REMOVE" ? -1 : 1),
          comments
        };
      });

    const response = await recordVariance({
      partyId: useUserStore().current?.partyId || "",
      varianceList
    });

    if(commonUtil.hasError(response)) {throw response.data;}
    commonUtil.showToast(translate("Variance logged successfully."));
    modalController.dismiss({ updated: true })
  } catch (error) {
    const serverError = commonUtil.getErrorMessage(error);
    logger.error("Error logging variance:", error);
    commonUtil.showToast(`${translate("Failed to log variance. Please try again.")} ${serverError}`);
  } finally {
    saving.value = false;
  }
}
</script>
