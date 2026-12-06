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

    <ion-list lines="none" class="ion-no-padding">
      <ion-radio-group v-model="varianceAction" class="direction-options" :aria-label="translate('Adjustment direction')">
        <ion-item v-for="action in ['Add', 'Remove']" :key="action">
          <ion-radio :value="action" label-placement="end" justify="start">
            {{ translate(action) }}
          </ion-radio>
        </ion-item>
      </ion-radio-group>
    </ion-list>

    <div class="form-fields ion-padding">
      <ion-input v-model="variance" fill="outline" label-placement="floating" type="number" min="0" inputmode="numeric" :label="translate('Variance')" />
      <div>
        <table class="stock-preview" :aria-label="translate('Quantity on hand')">
          <thead>
            <tr>
              <th v-if="bulk" scope="col">
                {{ translate("Product") }}
              </th>
              <th scope="col">
                {{ translate("Current on hand") }}
              </th>
              <th scope="col">
                {{ translate("Projected on hand") }}
              </th>
            </tr>
          </thead>
          <tbody aria-live="polite">
            <tr v-for="{ product, current, projected } in previewRows" :key="product.productId">
              <th v-if="bulk" scope="row">
                {{ product.primaryId || product.productId }}
                <ion-note v-if="product.secondaryId && product.secondaryId !== product.primaryId">
                  {{ product.secondaryId }}
                </ion-note>
              </th>
              <td>{{ current }}</td>
              <td><strong>{{ projected }}</strong></td>
            </tr>
          </tbody>
        </table>
        <ion-button v-if="selectedProducts.length > previewLimit" fill="clear" size="small" :aria-expanded="showAll" @click="showAll = !showAll">
          {{ showAll ? translate("Show fewer") : translate("Show all {count} products", { count: selectedProducts.length }) }}
        </ion-button>
      </div>
      <ion-textarea
        v-model="comment"
        fill="outline"
        :label="translate('Comment (optional)')"
        label-placement="floating"
        :helper-text="bulk ? translate('Applies to every selected product.') : undefined"
        :maxlength="255"
        :counter="true"
        :rows="3"
      />
    </div>

    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button :disabled="saving || !validReason || !delta" :aria-label="translate('Save')" @click="updateInventory()">
        <ion-icon :icon="saveOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common";
import { IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInput, IonItem, IonList, IonNote, IonRadio, IonRadioGroup, IonSelect, IonSelectOption, IonTextarea, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { closeOutline, saveOutline } from "ionicons/icons";
import { computed, ref } from "vue";
import { useInventory } from "@/composables/useInventory";
import { useVarianceReasons } from "@/composables/useVarianceReasons";
import { useUserStore } from "@/store/user";
import { toNumber } from "@/utils/replenishmentMetrics";

const { recordVariance } = useInventory();
const { reasons, reasonMessage } = useVarianceReasons();

const props = defineProps<{
  selectedFacility: string;
  selectedProducts: {
    productId: string;
    inventoryItemId?: string | null;
    quantityOnHand?: number | string | null;
    primaryId?: string;
    secondaryId?: string;
  }[];
}>();

const variance = ref<number | string>(0);
const comment = ref("");
const saving = ref(false);
const varianceAction = ref<"Add" | "Remove">("Add");
const selectedVarianceReason = ref("");
const validReason = computed(() => reasons.value.some(reason => reason.value === selectedVarianceReason.value));

const bulk = computed(() => props.selectedProducts.length > 1);
const previewLimit = 3;
const showAll = ref(false);
const quantityFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 6 });
const delta = computed(() => {
  const amount = toNumber(variance.value);

  return amount === null || amount < 0 ? null : (varianceAction.value === "Remove" ? -amount : amount);
});
const previewRows = computed(() => (showAll.value ? props.selectedProducts : props.selectedProducts.slice(0, previewLimit)).map(product => {
  const current = toNumber(product.quantityOnHand);

  return {
    product,
    current: current === null ? translate("Not available") : quantityFormat.format(current),
    projected: current === null ? translate("Not available") : delta.value === null ? "—" : quantityFormat.format(current + delta.value),
  };
}));

function closeModal() {
  modalController.dismiss();
}

async function updateInventory() {
  const quantity = delta.value;
  if(saving.value || !quantity) {return;}
  if(!validReason.value) {
    commonUtil.showToast(translate("Please select a variance reason."));

    return;
  }
  saving.value = true;
  try {
    const reasonEnumId = selectedVarianceReason.value;
    const comments = comment.value.trim() || undefined;
    const varianceList = props.selectedProducts.map(({ productId, inventoryItemId }) => ({
      inventoryItemId,
      productId,
      facilityId: props.selectedFacility,
      reasonEnumId,
      quantity,
      comments
    }));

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

<style scoped>
.direction-options {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}

.stock-preview {
  width: 100%;
  border-collapse: collapse;
  font-variant-numeric: tabular-nums;
}

.stock-preview :is(th, td) {
  text-align: end;
  padding: var(--spacer-xs);
  overflow-wrap: anywhere;
}

.stock-preview :is(th, td):first-child {
  text-align: start;
}

.stock-preview thead {
  border-bottom: var(--border-medium);
}

.stock-preview ion-note {
  display: block;
}
</style>
