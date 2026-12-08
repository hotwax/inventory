<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-back-button slot="start" default-href="/purchase-orders" />
        <ion-title>{{ translate("Purchase order details") }}</ion-title>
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
      <main v-if="order" data-testid="purchase-detail">
        <section class="header">
          <div class="id ion-margin-top">
            <ion-item lines="none">
              <ion-icon slot="start" :icon="ticketOutline" />
              <ion-label class="ion-text-wrap">
                <p class="overline">
                  {{ order.orderStatusDesc || seed.statusDescription(order.statusId) }}
                </p>
                <h1>{{ order.orderName || order.orderId }}</h1>
                <p v-if="order.orderName && order.orderId !== order.orderName">
                  {{ order.orderId }}
                </p>
                <p v-if="order.orderDate">
                  {{ translate("Ordered {date}", { date: formatTransferDateTime(order.orderDate) }) }}
                </p>
                <p v-if="order.externalId && ![order.orderId,order.orderName].includes(order.externalId)">
                  {{ translate("External ID") }} {{ order.externalId }}
                </p>
              </ion-label>
            </ion-item>
          </div>
          <div class="info">
            <ion-card>
              <ion-card-header><ion-card-title>{{ translate("Supplier") }}</ion-card-title></ion-card-header>
              <ion-item lines="none">
                <ion-icon slot="start" :icon="businessOutline" /><ion-label class="ion-text-wrap">
                  {{ order.supplierName || order.supplierPartyId || translate("Not provided") }}
                  <p v-if="order.supplierName && order.supplierPartyId">
                    {{ order.supplierPartyId }}
                  </p>
                </ion-label>
              </ion-item>
            </ion-card>
            <ion-card>
              <ion-card-header><ion-card-title>{{ translate("Receiving facility") }}</ion-card-title></ion-card-header>
              <ion-item lines="none">
                <ion-icon slot="start" :icon="storefrontOutline" /><ion-label class="ion-text-wrap">
                  {{ facilityId ? seed.facilityName(facilityId) || facilityId : translate("Not provided") }}
                  <p v-if="facilityId && seed.facilityName(facilityId) !== facilityId">
                    {{ facilityId }}
                  </p>
                </ion-label>
              </ion-item>
            </ion-card>
          </div>
          <div class="timeline">
            <ion-item class="mobile-only" button :detail="false" :aria-expanded="mobileTimeline" aria-controls="purchase-timeline" @click="mobileTimeline = !mobileTimeline">
              <ion-label>{{ translate("Timeline") }}</ion-label><ion-icon slot="end" :icon="mobileTimeline ? chevronUpOutline : chevronDownOutline" />
            </ion-item>
            <ion-list id="purchase-timeline" data-testid="purchase-timeline" :class="{ 'desktop-only': !mobileTimeline }">
              <ion-item class="desktop-only" lines="none">
                <h2>{{ translate("Timeline") }}</h2>
              </ion-item>
              <ion-item v-for="event in timeline" :key="event.key" :button="!!event.receipts" :detail="!!event.receipts" @click="event.receipts && openReceipts(event.key)">
                <ion-icon slot="start" :icon="event.receipts ? downloadOutline : ticketOutline" />
                <ion-label class="ion-text-wrap">
                  {{ event.label }}<p v-if="event.user">
                    {{ event.user }}
                  </p>
                </ion-label>
                <ion-note slot="end">
                  {{ formatTransferDateTime(event.date) }}
                </ion-note>
              </ion-item>
              <ion-item v-if="historyError || receiptError" role="alert">
                <ion-label class="ion-text-wrap">
                  <p v-if="historyError">
                    {{ historyError }}
                  </p><p v-if="receiptError">
                    {{ receiptError }}
                  </p>
                </ion-label><ion-button slot="end" fill="clear" @click="load">
                  {{ translate("Retry") }}
                </ion-button>
              </ion-item>
            </ion-list>
          </div>
        </section>
        <section class="summary">
          <ion-item lines="none">
            <ion-label><h1>{{ translate("Summary") }}</h1></ion-label>
          </ion-item>
          <div class="info">
            <ion-card>
              <ion-card-header><ion-card-title>{{ translate("Status") }}</ion-card-title></ion-card-header>
              <ion-card-content>
                <ion-chip v-for="option in statusOptions" :key="option.value" :outline="selectedStatus !== option.value" role="button" :aria-pressed="selectedStatus === option.value" :data-testid="'po-status-' + option.value" @click="selectedStatus = option.value">
                  <ion-label>{{ option.label }} ({{ option.count }})</ion-label>
                </ion-chip>
              </ion-card-content>
            </ion-card>
          </div>
        </section>
        <section class="ion-margin-top">
          <ion-item lines="none">
            <ion-icon slot="start" :icon="shirtOutline" /><ion-label><h1>{{ translate("Items") }}</h1></ion-label>
          </ion-item>
          <hr>
          <ion-list v-if="filteredLines.length">
            <div v-for="line in filteredLines" :key="line.orderItemSeqId" class="list-item purchase-line" :data-testid="'purchase-line-' + line.orderItemSeqId">
              <ion-item lines="none">
                <ion-thumbnail slot="start">
                  <Image :src="catalog.getProduct(line.productId)?.mainImageUrl" />
                </ion-thumbnail>
                <ion-label class="ion-text-wrap">
                  <p v-if="(catalog.getProduct(line.productId)?.parentProductName || line.itemDescription) !== catalog.primaryIdentifier(line.productId)" class="overline">
                    {{ catalog.getProduct(line.productId)?.parentProductName || line.itemDescription }}
                  </p>
                  {{ catalog.primaryIdentifier(line.productId) || line.productId }}
                  <p>{{ catalog.secondaryIdentifier(line.productId) }}</p>
                  <p v-if="line.unitPrice != null">
                    {{ translate("Unit cost") }} {{ formatUnitAmount(line.unitPrice, order.currencyUom) }}
                  </p>
                  <p>{{ translate("Line {id}", { id: line.orderItemSeqId }) }}</p>
                  <p v-if="line.estimatedDeliveryDate">
                    {{ translate("Expected arrival") }} {{ formatTransferDateTime(line.estimatedDeliveryDate) }}
                  </p>
                  <p v-if="line.cancelQuantity">
                    {{ translate("Cancelled {quantity}", { quantity: line.cancelQuantity }) }}
                  </p>
                  <p v-if="balances?.get(line.orderItemSeqId)?.rejected">
                    {{ translate("Rejected {quantity}", { quantity: balances.get(line.orderItemSeqId)?.rejected }) }}
                  </p>
                  <p class="mobile-quantity">
                    {{ translate("Ordered {quantity}", { quantity: line.quantity }) }}
                  </p>
                  <p v-if="balances" class="mobile-quantity">
                    {{ translate("Received {quantity}", { quantity: balances.get(line.orderItemSeqId)?.accepted || 0 }) }}
                  </p>
                  <p v-if="balances" class="mobile-quantity">
                    {{ translate("Outstanding {quantity}", { quantity: outstandingPurchaseUnits(order.statusId, line, balances.get(line.orderItemSeqId)) }) }}
                  </p>
                </ion-label>
              </ion-item>
              <ion-label class="tablet">
                {{ line.quantity }}<p>{{ translate("Ordered") }}</p>
              </ion-label>
              <ion-label class="tablet">
                {{ balances ? balances.get(line.orderItemSeqId)?.accepted || 0 : '—' }}<p>{{ translate("Received") }}</p>
              </ion-label>
              <ion-label class="tablet">
                {{ balances ? outstandingPurchaseUnits(order.statusId, line, balances.get(line.orderItemSeqId)) : '—' }}<p>{{ translate("Outstanding") }}</p>
              </ion-label>
              <ion-badge :color="commonUtil.getStatusColor(line.statusId)">
                {{ line.itemStatusDesc || seed.statusDescription(line.statusId) }}
              </ion-badge>
            </div>
          </ion-list>
          <p v-else class="empty-state">
            {{ translate("No order items") }}
          </p>
        </section>
        <section v-if="receiptRows">
          <ion-item lines="none">
            <ion-icon slot="start" :icon="downloadOutline" /><ion-label><h1>{{ translate("Receipts") }} ({{ receiptRows.length }})</h1></ion-label>
          </ion-item>
          <ion-accordion-group ref="receiptsGroup" :value="expandedReceipt" @ion-change="expandedReceipt = $event.detail.value">
            <ion-accordion v-for="event in receiptEvents" :key="event.key" :value="event.key">
              <ion-item slot="header">
                <ion-label>{{ formatTransferDateTime(event.date) }}<p>{{ event.user }}</p></ion-label><ion-note slot="end">
                  {{ translate("Accepted {quantity}", {quantity: event.accepted}) }}
                </ion-note>
              </ion-item>
              <ion-list slot="content">
                <ion-item v-for="receipt in event.receipts" :key="receipt.receiptId">
                  <ion-label class="ion-text-wrap">
                    {{ catalog.primaryIdentifier(receipt.productId) || receipt.productId }}<p>{{ translate("Receipt {id}", {id: receipt.receiptId}) }}</p>
                  </ion-label>
                  <ion-label class="ion-text-end">
                    {{ translate("Accepted {quantity}", {quantity: receipt.quantityAccepted}) }}<p v-if="receipt.quantityRejected">
                      {{ translate("Rejected {quantity}", {quantity: receipt.quantityRejected}) }}
                    </p>
                  </ion-label>
                </ion-item>
              </ion-list>
            </ion-accordion>
          </ion-accordion-group>
          <p v-if="!receiptRows.length" class="empty-state">
            {{ translate("No receipts recorded") }}
          </p>
        </section>
      </main>
      <ion-item v-for="failure in failures" :key="failure.id">
        <ion-label role="alert">
          {{ failure.reason }}
        </ion-label>
      </ion-item>
    </ion-content>
    <ion-footer v-if="actions.length">
      <ion-toolbar>
        <ion-buttons slot="end">
          <ion-button v-for="action in actions" :key="action.status" fill="outline" :disabled="busy || loading" :color="action.status === 'ORDER_CANCELLED' ? 'danger' : 'primary'" @click="changeStatus([orderId], action, load)">
            <ion-icon slot="start" :icon="action.status === 'ORDER_CANCELLED' ? closeCircleOutline : checkmarkDoneOutline" />{{ translate(action.label) }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-footer>
  </ion-page>
</template>
<script setup lang="ts">
import { commonUtil, translate } from "@common";
import { useSeedData } from "@common/db";
import { IonAccordion, IonAccordionGroup, IonBackButton, IonBadge, IonButton, IonButtons, IonCard, IonCardContent, IonCardHeader, IonCardTitle, IonChip, IonContent, IonFooter, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonNote, IonPage, IonProgressBar, IonThumbnail, IonTitle, IonToolbar, onIonViewWillEnter } from "@ionic/vue";
import { businessOutline, checkmarkDoneOutline, chevronDownOutline, chevronUpOutline, closeCircleOutline, downloadOutline, refreshOutline, shirtOutline, storefrontOutline, ticketOutline } from "ionicons/icons";
import { computed, nextTick, ref } from "vue";
import Actions from "@/authorization/actions";
import EmptyState from "@/components/EmptyState.vue";
import Image from "@/components/Image.vue";
import { usePurchaseOrders } from "@/composables/usePurchaseOrders";
import { useSalesOrder } from "@/composables/useSalesOrder";
import { useOrderStore } from "@/store/order";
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
const mobileTimeline = ref(false);
const selectedStatus = ref("");
const statusOptions = computed(() => {
  const items = order.value?.items || [];
  const counts = new Map<string, { value: string; label: string; count: number }>();
  for(const item of items) {
    const status = counts.get(item.statusId) || { value: item.statusId, label: item.itemStatusDesc || seed.statusDescription(item.statusId) || item.statusId, count: 0 };
    status.count++;
    counts.set(item.statusId, status);
  }

  return [{ value: "", label: translate("All"), count: items.length }, ...counts.values()];
});
const filteredLines = computed(() => (order.value?.items || []).filter(line => !selectedStatus.value || line.statusId === selectedStatus.value));
type ReceiptRow = Awaited<ReturnType<typeof receipts>>[number];
interface OrderEvent { key: string; date: number; label: string; user?: string; receipts?: ReceiptRow[] }
interface ReceiptEvent extends OrderEvent { receipts: ReceiptRow[]; accepted: number }
const orderStore = useOrderStore();
const history = ref<OrderEvent[]>([]);
const historyError = ref("");
const receiptEvents = computed(() => {
  const groups = new Map<string, ReceiptEvent>();
  for(const row of receiptRows.value || []) {
    const key = JSON.stringify([row.datetimeReceived, row.receivedByUserLoginId]);
    const group: ReceiptEvent = groups.get(key) || { key, date: row.datetimeReceived, label: translate("Receipt"), user: row.receivedByUserLoginId, accepted: 0, receipts: [] };
    group.receipts.push(row);
    group.accepted += Number(row.quantityAccepted || 0);
    groups.set(key, group);
  }

  return [...groups.values()].sort((a,b) => b.date - a.date);
});
const timeline = computed(() => {
  const events: OrderEvent[] = history.value.length ? history.value : order.value?.orderDate ? [{ key: "ordered", date: order.value.orderDate, label: translate("Ordered") }] : [];

  return [...events, ...receiptEvents.value].sort((a,b) => a.date - b.date);
});
const receiptsGroup = ref<{ $el: HTMLElement }>();
const expandedReceipt = ref<string>();
async function openReceipts(key: string) {
  expandedReceipt.value = key;
  await nextTick();
  const group = receiptsGroup.value?.$el;
  Array.from(group?.children || []).find(el => (el as HTMLElement & { value: string }).value === key)?.scrollIntoView({ block: "center" });
}
async function loadHistory(id: string, version: number) {
  try {
    const response = await orderStore.fetchOrderStatusHistory({ orderId: id, pageSize: 250 });
    if(commonUtil.hasError(response) || !Array.isArray(response.data)) {throw new Error();}
    if(version !== request) {return;}
    history.value = response.data.filter((event: any) => !event.orderItemSeqId && event.statusDatetime).map((event: any, i: number) => ({
      key: `status-${i}`, date: commonUtil.parseDateTimeValue(event.statusDatetime)?.toMillis(), label: event.statusDesc || event.description || (event.statusId === order.value?.statusId && order.value?.orderStatusDesc) || seed.statusDescription(event.statusId) || event.statusId, user: event.statusUserLogin
    }));
  } catch {if(version === request) {historyError.value = translate("Could not load order status history.");}}
}
async function load() {
  const id = props.orderId;
  const version = ++request;
  selectedStatus.value = "";
  expandedReceipt.value = undefined;
  history.value = [];
  historyError.value = "";
  loading.value = true;
  error.value = "";
  receiptError.value = "";
  order.value = undefined;
  receiptRows.value = undefined;
  try {
    const header = await detail(id);
    if(version !== request) {return;}
    order.value = header;
    void loadHistory(id, version);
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

<style scoped src="../../theme/order-detail-layout.css"></style>
<style scoped>
.purchase-line { padding-inline-end: var(--spacer-sm); }
.purchase-line:hover { cursor: default; }
@media (min-width: 700px) {
  .purchase-line { grid-template-columns: minmax(0, 2fr) repeat(3, minmax(0, 1fr)) max-content; }
  .mobile-quantity { display: none; }
}
</style>
