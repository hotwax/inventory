<template>
  <ion-select data-testid="transfer-filter-store-select" :label="translate('Product Store')" label-placement="stacked" fill="outline" interface="popover" :value="orderStore.filters.productStoreId" @ion-change="orderStore.setFilter('productStoreId', $event.detail.value)">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="store in productStore.productStores" :key="store.productStoreId" :value="store.productStoreId">
      {{ store.storeName || store.productStoreId }}
    </ion-select-option>
  </ion-select>
  <FacilityFilterItem
    data-testid="transfer-filter-origin-select"
    :label="translate('Origin')"
    :facilities="productStore.facilities"
    :facility-id="orderStore.filters.originFacilityId"
    @update:facility-id="orderStore.setFilter('originFacilityId', $event)"
  />
  <FacilityFilterItem
    data-testid="transfer-filter-destination-select"
    :label="translate('Destination')"
    :facilities="productStore.facilities"
    :facility-id="orderStore.filters.destinationFacilityId"
    @update:facility-id="orderStore.setFilter('destinationFacilityId', $event)"
  />
  <ion-select data-testid="transfer-filter-method-select" :label="translate('Method')" label-placement="stacked" fill="outline" interface="popover" :value="orderStore.filters.shipmentMethodTypeId" @ion-change="orderStore.setFilter('shipmentMethodTypeId', $event.detail.value)">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="(shipmentMethodTypeDesc, shipmentMethodTypeId) in utilStore.shipmentMethodTypeDesc" :key="shipmentMethodTypeId" :value="shipmentMethodTypeId">
      {{ shipmentMethodTypeDesc || shipmentMethodTypeId }}
    </ion-select-option>
  </ion-select>
  <ion-select data-testid="transfer-filter-carrier-select" :label="translate('Carrier')" label-placement="stacked" fill="outline" interface="popover" :value="orderStore.filters.carrierPartyId" @ion-change="orderStore.setFilter('carrierPartyId', $event.detail.value)">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="(carrierDesc, carrierPartyId) in utilStore.carrierDesc" :key="carrierPartyId" :value="carrierPartyId">
      {{ carrierDesc || carrierPartyId }}
    </ion-select-option>
  </ion-select>
  <ion-select data-testid="transfer-filter-type-select" :label="translate('Type')" label-placement="stacked" fill="outline" interface="popover" :value="orderStore.filters.statusFlowId" @ion-change="orderStore.setFilter('statusFlowId', $event.detail.value)">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="flow in statusFlows" :key="flow.statusFlowId" :value="flow.statusFlowId">
      {{ translate(flow.description) }}
    </ion-select-option>
  </ion-select>
  <ion-select data-testid="transfer-filter-status-select" :label="translate('Status')" label-placement="stacked" fill="outline" interface="popover" :value="orderStore.filters.orderStatusId" @ion-change="orderStore.setFilter('orderStatusId', $event.detail.value)">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="statusId in orderStatusIds" :key="statusId" :value="statusId">
      {{ utilStore.getStatusDesc(statusId) }}
    </ion-select-option>
  </ion-select>
  <ion-select data-testid="transfer-filter-stage-select" :label="translate('Stage')" label-placement="stacked" fill="outline" interface="popover" :value="orderStore.filters.itemStatusId" @ion-change="orderStore.setFilter('itemStatusId', $event.detail.value)">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="stage in itemStages" :key="stage.itemStatusId" :value="stage.itemStatusId">
      {{ translate(stage.description) }}
    </ion-select-option>
  </ion-select>
</template>

<script setup lang="ts">
import { translate } from "@common"
import { IonSelect, IonSelectOption } from "@ionic/vue";
import { onMounted } from "vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import { statusFlows, useOrderStore } from "@/store/order";
import { useProductStore } from "@/store/productStore";
import { useUtilStore } from "@/store/util";

const orderStore = useOrderStore();
const utilStore = useUtilStore();
const productStore = useProductStore();

const orderStatusIds = ["ORDER_APPROVED", "ORDER_CANCELLED", "ORDER_COMPLETED", "ORDER_CREATED"];
// Item status filters: an order matches when any of its items is in the stage.
const itemStages = [
  {
    itemStatusId: "ITEM_PENDING_FULFILL",
    description: "Awaiting fulfillment"
  },
  {
    itemStatusId: "ITEM_PENDING_RECEIPT",
    description: "Awaiting receipt"
  }
]

onMounted(() => Promise.allSettled([
  productStore.fetchAllFacilities(),
  productStore.fetchAllProductStores(),
]));
</script>
