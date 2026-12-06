<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" data-testid="add-product-close-btn" @click="modalController.dismiss()">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate("Add product") }}</ion-title>
    </ion-toolbar>
  </ion-header>
  <ion-content>
    <ion-searchbar v-model="keyword" data-testid="add-product-searchbar" :placeholder="translate('Search by product name, SKU, UPC or parent product name')" />

    <template v-if="products.length">
      <ion-list>
        <ion-item v-for="product in products" :key="product.productId" :data-testid="`add-product-row-${product.productId}`" lines="none">
          <ion-thumbnail slot="start">
            <Image :src="product.mainImageUrl" />
          </ion-thumbnail>
          <ion-label>
            <h2>{{ catalog.primaryIdentifier(product) }}</h2>
            <p>{{ catalog.secondaryIdentifier(product) }}</p>
          </ion-label>
          <ion-icon v-if="isProductInOrder(product.productId)" color="success" :icon="checkmarkCircle" :data-testid="`add-product-in-order-${product.productId}`" />
          <ion-button v-else :data-testid="`add-product-btn-${product.productId}`" fill="outline" :disabled="pendingProductIds?.has(product.productId)" @click="addProduct(product)">
            {{ pendingProductIds?.has(product.productId) ? translate("Adding...") : translate("Add to order") }}
          </ion-button>
        </ion-item>
      </ion-list>

      <ion-infinite-scroll data-testid="add-product-infinite-scroll" threshold="100px" :disabled="products.length >= total" @ion-infinite="loadMoreProducts">
        <ion-infinite-scroll-content loading-spinner="crescent" :loading-text="translate('Loading')" />
      </ion-infinite-scroll>
    </template>

    <div v-else-if="loading" class="empty-state">
      <ion-spinner name="crescent" />
    </div>
    <div v-else-if="keyword.trim()" class="empty-state" data-testid="add-product-no-results">
      <p>{{ translate("No product found") }}</p>
    </div>
    <div v-else class="empty-state" data-testid="add-product-empty">
      <img src="../assets/images/empty-state-add-product-modal.png" alt="empty-state">
      <p>{{ translate("Enter a SKU, or product name to search a product") }}</p>
    </div>
  </ion-content>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonItem, IonLabel, IonList, IonSearchbar, IonSpinner, IonThumbnail, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import type { InfiniteScrollCustomEvent } from "@ionic/vue";
import { checkmarkCircle, closeOutline } from "ionicons/icons";
import Image from "@/components/Image.vue";
import { useOrderProductSearch } from "@/composables/useOrderProductSearch";
import { useProductCatalogStore } from "@/store/productCatalog";

const props = defineProps<{
  query?: string;
  addProduct: (product: any) => void;
  pendingProductIds?: Set<string>;
  isProductInOrder: (productId: string) => boolean;
}>();
const catalog = useProductCatalogStore();
const { keyword, products, total, loading, loadMore } = useOrderProductSearch(props.query);

async function loadMoreProducts(event: InfiniteScrollCustomEvent) {
  await loadMore();
  await event.target.complete();
}
</script>
