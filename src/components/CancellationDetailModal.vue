<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button data-testid="cancellation-modal-close-btn" @click="closeModal">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate("Cancellation details") }}</ion-title>
    </ion-toolbar>
  </ion-header>
  <ion-content>
    <ion-list>
      <ion-item data-testid="cancellation-modal-date">
        <ion-label>
          <p>{{ translate("Date") }}</p>
          {{ formatDateTime(event.statusDatetime) }}
        </ion-label>
      </ion-item>
      <ion-list-header data-testid="cancellation-modal-items">
        {{ translate("Items") }}
      </ion-list-header>
      <ion-item v-for="(item, index) in event.items" :key="index" lines="none" :data-testid="`cancellation-item-${item.orderItemSeqId || index}`">
        <ion-thumbnail slot="start">
          <Image :src="getProduct(item.productId)?.mainImageUrl" />
        </ion-thumbnail>
        <ion-label class="ion-text-wrap">
          <p class="overline">
            {{ item.orderItemSeqId }}
          </p>
          {{ commonUtil.getProductIdentificationValue(useProductStore().getProductIdentificationPref.primaryId, getProduct(item.productId)) || getProduct(item.productId).productName }}
          <p>{{ commonUtil.getProductIdentificationValue(useProductStore().getProductIdentificationPref.secondaryId, getProduct(item.productId)) }}</p>
          <p v-if="item.statusUserLogin">
            {{ translate("Cancelled by") }}: {{ item.statusUserLogin }}
          </p>
        </ion-label>
      </ion-item>
    </ion-list>
  </ion-content>
</template>

<script setup lang="ts">
import { commonUtil, translate } from "@common"
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonThumbnail, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { closeOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed } from "vue";
import Image from "@/components/Image.vue";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";

defineProps<{ event: Record<string, any> }>();

const getProduct = computed(() => useProductCatalogStore().getProduct);

function closeModal() {
  modalController.dismiss();
}

function formatDateTime(date: any) {
  if(!date) {return "-";}

  return DateTime.fromMillis(date).toLocaleString({ hour: "numeric", minute: "2-digit", day: "numeric", month: "short", year: "numeric", hourCycle: "h12" })
}
</script>
