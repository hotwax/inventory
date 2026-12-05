<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-menu-button slot="start" />
        <ion-title>{{ translate('Inventory transfers') }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <FindFilterCard
        :model-value="filters.inventoryTransferId"
        :placeholder="translate('Search by transfer ID')"
        search-test-id="inventory-transfers-search-input"
        @search="applyFilter('inventoryTransferId', $event)"
        @clear="resetFilters"
      >
        <div class="lookup-filter">
          <ion-button fill="outline" @click="selectOrder">
            {{ translate('Order ID') }} · {{ filters.orderId || translate('Select order') }}
          </ion-button>
          <ion-button v-if="filters.orderId" fill="clear" @click="applyFilter('orderId', '')">
            {{ translate('Clear') }}
          </ion-button>
        </div>
        <ion-input
          :value="filters.orderItemSeqId"
          :label="translate('Order item sequence ID')"
          fill="outline"
          label-placement="stacked"
          @ion-change="applyFilter('orderItemSeqId', $event.detail.value || '')"
        />
        <div class="lookup-filter">
          <ion-button fill="outline" data-testid="inventory-transfers-product-search-btn" @click="selectProduct">
            {{ productFilterLabel }}
          </ion-button>
          <ion-button v-if="filters.productId" fill="clear" :aria-label="translate('Clear product filter')" @click="applyFilter('productId', '')">
            <ion-icon slot="icon-only" :icon="closeOutline" />
          </ion-button>
        </div>
        <FacilityFilterItem
          data-testid="inventory-transfers-source-facility"
          :label="translate('Source facility')"
          :facilities="facilities"
          :facility-id="filters.facilityId"
          @update:facility-id="applyFilter('facilityId', $event)"
        />
        <FacilityFilterItem
          data-testid="inventory-transfers-destination-facility"
          :label="translate('Destination facility')"
          :facilities="facilities"
          :facility-id="filters.facilityIdTo"
          @update:facility-id="applyFilter('facilityIdTo', $event)"
        />
        <ion-select :value="filters.statusId" fill="outline" :label="translate('Status')" label-placement="stacked" interface="popover" @ion-change="applyFilter('statusId', $event.detail.value)">
          <ion-select-option value="">
            {{ translate('All') }}
          </ion-select-option>
          <ion-select-option v-for="status in statuses" :key="status.id" :value="status.id">
            {{ translate(status.label) }}
          </ion-select-option>
        </ion-select>
      </FindFilterCard>

      <ion-progress-bar v-if="transferStore.isFetching" type="indeterminate" />
      <ion-list class="find-results transfer-results">
        <ion-list-header v-if="transfers.length">
          <ion-label>{{ translate('Inventory transfers') }} · {{ transfers.length }}</ion-label>
        </ion-list-header>
        <div v-if="!transferStore.isFetching && !transfers.length" class="empty-state">
          <ion-icon :icon="swapHorizontalOutline" color="medium" /><h1>{{ translate('No inventory transfers found') }}</h1>
        </div>
        <template v-else>
          <div v-for="transfer in transfers" :key="transfer.inventoryTransferId" class="list-item inventory-transfer">
            <ion-item lines="none">
              <ion-label>{{ productName(transfer.productId) }}<p>{{ transfer.productId }} · {{ transfer.inventoryTransferId }}</p></ion-label>
            </ion-item>
            <ion-label class="quantity">
              {{ transfer.quantity }}<p>{{ translate('Quantity') }}</p>
            </ion-label>
            <ion-label class="source">
              {{ facilityName(transfer.facilityId) || '—' }}<p>{{ translate('Source') }}</p>
            </ion-label>
            <ion-label class="destination">
              {{ facilityName(transfer.facilityIdTo) || '—' }}<p>{{ translate('Destination') }}</p>
            </ion-label>
            <ion-label class="transfer-order">
              <template v-if="transfer.orderId">
                {{ transfer.orderId }}<p>{{ transfer.orderItemSeqId || translate('Order') }}</p>
              </template>
              <template v-else>
                —<p>{{ translate('Order') }}</p>
              </template>
            </ion-label>
            <div class="metadata">
              <ion-note>{{ createdTime(transfer.createdStamp) }}</ion-note>
              <ion-badge :color="statusColor(transfer.statusId)">
                {{ statusLabel(transfer.statusId) }}
              </ion-badge>
            </div>
            <ion-buttons v-if="canManage && transfer.statusId === 'IXF_REQUESTED'">
              <ion-button fill="clear" @click.stop="executeInventoryTransfer(transfer.inventoryTransferId)">
                {{ translate('Execute') }}
              </ion-button>
              <ion-button fill="clear" color="danger" @click.stop="cancelInventoryTransfer(transfer.inventoryTransferId)">
                {{ translate('Cancel') }}
              </ion-button>
            </ion-buttons>
          </div>
        </template>
      </ion-list>
      <ion-infinite-scroll :disabled="!transferStore.hasMore" threshold="100px" @ion-infinite="loadMore($event)">
        <ion-infinite-scroll-content loading-spinner="crescent" :loading-text="translate('Loading')" />
      </ion-infinite-scroll>
      <ion-fab v-if="canManage" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button :aria-label="translate('Create inventory transfer')" @click="createInventoryTransfer">
          <ion-icon :icon="addOutline" />
        </ion-fab-button>
      </ion-fab>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common";
import {
  IonBadge, IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon,
  IonInfiniteScroll, IonInfiniteScrollContent, IonInput, IonItem, IonLabel, IonList,
  IonListHeader, IonMenuButton, IonNote, IonPage, IonProgressBar, IonSelect, IonSelectOption, IonTitle, IonToolbar,
  alertController, modalController, onIonViewWillEnter,
} from "@ionic/vue";
import { addOutline, closeOutline, swapHorizontalOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, ref } from "vue";
import Actions from "@/authorization/actions";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import FindFilterCard from "@/components/FindFilterCard.vue";
import InventoryTransferModal from "@/components/InventoryTransferModal.vue";
import InventoryTransferOrderLookupModal from "@/components/InventoryTransferOrderLookupModal.vue";
import ProductSearchModal from "@/components/ProductSearchModal.vue";
import type { ProductSummary } from "@/composables/useProductSearch";
import { type InventoryTransferFilters, useInventoryTransferStore } from "@/store/inventoryTransfer";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";
import { useUserStore } from "@/store/user";

const transferStore = useInventoryTransferStore();
const productStore = useProductStore();
const productCache = useProductCatalogStore();
const userStore = useUserStore();
const transfers = computed(() => transferStore.transfers);
const filters = computed(() => transferStore.filters);
const pickedProduct = ref<ProductSummary>();
const productFilterLabel = computed(() => {
  const id = filters.value.productId;
  if(!id) {return translate("Search products");}
  const product = pickedProduct.value?.productId === id ? pickedProduct.value : productCache.getProduct(id);
  const name = product.parentProductName || product.productName;

  return [name, product.sku || product.internalName || id].filter(Boolean).join(" · ");
});
const facilities = computed(() => productStore.facilities);
const canManage = computed(() => userStore.hasPermission(Actions.APP_INVENTORY_TRANSFER_MANAGE));
const statuses = [
  { id: "IXF_REQUESTED", label: "Requested" },
  { id: "IXF_COMPLETE", label: "Complete" },
  { id: "IXF_CANCELLED", label: "Cancelled" },
];

onIonViewWillEnter(async () => {
  await Promise.all([productStore.fetchAllFacilities(), loadTransfers()]);
});

async function applyFilter(field: keyof InventoryTransferFilters, value: string) {
  transferStore.setFilter(field, value);
  await loadTransfers();
}

async function cacheProducts() {
  const productIds = [...new Set(transfers.value.map((transfer) => transfer.productId).filter(Boolean))] as string[];
  if(productIds.length) {await productCache.fetchProducts(productIds);}
}

async function loadTransfers() {
  await transferStore.fetchInventoryTransfers();
  await cacheProducts();
}

async function loadMore(event: any) {
  await transferStore.fetchInventoryTransfers({
    pageIndex: Math.ceil(transfers.value.length / 20), pageSize: 20, append: true,
  });
  await cacheProducts();
  await event.target.complete();
}

async function resetFilters() {
  transferStore.resetFilters();
  await loadTransfers();
}

async function selectProduct() {
  const modal = await modalController.create({
    component: ProductSearchModal,
    componentProps: { singleSelect: true },
  });
  await modal.present();
  const { data, role } = await modal.onWillDismiss();
  if(role === "confirm" && data?.product?.productId) {
    pickedProduct.value = data.product;
    await applyFilter("productId", data.product.productId);
  }
}

async function selectOrder() {
  const modal = await modalController.create({ component: InventoryTransferOrderLookupModal });
  await modal.present();
  const { data, role } = await modal.onWillDismiss();
  if(role === "confirm" && data?.orderId) {
    await applyFilter("orderId", data.orderId);
  }
}

async function createInventoryTransfer() {
  const modal = await modalController.create({ component: InventoryTransferModal });
  await modal.present();
  const { role } = await modal.onWillDismiss();
  if(role === "confirm") {
    commonUtil.showToast(translate("Inventory transfer created."), { position: "top" });
    await loadTransfers();
  }
}

async function confirmAction(header: string, message: string) {
  const alert = await alertController.create({
    header: translate(header), message: translate(message),
    buttons: [{ text: translate("Cancel"), role: "cancel" }, { text: translate("Confirm"), role: "confirm" }],
  });
  await alert.present();
  const result = await alert.onWillDismiss();

  return result.role === "confirm";
}

async function executeInventoryTransfer(inventoryTransferId: string) {
  if(!await confirmAction("Execute inventory transfer", "This will adjust inventory at both facilities. Continue?")) {return;}
  let isExecuted = false;
  try {
    const resp: any = await transferStore.executeInventoryTransfer(inventoryTransferId);
    if(!commonUtil.hasError(resp)) {
      commonUtil.showToast(translate("Inventory transfer executed."), { position: "top" });
      isExecuted = true;
    } else {
      throw resp.data;
    }
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    commonUtil.showToast(`${translate("Failed to execute inventory transfer")}. ${serverError}`, { position: "top" });
  }
  if(isExecuted) {
    await loadTransfers();
  }
}

async function cancelInventoryTransfer(inventoryTransferId: string) {
  if(!await confirmAction("Cancel inventory transfer", "This requested transfer will be cancelled. Continue?")) {return;}
  let isCancelled = false;
  try {
    const resp: any = await transferStore.cancelInventoryTransfer(inventoryTransferId);
    if(!commonUtil.hasError(resp)) {
      commonUtil.showToast(translate("Inventory transfer cancelled."), { position: "top" });
      isCancelled = true;
    } else {
      throw resp.data;
    }
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    commonUtil.showToast(`${translate("Failed to cancel inventory transfer")}. ${serverError}`, { position: "top" });
  }
  if(isCancelled) {
    await loadTransfers();
  }
}

function facilityName(facilityId: string) {
  return facilities.value.find((facility: any) => facility.facilityId === facilityId)?.facilityName || facilityId;
}

function productName(productId: string) {
  const product = productCache.getProduct(productId);

  return product?.parentProductName || product?.productName || product?.internalName || productId;
}

function createdTime(value: any) {
  if(!value) {return "";}
  const date = typeof value === "number" ? DateTime.fromMillis(value) : DateTime.fromISO(String(value));

  return date.isValid ? date.toFormat("dd LLL yyyy t") : String(value);
}

function statusLabel(statusId: string) {
  return translate(statuses.find((status) => status.id === statusId)?.label || statusId);
}

function statusColor(statusId: string) {
  if(statusId === "IXF_COMPLETE") {return "success";}
  if(statusId === "IXF_CANCELLED") {return "medium";}

  return "warning";
}
</script>

<style scoped>
.lookup-filter { display: flex; align-items: center; }
.empty-state { display: flex; min-height: 16rem; flex-direction: column; align-items: center; justify-content: center; text-align: center; }
.empty-state ion-icon { font-size: 72px; }

.inventory-transfer {
  grid-template-columns: repeat(4, minmax(0, 1fr));
  grid-template-areas:
    "product product status status"
    "quantity source destination order";
}

.inventory-transfer > ion-item { grid-area: product; }
.inventory-transfer > .metadata { display: block; grid-area: status; }
.inventory-transfer > .quantity { grid-area: quantity; }
.inventory-transfer > .source { grid-area: source; }
.inventory-transfer > .destination { grid-area: destination; }
.inventory-transfer > .transfer-order { grid-area: order; }

.inventory-transfer > ion-label {
  display: block;
  overflow-wrap: anywhere;
}

.inventory-transfer > ion-buttons {
  display: flex;
  justify-self: end;
  grid-column: 1 / -1;
}

@container (min-width: 53rem) {
  .inventory-transfer {
    grid-template-columns: minmax(0, 1.8fr) minmax(0, .6fr) repeat(3, minmax(0, 1fr)) minmax(9rem, 1fr);
    grid-template-areas: "product quantity source destination order status";
  }

  .transfer-results:has(.inventory-transfer > ion-buttons) .inventory-transfer {
    grid-template-columns: minmax(0, 1.8fr) minmax(0, .6fr) repeat(3, minmax(0, 1fr)) 5.5rem minmax(9rem, 1fr);
    grid-template-areas: "product quantity source destination order actions status";
  }

  .inventory-transfer > ion-buttons {
    grid-area: actions;
    flex-direction: column;
  }
}
</style>
