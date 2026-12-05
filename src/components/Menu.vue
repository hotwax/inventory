<template>
  <ion-menu content-id="main-content" type="overlay" side="start" :disabled="!isAuthenticated">
    <ion-header>
      <ion-toolbar>
        <ion-title>{{ translate("Inventory") }}</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-list id="inventory-list">
        <ion-menu-toggle v-for="(p, i) in visiblePrimaryPages" :key="`primary-${i}`" :auto-hide="false">
          <ion-item button router-direction="root" :router-link="p.url" class="hydrated" :class="{ selected: isSelected(p) }">
            <ion-icon slot="start" :ios="p.iosIcon" :md="p.mdIcon" />
            <ion-label>{{ translate(p.title) }}</ion-label>
          </ion-item>
        </ion-menu-toggle>

        <ion-item-divider color="light">
          <ion-label>{{ translate("Cycle Count Admin") }}</ion-label>
        </ion-item-divider>

        <ion-menu-toggle v-for="(p, i) in visibleCycleCountPages" :key="`cycle-count-${i}`" :auto-hide="false">
          <ion-item button router-direction="root" :router-link="p.url" class="hydrated" :class="{ selected: isSelected(p) }">
            <ion-icon slot="start" :ios="p.iosIcon" :md="p.mdIcon" />
            <ion-label>{{ translate(p.title) }}</ion-label>
          </ion-item>
        </ion-menu-toggle>

        <ion-item-divider color="light">
          <ion-label>{{ translate("Transfers") }}</ion-label>
        </ion-item-divider>

        <ion-menu-toggle v-for="(p, i) in visibleTransferPages" :key="`transfers-${i}`" :auto-hide="false">
          <ion-item button router-direction="root" :router-link="p.url" class="hydrated" :class="{ selected: isSelected(p) }">
            <ion-icon slot="start" :ios="p.iosIcon" :md="p.mdIcon" />
            <ion-label>{{ translate(p.title) }}</ion-label>
          </ion-item>
        </ion-menu-toggle>

        <ion-item-divider color="light">
          <ion-label>{{ translate("Configuration") }}</ion-label>
        </ion-item-divider>

        <ion-menu-toggle v-for="(p, i) in settingsPages" :key="`settings-${i}`" :auto-hide="false">
          <ion-item button router-direction="root" :router-link="p.url" class="hydrated" :class="{ selected: isSelected(p) }">
            <ion-icon slot="start" :ios="p.iosIcon" :md="p.mdIcon" />
            <ion-label>{{ translate(p.title) }}</ion-label>
          </ion-item>
        </ion-menu-toggle>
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
  lockClosedOutline,
  settingsOutline,
  speedometerOutline,
  swapHorizontalOutline,
  swapVerticalOutline,
  warningOutline,
} from "ionicons/icons";
import { computed } from "vue";
import { Actions } from "@/authorization/actions";
import router from "@/router";
import { useUserStore } from "@/store/user";

interface MenuPage {
  title: string;
  url: string;
  childRoutes?: string[];
  permission?: string;
  iosIcon: string;
  mdIcon: string;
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

const primaryPages: MenuPage[] = [
  {
    title: "Inventory Reports",
    url: "/reports",
    permission: Actions.APP_REPORTS_VIEW,
    iosIcon: barChartOutline,
    mdIcon: barChartOutline,
  },
  {
    title: "Inventory Lookup",
    url: "/inventory",
    childRoutes: ["/inventory/"],
    permission: Actions.APP_INVENTORY_VIEW,
    iosIcon: cubeOutline,
    mdIcon: cubeOutline,
  },
];

const cycleCountPages: MenuPage[] = [
  {
    title: "Assigned Counts",
    url: "/assigned",
    childRoutes: ["/assigned/", "/create-cycle-count"],
    permission: Actions.APP_COUNT_ASSIGNED_VIEW,
    iosIcon: clipboardOutline,
    mdIcon: clipboardOutline,
  },
  {
    title: "Pending Review",
    url: "/pending-review",
    childRoutes: ["/pending-review/"],
    permission: Actions.APP_COUNT_PENDING_REVIEW_VIEW,
    iosIcon: warningOutline,
    mdIcon: warningOutline,
  },
  {
    title: "Closed Counts",
    url: "/closed",
    childRoutes: ["/closed/"],
    permission: Actions.APP_COUNT_CLOSED_VIEW,
    iosIcon: checkmarkDoneOutline,
    mdIcon: checkmarkDoneOutline,
  },
  {
    title: "Export History",
    url: "/export-history",
    permission: Actions.APP_COUNT_EXPORT_HISTORY,
    iosIcon: downloadOutline,
    mdIcon: downloadOutline,
  },
  {
    title: "Store Permissions",
    url: "/store-permissions",
    permission: Actions.APP_COUNT_STORE_PERMISSIONS,
    iosIcon: lockClosedOutline,
    mdIcon: lockClosedOutline,
  },
  {
    title: "Bulk Upload Counts",
    url: "/cycle-count-bulk-upload",
    permission: Actions.APP_COUNT_BULK_UPLOAD,
    iosIcon: cloudUploadOutline,
    mdIcon: cloudUploadOutline,
  },
];

const transferPages: MenuPage[] = [
  {
    title: "Transfer Dashboard",
    url: "/transfers/dashboard",
    permission: Actions.APP_TRANSFERS_VIEW,
    iosIcon: speedometerOutline,
    mdIcon: speedometerOutline,
  },
  {
    title: "Transfer Orders",
    url: "/transfers/orders",
    childRoutes: ["/transfers/orders/", "/transfers/create-order"],
    permission: Actions.APP_TRANSFERS_VIEW,
    iosIcon: swapHorizontalOutline,
    mdIcon: swapHorizontalOutline,
  },
  {
    title: "Inventory Transfers",
    url: "/transfers/inventory",
    permission: Actions.APP_TRANSFERS_VIEW,
    iosIcon: swapVerticalOutline,
    mdIcon: swapVerticalOutline,
  },
  {
    title: "Receiving Discrepancies",
    url: "/transfers/discrepancies",
    permission: Actions.APP_TRANSFERS_VIEW,
    iosIcon: warningOutline,
    mdIcon: warningOutline,
  },
  {
    title: "Bulk Upload Orders",
    url: "/transfers/bulk-upload",
    permission: Actions.APP_TRANSFER_ORDER_CREATE,
    iosIcon: cloudUploadOutline,
    mdIcon: cloudUploadOutline,
  },
];

const settingsPages: MenuPage[] = [
  {
    title: "Settings",
    url: "/settings",
    iosIcon: settingsOutline,
    mdIcon: settingsOutline,
  },
];

const visiblePrimaryPages = computed(() =>
  primaryPages.filter((p) => !p.permission || userStore.hasPermission(p.permission)),);
const visibleCycleCountPages = computed(() =>
  cycleCountPages.filter((p) => !p.permission || userStore.hasPermission(p.permission)),);
const visibleTransferPages = computed(() =>
  transferPages.filter((p) => !p.permission || userStore.hasPermission(p.permission)),);

function isSelected(page: MenuPage) {
  const path = router.currentRoute.value.path;

  return (
    path === page.url ||
    Boolean(page.childRoutes?.some((child) => path === child || path.startsWith(child)))
  );
}
</script>

<style scoped>
ion-item.selected ion-icon {
  color: var(--ion-color-secondary);
}
ion-item.selected {
  --color: var(--ion-color-secondary);
}
</style>
