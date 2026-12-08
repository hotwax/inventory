<template>
  <ion-card class="replenishment-card">
    <ion-card-header>
      <ion-card-title>{{ translate("Replenishment") }}</ion-card-title>
    </ion-card-header>

    <ion-card-content>
      <div v-if="isLoading" class="replenishment-skeleton" aria-hidden="true">
        <ion-skeleton-text animated />
        <ion-skeleton-text animated />
        <ion-skeleton-text animated />
      </div>

      <template v-else>
        <div class="replenishment-layout">
          <div class="replenishment-controls" data-testid="replenishment-controls">
            <div class="replenishment-metrics">
              <ion-chip button data-testid="sales-velocity-trigger" @click="openSalesVelocityPopover">
                <ion-label>{{ translate("Sales velocity: {value} units / day", { value: salesVelocityDisplay }) }}</ion-label>
              </ion-chip>
              <ion-chip button data-testid="incoming-stock-trigger" :disabled="incomingUnavailable" @click="isIncomingModalOpen = true">
                <ion-label>{{ incomingLabel }}</ion-label>
              </ion-chip>
            </div>

            <div class="replenishment-inputs">
              <ion-input
                fill="outline"
                label-placement="floating"
                type="number"
                min="0"
                step="any"
                inputmode="decimal"
                :label="translate('Reorder point')"
                :value="reorderPointValue"
                @ion-input="reorderPointValue = String($event.detail.value ?? '')"
              />
              <ion-input
                fill="outline"
                label-placement="floating"
                type="number"
                min="0"
                inputmode="numeric"
                :label="translate('Maximum stock')"
                :value="maximumStockValue"
                @ion-input="maximumStockValue = String($event.detail.value ?? '')"
              />
              <ion-input
                fill="outline"
                label-placement="floating"
                type="number"
                min="0"
                inputmode="numeric"
                :label="translate('Reorder quantity')"
                :value="reorderQuantityValue"
                @ion-input="reorderQuantityValue = String($event.detail.value ?? '')"
              />
            </div>

            <div class="replenishment-save-action" data-testid="replenishment-save">
              <ion-button :disabled="!canSave" @click="saveChanges">
                {{ isSaving ? translate("Saving") : translate("Save changes") }}
              </ion-button>
            </div>
          </div>

          <AtpHistory
            :points="trendPoints"
            :reorder-point="nextReorderPoint"
            :maximum-stock="nextMaximumStock"
            data-testid="replenishment-trend"
          />
        </div>

        <ion-popover
          :event="salesVelocityPopoverEvent"
          :is-open="isSalesVelocityPopoverOpen"
          data-testid="sales-velocity-popover"
          @did-dismiss="isSalesVelocityPopoverOpen = false"
        >
          <ion-list>
            <ion-item>
              <ion-label>{{ translate("In Store") }}</ion-label>
              <ion-note slot="end">
                {{ formatQuantity(salesVelocityBreakdown.inStoreUnits) }} {{ translate("units") }}
              </ion-note>
            </ion-item>
            <ion-item>
              <ion-label>{{ translate("In Store Ship to Home") }}</ion-label>
              <ion-note slot="end">
                {{ formatQuantity(salesVelocityBreakdown.inStoreShipToHomeUnits) }} {{ translate("units") }}
              </ion-note>
            </ion-item>
            <ion-item>
              <ion-label>{{ translate("Online") }}</ion-label>
              <ion-note slot="end">
                {{ formatQuantity(salesVelocityBreakdown.onlineUnits) }} {{ translate("units") }}
              </ion-note>
            </ion-item>
          </ion-list>
        </ion-popover>

        <ion-modal
          :is-open="isIncomingModalOpen"
          data-testid="incoming-stock-modal"
          @did-dismiss="isIncomingModalOpen = false"
        >
          <ion-header>
            <ion-toolbar>
              <ion-buttons slot="start">
                <ion-button
                  :aria-label="translate('Close')"
                  fill="clear"
                  @click="isIncomingModalOpen = false"
                >
                  <ion-icon slot="icon-only" :icon="closeOutline" />
                </ion-button>
              </ion-buttons>
              <ion-title>{{ translate("Incoming inventory") }}</ion-title>
            </ion-toolbar>
          </ion-header>
          <ion-content>
            <ion-list>
              <template v-for="group in incomingGroups" :key="group.kind">
                <ion-item-divider>
                  <ion-label>{{ translate(group.label) }}</ion-label>
                  <ion-note slot="end">
                    {{ unitLabel(group.units) }}
                  </ion-note>
                </ion-item-divider>
                <ion-item
                  v-for="row in group.rows"
                  :key="row.lineId ? row.id + '/' + row.lineId : row.id"
                  :router-link="row.route"
                  :detail="Boolean(row.route)"
                  @click="row.route && (isIncomingModalOpen = false)"
                >
                  <ion-label class="ion-text-wrap">
                    {{ row.name || row.id }}
                    <p v-if="row.lineId">
                      {{ translate('Order {id}, line {line}', { id: row.id, line: row.lineId }) }}
                    </p>
                    <p v-if="row.sourceFacilityId">
                      {{ translate("From") }} {{ facilityName(row.sourceFacilityId) }}
                    </p>
                    <p v-if="row.statusId">
                      {{ statusDescription(row.statusId) }}
                    </p>
                  </ion-label>
                  <ion-note slot="end">
                    {{ unitLabel(row.units) }}
                  </ion-note>
                </ion-item>
              </template>
              <ion-item v-if="!incomingGroups.length">
                <ion-label>{{ translate("No incoming inventory for this product at this facility.") }}</ion-label>
              </ion-item>
            </ion-list>
          </ion-content>
        </ion-modal>
      </template>
    </ion-card-content>
  </ion-card>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { useSeedData } from "@common/db";
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonChip,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonItem,
  IonItemDivider,
  IonLabel,
  IonList,
  IonModal,
  IonNote,
  IonPopover,
  IonSkeletonText,
  IonTitle,
  IonToolbar,
} from "@ionic/vue";
import { closeOutline } from "ionicons/icons";
import { computed, ref, watch } from "vue";
import Actions from "@/authorization/actions";
import AtpHistory from "@/components/analytics/AtpHistory.vue";
import { useUserStore } from "@/store/user";
import type { IncomingStockRow } from "@/utils/incomingStock";
import { type SalesVelocityBreakdown, type TrendPoint, formatUnitsPerDay, replenishmentChanges, toNumber } from "@/utils/replenishmentMetrics";

type ConfigValue = string | number | null | undefined;

const { facilityName, statusDescription } = useSeedData();
const props = defineProps<{
  productId: string;
  facilityId: string;
  reorderPoint: ConfigValue;
  maximumStock?: ConfigValue;
  reorderQuantity?: ConfigValue;
  incomingRows: IncomingStockRow[];
  salesVelocityUnitsPerDay: number;
  salesVelocityBreakdown?: SalesVelocityBreakdown;
  incomingUnavailable: boolean;
  trendPoints: TrendPoint[];
  isLoading: boolean;
  isSaving: boolean;
}>();

const emit = defineEmits<{
  (event: "save", payload: { reorderPoint?: number; maximumStock?: number; reorderQuantity?: number }): void;
}>();

const reorderPointValue = ref("");
const maximumStockValue = ref("");
const reorderQuantityValue = ref("");
const isIncomingModalOpen = ref(false);
const isSalesVelocityPopoverOpen = ref(false);
const salesVelocityPopoverEvent = ref<Event | undefined>();

function openSalesVelocityPopover(event: Event) {
  salesVelocityPopoverEvent.value = event;
  isSalesVelocityPopoverOpen.value = true;
}

function displayValue(value: ConfigValue): string {
  return value === null || value === undefined ? "" : String(value);
}

function resetDraftValues() {
  reorderPointValue.value = displayValue(props.reorderPoint);
  maximumStockValue.value = displayValue(props.maximumStock);
  reorderQuantityValue.value = displayValue(props.reorderQuantity);
}

function clearDraftValues() {
  reorderPointValue.value = "";
  maximumStockValue.value = "";
  reorderQuantityValue.value = "";
}

watch([
  () => props.productId,
  () => props.facilityId,
], () => {
  clearDraftValues();
});

watch([
  () => props.reorderPoint,
  () => props.maximumStock,
  () => props.reorderQuantity,
], () => {
  resetDraftValues();
}, { immediate: true });

const nextReorderPoint = computed(() => toNumber(reorderPointValue.value));
const nextMaximumStock = computed(() => toNumber(maximumStockValue.value));

const salesVelocityDisplay = computed(() => formatUnitsPerDay(props.salesVelocityUnitsPerDay));
const salesVelocityBreakdown = computed<SalesVelocityBreakdown>(() => props.salesVelocityBreakdown ?? {
  inStoreUnits: 0,
  inStoreShipToHomeUnits: 0,
  onlineUnits: 0,
  totalUnits: 0,
  unitsPerDay: 0,
});
const user = useUserStore();
const incomingSources = { purchase: "Purchase orders", transfer: "Transfer orders", request: "Requested transfers", return: "Expected return shipments" } as const;
function incomingRoute(row: IncomingStockRow) {
  if(row.kind === "purchase" && user.hasPermission(Actions.APP_PURCHASE_ORDER_VIEW)) {return `/purchase-orders/${encodeURIComponent(row.id)}`;}
  if(row.kind === "transfer") {return `/transfers/orders/${encodeURIComponent(row.id)}`;}
  if(row.kind === "request") {return "/transfers/inventory";}
}
const incomingGroups = computed(() => (Object.keys(incomingSources) as IncomingStockRow["kind"][]).flatMap((kind) => {
  const rows = props.incomingRows.filter((row) => row.kind === kind).map((row) => ({
    ...row,
    route: incomingRoute(row),
  }));

  return rows.length ? [{ kind, label: incomingSources[kind], units: rows.reduce((sum, row) => sum + row.units, 0), rows }] : [];
}));
const incomingLabel = computed(() => {
  if(props.incomingUnavailable) {return translate("Incoming unavailable");}
  const value = incomingGroups.value.reduce((sum, group) => sum + group.units, 0);
  const held = props.incomingRows.reduce((sum, row) => row.statusId === "ITEM_HOLD" ? sum + row.units : sum, 0);

  return held ? translate("Incoming: {value} units ({held} on hold)", { value, held }) : translate("Incoming: {value} units", { value });
});

const changes = computed(() => replenishmentChanges(props, {
  reorderPoint: reorderPointValue.value,
  maximumStock: maximumStockValue.value,
  reorderQuantity: reorderQuantityValue.value,
}));
const canSave = computed(() => !props.isSaving && changes.value !== null);

function formatQuantity(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function unitLabel(units: number): string {
  return translate("{count} units", { count: units });
}

function saveChanges() {
  if(!props.isSaving && changes.value) {emit("save", changes.value);}
}
</script>

<style scoped>
.replenishment-skeleton,
.replenishment-layout,
.replenishment-controls,
.replenishment-inputs {
  display: grid;
  gap: var(--spacer-sm, 12px);
}

.replenishment-inputs {
  grid-template-columns: minmax(0, 1fr);
}

.replenishment-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacer-xs, 8px);
  align-items: center;
}

.replenishment-save-action {
  display: flex;
  justify-content: flex-end;
}

@media (min-width: 60rem) {
  .replenishment-layout {
    grid-template-columns: minmax(0, 5fr) minmax(0, 6fr);
    align-items: start;
  }

  .replenishment-metrics {
    flex-wrap: nowrap;
  }

}
</style>
