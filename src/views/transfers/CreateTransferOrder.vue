<template>
  <ion-page>
    <ion-header :translucent="true">
      <ion-toolbar>
        <ion-back-button slot="start" data-testid="create-order-back-btn" :default-href="`/transfers/orders`" />
        <ion-title>{{ translate("Create transfer order") }}</ion-title>
        <ion-buttons v-if="userStore.hasPermission(Actions.APP_BULK_UPLOAD)" slot="end">
          <ion-button data-testid="create-order-bulk-upload-btn" @click="router.push('/transfers/bulk-upload')">
            {{ translate("Bulk upload") }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content id="filter-content">
      <div class="find">
        <section class="search">
          <ion-item>
            <ion-input v-model="currentOrder.name" :label="translate('Transfer name')" :placeholder="translate('Name')" />
          </ion-item>
        </section>

        <aside class="filters">
          <ion-card>
            <ion-card-header>
              <ion-card-title>{{ translate("Assign") }}</ion-card-title>
            </ion-card-header>
            <ion-item>
              <ion-icon slot="start" :icon="storefrontOutline" />
              <ion-select v-model="currentOrder.productStoreId" data-testid="create-order-store-select" value="" :label="translate('Product Store')" :placeholder="translate('Select')" interface="popover" @ion-change="productStoreUpdated()">
                <ion-select-option v-for="store in stores" :key="store.productStoreId" :value="store.productStoreId">
                  {{ store.storeName ? store.storeName : store.productStoreId }}
                </ion-select-option>
              </ion-select>
            </ion-item>
            <ion-item>
              <ion-icon slot="start" :icon="sendOutline" />
              <ion-label>{{ translate("Origin") }}</ion-label>
              <template v-if="currentOrder.originFacilityId" slot="end">
                <ion-chip data-testid="create-order-origin-chip" outline @click="openSelectFacilityModal('originFacilityId')">
                  {{ getFacilityName(currentOrder.originFacilityId) ? getFacilityName(currentOrder.originFacilityId) : currentOrder.originFacilityId }}
                </ion-chip>
              </template>
              <ion-button v-else slot="end" data-testid="create-order-origin-assign-btn" fill="outline" @click="openSelectFacilityModal('originFacilityId')">
                <ion-icon slot="start" :icon="addCircleOutline" />
                <ion-label>{{ translate("Assign") }}</ion-label>
              </ion-button>
            </ion-item>
            <ion-item lines="none">
              <ion-icon slot="start" :icon="downloadOutline" />
              <ion-label>{{ translate("Destination") }}</ion-label>
              <template v-if="currentOrder.destinationFacilityId" slot="end">
                <ion-chip data-testid="create-order-destination-chip" outline @click="openSelectFacilityModal('destinationFacilityId')">
                  {{ getFacilityName(currentOrder.destinationFacilityId) ? getFacilityName(currentOrder.destinationFacilityId) : currentOrder.destinationFacilityId }}
                </ion-chip>
              </template>
              <ion-button v-else slot="end" data-testid="create-order-destination-assign-btn" fill="outline" @click="openSelectFacilityModal('destinationFacilityId')">
                <ion-icon slot="start" :icon="addCircleOutline" />
                <ion-label>{{ translate("Assign") }}</ion-label>
              </ion-button>
            </ion-item>
          </ion-card>

          <ion-card>
            <ion-card-header>
              <ion-card-title>{{ translate("Shipping Method") }}</ion-card-title>
            </ion-card-header>
            <ion-item>
              <ion-select v-model="currentOrder.carrierPartyId" data-testid="create-order-carrier-select" :label="translate('Carrier')" :placeholder="translate('Select')" interface="popover" @ion-change="selectUpdatedMethod()">
                <ion-select-option v-for="(carrierPartyId, index) in Object.keys(shipmentMethodsByCarrier)" :key="index" :value="carrierPartyId">
                  {{ getCarrierDesc(carrierPartyId) }}
                </ion-select-option>
              </ion-select>
            </ion-item>
            <ion-item lines="none">
              <ion-select v-if="getCarrierShipmentMethods()?.length" v-model="currentOrder.shipmentMethodTypeId" data-testid="create-order-method-select" :label="translate('Method')" :placeholder="translate('Select')" interface="popover">
                <ion-select-option v-for="(shipmentMethod, index) in getCarrierShipmentMethods()" :key="index" :value="shipmentMethod.shipmentMethodTypeId">
                  {{ shipmentMethod.description ? shipmentMethod.description : shipmentMethod.shipmentMethodTypeId }}
                </ion-select-option>
              </ion-select>
              <template v-else>
                <ion-icon slot="start" :icon="informationCircleOutline" />
                <ion-label>{{ translate("No shipment methods found") }}</ion-label>
              </template>
            </ion-item>
          </ion-card>

          <ion-card>
            <ion-card-header>
              <ion-card-title>{{ translate("Plan") }}</ion-card-title>
            </ion-card-header>
            <ion-item>
              <ion-select v-model="currentOrder.statusFlowId" data-testid="create-order-lifecycle-select" :label="translate('Lifecycle')" placeholder="Select" interface="popover">
                <ion-select-option v-for="flow in statusFlows" :key="flow.statusFlowId" :value="flow.statusFlowId">
                  {{ translate(flow.description) }}
                </ion-select-option>
              </ion-select>
            </ion-item>
            <ion-item>
              <ion-label>{{ translate("Ship Date") }}</ion-label>
              <ion-button slot="end" data-testid="create-order-shipdate-btn" class="date-time-button" @click="openDateTimeModal('shipDate')">
                {{ currentOrder.shipDate ? formatDateTime(currentOrder.shipDate) : translate("Select date") }}
              </ion-button>
            </ion-item>
            <ion-item>
              <ion-label>{{ translate("Delivery Date") }}</ion-label>
              <ion-button slot="end" data-testid="create-order-deliverydate-btn" class="date-time-button" @click="openDateTimeModal('deliveryDate')">
                {{ currentOrder.deliveryDate ? formatDateTime(currentOrder.deliveryDate) : translate("Select date") }}
              </ion-button>
            </ion-item>
          </ion-card>
        </aside>

        <ion-modal class="date-time-modal" :is-open="dateTimeModalOpen" @did-dismiss="closeDateTimeModal">
          <ion-content :force-overscroll="false">
            <ion-datetime
              :value="currentOrder[selectedDateFilter] ? currentOrder[selectedDateFilter] : DateTime.now().toISO()"
              :show-clear-button="true"
              show-default-buttons
              presentation="date"
              :min="currentOrder.shipDate ? currentOrder.shipDate : undefined"
              :max="currentOrder.deliveryDate ? currentOrder.deliveryDate : undefined"
              @ion-change="updateDateTimeFilter($event.detail.value)"
            />
          </ion-content>
        </ion-modal>

        <main>
          <div class="item-search">
            <ion-item>
              <ion-icon slot="start" :icon="listOutline" />
              <ion-input v-model="queryString" data-testid="create-order-add-product-input" :label="translate('Add product')" label-placement="floating" :clear-input="true" :placeholder="translate('Search by product name, SKU, UPC or parent product name')" @keyup.enter="!isSearchingProduct && addProductToCount(searchedProduct)" />
            </ion-item>
            <ion-item v-if="isSearchingProduct" lines="none">
              <ion-spinner color="secondary" name="crescent" />
            </ion-item>
            <ion-list v-else-if="searchedProduct.productId" lines="none">
              <ion-item>
                <ion-thumbnail slot="start">
                  <Image :src="getProduct(searchedProduct.productId).mainImageUrl" />
                </ion-thumbnail>
                <ion-label>
                  <p class="overline">
                    {{ translate("Search result") }}
                  </p>
                  {{ searchedProduct.internalName || searchedProduct.sku || searchedProduct.productId }}
                </ion-label>
                <ion-button slot="end" data-testid="create-order-add-product-btn" :disabled="pendingProductIds.has(searchedProduct.productId)" size="default" fill="clear" :color="isProductAvailableInOrder(searchedProduct.productId) ? 'success' : 'primary'" @click="addProductToCount(searchedProduct)">
                  <ion-icon slot="icon-only" :icon="isProductAvailableInOrder(searchedProduct.productId) ? checkmarkCircle : addCircleOutline" />
                </ion-button>
              </ion-item>
              <ion-item v-if="productSearchCount > 1" button data-testid="view-more-results" detail @click="openAddProductModal">
                {{ translate("View more results", { count: productSearchCount - 1 }) }}
              </ion-item>
            </ion-list>
            <p v-else-if="queryString">
              {{ translate("No product found") }}
            </p>
          </div>

          <hr>

          <template v-if="currentOrder.items?.length">
            <div class="list-item ion-padding-vertical">
              <ion-item lines="none" class="item-qty-actions" style="grid-column: span 2;">
                <ion-button fill="outline" color="medium" @click="updateBulkOrderItemQuantity('bookQOH')">
                  {{ translate("Book QoH") }}
                </ion-button>
                <ion-button fill="outline" color="medium" @click="updateBulkOrderItemQuantity('bookATP')">
                  {{ translate("Book ATP") }}
                </ion-button>
                <ion-button fill="outline" color="medium" @click="updateBulkOrderItemQuantity('customQty')">
                  {{ translate("Custom Qty") }}
                </ion-button>
              </ion-item>
              <div />
              <div class="tablet">
                <ion-checkbox :model-value="isEligibleForBulkAction()" @ion-change="toggleBulkSelection($event.detail.checked)" />
              </div>
              <ion-button slot="end" fill="clear" color="medium" :disabled="!isEligibleForBulkAction()" @click="openOrderItemActionsPopover($event, null, true)">
                <ion-icon slot="icon-only" :icon="ellipsisVerticalOutline" />
              </ion-button>
            </div>

            <div v-for="(item, index) in currentOrder.items" :key="index" class="list-item">
              <ion-item lines="none">
                <ion-thumbnail slot="start">
                  <Image :src="getProduct(item.productId)?.mainImageUrl" />
                </ion-thumbnail>
                <ion-label>
                  {{ commonUtil.getProductIdentificationValue(useProductStore().getProductIdentificationPref.primaryId, getProduct(item.productId)) || getProduct(item.productId).productName }}
                  <p>{{ commonUtil.getProductIdentificationValue(useProductStore().getProductIdentificationPref.secondaryId, getProduct(item.productId)) }}</p>
                </ion-label>
              </ion-item>
              <div class="tablet">
                <ion-chip outline :color="isQOHAvailable(item) ? '' : 'warning'">
                  <ion-icon slot="start" :icon="sendOutline" />
                  <ion-label>{{ item.qoh ?? 0 }} {{ translate("QOH") }}</ion-label>
                </ion-chip>
              </div>
              <ion-item>
                <ion-input v-model="item.quantity" type="number" :label="translate('Qty')" label-placement="floating" min="0" :clear-input="true" />
              </ion-item>
              <div class="tablet">
                <ion-checkbox v-model="item.isChecked" />
              </div>
              <ion-button slot="end" fill="clear" color="medium" @click="openOrderItemActionsPopover($event, item)">
                <ion-icon slot="icon-only" :icon="ellipsisVerticalOutline" />
              </ion-button>
            </div>
          </template>
          <div v-else class="empty-state" data-testid="create-order-empty">
            <p>{{ translate("No item added to order") }}</p>
          </div>
        </main>
      </div>

      <ion-fab slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button data-testid="create-order-submit-btn" @click="createOrder()">
          <ion-icon :icon="checkmarkDoneOutline" />
        </ion-fab-button>
      </ion-fab>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, emitter, logger, translate, useSolrSearch } from "@common";
import { IonBackButton, IonButton, IonButtons, IonCard, IonCardHeader, IonCardTitle, IonCheckbox, IonChip, IonContent, IonDatetime, IonFab, IonFabButton, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonPage, IonSelect, IonSelectOption, IonSpinner, IonThumbnail, IonTitle, IonToolbar, alertController, modalController, onIonViewDidEnter, popoverController } from "@ionic/vue";
import { addCircleOutline, checkmarkCircle, checkmarkDoneOutline, downloadOutline, ellipsisVerticalOutline, informationCircleOutline, listOutline, sendOutline, storefrontOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, ref, watch } from "vue";
import Actions from "@/authorization/actions";
import AddProductModal from "@/components/AddProductModal.vue";
import Image from "@/components/Image.vue";
import OrderItemActionsPopover from "@/components/OrderItemActionsPopover.vue";
import SelectFacilityModal from "@/components/SelectFacilityModal.vue";
import router from "@/router";
// Merged emitter into @common import above
import { useOrderStore } from "@/store/order";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";
import { useUserStore as useAppUserStore } from "@/store/user";
import { useUtilStore } from "@/store/util";

const orderStore = useOrderStore();
const product = useProductCatalogStore();
const productStore = useProductStore();
const userStore = useAppUserStore();
const utilStore = useUtilStore();

const timeoutId = ref();
const isSearchingProduct = ref(false);
const searchedProduct = ref({}) as any;
const productSearchCount = ref(0);
const pendingProductIds = ref(new Set());
const queryString = ref("");
const stores = ref([]) as any;
const dateTimeModalOpen = ref(false);
const selectedDateFilter = ref("");
const currencyUom = ref("");
const currentOrder = ref<{
  name: string;
  productStoreId: string;
  originFacilityId: string;
  destinationFacilityId: string;
  carrierPartyId: string;
  shipmentMethodTypeId: string;
  items: any[];
  statusFlowId: string;
  shipDate: string;
  deliveryDate: string;
  [key: string]: any;
}>({
  name: "",
  productStoreId: "",
  originFacilityId: "",
  destinationFacilityId: "",
  carrierPartyId: "",
  shipmentMethodTypeId: "",
  items: [],
  statusFlowId: "TO_Fulfill_And_Receive",
  shipDate: "",
  deliveryDate: ""
});
// TODO: In future when transfers app is migrated to Moqui, fetch the status flows using API
const statusFlows = [
  {
    statusFlowId: "TO_Fulfill_And_Receive",
    description: "Fulfill & Receive"
  },
  {
    statusFlowId: "TO_Fulfill_Only",
    description: "Fulfill only"
  },
  {
    statusFlowId: "TO_Receive_Only",
    description: "Receive only"
  }
]

const getProduct = computed(() => product.getProduct)
const shipmentMethodsByCarrier = computed(() => utilStore.getShipmentMethodsByCarrier)
const getCarrierDesc = computed(() => utilStore.getCarrierDesc)
const facilities = ref<any[]>([])
// Implemented watcher to display the search spinner correctly. Mainly the watcher is needed to not make the findProduct call always and to create the debounce effect.
// Previously we were using the `debounce` property of ion-input but it was updating the searchedString and making other related effects after the debounce effect thus the spinner is also displayed after the debounce
// effect is completed.
watch(queryString, (value) => {
  const searchedString = value.trim()

  if(searchedString?.length) {
    isSearchingProduct.value = true
  } else {
    searchedProduct.value = {}
    productSearchCount.value = 0
    isSearchingProduct.value = false
  }

  if(timeoutId.value) {
    clearTimeout(timeoutId.value)
  }

  // Storing the setTimeoutId in a variable as watcher is invoked multiple times creating multiple setTimeout instance those are all called, but we only need to call the function once.
  timeoutId.value = setTimeout(() => {
    if(searchedString?.length) {findProduct()}
  }, 1000)

}, { deep: true })

onIonViewDidEnter(async () => {
  emitter.emit("presentLoader")
  stores.value = useProductStore().productStores
  const currentProductStoreId = (useProductStore().currentProductStore as any)?.productStoreId || "";
  currentOrder.value.productStoreId = currentProductStoreId

  const facilityPromise = productStore.productStoreFacilities?.length
    ? Promise.resolve([...productStore.productStoreFacilities])
    : productStore.fetchFacilitiesByProductStore(currentProductStoreId)

  const [facilitiesResp] = await Promise.allSettled([
    facilityPromise,
    utilStore.fetchStoreCarrierAndMethods(currentProductStoreId),
    utilStore.fetchCarriersDetail()
  ])
  if(facilitiesResp.status === "fulfilled") {
    facilities.value = facilitiesResp.value || []
  }

  await fetchProductStoreDetails(currentProductStoreId);
  if(Object.keys(shipmentMethodsByCarrier.value)?.length) {
    currentOrder.value.carrierPartyId = Object.keys(shipmentMethodsByCarrier.value)[0]
    selectUpdatedMethod()
  }
  emitter.emit("dismissLoader")
})

async function fetchProductStoreDetails(productStoreId: string) {
  try {
    const resp = await productStore.fetchProductStoreDetails({ productStoreId });
    if(!commonUtil.hasError(resp)) {
      currencyUom.value = resp.data.defaultCurrencyUomId;
    } else {
      throw resp.data;
    }
  } catch (err) {
    logger.error(err);
  }
}

async function addProductToCount(prod: any) {
  if(!prod?.productId) {return;}
  if(pendingProductIds.value.has(prod.productId)) {return;}
  if(isProductAvailableInOrder(prod.productId)) {return;}

  pendingProductIds.value.add(prod.productId);

  let newProduct = {
    productId: prod.productId,
    sku: prod.sku,
    quantity: 0,
    isChecked: false,
  } as any;

  try {
    const stock = await fetchStock(newProduct.productId);
    if(stock?.qoh || stock?.qoh === 0) {
      newProduct = { ...newProduct, qoh: stock.qoh, atp: stock.atp };
    }
    currentOrder.value.items.push(newProduct);
  } catch (err) {
    logger.error("Failed to add product to order", err);
  } finally {
    pendingProductIds.value.delete(prod.productId);
  }
}

async function productStoreUpdated() {
  currentOrder.value.originFacilityId = "";
  currentOrder.value.destinationFacilityId = "";
  facilities.value = [];

  currentOrder.value.items.forEach((item: any) => {
    delete item.qoh;
    delete item.atp;
  });

  const selectedStoreId = currentOrder.value.productStoreId;

  emitter.emit("presentLoader");
  try {
    const [facilitiesResp] = await Promise.all([
      productStore.fetchFacilitiesByProductStore(selectedStoreId),
      utilStore.fetchStoreCarrierAndMethods(selectedStoreId)
    ]);

    // Guard against race condition if user changed store again while request was in-flight
    if(selectedStoreId !== currentOrder.value.productStoreId) {return;}

    facilities.value = facilitiesResp || [];

    if(Object.keys(shipmentMethodsByCarrier.value)?.length) {
      currentOrder.value.carrierPartyId = Object.keys(shipmentMethodsByCarrier.value)[0];
      selectUpdatedMethod();
    } else {
      currentOrder.value.carrierPartyId = "";
      currentOrder.value.shipmentMethodTypeId = "";
    }
  } finally {
    emitter.emit("dismissLoader");
  }
}

function selectUpdatedMethod() {
  const shipmentMethods = getCarrierShipmentMethods()
  if(shipmentMethods?.length) {currentOrder.value.shipmentMethodTypeId = shipmentMethods[0]?.shipmentMethodTypeId}
}

function isQOHAvailable(item: any) {
  return item.qoh && Number(item.qoh) > Number(item.quantity)
}

function getCarrierShipmentMethods() {
  return currentOrder.value.carrierPartyId && shipmentMethodsByCarrier.value[currentOrder.value.carrierPartyId]
}

function getFacilityName(facilityId: any) {
  return facilities.value?.find((facility: any) => facility.facilityId === facilityId)?.facilityName
}

async function updateBulkOrderItemQuantity(action: any) {
  if(!isEligibleForBulkAction()) {
    commonUtil.showToast(translate("No order item is selected for bulk action."), { position: "top" })

    return;
  }

  if(action === "bookQOH" || action === "bookATP") {
    currentOrder.value.items.map((item: any) => {
      if(item.isChecked) {
        item.quantity = (action === "bookQOH") ? item.qoh : item.atp
      }
    })
  } else if(action === "customQty") {
    const alert = await alertController.create({
      header: translate("Custom Qty"),
      buttons: [{
        text: translate("Cancel"),
        role: "cancel"
      }, {
        text: translate("Save"),
        handler: (data: any) => {
          if(!data?.quantity) {return false;}
          const customQty = Number(data.quantity);
          currentOrder.value.items.map((item: any) => {
            if(item.isChecked) {
              item.quantity = customQty
            }
          })
        }
      }],
      inputs: [{
        name: "quantity",
        placeholder: translate("Order quantity"),
        min: 0,
        type: "number"
      }]
    })
    alert.present()
  }
}

async function createOrder() {
  if(!currentOrder.value.items?.length) {
    commonUtil.showToast(translate("Please add atleast one item in the order."), { position: "top" });

    return;
  }

  if(!currentOrder.value.name.trim()) {
    commonUtil.showToast(translate("Please give some valid transfer order name."), { position: "top" })

    return;
  }

  if(!currentOrder.value.productStoreId || !currentOrder.value.originFacilityId || !currentOrder.value.destinationFacilityId || !currentOrder.value.carrierPartyId || !currentOrder.value.shipmentMethodTypeId) {
    commonUtil.showToast(translate("Please select all the required properties assigned to the order."), { position: "top" })

    return;
  }

  if(currentOrder.value.originFacilityId === currentOrder.value.destinationFacilityId) {
    commonUtil.showToast(translate("Origin and destination facility can't be same."), { position: "top" })

    return;
  }


  const isItemQuantityInvalid = currentOrder.value.items.some((item: any) => !Number(item.quantity) || Number(item.quantity) < 0)
  if(isItemQuantityInvalid) {
    commonUtil.showToast(translate("Order items must have a valid ordered quantity."), { position: "top" })

    return;
  }

  if(!currentOrder.value.statusFlowId) {
    commonUtil.showToast(translate("Please select transfer order lifecycle."), { position: "top" });

    return;
  }

  emitter.emit("presentLoader", { message: translate("Creating transfer order..."), backdropDismiss: false });

  const productIds = currentOrder.value.items?.map((item: any) => item.productId);
  const productAverageCostDetail = await utilStore.fetchProductsAverageCost(productIds, currentOrder.value.originFacilityId)

  const order = {
    orderName: currentOrder.value.name.trim(),
    orderTypeId: "TRANSFER_ORDER",
    customerId: "COMPANY",
    statusId: "ORDER_CREATED",
    productStoreId: currentOrder.value.productStoreId,
    statusFlowId: currentOrder.value.statusFlowId,
    currencyUom: currencyUom.value || "USD",
    orderDate: DateTime.now().toFormat("yyyy-MM-dd HH:mm:ss.SSS"),
    entryDate: DateTime.now().toFormat("yyyy-MM-dd HH:mm:ss.SSS"),
    originFacilityId: currentOrder.value.originFacilityId,
    "org.apache.ofbiz.order.order.OrderStatus": {
      statusId: "ORDER_CREATED",
      statusDatetime: DateTime.now().toMillis(),
      statusUserLogin: userStore.getUserProfile.username,
    },
    shipGroups: [
      {
        shipGroupSeqId: "00001",
        facilityId: currentOrder.value.originFacilityId,
        orderFacilityId: currentOrder.value.destinationFacilityId,
        carrierPartyId: currentOrder.value.carrierPartyId,
        shipmentMethodTypeId: currentOrder.value.shipmentMethodTypeId,
        estimatedShipDate: currentOrder.value.shipDate? DateTime.fromISO(currentOrder.value.shipDate).toFormat("yyyy-MM-dd 23:59:59.000") : "",
        estimatedDeliveryDate: currentOrder.value.deliveryDate ? DateTime.fromISO(currentOrder.value.deliveryDate).toFormat("yyyy-MM-dd 23:59:59.000"): "",
        items: currentOrder.value.items.map((item: any) => {
          return {
            orderItemTypeId: "PRODUCT_ORDER_ITEM",
            productId: item.productId,
            sku: item.sku,
            statusId: "ITEM_CREATED",
            quantity: Number(item.quantity),
            unitPrice: productAverageCostDetail[item.productId] || 0.0,
          }
        })
      }]
  } as any;

  let grandTotal = 0;
  order.shipGroups[0].items.map((item: any) => {
    grandTotal += Number(item.quantity) * Number(item.unitPrice)
  })

  order.grandTotal = grandTotal

  const addresses = await productStore.fetchFacilityAddresses([currentOrder.value.originFacilityId, currentOrder.value.destinationFacilityId])
  addresses.map((address: any) => {
    if(address.facilityId === currentOrder.value.originFacilityId) {
      order.shipGroups[0].shipFrom = {
        postalAddress: {
          id: address.contactMechId
        }
      }
    }
    if(address.facilityId === currentOrder.value.destinationFacilityId) {
      order.shipGroups[0].shipTo = {
        postalAddress: {
          id: address.contactMechId
        }
      }
    }
  })

  try {
    const resp = await orderStore.createOrder({ payload: order })
    if(!commonUtil.hasError(resp)) {
      router.replace(`/transfers/orders/${resp.data.orderId}`)
      emitter.emit("dismissLoader")
    } else {
      throw resp.data;
    }
  } catch (error: any) {
    const serverError = commonUtil.getErrorMessage(error);
    logger.error(error);
    emitter.emit("dismissLoader");
    commonUtil.showToast(`${translate("Failed to create order.")} ${serverError}`, { position: "top" });
  }
}

function toggleBulkSelection(isChecked: any) {
  currentOrder.value.items.forEach((item: any) => { item.isChecked = isChecked; })
}

function isEligibleForBulkAction() {
  return currentOrder.value.items?.some((item: any) => item.isChecked)
}

async function openOrderItemActionsPopover(event: any, selectedItem: any, isBulkOperation = false) {
  const popover = await popoverController.create({
    component: OrderItemActionsPopover,
    componentProps: { item: selectedItem },
    event,
    showBackdrop: false,
  });

  popover.onDidDismiss().then((result: any) => {
    const action = result.data?.action

    if(action === "bookQOH" || action === "bookATP") {
      if(isBulkOperation) {
        currentOrder.value.items.map((item: any) => {
          if(item.isChecked) {
            item.quantity = (action === "boolean") ? item.qoh : item.atp
          }
        })
      } else {
        selectedItem.quantity = (action === "bookQOH") ? selectedItem.qoh : selectedItem.atp
      }
    } else if(action === "remove") {
      currentOrder.value.items = isBulkOperation ? currentOrder.value.items.filter((item: any) => !item.isChecked) : currentOrder.value.items.filter((item: any) => selectedItem.productId !== item.productId)
    }
  })

  await popover.present();
}

async function openSelectFacilityModal(facilityType: any) {
  const addressModal = await modalController.create({
    component: SelectFacilityModal,
    componentProps: { selectedFacilityId: currentOrder.value[facilityType], facilities: facilities.value }
  })

  addressModal.onDidDismiss().then((result: any) => {
    if(result.data?.selectedFacilityId) {
      currentOrder.value[facilityType] = result.data.selectedFacilityId
      if(facilityType === "originFacilityId") {
        if(currentOrder.value.items.length) {refetchAllItemsStock()}
      }
    }
  })

  addressModal.present()
}

async function refetchAllItemsStock() {
  emitter.emit("presentLoader", { message: translate("Fetching inventory for the selected origin facility..."), backdropDismiss: false });
  const responses = await Promise.allSettled(currentOrder.value.items.map((item: any) => fetchStock(item.productId)))
  currentOrder.value.items.map((item: any, index: any) => {
    if(responses[index].status === "fulfilled") {
      item.qoh = responses[index]?.value?.qoh
      item.atp = responses[index]?.value?.atp
    }
  })
  emitter.emit("dismissLoader")
}

function isProductAvailableInOrder(productId: string) {
  return currentOrder.value.items.some((item: any) => item.productId === productId);
}

async function findProduct() {
  if(!queryString.value.trim()) {
    commonUtil.showToast(translate("Enter a valid product identifier"), { position: "top" });

    return;
  }

  isSearchingProduct.value = true;
  try {
    const query = queryString.value.trim();
    const resp = await useSolrSearch().searchProducts({
      "keyword": query,
      "filters": {
        "isVirtual": { value: "false" },
        "isVariant": { value: "true" }
      },
      "viewSize": 1
    });
    if(resp.products?.length) {
      searchedProduct.value = resp.products[0];
      productSearchCount.value = resp.total;
      product.rememberProducts([searchedProduct.value]);
    } else {
      searchedProduct.value = {};
      productSearchCount.value = 0;
    }
  } catch (err) {
    searchedProduct.value = {};
    productSearchCount.value = 0;
    logger.error("Product not found", err);
  }
  isSearchingProduct.value = false;
}

async function openAddProductModal() {
  const addProductModal = await modalController.create({
    component: AddProductModal,
    componentProps: {
      query: queryString.value,
      addProductToQueue: ({ product }: any) => addProductToCount(product),
      isProductInOrder: (id: string) => isProductAvailableInOrder(id),
      pendingProductIds: pendingProductIds.value
    }
  });

  await addProductModal.present();
}

async function fetchStock(productId: string) {
  try {
    const resp: any = await utilStore.getInventoryAvailableByFacility({
      productId,
      facilityId: currentOrder.value.originFacilityId
    });

    if(!commonUtil.hasError(resp)) {
      return resp.data;
    } else {
      throw resp.data;
    }
  } catch (err) {
    logger.error(err)

    return null;
  }
}

function formatDateTime(date: any) {
  const dateTime = DateTime.fromISO(date);

  return commonUtil.getDateWithOrdinalSuffix(dateTime.toMillis());
}

function updateDateTimeFilter(value: any) {
  currentOrder.value[selectedDateFilter.value] = value;
}

function closeDateTimeModal() {
  dateTimeModalOpen.value = false;
  selectedDateFilter.value = "";
}

function openDateTimeModal(type: any) {
  dateTimeModalOpen.value = true;
  selectedDateFilter.value = type;
}
</script>

<style scoped>
.list-item {
  --columns-desktop: 5;
  border-bottom: var(--border-medium);
}

/* Added width property as after updating to ionic7 min-width is getting applied on ion-label inside ion-item
which results in distorted label text and thus reduced ion-item width */
.list-item > ion-item {
  width: 100%;
}

.item-qty-actions {
  grid-column: span 2;
}

.find > .filters{
  display: unset;
}

.date-time-modal {
  --width: 320px;
  --height: 400px;
  --border-radius: 8px;
}

.pointer {
  cursor: pointer;
}

@media (min-width: 991px) {
  .item-search {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    grid-gap: 40px;
  }

  .find {
    margin-right: 0;
  }
}
</style>
