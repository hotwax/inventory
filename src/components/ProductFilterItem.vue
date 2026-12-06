<template>
  <div class="lookup-filter">
    <ion-button fill="outline" :data-testid="testId" @click="selectProduct">
      {{ label }}
    </ion-button>
    <ion-button v-if="productId" fill="clear" :aria-label="translate('Clear product filter')" @click="emit('update:productId', '')">
      <ion-icon slot="icon-only" :icon="closeOutline" />
    </ion-button>
  </div>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonButton, IonIcon, modalController } from "@ionic/vue";
import { closeOutline } from "ionicons/icons";
import { computed, ref } from "vue";
import ProductSearchModal from "@/components/ProductSearchModal.vue";
import type { ProductSummary } from "@/composables/useProductSearch";
import { useProductCatalogStore } from "@/store/productCatalog";

const props = defineProps<{ productId: string; testId: string }>();
const emit = defineEmits<{ "update:productId": [id: string] }>();
const catalog = useProductCatalogStore();
const selected = ref<ProductSummary>();
const label = computed(() => {
  if(!props.productId) {return translate("Search products");}
  const product = selected.value?.productId === props.productId ? selected.value : catalog.getProduct(props.productId);

  return [product.parentProductName || product.productName, product.sku || product.internalName || props.productId].filter(Boolean).join(" · ");
});

async function selectProduct() {
  const modal = await modalController.create({ component: ProductSearchModal, componentProps: { singleSelect: true } });
  await modal.present();
  const { data, role } = await modal.onWillDismiss();
  if(role === "confirm" && data?.product?.productId) {
    selected.value = data.product;
    emit("update:productId", data.product.productId);
  }
}
</script>

<style scoped>
.lookup-filter { display: flex; align-items: center; min-width: 0; }
ion-button { max-width: 100%; white-space: normal; }
</style>
