<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" @click="closeModal">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ selectedStyle ? translate("Select variants") : translate("Search products") }}</ion-title>
      <ion-buttons v-if="selectedStyle || !singleSelect" slot="end">
        <ion-button v-if="!singleSelect" fill="clear" @click="clearFilter">
          {{ translate("Clear filter") }}
        </ion-button>
        <ion-button v-if="selectedStyle" @click="backToStyles">
          {{ translate("Back") }}
        </ion-button>
      </ion-buttons>
    </ion-toolbar>
    <ion-toolbar v-if="!selectedStyle">
      <ion-searchbar
        :placeholder="singleSelect ? translate('Product name, SKU, or product ID') : translate('Search styles')"
        :value="keyword"
        :debounce="300"
        data-testid="style-search-bar"
        @ion-input="updateKeyword($event)"
      />
    </ion-toolbar>
  </ion-header>

  <ion-content ref="content">
    <!-- Catalog results -->
    <template v-if="!selectedStyle">
      <ion-list v-if="results.length" lines="full">
        <ion-radio-group v-if="singleSelect" v-model="selectedProduct" :aria-label="translate('Product')">
          <ion-item v-for="product in results" :key="product.productId">
            <ion-thumbnail slot="start">
              <DxpShopifyImg :src="product.mainImageUrl" />
            </ion-thumbnail>
            <ion-radio :value="product" label-placement="end" justify="start">
              <ion-label class="ion-text-wrap">
                {{ product.parentProductName || product.productName || product.productId }}<p v-if="product.sku || product.internalName">
                  {{ translate("SKU") }} {{ product.sku || product.internalName }}
                </p><p>{{ translate("Product ID") }} {{ product.productId }}</p>
              </ion-label>
            </ion-radio>
          </ion-item>
        </ion-radio-group>
        <template v-else>
          <ion-item v-for="product in results" :key="product.productId" button detail @click="openStyle(product)">
            <ion-thumbnail slot="start">
              <DxpShopifyImg :src="product.mainImageUrl" />
            </ion-thumbnail>
            <ion-label class="ion-text-wrap">
              {{ product.productName || product.productId }}<p>{{ product.sku || product.productId }}</p>
            </ion-label>
          </ion-item>
        </template>
      </ion-list>
      <div v-else-if="isLoading" class="modal-state">
        <ion-spinner name="crescent" />
      </div>
      <p v-else-if="!loadError" class="modal-state" data-testid="style-empty-state">
        {{ singleSelect ? translate("No products found") : keyword ? translate("No styles found") : translate("Search for a style to see its variants") }}
      </p>
      <ion-infinite-scroll v-if="hasMore && !loadError" threshold="100px" @ion-infinite="loadMore">
        <ion-infinite-scroll-content loading-spinner="crescent" :loading-text="translate('Loading')" />
      </ion-infinite-scroll>
    </template>

    <!-- Variant picker -->
    <template v-else>
      <ion-item lines="full">
        <ion-thumbnail slot="start">
          <DxpShopifyImg :src="selectedStyle.mainImageUrl" />
        </ion-thumbnail>
        <ion-label class="ion-text-wrap">
          {{ selectedStyle.productName || selectedStyle.productId }}
          <p>{{ translate("{count} variants", { count: variants.length }) }}</p>
        </ion-label>
        <ion-button slot="end" fill="clear" size="small" :disabled="isLoading || !!loadError || !variants.length" @click="toggleAllVariants">
          {{ allVariantsSelected ? translate("Clear all") : translate("Select all") }}
        </ion-button>
      </ion-item>
      <ion-list v-if="variants.length" lines="full">
        <ion-item
          v-for="variant in variants"
          :key="variant.productId"
          button
          :detail="false"
          @click="toggleVariant(variant.productId)"
        >
          <ion-checkbox
            slot="start"
            :checked="isVariantSelected(variant.productId)"
            :aria-label="variant.productName || variant.productId"
          />
          <ion-thumbnail slot="start">
            <DxpShopifyImg :src="variant.mainImageUrl" />
          </ion-thumbnail>
          <ion-label class="ion-text-wrap">
            {{ variant.productName || variant.productId }}
            <p>{{ variant.sku || variant.productId }}</p>
          </ion-label>
        </ion-item>
      </ion-list>
      <div v-else-if="isLoading" class="modal-state">
        <ion-spinner name="crescent" />
      </div>
      <p v-else-if="!loadError" class="modal-state">
        {{ translate("No variants found") }}
      </p>
    </template>
    <ion-item v-if="loadError" lines="none" role="alert">
      <ion-label class="ion-text-wrap">
        {{ translate(loadError) }}
      </ion-label>
      <ion-button slot="end" fill="clear" @click="selectedStyle ? openStyle(selectedStyle) : loadResults(!!results.length)">
        {{ translate("Retry") }}
      </ion-button>
    </ion-item>
    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button
        data-testid="apply-product-filter"
        :disabled="isLoading || !!loadError || (singleSelect ? !selectedProduct : !selectedProductIds.length)"
        :aria-label="singleSelect ? translate('Apply') : translate('Show {count} products', { count: selectedProductIds.length })"
        :title="singleSelect ? translate('Apply') : translate('Show {count} products', { count: selectedProductIds.length })"
        @click="applyFilter"
      >
        <ion-icon :icon="checkmarkOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { DxpShopifyImg, translate } from "@common";
import {
  IonButton, IonButtons, IonCheckbox, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInfiniteScroll, IonInfiniteScrollContent, IonItem, IonLabel,
  IonList, IonRadio, IonRadioGroup, IonSearchbar, IonSpinner, IonThumbnail, IonTitle, IonToolbar, modalController
} from "@ionic/vue";
import type { InfiniteScrollCustomEvent } from "@ionic/vue";
import { checkmarkOutline, closeOutline } from "ionicons/icons";
import { computed, onMounted, ref } from "vue";
import { type ProductSummary, useProductSearch } from "@/composables/useProductSearch";

const props = defineProps<{ selectedProductIds?: string[]; singleSelect?: boolean }>();

const { fetchVariants, searchStyles, searchStockProducts } = useProductSearch();

const keyword = ref("");
const results = ref<ProductSummary[]>([]);
const hasMore = ref(false);
let resultPageIndex = 0;
const variants = ref<ProductSummary[]>([]);
const selectedProduct = ref<ProductSummary>();
const selectedStyle = ref<ProductSummary | null>(null);
const selectedProductIds = ref<string[]>([...(props.selectedProductIds || [])]);
const isLoading = ref(false);
const loadError = ref("");
const content = ref();
// Guards against an earlier slow response overwriting a newer one, same pattern as the inventory list.
let requestId = 0;

onMounted(() => loadResults());

async function loadResults(append = false) {
  const currentRequest = ++requestId;
  isLoading.value = true;
  loadError.value = "";
  const pageIndex = append ? resultPageIndex + 1 : 0;
  if(!append) {
    results.value = [];
    hasMore.value = false;
    content.value?.$el?.scrollToTop?.();
  }
  try {
    const result = props.singleSelect
      ? await searchStockProducts(keyword.value, { pageIndex })
      : await searchStyles(keyword.value, { pageIndex });
    const products = "products" in result ? result.products : result.styles;
    if(currentRequest !== requestId) {return;}
    results.value = append ? [...results.value, ...products] : products;
    hasMore.value = products.length > 0 && results.value.length < result.total;
    resultPageIndex = pageIndex;
  } catch {
    if(currentRequest !== requestId) {return;}
    loadError.value = "Unable to load products. Please try again.";
  } finally {
    if(currentRequest === requestId) {isLoading.value = false;}
  }
}

async function loadMore(event: InfiniteScrollCustomEvent) {
  try {
    if(hasMore.value && !isLoading.value && !loadError.value) {await loadResults(true);}
  } finally {
    await event.target.complete();
  }
}

async function updateKeyword(event: CustomEvent<{ value?: string | null }>) {
  selectedProduct.value = undefined;
  keyword.value = event.detail.value || "";
  await loadResults();
}

async function openStyle(style: ProductSummary) {
  const currentRequest = ++requestId;
  selectedStyle.value = style;
  isLoading.value = true;
  variants.value = [];
  loadError.value = "";
  content.value?.$el?.scrollToTop?.();
  try {
    let result = await fetchVariants(style.productId);
    const loaded = [...result.variants];
    let pageIndex = 0;
    while(loaded.length < result.total) {
      if(currentRequest !== requestId) {return;}
      result = await fetchVariants(style.productId, { pageIndex: ++pageIndex });
      if(!result.variants.length) {throw new Error("Incomplete variant results");}
      loaded.push(...result.variants);
    }
    if(currentRequest !== requestId) {return;}
    variants.value = loaded;
  } catch {
    if(currentRequest !== requestId) {return;}
    loadError.value = "Unable to load products. Please try again.";
  } finally {
    if(currentRequest === requestId) {isLoading.value = false;}
  }
}

function backToStyles() {
  requestId += 1;
  selectedStyle.value = null;
  variants.value = [];
  isLoading.value = false;
  loadError.value = "";
  content.value?.$el?.scrollToTop?.();
}

function isVariantSelected(productId: string) {
  return selectedProductIds.value.includes(productId);
}

function toggleVariant(productId: string) {
  selectedProductIds.value = isVariantSelected(productId)
    ? selectedProductIds.value.filter((id: string) => id !== productId)
    : [...selectedProductIds.value, productId];
}

const allVariantsSelected = computed(() => variants.value.length > 0 &&
  variants.value.every((variant: ProductSummary) => isVariantSelected(variant.productId)));

function toggleAllVariants() {
  const variantIds = variants.value.map((variant: ProductSummary) => variant.productId);
  selectedProductIds.value = allVariantsSelected.value
    ? selectedProductIds.value.filter((id: string) => !variantIds.includes(id))
    : [...new Set([...selectedProductIds.value, ...variantIds])];
}

function applyFilter() {
  if(props.singleSelect) {return modalController.dismiss({ product: selectedProduct.value }, "confirm");}
  modalController.dismiss({ productIds: selectedProductIds.value });
}

function clearFilter() {
  modalController.dismiss({ productIds: [] });
}

function closeModal() {
  modalController.dismiss();
}
</script>

<style scoped>
.modal-state {
  display: flex;
  justify-content: center;
  padding: var(--spacer-lg);
}
</style>
