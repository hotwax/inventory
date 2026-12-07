<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :disabled="saving" :aria-label="translate('Close')" @click="modalController.dismiss()">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ reason ? translate("Edit variance reason") : translate("New variance reason") }}</ion-title>
    </ion-toolbar>
  </ion-header>
  <ion-content>
    <ion-list v-if="reason">
      <ion-item>
        <ion-label>{{ translate("ID") }}<p>{{ reason.value }}</p></ion-label>
      </ion-item>
    </ion-list>
    <div class="ion-padding">
      <ion-input v-model="label" fill="outline" :label="translate('Reason')" label-placement="floating" :maxlength="255" :disabled="saving" @keyup.enter="save" />
    </div>
    <p v-if="error" class="ion-padding-horizontal" role="alert">
      {{ error }}
    </p>
    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button :disabled="!label.trim() || saving || label.trim() === reason?.label" :aria-label="translate('Save')" @click="save">
        <ion-icon :icon="saveOutline" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { commonUtil, translate } from "@common";
import { IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonInput, IonItem, IonLabel, IonList, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { closeOutline, saveOutline } from "ionicons/icons";
import { ref } from "vue";

import type { VarianceReason } from "@/composables/useVarianceReasons";

const props = defineProps<{ reason?: VarianceReason; onSaveReason: (label: string) => Promise<void> }>();
const label = ref(props.reason?.label || "");
const saving = ref(false);
const error = ref("");
async function save() {
  const value = label.value.trim();
  if(!value || saving.value || value === props.reason?.label) {return;}
  saving.value = true;
  try {
    await props.onSaveReason(value);
    await modalController.dismiss(undefined, "confirm");
  } catch (e) {
    error.value = commonUtil.getErrorMessage(e) || translate("Could not save variance reason.");
  } finally {
    saving.value = false;
  }
}
</script>
