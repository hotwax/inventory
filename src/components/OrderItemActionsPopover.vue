<template>
  <ion-content>
    <ion-list>
      <ion-list-header v-if="item?.productId" data-testid="order-item-actions-popover-header">
        {{ commonUtil.getProductIdentificationValue(useProductStore().getProductIdentificationPref.primaryId, getProduct(item.productId)) || getProduct(item.productId).productName }}
      </ion-list-header>
      <ion-item button data-testid="order-item-action-book-qoh" @click="handleItemAction('bookQOH')">
        {{ translate("Book QoH") }}
      </ion-item>
      <ion-item button data-testid="order-item-action-book-atp" @click="handleItemAction('bookATP')">
        {{ translate("Book ATP") }}
      </ion-item>
      <ion-item button lines="none" data-testid="order-item-action-remove" @click="handleItemAction('remove')">
        {{ translate("Remove from order") }}
      </ion-item>
    </ion-list>
  </ion-content>
</template>

<script setup lang="ts">
import { commonUtil, translate } from "@common"
import { IonContent, IonItem, IonList, IonListHeader, popoverController } from "@ionic/vue"
import { computed , defineProps } from "vue";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";

defineProps<{ item: Record<string, any> }>();
const getProduct = computed(() => useProductCatalogStore().getProduct)

function handleItemAction(action: string) {
  popoverController.dismiss({ action })
}
</script>
