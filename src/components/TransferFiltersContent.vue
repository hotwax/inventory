<template>
  <ion-select data-testid="transfer-filter-store-select" :label="translate('Product Store')" label-placement="stacked" fill="outline" interface="popover" :value="query.productStoreId" @ion-change="updateAppliedFilters($event['detail'].value, 'productStoreId')">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="store in productStores" :key="store.productStoreId" :value="store.productStoreId">
      {{ store.storeName ? store.storeName : store.productStoreId }}
    </ion-select-option>
  </ion-select>
  <FacilityFilterItem
    data-testid="transfer-filter-origin-select"
    :label="translate('Origin')"
    :facilities="facilities"
    :facility-id="query.originFacilityId"
    @update:facility-id="updateAppliedFilters($event, 'originFacilityId')"
  />
  <FacilityFilterItem
    data-testid="transfer-filter-destination-select"
    :label="translate('Destination')"
    :facilities="facilities"
    :facility-id="query.destinationFacilityId"
    @update:facility-id="updateAppliedFilters($event, 'destinationFacilityId')"
  />
  <ion-select data-testid="transfer-filter-method-select" :label="translate('Method')" label-placement="stacked" fill="outline" interface="popover" :value="query.shipmentMethodTypeId" @ion-change="updateAppliedFilters($event['detail'].value, 'shipmentMethodTypeId')">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="(shipmentMethodTypeDesc, shipmentMethodTypeId) in shipmentMethods" :key="shipmentMethodTypeId" :value="shipmentMethodTypeId">
      {{ shipmentMethodTypeDesc ? shipmentMethodTypeDesc : shipmentMethodTypeId }}
    </ion-select-option>
  </ion-select>
  <ion-select data-testid="transfer-filter-carrier-select" :label="translate('Carrier')" label-placement="stacked" fill="outline" interface="popover" :value="query.carrierPartyId" @ion-change="updateAppliedFilters($event['detail'].value, 'carrierPartyId')">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="(carrierDesc, carrierPartyId) in carriersList" :key="carrierPartyId" :value="carrierPartyId">
      {{ carrierDesc ? carrierDesc : carrierPartyId }}
    </ion-select-option>
  </ion-select>
  <ion-select data-testid="transfer-filter-type-select" :label="translate('Type')" label-placement="stacked" fill="outline" interface="popover" :value="query.statusFlowId" @ion-change="updateAppliedFilters($event['detail'].value, 'statusFlowId')">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="flow in statusFlows" :key="flow.statusFlowId" :value="flow.statusFlowId">
      {{ translate(flow.description) }}
    </ion-select-option>
  </ion-select>
  <ion-select data-testid="transfer-filter-status-select" :label="translate('Status')" label-placement="stacked" fill="outline" interface="popover" :value="query.orderStatusId" @ion-change="updateAppliedFilters($event['detail'].value, 'orderStatusId')">
    <ion-select-option value="">
      {{ translate("All") }}
    </ion-select-option>
    <ion-select-option v-for="statusId in orderStatusIds" :key="statusId" :value="statusId">
      {{ getStatusDesc(statusId) }}
    </ion-select-option>
  </ion-select>
  <ion-select data-testid="transfer-filter-stage-select" :label="translate('Stage')" label-placement="stacked" fill="outline" interface="popover" :value="query.itemStatusId" @ion-change="updateAppliedFilters($event['detail'].value, 'itemStatusId')">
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
import { computed, onMounted, } from "vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import { useOrderStore } from "@/store/order";
import { useProductStore } from "@/store/productStore";
import { useUtilStore } from "@/store/util";

const orderStore = useOrderStore();
const utilStore = useUtilStore();
const productStore = useProductStore();

const orderStatusIds = ["ORDER_APPROVED", "ORDER_CANCELLED", "ORDER_COMPLETED", "ORDER_CREATED"];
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

const query = computed(() => orderStore.getQuery)
const getStatusDesc = computed(() => utilStore.getStatusDesc)
const shipmentMethods = computed(() => utilStore.getShipmentMethods)
const carriersList = computed(() => utilStore.getCarriers)
const facilities = computed(() => productStore.facilities)
const productStores = computed(() => productStore.productStores)

onMounted(async () => {
  await productStore.fetchAllFacilities();
  await useProductStore().fetchAllProductStores();
})

async function updateAppliedFilters(value: string | boolean, filterName: string) {
  await orderStore.updateAppliedFilters({ value, filterName })
}
</script>
