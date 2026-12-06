<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" :data-testid="receiving ? 'bulk-modal-close-btn' : 'close-fulfillment-back-btn'" :disabled="state.running" @click="modalController.dismiss()">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ receiving ? translate("Bulk Receive") : translate("Close Fulfillment") }}</ion-title>
    </ion-toolbar>
    <ion-progress-bar v-if="receiving" :value="receiptProgress" :color="delta ? 'danger' : 'success'" />
  </ion-header>

  <ion-content>
    <template v-if="!state.running && !state.finished">
      <template v-if="receiving">
        <ion-list lines="none">
          <ion-list-header>
            <p>{{ translate("You are about to bulk receive") }} {{ items.length }} {{ translate("items.") }}</p>
          </ion-list-header>
          <ion-item v-if="pendingFulfillment" lines="none">
            <ion-label color="warning" class="ion-text-wrap">
              {{ pendingFulfillment }} {{ translate("items are pending fulfillment and will be skipped in this bulk action.") }}
            </ion-label>
          </ion-item>
          <ion-accordion-group>
            <ion-accordion value="summary">
              <ion-item slot="header" color="light">
                <ion-label>
                  {{ translate("To be received") }}
                  <p>{{ unitsToReceive }} {{ translate("units") }}</p>
                </ion-label>
                <ion-badge slot="end" :color="delta ? 'danger' : 'success'">
                  {{ delta > 0 ? '+' : '' }}{{ delta }} {{ translate("discrepancy") }}
                </ion-badge>
              </ion-item>
              <div slot="content">
                <ion-item lines="none">
                  <ion-label>
                    <h3>{{ translate("Total Ordered") }}</h3>
                    <p>{{ totals.ordered }} {{ translate("units") }}</p>
                  </ion-label>
                </ion-item>
                <ion-item lines="none">
                  <ion-label>
                    <h3>{{ translate("Total Shipped") }}</h3>
                    <p>{{ totals.shipped }} {{ translate("units") }}</p>
                  </ion-label>
                </ion-item>
                <ion-item lines="none">
                  <ion-label>
                    <h3>{{ translate("Already Received") }}</h3>
                    <p>{{ totals.received }} {{ translate("units") }}</p>
                  </ion-label>
                </ion-item>
              </div>
            </ion-accordion>
          </ion-accordion-group>
        </ion-list>

        <ion-list>
          <ion-list-header data-testid="bulk-modal-receive-as-header">
            {{ translate("Receive as") }}
          </ion-list-header>
          <ion-radio-group data-testid="bulk-modal-receive-mode-group" :value="receiveMode" @ion-change="receiveMode = $event.detail.value">
            <ion-item>
              <ion-radio data-testid="bulk-modal-receive-mode-issued" value="ISSUED" class="ion-text-wrap" :disabled="!totals.shipped">
                <ion-label>
                  {{ translate("Remaining shipped quantity") }}
                  <p v-if="totals.shipped">
                    {{ discrepancy('ISSUED') }} {{ translate("unit discrepancy") }}
                  </p>
                </ion-label>
              </ion-radio>
            </ion-item>
            <ion-item>
              <ion-radio data-testid="bulk-modal-receive-mode-ordered" value="ORDERED" class="ion-text-wrap">
                <ion-label>
                  {{ translate("Remaining ordered quantity") }}
                  <p>{{ discrepancy('ORDERED') > 0 ? '+' : '' }}{{ discrepancy('ORDERED') }} {{ translate("unit discrepancy") }}</p>
                </ion-label>
              </ion-radio>
            </ion-item>
            <ion-item>
              <ion-radio data-testid="bulk-modal-receive-mode-close" value="CLOSE" class="ion-text-wrap">
                <ion-label>
                  {{ translate("Close items with 0 receipt") }}
                  <p>{{ discrepancy('CLOSE') }} {{ translate("unit discrepancy") }}</p>
                </ion-label>
              </ion-radio>
            </ion-item>
          </ion-radio-group>
        </ion-list>
      </template>
      <template v-else>
        <div class="ion-padding">
          <p>{{ translate("The following unfulfilled quantities will be cancelled and reservations released.") }}</p>
          <p>
            <ion-text color="danger">
              {{ items.length }} {{ translate("items") }} &nbsp;·&nbsp; {{ totalCancelQty }} {{ translate("units will be cancelled") }}
            </ion-text>
          </p>
        </div>

        <ion-list data-testid="close-fulfillment-list">
          <ion-item v-for="item in items.slice(0, previewLimit)" :key="item.orderItemSeqId" :data-testid="`close-fulfillment-item-${item.orderItemSeqId}`">
            <ion-thumbnail slot="start">
              <Image :src="catalog.getProduct(item.productId)?.mainImageUrl" />
            </ion-thumbnail>
            <ion-label>
              <h2>{{ catalog.primaryIdentifier(item.productId) }}</h2>
              <p>{{ catalog.secondaryIdentifier(item.productId) }}</p>
              <p>
                <ion-text>{{ translate("Fulfilled qty") }}: {{ item.totalIssuedQuantity || 0 }}</ion-text>
                &nbsp;|&nbsp;
                <ion-text color="danger">
                  {{ translate("Cancel qty") }}: {{ remainingFulfillment(item) }}
                </ion-text>
              </p>
            </ion-label>
          </ion-item>

          <ion-item v-if="items.length > previewLimit" lines="none">
            <ion-label color="medium">
              <p>{{ translate("and") }} {{ items.length - previewLimit }} {{ translate("more items…") }}</p>
            </ion-label>
          </ion-item>
        </ion-list>
      </template>
    </template>
    <div v-else class="ion-padding ion-text-center" role="status">
      <template v-if="state.running">
        <p>{{ translate("Processing") }} {{ state.succeeded + state.failed }} / {{ items.length }}</p>
        <ion-progress-bar data-testid="bulk-modal-progress" :value="(state.succeeded + state.failed) / items.length" />
      </template>
      <template v-else>
        <ion-icon :icon="state.failed ? warningOutline : checkmarkCircleOutline" :color="state.failed ? 'warning' : 'success'" />
        <p>
          {{ receiving ? translate("Successfully received") : translate("Successfully closed fulfillment for") }}
          <span data-testid="bulk-results-success-count">{{ state.succeeded }}</span> {{ translate("items.") }}
        </p>
        <p v-if="state.failed">
          {{ translate("Failed to process") }} <span data-testid="bulk-results-fail-count">{{ state.failed }}</span> {{ translate("items.") }}
        </p>
        <ion-button :data-testid="receiving ? 'bulk-modal-done-btn' : 'close-fulfillment-done-btn'" expand="block" @click="modalController.dismiss()">
          {{ translate("Done") }}
        </ion-button>
      </template>
    </div>
    <ion-fab v-if="!state.running && !state.finished" slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button
        :data-testid="receiving ? 'bulk-modal-confirm-btn' : 'close-fulfillment-confirm-btn'"
        :disabled="!items.length"
        :color="receiving ? 'primary' : 'warning'"
        :aria-label="receiving ? translate('Proceed') : translate('Close Fulfillment')"
        @click="receiving ? submit() : confirmClose()"
      >
        <ion-icon :icon="checkmarkCircleOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonAccordion, IonAccordionGroup, IonBadge, IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonProgressBar, IonRadio, IonRadioGroup, IonText, IonThumbnail, IonTitle, IonToolbar, alertController, modalController } from "@ionic/vue";
import { checkmarkCircleOutline, closeOutline, warningOutline } from "ionicons/icons";
import { computed, ref } from "vue";
import Image from "@/components/Image.vue";
import type { useTransferItemBatch } from "@/composables/useTransferItemBatch";
import { useOrderStore } from "@/store/order";
import { useProductCatalogStore } from "@/store/productCatalog";
import { type ReceiptMode, receiptQuantity, remainingFulfillment } from "@/utils/transferQuantities";

const props = defineProps<{
  action: "RECEIVE" | "CLOSE_FULFILLMENT";
  order: Record<string, any>;
  pendingFulfillment: number;
  items: Record<string, any>[];
  batch: ReturnType<typeof useTransferItemBatch>;
}>();
const { state } = props.batch;
const orders = useOrderStore();
const catalog = useProductCatalogStore();
const receiving = props.action === "RECEIVE";
const previewLimit = 10;
const totals = computed(() => props.items.reduce((sum, item) => ({
  ordered: sum.ordered + Number(item.quantity || 0),
  shipped: sum.shipped + Number(item.totalIssuedQuantity || 0),
  received: sum.received + Number(item.receivedQty || 0),
}), { ordered: 0, shipped: 0, received: 0 }));
const receiveMode = ref<ReceiptMode>(totals.value.shipped ? "ISSUED" : "ORDERED");
const unitsFor = (mode: ReceiptMode) => props.items.reduce((sum, item) => sum + receiptQuantity(item, mode), 0);
const unitsToReceive = computed(() => unitsFor(receiveMode.value));
const discrepancy = (mode: ReceiptMode) => totals.value.received + unitsFor(mode) - totals.value.shipped;
const delta = computed(() => discrepancy(receiveMode.value));
const receiptProgress = computed(() => Math.min(1, (unitsToReceive.value + totals.value.received) / (totals.value.shipped || 1)));
const totalCancelQty = computed(() => props.items.reduce((sum, item) => sum + remainingFulfillment(item), 0));

async function submit() {
  const orderId = props.order.orderId;
  if(receiving) {
    const items = props.items.map(item => ({
      orderItemSeqId: item.orderItemSeqId, productId: item.productId,
      quantityAccepted: receiptQuantity(item, receiveMode.value), statusId: "ITEM_COMPLETED",
    }));
    await props.batch.submit(items, batch => orders.receiveTransferOrder({ orderId, facilityId: props.order.orderFacilityId, items: batch }));
  } else {
    const items = props.items.map(item => ({ orderItemSeqId: item.orderItemSeqId }));
    await props.batch.submit(items, batch => orders.closeFulfillment({ orderId, items: batch }));
  }
}

async function confirmClose() {
  const alert = await alertController.create({
    header: translate("Close Fulfillment"),
    message: translate("The unfulfilled quantities listed above will be cancelled and cannot be recovered. Are you sure you want to proceed?"),
    buttons: [
      { text: translate("Dismiss"), role: "cancel" },
      { text: translate("Proceed"), handler: () => { void submit(); } },
    ],
  });
  await alert.present();
}
</script>
