<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" data-testid="cancellation-modal-close-btn" @click="closeModal">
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
          <Image :src="catalog.getProduct(item.productId)?.mainImageUrl" />
        </ion-thumbnail>
        <ion-label class="ion-text-wrap">
          <p class="overline">
            {{ item.orderItemSeqId }}
          </p>
          {{ catalog.primaryIdentifier(item.productId) }}
          <p>{{ catalog.secondaryIdentifier(item.productId) }}</p>
          <p v-if="item.statusUserLogin">
            {{ translate("Cancelled by") }}: {{ item.statusUserLogin }}
          </p>
        </ion-label>
      </ion-item>
    </ion-list>
  </ion-content>
</template>

<script setup lang="ts">
import { translate } from "@common"
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonThumbnail, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { closeOutline } from "ionicons/icons";
import Image from "@/components/Image.vue";
import { useProductCatalogStore } from "@/store/productCatalog";
import { formatTransferDateTime as formatDateTime } from "@/utils/dateTime";

defineProps<{ event: Record<string, any> }>();

const catalog = useProductCatalogStore();

function closeModal() {
  modalController.dismiss();
}

</script>
