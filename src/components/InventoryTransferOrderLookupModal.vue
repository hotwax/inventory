<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" @click="modalController.dismiss()">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate('Select order') }}</ion-title>
    </ion-toolbar>
    <ion-toolbar>
      <ion-searchbar v-model="query" :placeholder="translate('Search sales orders')" @keyup.enter="searchOrders" />
    </ion-toolbar>
  </ion-header>
  <ion-content>
    <div v-if="isSearching" class="empty-state">
      <ion-spinner name="crescent" />
    </div>
    <div v-else-if="failed" class="empty-state">
      <p>{{ translate("Could not search orders.") }}</p>
      <ion-button fill="clear" @click="searchOrders">
        {{ translate("Retry") }}
      </ion-button>
    </div>
    <ion-list v-else-if="orders.length">
      <ion-radio-group v-model="selectedOrderId" :aria-label="translate('Sales order')">
        <ion-item v-for="order in orders" :key="order.orderId">
          <ion-radio :value="order.orderId" label-placement="end" justify="start">
            <ion-label>{{ order.orderName || order.orderId }}<p>{{ order.orderId }}</p></ion-label>
          </ion-radio>
        </ion-item>
      </ion-radio-group>
    </ion-list>
    <div v-else-if="searched" class="empty-state">
      <p>{{ translate('No orders found') }}</p>
    </div>
    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button :disabled="!selectedOrderId" :aria-label="translate('Apply')" @click="selectOrder">
        <ion-icon :icon="checkmarkOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { translate } from "@common";
import {
  IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonItem, IonLabel, IonList,
  IonRadio, IonRadioGroup, IonSearchbar, IonSpinner, IonTitle, IonToolbar, modalController,
} from "@ionic/vue";
import { checkmarkOutline, closeOutline } from "ionicons/icons";
import { ref, watch } from "vue";
import { useInventoryTransferStore } from "@/store/inventoryTransfer";

const transferStore = useInventoryTransferStore();
const query = ref("");
const selectedOrderId = ref("");
const orders = ref<any[]>([]);
const isSearching = ref(false);

const failed = ref(false);
const searched = ref(false);
let request = 0;

watch(query, () => {
  request++;
  orders.value = [];
  selectedOrderId.value = "";
  isSearching.value = false;
  failed.value = false;
  searched.value = false;
});

async function searchOrders() {
  const value = query.value.trim();
  if(!value) {return;}
  const active = ++request;
  isSearching.value = true;
  failed.value = false;
  try {
    const rows = await transferStore.searchSalesOrders(value);
    if(active === request) {orders.value = rows;}
  } catch {
    if(active === request) {failed.value = true;}
  } finally {
    if(active === request) {
      isSearching.value = false;
      searched.value = true;
    }
  }
}

function selectOrder() {
  modalController.dismiss({ orderId: selectedOrderId.value }, "confirm");
}
</script>

<style scoped>.empty-state { display: grid; min-height: 12rem; place-items: center; }</style>
