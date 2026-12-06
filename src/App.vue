<template>
  <ion-app>
    <ion-split-pane content-id="main-content" when="lg">
      <Menu v-if="router.currentRoute.value.name !== 'Login'" />
      <ion-router-outlet id="main-content" />
    </ion-split-pane>
    <FastTravel current-app="inventory" />
  </ion-app>
</template>

<script setup lang="ts">
import { FastTravel, emitter, translate, useAuth } from "@common";
import { IonApp, IonRouterOutlet, IonSplitPane, loadingController } from "@ionic/vue";
import { Settings } from "luxon";
import { computed, onMounted, onUnmounted, watch } from "vue";
import Menu from "@/components/Menu.vue";
import { startAppDbSync } from "@/db/appDbSync";
import router from "@/router";
import { useUserStore } from "@/store/user";

const userStore = useUserStore();

let loader: ReturnType<typeof loadingController.create> | null = null;
let dismissCount = 0;

function createLoader(options: any = { message: "", backdropDismiss: false }) {
  return loadingController.create({
    message: options.message ? translate(options.message) : (options.backdropDismiss ? translate("Click the backdrop to dismiss.") : translate("Loading...")),
    translucent: true,
    backdropDismiss: options.backdropDismiss || false,
  });
}

async function presentLoader(options: any = { message: "", backdropDismiss: false }) {
  if(options.message && loader) {dismissLoader();}
  const dismissesBefore = dismissCount;
  loader ??= createLoader(options);
  const overlay = await loader;
  if(dismissCount === dismissesBefore) {overlay.present();}
}

function dismissLoader() {
  if(!loader) {return;}
  const pending = loader;
  loader = null;
  dismissCount++;
  void pending.then(async (overlay) => {
    if(!(await overlay.dismiss())) {overlay.remove();}
  });
}

onMounted(() => {
  loader = createLoader();
  emitter.on("presentLoader", presentLoader);
  emitter.on("dismissLoader", dismissLoader);
  if(userStore.current?.timeZone) {
    Settings.defaultZone = userStore.current.timeZone;
  }
});

const canSync = computed(() => useAuth().isAuthenticated.value && userStore.fetchStatus.permissions === "success");
watch(
  canSync,
  (ready) => {
    if(ready) {void startAppDbSync();}
  },
  { immediate: true },
);

onUnmounted(() => {
  emitter.off("presentLoader", presentLoader);
  emitter.off("dismissLoader", dismissLoader);
});
</script>
