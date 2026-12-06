<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" @click="closeModal()">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate("Adjust Config") }}</ion-title>
    </ion-toolbar>
  </ion-header>

  <ion-content>
    <ion-list>
      <ion-item>
        <ion-select v-model="allowBrokering" :label="translate('Allow Brokering')" placeholder="Select" interface="popover">
          <ion-select-option value="Y">
            {{ "Y" }}
          </ion-select-option>
          <ion-select-option value="N">
            {{ "N" }}
          </ion-select-option>
        </ion-select>
      </ion-item>
      <ion-item>
        <ion-select v-model="allowPickup" :label="translate('Allow Pickup')" placeholder="Select" interface="popover">
          <ion-select-option value="Y">
            {{ "Y" }}
          </ion-select-option>
          <ion-select-option value="N">
            {{ "N" }}
          </ion-select-option>
        </ion-select>
      </ion-item>
    </ion-list>
    <div class="form-fields ion-padding">
      <ion-input v-model="minimumStock" fill="outline" label-placement="floating" type="number" min="0" placeholder="0" :label="translate(isChannelScope ? 'Threshold' : 'Safety stock')" @keydown="isValidPositiveNumber" />
      <ion-input v-if="!isChannelScope" v-model="daysToShip" fill="outline" label-placement="floating" type="number" min="0" placeholder="0" label="Days to Ship" @keydown="isValidPositiveNumber" />
    </div>

    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button @click="updateConfig()">
        <ion-icon :icon="saveOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common";
import { IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInput, IonSelect, IonSelectOption, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { closeOutline, saveOutline } from "ionicons/icons";
import { computed, onMounted, ref } from "vue";
import { useProductFacility } from "@/composables/useProductFacility";

const { updateProductFacility } = useProductFacility();

const props = defineProps<{ selectedProducts: Record<string, any>[]; selectedFacility: string; currentConfig?: Record<string, any>; scopeType?: string }>()
const isChannelScope = computed(() => props.scopeType === "channel");

const allowPickup = ref("");
const allowBrokering = ref("")
const minimumStock = ref();
const daysToShip = ref();

onMounted(() => {
  if(props.currentConfig) {
    allowBrokering.value = props.currentConfig.allowBrokering ?? "";
    allowPickup.value = props.currentConfig.allowPickup ?? "";
    minimumStock.value = props.currentConfig.minimumStock;
    daysToShip.value = props.currentConfig.daysToShip;
  }
});

function closeModal() {
  modalController.dismiss();
}

function isValidPositiveNumber(event: KeyboardEvent) {
  if(event.key.length === 1 && !/^\d$/.test(event.key) && !event.ctrlKey && !event.metaKey) {
    event.preventDefault();
  }
}

async function updateConfig() {
  const params = {
    facilityId: props.selectedFacility
  } as Record<string, string | number>

  if(allowBrokering.value) {
    params.allowBrokering = allowBrokering.value
  }

  if(allowPickup.value) {
    params.allowPickup = allowPickup.value
  }

  if(minimumStock.value === 0 || minimumStock.value) {
    const minStockVal = Number(minimumStock.value);
    if(minStockVal < 0 || !Number.isInteger(minStockVal)) {
      commonUtil.showToast(translate(isChannelScope.value ? "Threshold must be a non-negative integer." : "Safety stock must be a non-negative integer."));

      return;
    }
    params.minimumStock = minStockVal;
  }

  if(!isChannelScope.value && (daysToShip.value === 0 || daysToShip.value)) {
    const daysToShipVal = Number(daysToShip.value);
    if(daysToShipVal < 0 || !Number.isInteger(daysToShipVal)) {
      commonUtil.showToast(translate("Days to Ship must be a non-negative integer."));

      return;
    }
    params.daysToShip = daysToShipVal;
  }

  const selectedProductIds = props.selectedProducts.map((product: any) => product.productId)
  try {
    const payload = []
    for(const productId of selectedProductIds) {
      payload.push({
        ...params,
        productId
      })
    }
    await updateProductFacility(payload);
    modalController.dismiss({ updated: true });
    commonUtil.showToast(translate("Inventory config update for selected products"))
  } catch (err) {
    logger.error("Failed to update inventory config for product facilities", err);
    const serverError = commonUtil.getErrorMessage(err);
    commonUtil.showToast(`${translate("Failed to update inventory config for product facilities")}. ${serverError}`);
  }
}
</script>
