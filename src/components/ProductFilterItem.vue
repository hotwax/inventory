<template>
  <div class="lookup-filter">
    <ion-item lines="none" button detail :data-testid="testId" @click="selectProduct">
      <ion-label class="ion-text-wrap">
        {{ translate("Product") }}
        <p v-for="line in label" :key="line">
          {{ line }}
        </p>
      </ion-label>
    </ion-item>
    <ion-button v-if="productId" type="reset" fill="clear" :aria-label="translate('Clear product filter')" @click="emit('update:productId', '')">
      <ion-icon slot="icon-only" :icon="closeOutline" />
    </ion-button>
  </div>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonButton, IonIcon, IonItem, IonLabel, modalController } from "@ionic/vue";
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
  if(!props.productId) {return [translate("All products")];}
  const product = selected.value?.productId === props.productId ? selected.value : catalog.getProduct(props.productId);

  return [...new Set([product.parentProductName || product.productName, product.sku || product.internalName || props.productId].filter(Boolean))];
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
