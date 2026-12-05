<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-back-button slot="start" data-testid="order-detail-back-btn" default-href="/transfers/orders" />
        <ion-title>{{ translate("Transfer order details") }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <StreamingLoader
        :tasks="tasks"
        :is-open="isLoading"
        @dismiss="isLoading = false"
        @reload="reloadPage"
        @go-back="goBack"
      />
      <main v-if="isFetchingOrderDetail && !currentOrder.orderId" data-testid="order-detail-loading">
        <div class="empty-state">
          <ProgressBar v-if="currentOrder.isFetching" :total-items="currentOrder.totalItems || 0" :loaded-items="currentOrder.loadedItems || 0" />
          <template v-else>
            <ion-spinner name="crescent" />
            <ion-label>{{ translate("Fetching order details") }}</ion-label>
          </template>
        </div>
      </main>
      <main v-else>
        <section class="header">
          <div class="id ion-margin-top">
            <ion-item lines="none">
              <ion-icon slot="start" :icon="ticketOutline" />
              <ion-label>
                <p class="overline">
                  {{ getStatusDesc(currentOrder.statusId) }}
                </p>
                <h1>{{ currentOrder.orderName ? currentOrder.orderName : currentOrder.orderId }}</h1>
                <p>{{ statusFlowDesc }}</p>
              </ion-label>
            </ion-item>
          </div>

          <div class="info">
            <ion-card>
              <ion-card-header>
                <ion-card-title>{{ currentOrder.originFacility?.facilityName ? currentOrder.originFacility.facilityName : getFacilityName(currentOrder.facilityId) }}</ion-card-title>
              </ion-card-header>
              <ion-item v-if="currentOrder?.facilityId" lines="none">
                <ion-icon slot="start" :icon="sendOutline" />
                <ion-label v-if="currentOrder.originFacility?.address1">
                  <h3>{{ currentOrder.originFacility.address1 }}</h3>
                  <h3 v-if="currentOrder.originFacility?.address2">
                    {{ currentOrder.originFacility.address2 }}
                  </h3>
                  <p>{{ currentOrder.originFacility?.city ?? "" }}{{ (currentOrder.originFacility?.city && currentOrder.originFacility?.postalCode) && ", " }}{{ currentOrder.originFacility?.postalCode ?? "" }}</p>
                  <p>{{ currentOrder.originFacility?.stateGeoName ?? "" }}{{ (currentOrder.originFacility?.stateGeoName && currentOrder.originFacility?.countryGeoName) && ", " }}{{ currentOrder.originFacility?.countryGeoName ?? "" }}</p>
                </ion-label>
                <ion-label v-else>
                  <p>{{ translate("Add address to facility in the Facilities app.") }}</p>
                </ion-label>
                <ion-button slot="end" fill="clear" color="medium" @click="viewFacilityInFacilitiesApp(currentOrder.facilityId)">
                  <ion-icon slot="icon-only" :icon="openOutline" />
                </ion-button>
              </ion-item>
              <ion-item>
                <ion-select data-testid="order-carrier-select" :label="translate('Carrier')" :value="currentOrder.carrierPartyId" interface="popover" :placeholder="translate('Select')" :disabled="isOrderFinished()" @ion-change="updateCarrierAndShipmentMethod($event, $event.detail.value, '')">
                  <ion-select-option v-for="(carrierPartyId, index) in Object.keys(shipmentMethodsByCarrier)" :key="index" :value="carrierPartyId">
                    {{ getCarrierDesc(carrierPartyId) ? getCarrierDesc(carrierPartyId) : carrierPartyId }}
                  </ion-select-option>
                </ion-select>
              </ion-item>
              <ion-item lines="none">
                <ion-select v-if="carrierMethods?.length" data-testid="order-method-select" :label="translate('Method')" :value="currentOrder.shipmentMethodTypeId" :placeholder="translate('Select')" interface="popover" :disabled="isOrderFinished()" @ion-change="updateCarrierAndShipmentMethod($event, currentOrder.carrierPartyId, $event.detail.value)">
                  <ion-select-option v-for="(shipmentMethod, index) in carrierMethods" :key="index" :value="shipmentMethod.shipmentMethodTypeId">
                    {{ shipmentMethod.description ? shipmentMethod.description : shipmentMethod.shipmentMethodTypeId }}
                  </ion-select-option>
                </ion-select>
                <template v-else>
                  <ion-icon slot="start" :icon="informationCircleOutline" />
                  <ion-label>{{ "No shipment methods found" }}</ion-label>
                </template>
              </ion-item>
            </ion-card>

            <ion-card>
              <ion-card-header>
                <ion-card-title>{{ currentOrder.destinationFacility?.facilityName ? currentOrder.destinationFacility.facilityName : getFacilityName(currentOrder.orderFacilityId) }}</ion-card-title>
              </ion-card-header>
              <ion-item v-if="currentOrder?.orderFacilityId" lines="none">
                <ion-icon slot="start" :icon="downloadOutline" />
                <ion-label v-if="currentOrder.destinationFacility?.address1">
                  <h3>{{ currentOrder.destinationFacility.address1 }}</h3>
                  <h3 v-if="currentOrder.destinationFacility?.address2">
                    {{ currentOrder.destinationFacility.address2 }}
                  </h3>
                  <p>{{ currentOrder.destinationFacility?.city ?? "" }}{{ (currentOrder.destinationFacility?.city && currentOrder.destinationFacility?.postalCode) && ", " }}{{ currentOrder.destinationFacility?.postalCode ?? "" }}</p>
                  <p>{{ currentOrder.destinationFacility?.stateGeoName ?? "" }}{{ (currentOrder.destinationFacility?.stateGeoName && currentOrder.destinationFacility?.countryGeoName) && ", " }}{{ currentOrder.destinationFacility?.countryGeoName ?? "" }}</p>
                </ion-label>
                <ion-label v-else>
                  <p>{{ translate("Add address to facility in the Facilities app.") }}</p>
                </ion-label>
                <ion-button slot="end" fill="clear" color="medium" @click="viewFacilityInFacilitiesApp(currentOrder.orderFacilityId)">
                  <ion-icon slot="icon-only" :icon="openOutline" />
                </ion-button>
              </ion-item>
            </ion-card>
          </div>

          <div v-if="orderTimeline?.length" class="timeline">
            <ion-list data-testid="order-timeline-list" class="desktop-only">
              <ion-item lines="none">
                <h2>{{ translate("Timeline") }}</h2>
              </ion-item>
              <ion-item v-for="(event, index) in orderTimeline" :key="index" :button="!!event.eventType" @click="viewEventDetails(event)">
                <ion-icon
                  slot="start"
                  :icon="event.eventType === 'SHIPMENT' ? sendOutline : (event.eventType === 'RECEIPT' ? downloadOutline : ticketOutline)"
                  :color="event.eventType ? 'primary' : 'medium'"
                />
                <ion-label>
                  <p v-if="event.timeDiff" class="overline">
                    {{ event.timeDiff }}
                  </p>
                  {{ event.statusDesc || (event.statusId ? getStatusDesc(event.statusId) : '') }}
                </ion-label>
                <ion-note slot="end">
                  {{ event.statusDatetime ? formatDateTime(event.statusDatetime) : '-' }}
                </ion-note>
              </ion-item>
            </ion-list>
          </div>
        </section>

        <section v-if="currentOrder.originFacility || currentOrder.destinationFacility" class="summary">
          <ion-item lines="none">
            <ion-label>
              <h1>{{ translate("Summary") }}</h1>
            </ion-label>
          </ion-item>

          <div class="info">
            <ion-card>
              <ion-card-header>
                <ion-card-title>{{ translate("Status") }}</ion-card-title>
              </ion-card-header>
              <ion-card-content>
                <ion-chip v-for="filter in availableStatusFilters" :key="filter.value" :outline="selectedStatusFilter !== filter.value" :data-testid="`order-status-filter-${filter.value}`" @click="handleStatusFilterChange(filter.value)">
                  <ion-label>{{ translate(filter.label) }} ({{ orderStatusCounts[filter.value] || 0 }})</ion-label>
                </ion-chip>
              </ion-card-content>
            </ion-card>

            <ion-card v-if="orderDiscrepancySummary.total">
              <ion-card-header>
                <ion-card-title>{{ translate("Discrepancies") }}</ion-card-title>
              </ion-card-header>
              <ion-card-content>
                <ion-chip :outline="selectedDiscrepancyFilter !== 'ALL'" @click="handleDiscrepancyFilterChange('ALL')">
                  <ion-label>{{ translate("All") }} ({{ orderDiscrepancySummary.total }})</ion-label>
                </ion-chip>
                <ion-chip v-if="orderDiscrepancySummary.underShipped" :outline="selectedDiscrepancyFilter !== 'UNDER_SHIPPED'" @click="handleDiscrepancyFilterChange('UNDER_SHIPPED')">
                  <ion-label>{{ translate("Under shipped") }} ({{ orderDiscrepancySummary.underShipped }})</ion-label>
                </ion-chip>
                <ion-chip v-if="orderDiscrepancySummary.underReceived" :outline="selectedDiscrepancyFilter !== 'UNDER_RECEIVED'" @click="handleDiscrepancyFilterChange('UNDER_RECEIVED')">
                  <ion-label>{{ translate("Under received") }} ({{ orderDiscrepancySummary.underReceived }})</ion-label>
                </ion-chip>
                <ion-chip v-if="orderDiscrepancySummary.overReceived" :outline="selectedDiscrepancyFilter !== 'OVER_RECEIVED'" @click="handleDiscrepancyFilterChange('OVER_RECEIVED')">
                  <ion-label>{{ translate("Over received") }} ({{ orderDiscrepancySummary.overReceived }})</ion-label>
                </ion-chip>
              </ion-card-content>
            </ion-card>
          </div>
        </section>

        <section class="ion-margin-top">
          <ion-item v-if="flattenedScrollerItems.length" data-testid="order-items-select-row" lines="none" button :detail="false" @click="toggleSelectAll()">
            <ion-checkbox slot="start" data-testid="order-items-select-all" :indeterminate="isIndeterminate" :checked="isAllSelected" class="no-pointer-events" />
            <ion-icon slot="start" :icon="shirtOutline" />
            <ion-label>
              <h1>{{ translate("Items") }}</h1>
            </ion-label>
          </ion-item>

          <hr>
          <p v-if="!flattenedScrollerItems.length" class="empty-state" data-testid="order-items-empty-state">
            {{ translate("No items found for selected status") }}
          </p>
          <DynamicScroller
            v-if="flattenedScrollerItems.length"
            data-testid="order-items-scroller"
            :items="flattenedScrollerItems"
            :min-item-size="70"
            key-field="id"
            class="virtual-list"
          >
            <template #default="{ item, active }">
              <DynamicScrollerItem :item="item" :active="active" :size-dependencies="[item.type]">
                <!-- HEADER ROW -->
                <div v-if="item.type === 'header'" class="list-item product-header" :data-testid="`order-product-header-${item.parentProductId}`">
                  <ion-item lines="none">
                    <ion-thumbnail slot="start">
                      <Image :src="getProduct(item.groupItems[0].productId)?.mainImageUrl" />
                    </ion-thumbnail>
                    <ion-label class="ion-text-wrap">
                      {{ item.parentProductName }}
                      <p class="overline">
                        {{ item.parentProductId }}
                      </p>
                    </ion-label>
                  </ion-item>
                  <div class="tablet ion-text-center">
                    <ion-label>
                      {{ item.totalOrdered || 0 }}
                      <p>{{ translate("ordered") }}</p>
                    </ion-label>
                  </div>
                  <div class="tablet ion-text-center">
                    <ion-label>
                      {{ item.totalShipped || 0 }}
                      <p>{{ translate("shipped") }}</p>
                    </ion-label>
                  </div>
                  <div class="ion-text-center ion-padding-end">
                    <ion-label>
                      {{ item.totalReceived || 0 }}
                      <p>{{ translate("received") }}</p>
                    </ion-label>
                  </div>
                </div>

                <!-- ITEM ROW -->
                <div v-else-if="item.type === 'item'" :data-testid="`order-item-row-${item.orderItemSeqId}`" class="list-item" :class="{ 'disabled': !OrderActionValidator.isItemSelectable(currentOrder, item) }" @click="OrderActionValidator.isItemSelectable(currentOrder, item) && toggleSelectedItem(item.orderItemSeqId)">
                  <div class="item-key">
                    <ion-checkbox :data-testid="`order-item-checkbox-${item.orderItemSeqId}`" :checked="selectedItemSeqIds.has(item.orderItemSeqId)" :disabled="!OrderActionValidator.isItemSelectable(currentOrder, item)" class="no-pointer-events" />
                    <ion-item lines="none">
                      <ion-thumbnail v-if="!item.hasHeader" slot="start">
                        <Image :src="getProduct(item.productId)?.mainImageUrl" />
                      </ion-thumbnail>
                      <ion-label class="ion-text-wrap">
                        <template v-if="!item.hasHeader">
                          <p class="overline">
                            {{ orderParentProductInfoById[item.parentProductId]?.parentProductName }}
                          </p>
                        </template>
                        {{ commonUtil.getProductIdentificationValue(useProductStore().getProductIdentificationPref.primaryId, getProduct(item.productId)) || getProduct(item.productId).productName }}
                        <p>{{ commonUtil.getProductIdentificationValue(useProductStore().getProductIdentificationPref.secondaryId, getProduct(item.productId)) }}</p>
                        <p v-if="item.unitPrice">
                          {{ commonUtil.formatCurrency(item.unitPrice, currentOrder?.currencyUom) }}
                        </p>
                      </ion-label>
                    </ion-item>
                  </div>

                  <div class="tablet ion-text-center">
                    <ion-label>
                      {{ item.quantity || 0 }}
                      <p>{{ translate("ordered") }}</p>
                    </ion-label>
                  </div>
                  <div class="tablet ion-text-center">
                    <ion-chip outline>
                      <ion-icon :icon="sendOutline" />
                      <ion-label>{{ item.shippedQty || 0 }}</ion-label>
                    </ion-chip>
                  </div>
                  <div class="tablet ion-text-center">
                    <ion-chip outline>
                      <ion-icon :icon="downloadOutline" />
                      <ion-label>{{ item.receivedQty || 0 }}</ion-label>
                    </ion-chip>
                  </div>
                  <div class="outcome">
                    <ion-badge :color="commonUtil.getStatusColor(item.statusId)">
                      {{ getStatusDesc(item.statusId) }}
                    </ion-badge>
                    <ion-badge v-if="isUnderShipped(item)" color="warning" :title="translate('Under shipped')">
                      {{ translate("Under shipped") }}
                    </ion-badge>
                    <ion-badge v-if="isUnderReceived(item)" color="danger" :title="translate('Under received')">
                      {{ translate("Under received") }}
                    </ion-badge>
                    <ion-badge v-if="isOverReceived(item)" color="primary" :title="translate('Over received')">
                      {{ translate("Over received") }}
                    </ion-badge>
                  </div>
                  <ion-button :data-testid="`order-item-actions-btn-${item.orderItemSeqId}`" fill="clear" color="medium" :disabled="!OrderActionValidator.getItemActions(currentOrder, item).length" @click.stop="openOrderItemDetailActionsPopover($event, item)">
                    <ion-icon slot="icon-only" :icon="ellipsisVerticalOutline" />
                  </ion-button>
                </div>

                <hr v-if="item.type === 'item' && item.isLastInGroup">
              </DynamicScrollerItem>
            </template>
          </DynamicScroller>
        </section>
      </main>
    </ion-content>
    <ion-footer class="desktop-only">
      <ion-toolbar>
        <ion-label v-if="selectedItemSeqIds.size">
          {{ selectedItemSeqIds.size }} {{ translate("items selected") }}
        </ion-label>
        <ion-buttons slot="end">
          <ion-button v-for="action in OrderActionValidator.getFooterActions(currentOrder, selectedItemSeqIds, flattenedScrollerItems.length > 0)" :key="action.id" :data-testid="`order-footer-${action.id.replace(/_/g,'-').toLowerCase()}`" fill="outline" :color="action.color || 'primary'" :disabled="!action.validation.allowed" @click="handleFooterAction(action)">
            <ion-icon v-if="action.icon" slot="start" :icon="getIcon(action.icon)" />
            {{ getFooterActionLabel(action) }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-footer>
    <ion-toast
      class="mobile-only"
      :is-open="selectedItemSeqIds.size > 0"
      :message="selectedItemSeqIds.size + ' ' + translate('items selected')"
      :buttons="[{
        text: translate('Actions'),
        handler: () => { openMobileActions(); return false; }
      }]"
      position="bottom"
    />
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common";
import { IonBackButton, IonBadge, IonButton, IonButtons, IonCard, IonCardContent, IonCardHeader, IonCardTitle, IonCheckbox, IonChip, IonContent, IonFooter, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonNote, IonPage, IonSelect, IonSelectOption, IonSpinner, IonThumbnail, IonTitle, IonToast, IonToolbar, actionSheetController, alertController, modalController, onIonViewWillEnter, onIonViewWillLeave, popoverController } from "@ionic/vue";
import { checkmarkDoneOutline, closeCircleOutline, downloadOutline, ellipsisVerticalOutline, informationCircleOutline, openOutline, playOutline, sendOutline, shirtOutline, ticketOutline, warningOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, ref, } from "vue";
import { DynamicScroller, DynamicScrollerItem } from "vue-virtual-scroller";
import AddProductModal from "@/components/AddProductModal.vue"
import BulkReceiveModal from "@/components/BulkReceiveModal.vue";
import CancellationDetailModal from "@/components/CancellationDetailModal.vue";
import CloseFulfillmentModal from "@/components/CloseFulfillmentModal.vue";
import Image from "@/components/Image.vue";
import OrderItemDetailActionsPopover from "@/components/OrderItemDetailActionsPopover.vue";
import ProgressBar from "@/components/ProgressBar.vue";
import ShipmentDetailModal from "@/components/ShipmentDetailModal.vue";
import StreamingLoader from "@/components/StreamingLoader.vue";
import { useOrderQueue } from "@/composables/useOrderQueue";
import { useOrderTimeline } from "@/composables/useOrderTimeline";
// Merged emitter into @common import above
import router from "@/router";
import { useOrderStore } from "@/store/order";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";
import { useUtilStore } from "@/store/util";
import { OrderActionValidator, OrderFooterAction } from "@/utils/orderActionValidator";

const orderStore = useOrderStore();
const utilStore = useUtilStore();
const isLoading = ref(false);

interface Task {
  label: string;
  status: "pending" | "success" | "error";
  errorMessage: string;
  fullError: any;
}

const tasks = ref<Record<string, Task>>({
  order: { label: "Order details", status: "pending", errorMessage: "", fullError: null },
  metadata: { label: "Status metadata", status: "pending", errorMessage: "", fullError: null },
  carriers: { label: "Carrier information", status: "pending", errorMessage: "", fullError: null },
  timeline: { label: "Order timeline", status: "pending", errorMessage: "", fullError: null },
  methods: { label: "Shipment methods", status: "pending", errorMessage: "", fullError: null }
});

async function openMobileActions() {
  const actions = OrderActionValidator.getFooterActions(currentOrder.value, selectedItemSeqIds.value, flattenedScrollerItems.value.length > 0);

  const buttons = actions.map((action: any) => ({
    text: getFooterActionLabel(action),
    role: action.id === "CANCEL" ? "destructive" : undefined,
    cssClass: action.validation.allowed ? "" : "action-disabled",
    icon: action.icon ? getIcon(action.icon) : undefined,
    handler: () => {
      if(action.validation.allowed) {
        handleFooterAction(action);
      } else {
        return false;
      }
    }
  } as any));

  buttons.push({
    text: translate("Cancel"),
    role: "cancel"
  } as any);

  const actionSheet = await actionSheetController.create({
    header: translate("Actions"),
    buttons
  });

  await actionSheet.present();
}
const orderQueue = useOrderQueue();
const props = defineProps<{ orderId: string }>();

const currentOrder = computed(() => orderStore.getCurrent)
const getStatusDesc = computed(() => utilStore.getStatusDesc)
const selectedItemSeqIds = ref(new Set<string>())

const isAllSelected = computed(() => {
  const selectAllValidItems = OrderActionValidator.getBulkSelectableItems(currentOrder.value);

  return selectAllValidItems.length > 0 && selectedItemSeqIds.value.size === selectAllValidItems.length;
})

const isIndeterminate = computed(() => {
  const selectAllValidItems = OrderActionValidator.getBulkSelectableItems(currentOrder.value);

  return selectedItemSeqIds.value.size > 0 && selectedItemSeqIds.value.size < selectAllValidItems.length;
})

function toggleSelectedItem(itemSeqId: string) {
  const item = currentOrder.value?.items?.find((i: any) => i.orderItemSeqId === itemSeqId);
  if(!item || !OrderActionValidator.isItemSelectable(currentOrder.value, item)) {return;}

  const newSet = new Set(selectedItemSeqIds.value);
  if(newSet.has(itemSeqId)) {
    newSet.delete(itemSeqId)
  } else {
    newSet.add(itemSeqId)
  }
  selectedItemSeqIds.value = newSet;
}

function toggleSelectAll() {
  if(isAllSelected.value) {
    selectedItemSeqIds.value = new Set();
  } else {
    const selectAllValidItems = OrderActionValidator.getBulkSelectableItems(currentOrder.value);
    selectedItemSeqIds.value = new Set(selectAllValidItems.map((item: any) => item.orderItemSeqId));
  }
}

function handleFooterAction(action: OrderFooterAction) {
  switch (action.id) {
    case "ADD_ITEMS":
      addProduct();
      break;
    case "CANCEL":
      if(selectedItemSeqIds.value.size > 0 && !isAllSelected.value) {
        closeSelectedItems();
      } else {
        changeOrderStatus("ORDER_CANCELLED");
      }
      break;
    case "BULK_RECEIVE":
      openBulkReceiveModal("RECEIVE");
      break;
    case "CLOSE_FULFILLMENT":
      openCloseFulfillmentModal();
      break;
    case "APPROVE":
      updateOrderStatus("ORDER_APPROVED");
      break;
    default:
  }
}

function getFooterActionLabel(action: any) {
  if(action.id === "CANCEL") {
    if(selectedItemSeqIds.value.size > 0 && !isAllSelected.value) {
      return translate("Close @size items", { size: selectedItemSeqIds.value.size }).replace("@size", String(selectedItemSeqIds.value.size))
    }

    return translate("Cancel order");
  }

  return translate(action.label);
}

function getIcon(iconName: string) {
  const icons = {
    shirtOutline,
    closeCircleOutline,
    playOutline,
    checkmarkDoneOutline,
    warningOutline
  } as any;

  return icons[iconName];
}

async function openBulkReceiveModal(actionType: string) {
  let selectedItems = currentOrder.value.items.filter((item: any) => selectedItemSeqIds.value.has(item.orderItemSeqId));

  // If no items are selected, default to all eligible items for the action
  if(selectedItems.length === 0) {
    selectedItems = currentOrder.value.items.filter((item: any) =>
      actionType === "RECEIVE"
        ? OrderActionValidator.validateItemAction(currentOrder.value, item, "RECEIVE").allowed
        : OrderActionValidator.validateItemAction(currentOrder.value, item, "FULFILL").allowed);
  }

  // Use originFacilityId for fulfillment (FULFILL) and orderFacilityId (destination) for receipt (RECEIVE)
  const facilityId = actionType === "FULFILL" ? currentOrder.value.facilityId : currentOrder.value.orderFacilityId;

  const bulkReceiveModal = await modalController.create({
    component: BulkReceiveModal,
    componentProps: {
      items: selectedItems,
      actionType,
      orderId: currentOrder.value.orderId,
      facilityId,
      order: currentOrder.value
    }
  });

  bulkReceiveModal.onDidDismiss().then((result) => {
    if(result.data?.isCompleted) {
      selectedItemSeqIds.value = new Set();
      orderStore.fetchOrderDetails(props.orderId);
    }
  });

  return bulkReceiveModal.present();
}

async function openCloseFulfillmentModal() {
  const modal = await modalController.create({
    component: CloseFulfillmentModal,
    componentProps: {
      order: currentOrder.value,
      selectedItemSeqIds: selectedItemSeqIds.value
    }
  });

  modal.onDidDismiss().then(async (result) => {
    if(result.data?.isCompleted) {
      await Promise.all([
        orderStore.fetchOrderDetails(props.orderId),
        fetchOrderTimeline()
      ]);
    }
  });

  return modal.present();
}
const shipmentMethodsByCarrier = computed(() => utilStore.getShipmentMethodsByCarrier)
const getProduct = computed(() => useProductCatalogStore().getProduct)
const getCarrierDesc = computed(() => utilStore.getCarrierDesc)
const facilities = computed(() => useProductStore().productStoreFacilities)
// disable order status updates during product processing

const isFetchingOrderDetail = computed(() => currentOrder.value?.isFetching ?? false);

const orderItems = computed(() => currentOrder.value?.items || []);

const orderFilteredItems = computed(() => {
  return orderItems.value.filter((item: any) => {
    if(selectedStatusFilter.value !== "ALL") {
      if(selectedStatusFilter.value === "PENDING_FULFILLMENT") {
        return OrderActionValidator.isItemPendingFulfillment(currentOrder.value, item);
      }
      if(selectedStatusFilter.value === "PENDING_RECEIPT") {
        return OrderActionValidator.isItemPendingReceipt(currentOrder.value, item);
      }
      if(selectedStatusFilter.value === "COMPLETED") {return item.statusId === "ITEM_COMPLETED";}
    }
    if(selectedDiscrepancyFilter.value !== "ALL") {
      if(selectedDiscrepancyFilter.value === "UNDER_SHIPPED") {return isUnderShipped(item);}
      if(selectedDiscrepancyFilter.value === "UNDER_RECEIVED") {return isUnderReceived(item);}
      if(selectedDiscrepancyFilter.value === "OVER_RECEIVED") {return isOverReceived(item);}
    }

    return true;
  });
});

const orderItemsByParentProductId = computed(() => {
  const itemsById = {} as Record<string, any[]>;
  orderFilteredItems.value.forEach((item: any) => {
    const product = getProduct.value(item.productId);
    const groupId = product?.groupId || product?.productId || "UNKNOWN";
    if(!itemsById[groupId]) {itemsById[groupId] = [];}
    itemsById[groupId].push(item);
  });

  return itemsById;
});

const orderParentProductInfoById = computed(() => {
  const infoById = {} as Record<string, any>;
  Object.entries(orderItemsByParentProductId.value).forEach(([groupId, items]) => {
    let totalOrdered = 0, totalReceived = 0, totalShipped = 0;
    let parentProductName = "";
    items.forEach((item: any) => {
      if(item.statusId === "ITEM_CANCELLED") {return;}
      if(item.quantity) {totalOrdered += item.quantity;}
      if(item.shippedQty) {totalShipped += item.shippedQty;}
      if(item.receivedQty) {totalReceived += item.receivedQty;}
      const product = getProduct.value(item.productId);
      if(product?.parentProductName) {parentProductName = product.parentProductName;}
    });
    infoById[groupId] = { parentProductName, totalOrdered, totalReceived, totalShipped };
  });

  return infoById;
});

const flattenedScrollerItems = computed(() => {
  const items = [] as any[];
  Object.entries(orderItemsByParentProductId.value).forEach(([parentProductId, groupItems]) => {
    const hasHeader = (groupItems as any[]).length > 1;

    if(hasHeader) {
      items.push({
        type: "header",
        id: `header-${parentProductId}`,
        parentProductId,
        groupItems,
        ...orderParentProductInfoById.value[parentProductId]
      });
    }

    (groupItems as any[]).forEach((item: any, index: number) => {
      items.push({
        type: "item",
        id: `item-${item.orderItemSeqId}`,
        parentProductId,
        hasHeader,
        isLastInGroup: index === (groupItems as any[]).length - 1,
        ...item
      });
    });
  });

  return items;
});

const { orderTimeline, fetchOrderTimeline } = useOrderTimeline(computed(() => props.orderId));
const carrierMethods = ref([]) as any;
const isUpdatingOrderStatus = ref(false);

async function closeSelectedItems() {
  const alert = await alertController.create({
    header: translate("Cancel items"),
    message: translate("This will cancel the unfulfilled quantity and release reservations for the selected items. This action cannot be reverted. Are you sure you want to proceed?"),
    buttons: [{
      text: translate("Dismiss"),
      role: "cancel"
    }, {
      text: translate("Confirm"),
      handler: async () => {
        try {
          const resp = await orderStore.closeFulfillment({
            orderId: currentOrder.value.orderId,
            items: Array.from(selectedItemSeqIds.value).map(id => ({ orderItemSeqId: id }))
          })

          if(!commonUtil.hasError(resp)) {
            commonUtil.showToast(translate("Items cancelled successfully."), { position: "top" });
            selectedItemSeqIds.value = new Set();
            await Promise.all([
              orderStore.fetchOrderDetails(props.orderId),
              fetchOrderTimeline()
            ]);
          } else {
            throw resp.data;
          }
        } catch (error) {
          const serverError = commonUtil.getErrorMessage(error);
          logger.error(error);
          commonUtil.showToast(`${translate("Failed to cancel items.")} ${serverError}`, { position: "top" });
        }
      }
    }]
  });
  alert.present();
}

const selectedStatusFilter = ref("ALL");
const selectedDiscrepancyFilter = ref("ALL");

const isExcluded = (item: any) => currentOrder.value?.statusId === "ORDER_CANCELLED" || item.statusId === "ITEM_CANCELLED";
const isReceiptFinished = (item: any) => item.statusId === "ITEM_COMPLETED";

const isUnderShipped = (item: any) => !isExcluded(item) && item.cancelQuantity > 0;
const isUnderReceived = (item: any) => !isExcluded(item) && currentOrder.value?.statusFlowId !== "TO_Fulfill_Only" && isReceiptFinished(item) && (item.receivedQty || 0) < (item.shippedQty || 0);
const isOverReceived = (item: any) => !isExcluded(item) && currentOrder.value?.statusFlowId !== "TO_Fulfill_Only" && (item.receivedQty || 0) > (item.shippedQty || 0);

const availableStatusFilters = computed(() => {
  const flow = currentOrder.value?.statusFlowId;
  const filters = [{ label: "All", value: "ALL" }];
  if(flow === "TO_Fulfill_Only" || flow === "TO_Fulfill_And_Receive") {
    filters.push({ label: "Pending fulfillment", value: "PENDING_FULFILLMENT" });
  }
  if(flow === "TO_Receive_Only" || flow === "TO_Fulfill_And_Receive") {
    filters.push({ label: "Pending receipt", value: "PENDING_RECEIPT" });
  }
  filters.push({ label: "Completed", value: "COMPLETED" });

  return filters;
});

const orderStatusCounts = computed(() => {
  const counts = { ALL: 0, PENDING_FULFILLMENT: 0, PENDING_RECEIPT: 0, COMPLETED: 0 } as any;
  orderItems.value.forEach((item: any) => {
    counts.ALL++;
    if(OrderActionValidator.isItemPendingFulfillment(currentOrder.value, item)) {
      counts.PENDING_FULFILLMENT++;
    } else if(OrderActionValidator.isItemPendingReceipt(currentOrder.value, item)) {
      counts.PENDING_RECEIPT++;
    } else if(item.statusId === "ITEM_COMPLETED") {
      counts.COMPLETED++;
    }
  });

  return counts;
});

const orderDiscrepancySummary = computed(() => {
  const summary = { total: 0, underShipped: 0, underReceived: 0, overReceived: 0 };
  orderItems.value.forEach((item: any) => {
    let hasDiscrepancy = false;
    if(isUnderShipped(item)) {
      summary.underShipped++;
      hasDiscrepancy = true;
    }
    if(isUnderReceived(item)) {
      summary.underReceived++;
      hasDiscrepancy = true;
    }
    if(isOverReceived(item)) {
      summary.overReceived++;
      hasDiscrepancy = true;
    }
    if(hasDiscrepancy) {summary.total++;}
  });

  return summary;
});

const statusFlowDesc = computed(() => {
  const flow = currentOrder.value?.statusFlowId;
  switch (flow) {
    case "TO_Fulfill_And_Receive":
      return translate("This transfer order is for fulfill and receive.");
    case "TO_Fulfill_Only":
      return translate("This transfer order is for fulfill only.");
    case "TO_Receive_Only":
      return translate("This transfer order is for receiving only.");
    default:
      return "";
  }
})

function handleStatusFilterChange(value: string) {
  selectedStatusFilter.value = value;
  selectedDiscrepancyFilter.value = "ALL";
}

function handleDiscrepancyFilterChange(value: string) {
  selectedDiscrepancyFilter.value = value;
  selectedStatusFilter.value = "ALL";
}

onIonViewWillEnter(async () => {
  await fetchOrderDetails();
})

onIonViewWillLeave(() => {
  selectedItemSeqIds.value = new Set();
  selectedStatusFilter.value = "ALL";
  selectedDiscrepancyFilter.value = "ALL";
})

async function fetchOrderDetails() {
  isLoading.value = true;
  Object.keys(tasks.value).forEach(key => { tasks.value[key].status = "pending"; });

  try {
    await orderStore.fetchOrderDetails(props.orderId)
    tasks.value.order.status = "success";
  } catch (e: any) {
    tasks.value.order.status = "error";
    tasks.value.order.errorMessage = translate("Failed to fetch order details");
    tasks.value.order.fullError = e;
  }

  await Promise.allSettled([
    utilStore.fetchStatusDesc()
      .then(() => { tasks.value.metadata.status = "success"; })
      .catch((e: any) => {
        tasks.value.metadata.status = "error";
        tasks.value.metadata.errorMessage = translate("Failed to load status metadata");
        tasks.value.metadata.fullError = e;
      }),
    utilStore.fetchCarriersDetail()
      .then(() => { tasks.value.carriers.status = "success"; })
      .catch((e: any) => {
        tasks.value.carriers.status = "error";
        tasks.value.carriers.errorMessage = translate("Failed to retrieve carrier information");
        tasks.value.carriers.fullError = e;
      }),
    fetchOrderTimeline()
      .then(() => { tasks.value.timeline.status = "success"; })
      .catch((e: any) => {
        tasks.value.timeline.status = "error";
        tasks.value.timeline.errorMessage = translate("Failed to load order timeline");
        tasks.value.timeline.fullError = e;
      }),
    utilStore.fetchShipmentMethodTypeDesc()
      .then(() => { tasks.value.methods.status = "success"; })
      .catch((e: any) => {
        tasks.value.methods.status = "error";
        tasks.value.methods.errorMessage = translate("Failed to fetch shipment methods");
        tasks.value.methods.fullError = e;
      })
  ])

  carrierMethods.value = shipmentMethodsByCarrier.value[currentOrder.value.carrierPartyId]

  const hasError = Object.values(tasks.value).some((task: any) => task.status === "error");
  if(!hasError) {
    setTimeout(() => {
      isLoading.value = false;
    }, 500);
  }
}

async function changeOrderStatus(updatedStatusId: string) {
  if(updatedStatusId === "ORDER_APPROVED") {
    updateOrderStatus(updatedStatusId);

    return;
  }

  const alert = await alertController.create({
    header: translate("Cancel Transfer Order"),
    message: translate("Cancelation cannot be reverted. Are you sure you want to cancel this transfer order?"),
    buttons: [{
      text: translate("Dismiss"),
      role: "cancel"
    }, {
      text: translate("Cancel"),
      handler: () => {
        updateOrderStatus(updatedStatusId);
      }
    }]
  })
  alert.present()

}

async function updateOrderStatus(updatedStatusId: string) {
  isUpdatingOrderStatus.value = true;
  let resp;
  try {
    if(updatedStatusId === "ORDER_APPROVED") {
      if(currentOrder.value.statusFlowId === "TO_Receive_Only") {
        resp = await orderStore.approveWarehouseFulfillOrder({ orderId: currentOrder.value.orderId })
      } else {
        resp = await orderStore.approveOrder({ orderId: currentOrder.value.orderId })
      }
    }
    if(updatedStatusId === "ORDER_CANCELLED") {
      resp = await orderStore.cancelOrder({ orderId: currentOrder.value.orderId })
    }

    if(!commonUtil.hasError(resp)) {
      commonUtil.showToast(translate("Order status updated successfully."), { position: "top" })
      await Promise.all([
        orderStore.fetchOrderDetails(props.orderId),
        fetchOrderTimeline()
      ]);
    } else {
      throw resp.data;
    }
  } catch (error: any) {
    const serverError = commonUtil.getErrorMessage(error);
    logger.error(error);
    commonUtil.showToast(`${translate("Failed to update order status.")} ${serverError}`, { position: "top" });
  } finally {
    isUpdatingOrderStatus.value = false;
  }
}




function isOrderFinished(item?: any) {
  const order = currentOrder.value;
  const excludedOrderStatuses = ["ORDER_COMPLETED", "ORDER_REJECTED", "ORDER_CANCELLED"];
  const excludedItemStatuses = ["ITEM_CANCELLED", "ITEM_COMPLETED"];

  // Disable if order is in finished state
  if(excludedOrderStatuses.includes(order.statusId)) {return true;}
  // Disable if the item is in finished state
  if(item && excludedItemStatuses.includes(item.statusId)) {
    return true;
  }

  return false;
}



function getFacilityName(facilityId: string) {
  const facility = facilities.value?.find((facility: any) => facility.facilityId === facilityId)

  return facility ? facility.facilityName || facility.facilityId : facilityId
}


async function updateCarrierAndShipmentMethod(event: any, carrierPartyId: any, shipmentMethodTypeId: any) {
  carrierMethods.value = shipmentMethodsByCarrier.value[carrierPartyId]
  const isShipmentMethodUpdated = !!shipmentMethodTypeId
  shipmentMethodTypeId = shipmentMethodTypeId || carrierMethods.value?.[0]?.shipmentMethodTypeId
  try {
    const resp = await orderStore.updateOrderItemShipGroup({
      orderId: currentOrder.value.orderId,
      shipGroupSeqId: currentOrder.value.shipGroupSeqId,
      shipmentMethodTypeId : shipmentMethodTypeId || "",
      carrierPartyId
    })

    if(!commonUtil.hasError(resp)) {
      const order = JSON.parse(JSON.stringify(currentOrder.value));
      order.carrierPartyId = carrierPartyId
      order.shipmentMethodTypeId = shipmentMethodTypeId;
      orderStore.updateCurrent(order)
    } else {
      throw resp.data;
    }
  } catch (error: any) {
    logger.error(error);
    carrierMethods.value = shipmentMethodsByCarrier.value[currentOrder.value.carrierPartyId];
    event.target.value = isShipmentMethodUpdated ? currentOrder.value.shipmentMethodTypeId : currentOrder.value.carrierPartyId
  }
}


async function addProduct() {
  const addProductModal = await modalController.create({
    component: AddProductModal,
    showBackdrop: false,
    componentProps: {
      addProductToQueue: orderQueue.addProductToQueue,
      isProductInOrder: orderQueue.isProductInOrder,
      pendingProductIds: orderQueue.pendingProductIds.value, // Pass the actual Set
      onProductAdded: () => {
        // Automatically handled by reactive computed properties
      }
    }
  });

  await addProductModal.present();
}



async function viewEventDetails(event: any) {
  if(!event.eventType) {return;}

  const modal = await modalController.create({
    component: event.eventType === "CANCELLATION" ? CancellationDetailModal : ShipmentDetailModal,
    componentProps: {
      event,
      isReceipt: event.eventType === "RECEIPT"
    }
  });

  await modal.present();
}

async function openOrderItemDetailActionsPopover(event: any, item: any) {
  const popover = await popoverController.create({
    component: OrderItemDetailActionsPopover,
    componentProps: { item },
    event,
    showBackdrop: false,
  });

  popover.onDidDismiss().then(async (result) => {
    if(result.data?.isItemUpdated) {
      await Promise.all([
        orderStore.fetchOrderDetails(props.orderId),
        fetchOrderTimeline()
      ]);
    }
  })

  await popover.present();
}

function reloadPage() {
  fetchOrderDetails();
}

function goBack() {
  isLoading.value = false;
  router.back();
}

function formatDateTime(date: any) {
  return DateTime.fromMillis(date).toLocaleString({ hour: "numeric", minute: "2-digit", day: "numeric", month: "short", year: "numeric", hourCycle: "h12" })
}

function viewFacilityInFacilitiesApp(facilityId: string) {
  window.open(`https://facilities.hotwax.io/facility-details/${facilityId}`, "_blank", "noopener, noreferrer");
}
</script>

<style scoped>
.id {
  grid-area: id;
}

.info {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(314px, 1fr));
  align-items: start;
  grid-area: cards;
}

.timeline {
  grid-area: timeline;
}

.list-item {
  --columns-desktop: 6;
  --columns-mobile: 3;
  cursor: pointer;
}

.list-item > ion-item {
  width: 100%;
}
.list-item.disabled {
  opacity: 0.5;
  pointer-events: none;
}

.list-item .item-key {
  padding-inline-start: var(--spacer-sm);
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-self: stretch;
}

.item-key ion-item {
  flex: 1;
}

ion-card-header {
  display: flex;
  flex-direction: row;
  justify-content: space-between;
  align-items: center;
}

.product-header {
  background-color: var(--ion-color-light);
}

.no-pointer-events {
  pointer-events: none;
}

.outcome {
  display: flex;
  gap: var(--spacer-xs);
}

.virtual-list {
  display: block;
  width: 100%;
  max-height: calc(100vh - 280px);
  overflow-y: auto;
}

@media (min-width: 991px) {
  .header {
    display: grid;
    grid: "id timeline" min-content
          "cards timeline" 1fr
          / 1fr 500px;
    justify-content: space-between;
  }

  .summary .details {
    display: flex;
  }

  .summary .info {
    flex: 1;
  }
  .summary .related-details {
    flex-basis: 343px;
  }
}

@media (max-width: 991px) {
  ion-content {
    --padding-bottom: var(--spacer-xl);
  }
}
</style>
