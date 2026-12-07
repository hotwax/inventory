<template>
  <ion-card-header>
    <ion-thumbnail>
      <DxpShopifyImg :key="photo" :src="photo" size="compact" alt="" />
    </ion-thumbnail>
    <div>
      <ion-card-title>{{ name }}</ion-card-title>
      <ion-card-subtitle>{{ facility }}</ion-card-subtitle>
    </div>
  </ion-card-header>
</template>
<script setup lang="ts">
import { DxpShopifyImg } from "@common";
import { IonCardHeader, IonCardSubtitle, IonCardTitle, IonThumbnail } from "@ionic/vue";

defineProps<{ name: string; facility: string; photo?: string }>();
</script>
<style scoped>
ion-card-header { flex-direction: row; align-items: center; gap: var(--spacer-base); }
ion-thumbnail { --size: 5rem; flex-shrink: 0; }
</style>
