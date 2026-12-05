<template>
  <ion-card>
    <ion-card-header>
      <ion-card-title>
        {{ translate("Product Identifier") }}
      </ion-card-title>
    </ion-card-header>

    <ion-card-content>
      {{ translate("Choosing a product identifier allows you to view products with your preferred identifiers.") }}
    </ion-card-content>

    <ion-item v-for="field in fields" :key="field.id" :lines="field.id === 'secondaryId' ? 'none' : undefined" :disabled="!userStore.hasPermission(Actions.APP_PRODUCT_IDENTIFIER_UPDATE)">
      <ion-select
        :label="translate(field.label)"
        interface="popover"
        :placeholder="translate(field.placeholder)"
        :value="identifierSettings.productIdentificationPref[field.id]"
        @ion-change="productStore.setProductIdentifier(field.id, $event.detail.value)"
      >
        <ion-select-option v-for="option in identifierSettings.productIdentificationOptions" :key="option.goodIdentificationTypeId" :value="option.goodIdentificationTypeId">
          {{ option.description || option.goodIdentificationTypeId }}
        </ion-select-option>
        <ion-select-option v-if="field.id === 'secondaryId'" value="">
          {{ translate("None") }}
        </ion-select-option>
      </ion-select>
    </ion-item>
    <template v-if="identifierSettings.currentSampleProduct">
      <ion-item lines="full" color="light">
        <ion-label color="medium">
          {{ translate("Preview Product Identifier") }}
        </ion-label>
      </ion-item>
      <ion-item lines="none">
        <ion-thumbnail slot="start">
          <DxpShopifyImg size="small" :src="identifierSettings.currentSampleProduct.mainImageUrl" />
        </ion-thumbnail>
        <ion-label>
          {{ catalog.primaryIdentifier(identifierSettings.currentSampleProduct) }}
          <p>{{ catalog.secondaryIdentifier(identifierSettings.currentSampleProduct) }}</p>
        </ion-label>
        <ion-button size="default" fill="clear" @click="productStore.shuffleProduct()">
          <ion-icon slot="icon-only" :icon="shuffleOutline" />
        </ion-button>
      </ion-item>
    </template>
  </ion-card>
</template>

<script setup lang="ts">
import { DxpShopifyImg, translate } from "@common";
import { IonButton, IonCard, IonCardContent, IonCardHeader, IonCardTitle, IonIcon, IonItem, IonLabel, IonSelect, IonSelectOption, IonThumbnail } from "@ionic/vue";
import { shuffleOutline } from "ionicons/icons";
import { storeToRefs } from "pinia";
import { onMounted } from "vue";
import Actions from "@/authorization/actions";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";
import { useUserStore } from "@/store/user";

const productStore = useProductStore();
const userStore = useUserStore();

const catalog = useProductCatalogStore();
const { identifierSettings } = storeToRefs(productStore);
const fields = [
  { id: "primaryId", label: "Primary", placeholder: "primary identifier" },
  { id: "secondaryId", label: "Secondary", placeholder: "secondary identifier" },
] as const;

onMounted(() => {
  const storeId = productStore.currentProductStore.productStoreId;
  if(storeId) {productStore.fetchIdentifierPreference(storeId);}
  productStore.prepareProductIdentifierOptions();
  productStore.fetchIdentifierSamples();
});
</script>
