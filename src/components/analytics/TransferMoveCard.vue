<template>
  <ion-card>
    <ion-card-header>
      <ion-card-subtitle>{{ t("Recommended transfer") }}</ion-card-subtitle>
      <ion-card-title>{{ t("Send {units} of {item}", { units: units(move.quantity), item: move.size ? t("size {size}", { size: move.size }) : move.sku }) }}</ion-card-title>
      <ion-card-subtitle>{{ t("From {origin} to {destination}", { origin, destination }) }}</ion-card-subtitle>
    </ion-card-header>
    <ion-card-content>
      <p>{{ t("SKU {sku}", { sku: move.sku }) }}</p>
      <p>{{ rationale }}</p>
    </ion-card-content>
    <ion-list>
      <ion-item>
        <ion-label class="ion-text-wrap">
          <h2>{{ t("Ship from {store}", { store: origin }) }}</h2>
          <p>{{ t("Sold locally in the same period: {count}", { count: move.sourceSold }) }}</p>
          <p>{{ t("{before} available now, {after} after dispatch. The planner protects {reserve} here.", { before: move.sourceAtp, after: move.sourceAtp - move.quantity, reserve: units(move.reserve) }) }}</p>
          <p v-if="move.sourceModel">
            {{ t("Source reorder point: {count}", { count: move.sourceModel }) }}
          </p>
        </ion-label>
      </ion-item>
      <ion-item>
        <ion-label class="ion-text-wrap">
          <h2>{{ t("Receive at {store}", { store: destination }) }}</h2>
          <p>{{ t("{before} available now, {after} after receipt.", { before: move.destinationAtp, after: move.destinationAtp + move.quantity }) }}</p>
          <p>{{ t("Confirmed inbound: {count}", { count: move.inbound }) }}</p>
          <p v-if="move.expectedReturns">
            {{ t("Expected customer returns: {count} (excluded from supply)", { count: move.expectedReturns }) }}
          </p>
        </ion-label>
      </ion-item>
      <ion-item>
        <ion-label class="ion-text-wrap">
          <h2>{{ t("Distance between stores") }}</h2>
          <p v-if="route">
            {{ t("{miles} miles straight line", { miles: route.miles.toLocaleString(undefined, { maximumFractionDigits: 1 }) }) }}
          </p>
          <p v-else-if="locationsLoading">
            {{ t("Checking store locations…") }}
          </p>
          <p v-else-if="locationsFailed">
            {{ t("Could not load store locations.") }}
          </p>
          <p v-else>
            {{ t("Distance unavailable. A store is missing coordinates.") }}
          </p>
          <p v-if="route">
            <a :href="route.directions" target="_blank" rel="noopener noreferrer">{{ t("Driving directions") }}</a>
          </p>
        </ion-label>
        <ion-button v-if="!route && locationsFailed" slot="end" fill="clear" @click="$emit('retryLocations')">
          {{ t("Retry") }}
        </ion-button>
      </ion-item>
      <ion-item>
        <ion-label class="ion-text-wrap">
          <h2>{{ t("Estimated shipping if sent separately") }}</h2>
          <template v-if="route?.parcel">
            <p>{{ t("{price} for one FedEx Large Box", { price: commonUtil.formatCurrency(route.parcel.usd, "USD") }) }}</p>
            <p>{{ t("FedEx 2Day public price, June 2026. Assumes one box up to 50 lb. Your packing and account rate may differ.") }}</p>
          </template>
          <p v-else-if="locationsLoading">
            {{ t("Checking store locations…") }}
          </p>
          <p v-else>
            {{ t("No parcel estimate available for this route.") }}
          </p>
          <p v-if="transfers.length">
            {{ t("Packing with an open transfer may lower the extra shipping cost.") }}
          </p>
          <p v-if="route?.parcel">
            <a :href="route.parcel.source" target="_blank" rel="noopener noreferrer">{{ t("Rate details") }}</a>
          </p>
        </ion-label>
      </ion-item>
      <ion-list-header><ion-label>{{ t("Open transfers on this route") }}</ion-label></ion-list-header>
      <ion-item v-if="loading">
        <ion-label>{{ t("Checking open transfers…") }}</ion-label><ion-spinner slot="end" />
      </ion-item>
      <ion-item v-else-if="failed">
        <ion-label class="ion-text-wrap">
          {{ t("Could not load open transfers.") }}
        </ion-label>
        <ion-button slot="end" fill="clear" @click="$emit('retry')">
          {{ t("Retry") }}
        </ion-button>
      </ion-item>
      <template v-else>
        <ion-item v-if="!transfers.length">
          <ion-label>{{ t("No open transfers on this route.") }}</ion-label>
        </ion-item>
        <template v-for="order in transfers" :key="key(order.orderId, order.shipGroupSeqId)">
          <ion-item :router-link="orderHref(order.orderId)" detail>
            <ion-label class="ion-text-wrap">
              <h2>{{ order.orderName || order.orderId }}</h2>
              <p>
                {{ order.orderId }} <template v-if="order.orderDate">
                  {{ t("Ordered {date}", { date: commonUtil.formatUtcDate(order.orderDate, user.current.userTimeZone, "dd LLL yyyy") }) }}
                </template>
              </p>
              <p v-if="transfers.some(o => o !== order && o.orderId === order.orderId)">
                {{ t("Shipment group {group}", { group: order.shipGroupSeqId }) }}
              </p>
            </ion-label>
            <ion-badge slot="end" :color="commonUtil.getStatusColor(order.orderStatusId)">
              {{ order.orderStatusDesc }}
            </ion-badge>
          </ion-item>
          <ion-button
            v-if="canUpdate && !move.pendingOrderIds.length && OrderActionValidator.canAddItems({ statusId: order.orderStatusId })"
            class="ion-margin-start"
            :data-testid="`plan-append-${move.productId}-${order.orderId}-${order.shipGroupSeqId}-btn`"
            :disabled="busy"
            @click="$emit('append', order)"
          >
            {{ t("Add to {order}", { order: order.orderId }) }}
          </ion-button>
        </template>
      </template>
    </ion-list>
    <ion-card-content>
      <p v-if="move.pendingOrderIds.length">
        {{ t("An open transfer already includes this SKU for the destination. Review it before planning more units.") }}
      </p>
      <ion-button v-for="id in move.pendingOrderIds" :key="id" fill="clear" :router-link="orderHref(id)">
        {{ t("View transfer order {order}", { order: id }) }}
      </ion-button>
      <p v-if="transfers.some(o => !OrderActionValidator.canAddItems({ statusId: o.orderStatusId }))">
        {{ t("Only transfers in Created status can accept a new line here.") }}
      </p>
      <ion-button v-if="canCreate && !move.pendingOrderIds.length" fill="outline" :disabled="busy || loading" @click="$emit('draft')">
        {{ t("Draft transfer order") }}
      </ion-button>
    </ion-card-content>
  </ion-card>
</template>
<script setup lang="ts">
import { commonUtil, translate as t } from "@common";
import { IonBadge, IonButton, IonCard, IonCardContent, IonCardHeader, IonCardSubtitle, IonCardTitle, IonItem, IonLabel, IonList, IonListHeader, IonSpinner } from "@ionic/vue";
import { computed } from "vue";
import Actions from "@/authorization/actions";
import router from "@/router";
import type { RouteTransfer } from "@/store/order";
import { useUserStore } from "@/store/user";
import { OrderActionValidator } from "@/utils/orderActionValidator";
import { type Move, key } from "@/utils/transferPlanning";
import type { routeBetween } from "@/utils/transferRoute";

const props = defineProps<{ move: Move; origin: string; destination: string; route?: ReturnType<typeof routeBetween>; locationsLoading: boolean; locationsFailed: boolean; period: string; transfers: RouteTransfer[]; busy: boolean; loading: boolean; failed: boolean }>();
defineEmits<{ append: [order: RouteTransfer]; draft: []; retry: []; retryLocations: [] }>();
const user = useUserStore();
const canCreate = computed(() => user.hasPermission(Actions.APP_TRANSFER_ORDER_CREATE));
const canUpdate = computed(() => user.hasPermission(Actions.APP_TRANSFER_ORDER_UPDATE));
const orderHref = (orderId: string) => router.resolve({ name: "TransferOrderDetail", params: { orderId } }).href;
const units = (n: number) => n === 1 ? t("1 unit") : t("{count} units", { count: n });
const rationale = computed(() => {
  const m = props.move;
  const reasons = [];
  if(m.brokenSize) {reasons.push(t("This size is sold out at {store}.", { store: props.destination }));}
  if(m.belowModel) {reasons.push(t("On hand plus confirmed inbound is {stock}, below the reorder point of {target}.", { stock: m.qoh + m.inbound, target: m.model }));}
  reasons.push(m.sold === 1 ? t("Just one local unit sold during {period}.", { period: props.period })
    : t("Local sales during {period}: {units}.", { period: props.period, units: units(m.sold) }));

  if(m.brokenSize && !m.belowModel) {reasons.push(t("The target is one week of recent sales, rounded up to a whole unit."));}

  return reasons.join(" ");
});
</script>
