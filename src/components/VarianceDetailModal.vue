<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" data-testid="variance-detail-close" @click="modalController.dismiss()">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate("Variance details") }}</ion-title>
    </ion-toolbar>
  </ion-header>
  <ion-content>
    <ion-list data-testid="variance-details">
      <ion-item>
        <ion-label class="ion-text-wrap">
          <p>{{ translate("Comments") }}</p>
          <span class="comments" data-testid="variance-comments">{{ comments?.trim() ? comments : translate("No comments recorded") }}</span>
        </ion-label>
      </ion-item>
      <ion-item v-for="field in fields()" :key="field.label">
        <ion-label class="ion-text-wrap">
          <p>{{ field.label }}</p>{{ field.value }}
        </ion-label>
      </ion-item>
    </ion-list>
  </ion-content>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { closeOutline } from "ionicons/icons";

defineProps<{ fields: () => { label: string; value: string }[]; comments?: string }>();
</script>

<style scoped>
.comments { white-space: pre-wrap; overflow-wrap: anywhere; }
</style>
