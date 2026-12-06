<template>
  <ion-row>
    <ion-col size="12" size-sm="6">
      <ion-input v-model="from" type="date" fill="outline" label-placement="stacked" :max="through" :label="translate('From date')" />
    </ion-col>
    <ion-col size="12" size-sm="6">
      <ion-input v-model="through" type="date" fill="outline" label-placement="stacked" :min="from" :label="translate('Through date')" />
    </ion-col>
  </ion-row>
</template>
<script setup lang="ts">
import { translate } from "@common";
import { IonCol, IonInput, IonRow } from "@ionic/vue";

const from = defineModel<string>("from", { required: true });
const through = defineModel<string>("through", { required: true });
</script>
