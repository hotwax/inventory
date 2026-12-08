<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/purchase-orders" />
        </ion-buttons>
        <ion-title>{{ order?.orderName || orderId }}</ion-title>
        <ion-buttons slot="end">
          <ion-button :aria-label="translate('Refresh')" :disabled="loading || busy" @click="load">
            <ion-icon slot="icon-only" :icon="refreshOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-progress-bar v-if="loading || busy" type="indeterminate" />
      <EmptyState v-if="error" :title="error" role="alert">
        <template #actions>
          <ion-button fill="outline" @click="load">
            {{ translate("Retry") }}
          </ion-button>
        </template>
      </EmptyState>
      <template v-if="order">
        <ion-card>
          <ion-card-header>
            <ion-card-subtitle>{{ translate("Purchase order") }} {{ order.orderId }}</ion-card-subtitle>
            <ion-card-title>{{ order.orderName || order.orderId }}</ion-card-title>
          </ion-card-header>
          <ion-list>
            <ion-item>
              <ion-label>{{ translate("Status") }}</ion-label><ion-badge slot="end" :color="commonUtil.getStatusColor(order.statusId)">
                {{ order.orderStatusDesc }}
              </ion-badge>
            </ion-item>
            <ion-item v-if="order.externalId && order.externalId !== order.orderName">
              <ion-label>{{ translate("External ID") }}</ion-label><ion-note slot="end">
                {{ order.externalId }}
              </ion-note>
            </ion-item>
            <ion-item v-if="order.supplierName || order.supplierPartyId">
              <ion-label>{{ translate("Supplier") }}</ion-label><ion-note slot="end">
                {{ order.supplierName || order.supplierPartyId }}
              </ion-note>
            </ion-item>
            <ion-item v-if="facilityId">
              <ion-label>{{ translate("Receiving facility") }}</ion-label><ion-note slot="end">
                {{ seed.facilityName(facilityId) }}
              </ion-note>
            </ion-item>
            <ion-item>
              <ion-label>{{ translate("Ordered") }}</ion-label><ion-note slot="end">
                {{ formatTransferDateTime(order.orderDate) }}
              </ion-note>
            </ion-item>
          </ion-list>
        </ion-card>
        <ion-item v-if="receiptError" role="alert">
          <ion-label class="ion-text-wrap">
            {{ receiptError }}
          </ion-label><ion-button slot="end" fill="clear" @click="load">
            {{ translate("Retry") }}
          </ion-button>
        </ion-item>
        <ion-list>
          <ion-list-header><ion-label>{{ translate("Order items") }} ({{ order.items.length }})</ion-label></ion-list-header>
          <ion-item v-for="line in order.items" :key="line.orderItemSeqId" :data-testid="'purchase-line-' + line.orderItemSeqId">
            <ion-thumbnail slot="start">
              <Image :src="catalog.getProduct(line.productId)?.mainImageUrl" />
            </ion-thumbnail>
            <ion-label class="ion-text-wrap">
              {{ catalog.primaryIdentifier(line.productId) || line.productId }}
              <p>{{ line.itemDescription || catalog.secondaryIdentifier(line.productId) }}</p>
              <p>{{ translate("Line {id}", { id: line.orderItemSeqId }) }}</p>
              <p v-if="line.estimatedDeliveryDate">
                {{ translate("Expected arrival") }} {{ formatTransferDateTime(line.estimatedDeliveryDate) }}
              </p>
              <p v-if="line.unitPrice != null">
                {{ translate("Unit cost") }} {{ formatUnitAmount(line.unitPrice, order.currencyUom) }}
              </p>
            </ion-label>
            <ion-label class="ion-text-end ion-text-wrap">
              {{ translate("Ordered {quantity}", { quantity: line.quantity }) }}
              <p v-if="line.cancelQuantity">
                {{ translate("Cancelled {quantity}", { quantity: line.cancelQuantity }) }}
              </p>
              <template v-if="balances">
                <p>{{ translate("Received {quantity}", { quantity: balances.get(line.orderItemSeqId)?.accepted || 0 }) }}</p>
                <p v-if="balances.get(line.orderItemSeqId)?.rejected">
                  {{ translate("Rejected {quantity}", { quantity: balances.get(line.orderItemSeqId)?.rejected }) }}
                </p>
                <p>{{ translate("Outstanding {quantity}", { quantity: outstandingPurchaseUnits(order.statusId, line, balances.get(line.orderItemSeqId)) }) }}</p>
              </template>
              <ion-badge :color="commonUtil.getStatusColor(line.statusId)">
                {{ line.itemStatusDesc || seed.statusDescription(line.statusId) }}
              </ion-badge>
            </ion-label>
          </ion-item>
          <ion-item v-if="!order.items.length">
            <ion-label>{{ translate("No order items") }}</ion-label>
          </ion-item>
        </ion-list>
        <ion-list v-if="receiptRows">
          <ion-list-header><ion-label>{{ translate("Receipts") }} ({{ receiptRows.length }})</ion-label></ion-list-header>
          <ion-item v-for="receipt in receiptRows" :key="receipt.receiptId">
            <ion-label class="ion-text-wrap">
              {{ catalog.primaryIdentifier(receipt.productId) || receipt.productId }}
              <p>{{ translate("Receipt {id}", { id: receipt.receiptId }) }}</p>
              <p>{{ formatTransferDateTime(receipt.datetimeReceived) }} {{ receipt.receivedByUserLoginId }}</p>
            </ion-label><ion-label class="ion-text-end">
              {{ translate("Accepted {quantity}", { quantity: receipt.quantityAccepted }) }}
              <p v-if="receipt.quantityRejected">
                {{ translate("Rejected {quantity}", { quantity: receipt.quantityRejected }) }}
              </p>
            </ion-label>
          </ion-item>
          <ion-item v-if="!receiptRows.length">
            <ion-label>{{ translate("No receipts recorded") }}</ion-label>
          </ion-item>
        </ion-list>
      </template>
      <ion-item v-for="failure in failures" :key="failure.id">
        <ion-label role="alert">
          {{ failure.reason }}
        </ion-label>
      </ion-item>
    </ion-content>
    <ion-footer v-if="actions.length">
      <ion-toolbar>
        <ion-buttons slot="end">
          <ion-button v-for="action in actions" :key="action.status" :disabled="busy || loading" :color="action.status === 'ORDER_CANCELLED' ? 'danger' : 'primary'" @click="changeStatus([orderId], action, load)">
            {{ translate(action.label) }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-footer>
  </ion-page>
</template>
<script setup lang="ts">
import { commonUtil, translate } from "@common";
import { useSeedData } from "@common/db";
import { IonBackButton, IonBadge, IonButton, IonButtons, IonCard, IonCardHeader, IonCardSubtitle, IonCardTitle, IonContent, IonFooter, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonNote, IonPage, IonProgressBar, IonThumbnail, IonTitle, IonToolbar, onIonViewWillEnter } from "@ionic/vue";
import { refreshOutline } from "ionicons/icons";
import { computed, ref } from "vue";
import Actions from "@/authorization/actions";
import EmptyState from "@/components/EmptyState.vue";
import Image from "@/components/Image.vue";
import { usePurchaseOrders } from "@/composables/usePurchaseOrders";
import { useSalesOrder } from "@/composables/useSalesOrder";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useUserStore } from "@/store/user";
import { formatTransferDateTime } from "@/utils/dateTime";
import { formatUnitAmount } from "@/utils/inventoryMovement";
import { outstandingPurchaseUnits, permitsTransition, purchaseActions } from "@/utils/purchaseOrders";

const props = defineProps<{ orderId: string }>();
const seed = useSeedData();
const catalog = useProductCatalogStore();
const { fetchOrderSummaries } = useSalesOrder();
const user = useUserStore();
const { detail, receipts, busy, failures, changeStatus } = usePurchaseOrders();
const order = ref<Awaited<ReturnType<typeof detail>>>();
const receiptRows = ref<Awaited<ReturnType<typeof receipts>>>();
const error = ref("");
const receiptError = ref("");
const loading = ref(false);
let request = 0;
const facilityId = computed(() => order.value?.facilityId || order.value?.originFacilityId);
const actions = computed(() => order.value && user.hasPermission(Actions.APP_PURCHASE_ORDER_UPDATE)
  ? purchaseActions.filter(action => permitsTransition(action, order.value!.statusId) && (action.status !== "ORDER_CANCELLED" || receiptRows.value?.length === 0)) : []);
const balances = computed(() => {
  if(!receiptRows.value) {return undefined;}
  const result = new Map<string, { accepted: number; rejected: number }>();
  for(const receipt of receiptRows.value) {
    const balance = result.get(receipt.orderItemSeqId) || { accepted: 0, rejected: 0 };
    balance.accepted += Number(receipt.quantityAccepted || 0);
    balance.rejected += Number(receipt.quantityRejected || 0);
    result.set(receipt.orderItemSeqId, balance);
  }

  return result;
});
async function load() {
  const id = props.orderId;
  const version = ++request;
  loading.value = true;
  error.value = "";
  receiptError.value = "";
  order.value = undefined;
  receiptRows.value = undefined;
  try {
    const header = await detail(id);
    if(version !== request) {return;}
    order.value = header;
    void catalog.fetchProducts(header.items.map(line => line.productId));
    if(!header.supplierName && !header.supplierPartyId) {
      void fetchOrderSummaries([id]).then(summaries => {
        if(version === request && order.value) {order.value.supplierName = summaries[id]?.supplierName;}
      });
    }
    try {
      const rows = await receipts(id);
      if(version === request) {receiptRows.value = rows;}
    } catch {
      if(version === request) {receiptError.value = translate("Could not load receipts.");}
    }
  } catch (cause) {
    if(version === request) {error.value = commonUtil.getErrorMessage(cause) || translate("Could not load the purchase order.");}
  } finally {
    if(version === request) {loading.value = false;}
  }
}
onIonViewWillEnter(load);
</script>
