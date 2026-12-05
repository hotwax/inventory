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
                <ion-select-option v-for="store in productStore.productStores" :key="store.productStoreId" :value="store.productStoreId">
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
                <ion-select-option v-for="(carrierPartyId, index) in Object.keys(utilStore.shipmentMethodsByCarrier)" :key="index" :value="carrierPartyId">
                  {{ utilStore.getCarrierDesc(carrierPartyId) }}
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
              <ion-input v-model="queryString" data-testid="create-order-add-product-input" :label="translate('Add product')" label-placement="floating" :clear-input="true" :placeholder="translate('Search by product name, SKU, UPC or parent product name')" @keyup.enter="!isSearchingProduct && addProductToOrder(searchedProduct)" />
            </ion-item>
            <ion-item v-if="isSearchingProduct" lines="none">
              <ion-spinner color="secondary" name="crescent" />
            </ion-item>
            <ion-list v-else-if="searchedProduct" lines="none">
              <ion-item>
                <ion-thumbnail slot="start">
                  <Image :src="searchedProduct.mainImageUrl" />
                </ion-thumbnail>
                <ion-label>
                  <p class="overline">
                    {{ translate("Search result") }}
                  </p>
                  {{ searchedProduct.internalName || searchedProduct.sku || searchedProduct.productId }}
                </ion-label>
                <ion-button slot="end" data-testid="create-order-add-product-btn" :disabled="isProductAvailableInOrder(searchedProduct.productId)" size="default" fill="clear" :color="isProductAvailableInOrder(searchedProduct.productId) ? 'success' : 'primary'" @click="addProductToOrder(searchedProduct)">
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
            <div class="draft-actions">
              <ion-button fill="outline" color="medium" @click="updateQuantities('bookQOH')">
                {{ translate("Book QoH") }}
              </ion-button>
              <ion-button fill="outline" color="medium" @click="updateQuantities('bookATP')">
                {{ translate("Book ATP") }}
              </ion-button>
              <ion-button fill="outline" color="medium" @click="updateQuantities('customQty')">
                {{ translate("Custom Qty") }}
              </ion-button>
              <ion-checkbox :aria-label="translate('Select all products')" :checked="selectedItems.length === currentOrder.items.length" :indeterminate="selectedItems.length > 0 && selectedItems.length < currentOrder.items.length" @ion-change="toggleBulkSelection($event.detail.checked)" />
              <ion-button fill="clear" color="medium" :aria-label="translate('Selected product actions')" :disabled="!selectedItems.length" @click="openOrderItemActionsPopover($event)">
                <ion-icon slot="icon-only" :icon="ellipsisVerticalOutline" />
              </ion-button>
            </div>

            <div v-for="item in currentOrder.items" :key="item.productId" class="list-item draft-line">
              <ion-item lines="none">
                <ion-thumbnail slot="start">
                  <Image :src="catalog.getProduct(item.productId)?.mainImageUrl" />
                </ion-thumbnail>
                <ion-label>
                  {{ catalog.primaryIdentifier(item.productId) }}
                  <p>{{ catalog.secondaryIdentifier(item.productId) }}</p>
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
                <ion-checkbox v-model="item.isChecked" :aria-label="translate('Select product')" />
              </div>
              <ion-button slot="end" fill="clear" color="medium" :aria-label="translate('Product actions')" @click="openOrderItemActionsPopover($event, item)">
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
        <ion-fab-button data-testid="create-order-submit-btn" :disabled="submitting" @click="createOrder()">
          <ion-icon :icon="checkmarkDoneOutline" />
        </ion-fab-button>
      </ion-fab>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, emitter, logger, translate } from "@common";
import { IonBackButton, IonButton, IonButtons, IonCard, IonCardHeader, IonCardTitle, IonCheckbox, IonChip, IonContent, IonDatetime, IonFab, IonFabButton, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonModal, IonPage, IonSelect, IonSelectOption, IonSpinner, IonThumbnail, IonTitle, IonToolbar, alertController, modalController, onIonViewDidEnter, popoverController } from "@ionic/vue";
import { addCircleOutline, checkmarkCircle, checkmarkDoneOutline, downloadOutline, ellipsisVerticalOutline, informationCircleOutline, listOutline, sendOutline, storefrontOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, reactive, ref } from "vue";
import Actions from "@/authorization/actions";
import AddProductModal from "@/components/AddProductModal.vue";
import Image from "@/components/Image.vue";
import OrderItemActionsPopover from "@/components/OrderItemActionsPopover.vue";
import { useOrderProductSearch } from "@/composables/useOrderProductSearch";
import router from "@/router";
import { statusFlows, useOrderStore } from "@/store/order";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";
import { useUserStore as useAppUserStore } from "@/store/user";
import { useUtilStore } from "@/store/util";
import { selectFacilities } from "@/utils/selectFacilities";

const orderStore = useOrderStore();
const catalog = useProductCatalogStore();
const productStore = useProductStore();
const userStore = useAppUserStore();
const utilStore = useUtilStore();

const { keyword: queryString, products, total: productSearchCount, loading: isSearchingProduct } = useOrderProductSearch("", 1);
const searchedProduct = computed(() => products.value[0]);
const submitting = ref(false);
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
const selectedItems = computed(() => currentOrder.value.items.filter(item => item.isChecked));
const facilities = ref<any[]>([])
onIonViewDidEnter(async () => {
  emitter.emit("presentLoader")
  const currentProductStoreId = productStore.currentProductStore?.productStoreId || "";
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
  if(Object.keys(utilStore.shipmentMethodsByCarrier)?.length) {
    currentOrder.value.carrierPartyId = Object.keys(utilStore.shipmentMethodsByCarrier)[0]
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

function addProductToOrder(product: any) {
  if(!product?.productId || isProductAvailableInOrder(product.productId)) {return;}
  const item = reactive({ productId: product.productId, sku: product.sku, quantity: 0, isChecked: false });
  currentOrder.value.items.push(item);
  void refreshStock(item);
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

    if(Object.keys(utilStore.shipmentMethodsByCarrier)?.length) {
      currentOrder.value.carrierPartyId = Object.keys(utilStore.shipmentMethodsByCarrier)[0];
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
  return item.qoh != null && Number(item.qoh) >= Number(item.quantity)
}

function getCarrierShipmentMethods() {
  return currentOrder.value.carrierPartyId && utilStore.shipmentMethodsByCarrier[currentOrder.value.carrierPartyId]
}

function getFacilityName(facilityId: any) {
  return facilities.value?.find((facility: any) => facility.facilityId === facilityId)?.facilityName
}

async function updateQuantities(action: "bookQOH" | "bookATP" | "customQty", items = selectedItems.value) {
  if(!items.length) {
    commonUtil.showToast(translate("No order item is selected for bulk action."), { position: "top" });

    return;
  }
  if(action !== "customQty") {
    const field = action === "bookQOH" ? "qoh" : "atp";
    for(const item of items) {
      if(item[field] != null) {item.quantity = Math.max(0, Number(item[field]));}
    }

    return;
  }
  const alert = await alertController.create({
    header: translate("Custom Qty"),
    inputs: [{ name: "quantity", placeholder: translate("Order quantity"), min: 0, type: "number" }],
    buttons: [
      { text: translate("Cancel"), role: "cancel" },
      { text: translate("Save"), handler: ({ quantity }) => {
        const value = Number(quantity);
        if(quantity === "" || !Number.isFinite(value) || value < 0) {return false;}
        for(const item of items) {item.quantity = value;}
      } }
    ]
  });
  await alert.present();
}

async function createOrder() {
  if(submitting.value) {return;}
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


  const isItemQuantityInvalid = currentOrder.value.items.some((item: any) => !Number.isFinite(Number(item.quantity)) || Number(item.quantity) <= 0)
  if(isItemQuantityInvalid) {
    commonUtil.showToast(translate("Order items must have a valid ordered quantity."), { position: "top" })

    return;
  }

  if(!currentOrder.value.statusFlowId) {
    commonUtil.showToast(translate("Please select transfer order lifecycle."), { position: "top" });

    return;
  }

  submitting.value = true;
  emitter.emit("presentLoader", { message: translate("Creating transfer order..."), backdropDismiss: false });

  try {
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
        statusUserLogin: userStore.current.username,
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

    const resp = await orderStore.createOrder({ payload: order })
    if(!commonUtil.hasError(resp)) {
      router.replace(`/transfers/orders/${resp.data.orderId}`)
    } else {
      throw resp.data;
    }
  } catch (error: any) {
    const serverError = commonUtil.getErrorMessage(error);
    logger.error(error);
    commonUtil.showToast(`${translate("Failed to create order.")} ${serverError}`, { position: "top" });
  } finally {
    submitting.value = false;
    emitter.emit("dismissLoader");
  }
}

function toggleBulkSelection(isChecked: any) {
  currentOrder.value.items.forEach((item: any) => { item.isChecked = isChecked; })
}

async function openOrderItemActionsPopover(event: Event, selectedItem?: any) {
  const items = selectedItem ? [selectedItem] : selectedItems.value;
  const popover = await popoverController.create({
    component: OrderItemActionsPopover,
    componentProps: { item: selectedItem },
    event,
    showBackdrop: false,
  });
  await popover.present();
  const { data } = await popover.onDidDismiss();
  if(data?.action === "remove") {
    currentOrder.value.items = currentOrder.value.items.filter(item => !items.includes(item));
  } else if(data?.action === "bookQOH" || data?.action === "bookATP") {
    await updateQuantities(data.action, items);
  }
}

async function openSelectFacilityModal(facilityType: any) {
  const current = currentOrder.value[facilityType];
  const [id] = await selectFacilities({
    facilities: () => facilities.value,
    currentFacilityIds: current ? [current] : [],
    single: true,
  }) || [];
  if(!id || id === current) {return;}
  currentOrder.value[facilityType] = id;
  if(facilityType === "originFacilityId" && currentOrder.value.items.length) {
    await refetchAllItemsStock();
  }
}

async function refetchAllItemsStock() {
  emitter.emit("presentLoader", { message: translate("Fetching inventory for the selected origin facility..."), backdropDismiss: false });
  await Promise.all(currentOrder.value.items.map(refreshStock));
  emitter.emit("dismissLoader")
}

function isProductAvailableInOrder(productId: string) {
  return currentOrder.value.items.some((item: any) => item.productId === productId);
}

async function openAddProductModal() {
  const addProductModal = await modalController.create({
    component: AddProductModal,
    componentProps: {
      query: queryString.value,
      addProduct: addProductToOrder,
      isProductInOrder: isProductAvailableInOrder,
    }
  });

  await addProductModal.present();
}

async function refreshStock(item: any) {
  const facilityId = currentOrder.value.originFacilityId;
  delete item.qoh;
  delete item.atp;
  if(!facilityId) {return;}
  try {
    const response = await utilStore.getInventoryAvailableByFacility({ productId: item.productId, facilityId });
    if(commonUtil.hasError(response)) {throw response;}
    if(facilityId === currentOrder.value.originFacilityId) {
      item.qoh = response.data.qoh;
      item.atp = response.data.atp;
    }
  } catch (err) {
    logger.error(err);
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

.draft-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: var(--spacer-xs);
  padding: var(--spacer-sm);
}

.draft-actions ion-checkbox {
  margin-inline-start: auto;
}

.draft-line > * {
  display: block;
  min-width: 0;
}

@media (max-width: 699px) {
  .draft-line {
    grid-template-columns: minmax(0, 1fr) minmax(5rem, 1fr) auto;
    row-gap: var(--spacer-xs);
    padding: var(--spacer-sm);
  }

  .draft-line > :first-child {
    grid-column: span 2;
  }

  .draft-line > :last-child {
    grid-column: 3;
    grid-row: 1;
  }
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
