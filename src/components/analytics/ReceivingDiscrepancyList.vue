<template>
  <ion-list class="find-results">
    <ion-item
      v-for="entry in rows"
      :key="JSON.stringify([entry.line.orderId, entry.line.orderItemSeqId, entry.line.shipmentId, entry.line.shipmentItemSeqId])"
      :router-link="router.resolve({ name: 'TransferOrderDetail', params: { orderId: entry.line.orderId }, query: { orderItemSeqId: entry.line.orderItemSeqId } }).href"
      :data-testid="testPrefix + entry.line.orderId"
      detail
      lines="full"
    >
      <div class="list-item receiving-line">
        <ion-label class="ion-text-wrap">
          {{ catalog.primaryIdentifier(entry.line.productId) || entry.line.productId }}
          <p>{{ t("Order {order}, line {line}", { order: entry.line.orderName || entry.line.orderId, line: entry.line.orderItemSeqId }) }}</p>
          <p>{{ t("Shipment") }} {{ entry.line.shipmentId }}</p>
        </ion-label>
        <ion-label class="ion-text-wrap">
          {{ facilityName(entry.line.originFacilityId || '') }}<p>{{ t("Origin") }}</p>
        </ion-label>
        <ion-label class="ion-text-wrap">
          {{ facilityName(entry.line.destinationFacilityId || '') }}<p>{{ t("Destination") }}</p>
        </ion-label>
        <ion-label>{{ entry.shipped }}<p>{{ t("Shipped") }}</p></ion-label>
        <ion-label>{{ entry.accepted }}<p>{{ t("Accepted") }}</p></ion-label>
        <div class="metadata">
          <ion-badge v-for="issue in issuesFor(entry)" :key="issue.label" color="warning">
            {{ issue.label }} {{ issue.value }}
          </ion-badge>
        </div>
      </div>
    </ion-item>
  </ion-list>
</template>
<script setup lang="ts">
import { translate as t } from "@common";
import { IonBadge, IonItem, IonLabel, IonList } from "@ionic/vue";
import { watch } from "vue";
import { useRouter } from "vue-router";
import { useProductCatalogStore } from "@/store/productCatalog";
import type { ReceivingLine } from "@/utils/transferAnalytics";

const props = defineProps<{
  rows: ReceivingLine[];
  facilityName: (id: string) => string;
  issuesFor: (entry: ReceivingLine) => { label: string; value: number }[];
  testPrefix: string;
}>();
const router = useRouter(), catalog = useProductCatalogStore();
watch(() => props.rows.map(e => e.line.productId), ids => { void catalog.fetchProducts(ids); }, { immediate: true });
</script>
<style scoped>
.receiving-line {
  width: 100%;
  border: 0;
  grid-template-columns: repeat(2, minmax(0, 1fr));
}
.receiving-line > ion-label { display: block; overflow-wrap: anywhere; }
.receiving-line > .metadata { grid-column: 2; grid-row: 1; }
@container (min-width: 48rem) {
  .receiving-line { grid-template-columns: minmax(0, 1.7fr) repeat(2, minmax(0, 1.2fr)) repeat(2, minmax(0, .65fr)) minmax(0, 1fr); }
  .receiving-line > .metadata { grid-area: auto; }
}
</style>
