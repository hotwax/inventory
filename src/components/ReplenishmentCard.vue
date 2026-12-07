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
              <ion-chip button data-testid="incoming-transfers-trigger" :disabled="incomingUnavailable" @click="isIncomingTransfersModalOpen = true">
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
          :is-open="isIncomingTransfersModalOpen"
          data-testid="incoming-transfers-modal"
          @did-dismiss="isIncomingTransfersModalOpen = false"
        >
          <ion-header>
            <ion-toolbar>
              <ion-buttons slot="start">
                <ion-button
                  :aria-label="translate('Close')"
                  fill="clear"
                  @click="isIncomingTransfersModalOpen = false"
                >
                  <ion-icon slot="icon-only" :icon="closeOutline" />
                </ion-button>
              </ion-buttons>
              <ion-title>{{ translate("Incoming transfers") }}</ion-title>
            </ion-toolbar>
          </ion-header>
          <ion-content>
            <ion-list>
              <template v-if="incomingTransfers.length">
                <ion-item-divider>
                  <ion-label>{{ translate("Transfer orders") }}</ion-label>
                </ion-item-divider>
                <ion-item v-for="transfer in incomingTransfers" :key="transfer.orderId">
                  <ion-label>
                    {{ transfer.orderName || transfer.orderId }}
                    <p>{{ translate("From") }} {{ transferSourceName(transfer) }}</p>
                  </ion-label>
                  <ion-note slot="end">
                    {{ formatQuantity(transfer.units) }} {{ translate("units") }}
                  </ion-note>
                  <ion-button slot="end" fill="outline" :href="transferOrderHref(transfer.orderId) || undefined">
                    {{ translate("Open in Transfers") }}
                  </ion-button>
                </ion-item>
              </template>
              <template v-if="requestedTransfers.length">
                <ion-item-divider>
                  <ion-label>{{ translate("Requested transfers") }}</ion-label>
                </ion-item-divider>
                <ion-item v-for="transfer in requestedTransfers" :key="transfer.inventoryTransferId">
                  <ion-label>
                    {{ transfer.inventoryTransferId }}
                    <p>{{ translate("From") }} {{ transferSourceName(transfer) }}</p>
                  </ion-label>
                  <ion-note slot="end">
                    {{ formatQuantity(transfer.units) }} {{ translate("units") }}
                  </ion-note>
                  <ion-button slot="end" fill="outline" :href="requestedTransferHref || undefined">
                    {{ translate("Open in Transfers") }}
                  </ion-button>
                </ion-item>
              </template>
              <ion-item v-if="!incomingTransfers.length && !requestedTransfers.length">
                <ion-label>{{ translate("No incoming transfer orders") }}</ion-label>
              </ion-item>
            </ion-list>
          </ion-content>
        </ion-modal>
      </template>
    </ion-card-content>
  </ion-card>
</template>

<script setup lang="ts">
import { buildAppUrl, translate } from "@common";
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
import AtpHistory from "@/components/analytics/AtpHistory.vue";
import { type IncomingTransfer, type RequestedTransfer } from "@/composables/useReplenishmentMetrics";
import { type SalesVelocityBreakdown, type TrendPoint, formatUnitsPerDay, replenishmentChanges, toNumber } from "@/utils/replenishmentMetrics";

type ConfigValue = string | number | null | undefined;

const { facilityName } = useSeedData();
const props = defineProps<{
  productId: string;
  facilityId: string;
  reorderPoint: ConfigValue;
  maximumStock?: ConfigValue;
  reorderQuantity?: ConfigValue;
  incomingTransfers?: IncomingTransfer[];
  requestedTransfers?: RequestedTransfer[];
  salesVelocityUnitsPerDay: number;
  salesVelocityBreakdown?: SalesVelocityBreakdown;
  incomingUnits: number;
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
const isIncomingTransfersModalOpen = ref(false);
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
const incomingTransfers = computed(() => props.incomingTransfers ?? []);
const requestedTransfers = computed(() => props.requestedTransfers ?? []);
const incomingLabel = computed(() => props.incomingUnavailable
  ? translate("Incoming unavailable")
  : translate("Incoming: {value} units", { value: props.incomingUnits }));

const changes = computed(() => replenishmentChanges(props, {
  reorderPoint: reorderPointValue.value,
  maximumStock: maximumStockValue.value,
  reorderQuantity: reorderQuantityValue.value,
}));
const canSave = computed(() => !props.isSaving && changes.value !== null);

function formatQuantity(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function transferSourceName(transfer: IncomingTransfer | RequestedTransfer): string {
  if(!transfer.sourceFacilityId) {return translate("Not available");}

  return facilityName(transfer.sourceFacilityId);
}

function transferOrderHref(orderId: string): string | null {
  return buildAppUrl("transfers", `/order-detail/${encodeURIComponent(orderId)}`);
}

const requestedTransferHref = buildAppUrl("transfers", "/tabs/inventory-transfers");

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
