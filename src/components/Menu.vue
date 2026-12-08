<template>
  <ion-menu content-id="main-content" type="overlay" side="start" :disabled="!isAuthenticated">
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ translate("Inventory") }}</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list id="inventory-list">
        <template v-for="section in visibleSections" :key="section.title">
          <ion-item-divider v-if="section.title" color="light">
            <ion-label>{{ translate(section.title) }}</ion-label>
          </ion-item-divider>
          <ion-menu-toggle v-for="page in section.pages" :key="page.url" :auto-hide="false">
            <RouterLink v-slot="{ isExactActive }" :to="page.url" custom>
              <ion-item
                button
                router-direction="root"
                :router-link="isExactActive ? undefined : page.url"
                :aria-current="isExactActive ? 'page' : undefined"
                :class="{ selected: isSelected(page) }"
              >
                <ion-icon slot="start" :icon="page.icon" :color="isSelected(page) ? 'secondary' : undefined" />
                <ion-label :color="isSelected(page) ? 'secondary' : undefined">
                  {{ translate(page.title) }}
                </ion-label>
              </ion-item>
            </RouterLink>
          </ion-menu-toggle>
        </template>
      </ion-list>
    </ion-content>

    <DxpOmsInstanceFooter
      v-if="isAuthenticated"
      :instance-label="omsInstanceLabel()"
    />
  </ion-menu>
</template>

<script setup lang="ts">
import { DxpOmsInstanceFooter, commonUtil, translate, useAuth } from "@common";
import {
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemDivider,
  IonLabel,
  IonList,
  IonMenu,
  IonMenuToggle,
  IonTitle,
  IonToolbar,
} from "@ionic/vue";
import {
  barChartOutline,
  checkmarkDoneOutline,
  clipboardOutline,
  cloudUploadOutline,
  cubeOutline,
  downloadOutline,
  fileTrayFullOutline,
  listOutline,
  lockClosedOutline,
  mapOutline,
  sendOutline,
  settingsOutline,
  speedometerOutline,
  swapVerticalOutline,
  warningOutline,
} from "ionicons/icons";
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { Actions } from "@/authorization/actions";
import router from "@/router";
import { useUserStore } from "@/store/user";

interface MenuPage {
  title: string;
  url: string;
  relatedPath?: string;
  permission?: string;
  icon: string;
}

const HOTWAX_HOST_SUFFIX = ".hotwax.io";
const { isAuthenticated } = useAuth();
const userStore = useUserStore();

function omsInstanceLabel() {
  const url = commonUtil.getMaargURL();
  let host = "";
  if(url) {
    try {
      const connection = new URL(url);
      host = connection.host;
      if(
        connection.hostname === "localhost" ||
        connection.hostname.endsWith(".localhost") ||
        /^127\.\d+\.\d+\.\d+$/.test(connection.hostname) ||
        connection.hostname === "[::1]"
      ) {
        return host;
      }
    } catch {
      // Preserve fallback label when connection URL cannot be parsed.
    }
  }
  const oms = String(userStore.oms || commonUtil.getOMSInstanceName() || "").trim();
  if(oms) {return oms;}

  return host.endsWith(HOTWAX_HOST_SUFFIX) ? host.slice(0, -HOTWAX_HOST_SUFFIX.length) : host;
}

const sections: { title: string; pages: MenuPage[] }[] = [
  { title: "", pages: [
    { title: "Inventory Reports", url: "/reports", permission: Actions.APP_REPORTS_VIEW, icon: barChartOutline },
    { title: "Inventory Lookup", url: "/inventory", permission: Actions.APP_INVENTORY_VIEW, icon: cubeOutline },
  ] },
  { title: "Cycle Count Admin", pages: [
    { title: "Assigned Counts", url: "/assigned", permission: Actions.APP_COUNT_ASSIGNED_VIEW, relatedPath: "/create-cycle-count", icon: clipboardOutline },
    { title: "Pending Review", url: "/pending-review", permission: Actions.APP_COUNT_PENDING_REVIEW_VIEW, icon: warningOutline },
    { title: "Closed Counts", url: "/closed", permission: Actions.APP_COUNT_CLOSED_VIEW, icon: checkmarkDoneOutline },
    { title: "Variances", url: "/variances", permission: Actions.APP_VARIANCE_VIEW, icon: listOutline },
    { title: "Export History", url: "/export-history", permission: Actions.APP_COUNT_EXPORT_HISTORY, icon: downloadOutline },
    { title: "Store Permissions", url: "/store-permissions", permission: Actions.APP_COUNT_STORE_PERMISSIONS, icon: lockClosedOutline },
    { title: "Bulk Upload Counts", url: "/cycle-count-bulk-upload", permission: Actions.APP_COUNT_BULK_UPLOAD, icon: cloudUploadOutline },
  ] },
  { title: "Purchasing", pages: [
    { title: "Purchase Orders", url: "/purchase-orders", permission: Actions.APP_PURCHASE_ORDER_VIEW, icon: fileTrayFullOutline },
  ] },
  { title: "Transfers", pages: [
    { title: "Transfer Dashboard", url: "/transfers/dashboard", permission: Actions.APP_TRANSFERS_VIEW, icon: speedometerOutline },
    { title: "Plan transfers", url: "/transfers/plan", permission: Actions.APP_TRANSFERS_VIEW, icon: mapOutline },
    { title: "Transfer Orders", url: "/transfers/orders", permission: Actions.APP_TRANSFERS_VIEW, relatedPath: "/transfers/create-order", icon: sendOutline },
    { title: "Inventory Transfers", url: "/transfers/inventory", permission: Actions.APP_TRANSFERS_VIEW, icon: swapVerticalOutline },
    { title: "Bulk Upload Orders", url: "/transfers/bulk-upload", permission: Actions.APP_TRANSFER_ORDER_CREATE, icon: cloudUploadOutline },
  ] },
  { title: "Configuration", pages: [
    { title: "Settings", url: "/settings", icon: settingsOutline },
  ] },
];
const visibleSections = computed(() => sections.map(section => ({
  title: section.title,
  pages: section.pages.filter(page => !page.permission || userStore.hasPermission(page.permission)),
})).filter(section => section.pages.length));

function isSelected(page: MenuPage) {
  const path = router.currentRoute.value.path;

  return path === page.url || path.startsWith(`${page.url}/`) || path === page.relatedPath;
}
</script>
