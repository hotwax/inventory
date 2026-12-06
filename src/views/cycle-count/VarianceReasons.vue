<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-back-button default-href="/variances" />
        </ion-buttons>
        <ion-title>{{ translate("Manage variance reasons") }}</ion-title>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-progress-bar v-if="!ready && !loadError" type="indeterminate" />
      <p v-if="loadError" class="ion-padding-horizontal" role="alert">
        {{ translate("Could not load inventory variance reasons.") }}
      </p>
      <p v-else-if="ready && !installed" class="ion-padding-horizontal" role="status">
        {{ translate("This OMS needs the variance reason upgrade before you can manage reasons. Legacy inventory reasons remain available.") }}
      </p>
      <p v-else-if="ready && !reasons.length" class="ion-padding-horizontal">
        {{ translate("Add your first variance reason to replace the legacy inventory reasons in the picker.") }}
      </p>
      <ion-list v-if="reasons.length" :aria-label="translate('Variance reasons')">
        <ion-item v-for="reason in reasons" :key="reason.value">
          <ion-label class="ion-text-wrap">
            {{ reason.label }}<p>{{ reason.value }}</p>
          </ion-label>
          <ion-button slot="end" fill="clear" :aria-label="translate('Edit') + ' ' + reason.label" @click="edit(reason)">
            <ion-icon slot="icon-only" :icon="pencilOutline" />
          </ion-button>
          <ion-button slot="end" fill="clear" :disabled="deleting" :aria-label="translate('Delete') + ' ' + reason.label" @click="remove(reason)">
            <ion-icon slot="icon-only" :icon="trashOutline" />
          </ion-button>
        </ion-item>
      </ion-list>
      <ion-fab v-if="ready && installed" slot="fixed" vertical="bottom" horizontal="end">
        <ion-fab-button :aria-label="translate('New variance reason')" @click="edit()">
          <ion-icon :icon="addOutline" />
        </ion-fab-button>
      </ion-fab>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, translate } from "@common";
import { IonBackButton, IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonPage, IonProgressBar, IonTitle, IonToolbar, alertController, modalController } from "@ionic/vue";
import { addOutline, pencilOutline, trashOutline } from "ionicons/icons";
import { ref } from "vue";
import VarianceReasonModal from "@/components/VarianceReasonModal.vue";
import { type VarianceReason, useVarianceReasons } from "@/composables/useVarianceReasons";

const { configuredReasons: reasons, installed, ready, loadError, saveReason, deleteReason } = useVarianceReasons();
const deleting = ref(false);

async function edit(reason?: VarianceReason) {
  const modal = await modalController.create({ component: VarianceReasonModal, componentProps: {
    reason, onSaveReason: (label: string) => saveReason(label, reason?.value),
  } });
  await modal.present();
}

async function remove(reason: VarianceReason) {
  const message = reasons.value.length === 1
    ? translate("Past variances will show the reason ID in place of its label. Removing the last reason brings back the legacy inventory reasons in the picker.")
    : translate("Past variances will show the reason ID in place of its label.");
  const alert = await alertController.create({
    header: translate("Delete variance reason?"), subHeader: reason.label, message,
    buttons: [{ text: translate("Cancel"), role: "cancel" }, { text: translate("Delete"), role: "destructive" }],
  });
  await alert.present();
  if((await alert.onDidDismiss()).role !== "destructive") {return;}
  deleting.value = true;
  try {
    await deleteReason(reason.value);
  } catch (e) {
    await commonUtil.showToast(commonUtil.getErrorMessage(e) || translate("Could not delete variance reason."));
  } finally {
    deleting.value = false;
  }
}
</script>
