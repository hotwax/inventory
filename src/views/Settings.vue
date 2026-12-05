<template>
  <ion-page>
    <ion-header :translucent="true">
      <ion-toolbar>
        <ion-menu-button slot="start" />
        <ion-title>{{ translate("Settings") }}</ion-title>
        <ion-buttons slot="end">
          <ion-button fill="clear" @click="openLogs()">
            <ion-icon slot="start" :icon="documentTextOutline" />
            {{ translate("View logs") }}
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="user-profile">
        <ion-card>
          <ion-item lines="full">
            <ion-avatar v-if="userProfile?.partyImageUrl" slot="start">
              <Image :src="userProfile.partyImageUrl" />
            </ion-avatar>
            <ion-card-header class="ion-no-padding ion-padding-vertical">
              <ion-card-subtitle>{{ userProfile?.userId }}</ion-card-subtitle>
              <ion-card-title>{{ userProfile?.userFullName || userProfile?.userLoginId }}</ion-card-title>
            </ion-card-header>
          </ion-item>
          <ion-button color="danger" @click="logout()">
            {{ translate("Logout") }}
          </ion-button>
          <ion-button :standalone-hidden="!userStore.hasPermission(Actions.APP_PWA_STANDALONE_ACCESS)" fill="outline" @click="goToLaunchpad()">
            {{ translate("Go to Launchpad") }}
            <ion-icon slot="end" :icon="openOutline" />
          </ion-button>
        </ion-card>
      </div>

      <div class="section-header">
        <h1>{{ translate("OMS") }}</h1>
      </div>
      <section>
        <ion-card>
          <ion-card-header>
            <ion-card-subtitle>{{ translate("OMS instance") }}</ion-card-subtitle>
            <ion-card-title>{{ oms }}</ion-card-title>
            <ion-card-subtitle>{{ omsVersionLabel }}</ion-card-subtitle>
          </ion-card-header>
          <ion-card-content>
            {{ translate("This is the name of the OMS you are connected to right now. Make sure that you are connected to the right instance before proceeding.") }}
          </ion-card-content>
          <ion-button v-if="!isMoquiOmsRef" :disabled="!userStore.hasPermission(Actions.APP_COMMERCE_VIEW)" fill="clear" @click="commonUtil.goToOms()">
            {{ translate("Go to OMS") }}
            <ion-icon slot="end" :icon="openOutline" />
          </ion-button>
        </ion-card>

        <ion-card>
          <ion-card-header>
            <ion-card-subtitle>{{ translate("Product Store") }}</ion-card-subtitle>
            <ion-card-title>{{ translate("Store") }}</ion-card-title>
          </ion-card-header>
          <ion-card-content>
            {{ translate("A store represents a company or a unique catalog of products. If your OMS is connected to multiple eCommerce stores selling different collections of products, you may have multiple Product Stores set up in HotWax Commerce.") }}
          </ion-card-content>
          <ion-item lines="none">
            <ion-select
              :label="translate('Select store')"
              interface="popover"
              :value="currentStoreId"
              @ion-change="updateProductStore($event.detail.value)"
            >
              <ion-select-option v-for="store in productStores" :key="store.productStoreId" :value="store.productStoreId">
                {{ store.storeName || store.productStoreId }}
              </ion-select-option>
            </ion-select>
          </ion-item>
        </ion-card>
      </section>

      <hr>
      <DxpAppVersionInfo />

      <section>
        <DxpProductIdentifier />

        <ion-card>
          <ion-card-header>
            <ion-card-title>{{ translate("Timezone") }}</ion-card-title>
          </ion-card-header>
          <ion-card-content>
            {{ translate("The timezone you select is used to ensure automations you schedule are always accurate to the time you select.") }}
          </ion-card-content>
          <ion-item v-if="showBrowserTimeZone">
            <ion-label>
              <p class="overline">
                {{ translate("Browser TimeZone") }}
              </p>
              {{ browserTimeZone.id }}
              <p v-if="showDateTime">
                {{ getCurrentTime(browserTimeZone.id, dateTimeFormat) }}
              </p>
            </ion-label>
          </ion-item>
          <ion-item lines="none">
            <ion-label>
              <p class="overline">
                {{ translate("Selected TimeZone") }}
              </p>
              {{ currentTimeZoneId }}
              <p v-if="showDateTime">
                {{ getCurrentTime(currentTimeZoneId, dateTimeFormat) }}
              </p>
            </ion-label>
            <ion-button slot="end" fill="outline" color="dark" @click="changeTimeZone()">
              {{ translate("Change") }}
            </ion-button>
          </ion-item>
        </ion-card>

        <ion-card data-testid="db-status-card">
          <ion-card-header>
            <div class="card-header">
              <div>
                <ion-card-title>{{ translate("Data Fetch Status") }}</ion-card-title>
                <ion-card-subtitle v-if="cacheSubtitle">
                  {{ cacheSubtitle }}
                </ion-card-subtitle>
              </div>
              <ion-button fill="clear" size="small" :disabled="!!refreshing" @click="refreshAll()">
                <ion-spinner v-if="refreshing === '*'" name="dots" />
                <ion-icon v-else slot="icon-only" :icon="syncOutline" />
              </ion-button>
            </div>
          </ion-card-header>
          <ion-list lines="none">
            <ion-item v-for="item in sessionFetchStatus" :key="item.label">
              <ion-icon slot="start" :icon="getStatusIcon(item.status)" :color="getStatusColor(item.status)" />
              <ion-label>
                {{ item.label }}
                <p v-if="item.status === 'success' && item.count !== undefined">
                  {{ translate("Fetched") }} {{ item.count }} {{ translate("records") }}
                </p>
                <p v-else>
                  {{ translate(getStatusLabel(item.status)) }}
                </p>
              </ion-label>
              <ion-button slot="end" fill="clear" @click="item.refresh()">
                <ion-icon slot="icon-only" :icon="syncOutline" />
              </ion-button>
            </ion-item>

            <ion-item-divider>
              <ion-label>{{ translate("Local cache") }}: {{ totalRows }} {{ translate("records") }}</ion-label>
            </ion-item-divider>
            <ion-item v-for="domain in domains" :key="domain.name">
              <ion-icon slot="start" :icon="getStatusIcon(domain.status)" :color="getStatusColor(domain.status)" />
              <ion-label>
                {{ translate(domain.label) }}
                <p>
                  {{ domain.count }} {{ translate("records") }}
                  <template v-if="domain.syncedAt">
                    , {{ translate("synced") }} {{ formatSyncTime(domain.syncedAt) }}
                  </template>
                  <template v-else-if="domain.syncClass === 'A'">
                    , {{ translate("live while in use") }}
                  </template>
                  <template v-else-if="domain.syncClass === 'C'">
                    , {{ translate("fetched when opened") }}
                  </template>
                  <template v-else>
                    , {{ translate("not synced yet") }}
                  </template>
                </p>
              </ion-label>
              <ion-button v-if="domain.syncClass !== 'C'" slot="end" fill="clear" :disabled="!!refreshing" @click="refreshDomain(domain.name)">
                <ion-spinner v-if="refreshing === domain.name" name="dots" />
                <ion-icon v-else slot="icon-only" :icon="syncOutline" />
              </ion-button>
            </ion-item>
          </ion-list>
        </ion-card>
      </section>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { DxpLogsModal, commonUtil, cookieHelper, isMoquiOmsRef, translate, useAuth, useDbStatus, useLiveEntity } from "@common";
import {
  IonAvatar,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonItemDivider,
  IonLabel,
  IonList,
  IonMenuButton,
  IonPage,
  IonSelect,
  IonSelectOption,
  IonSpinner,
  IonTitle,
  IonToolbar,
  modalController,
} from "@ionic/vue";
import { checkmarkCircle, closeCircle, documentTextOutline, openOutline, syncOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, onMounted, ref } from "vue";
import Actions from "@/authorization/actions";
import DxpAppVersionInfo from "@/components/common/DxpAppVersionInfo.vue";
import TimeZoneModal from "@/components/common/TimezoneModal.vue";
import DxpProductIdentifier from "@/components/DxpProductIdentifier.vue";
import Image from "@/components/Image.vue";
import { useTimeZones } from "@/composables/useTimeZones";
import { resyncDomain, resyncReferenceData, syncService } from "@/db/appDbSync";
import { inventoryDb } from "@/db/inventoryDb";
import { useMaargStore } from "@/store/maarg";
import { useProductStore } from "@/store/productStore";
import { useUserStore } from "@/store/user";
import { getCurrentTime } from "@/utils/dateTime";

const userStore = useUserStore();
const productStore = useProductStore();
const maarg = useMaargStore();
const { loadTimeZones } = useTimeZones();

const { records: productStores } = useLiveEntity(inventoryDb.tables.productStores, { limit: 100 });

const userProfile = computed(() => userStore.getUserProfile || {});
const oms = computed(() => cookieHelper().get("oms") || userStore.oms || commonUtil.getOMSInstanceName() || translate("Not set"));
const omsVersion = computed(() => String(maarg.config?.instanceInfo.componentRelease || "").trim());
const omsVersionLabel = computed(() => omsVersion.value || translate("Not available"));
const currentTimeZoneId = computed(() => userProfile.value.timeZone);
const userFetchStatus = computed(() => userStore.fetchStatus);
const currentStoreId = computed(() => productStore.currentProductStore?.productStoreId || productStores.value[0]?.productStoreId || "",);

const {
  domains,
  refreshing,
  totalRows,
  oldestSyncedAt,
  lastSyncedAt,
  refreshDomain,
  refreshAll,
} = useDbStatus(
  inventoryDb.client(),
  () => syncService()?.catalog() ?? Promise.resolve([]),
  {
    resyncDomain,
    resyncAll: resyncReferenceData,
  },
);

const formatSyncTime = (millis: number) => DateTime.fromMillis(millis).toLocaleString(DateTime.DATETIME_MED);

const cacheSubtitle = computed(() => {
  if(!lastSyncedAt.value) {return translate("Cache not synced yet");}
  const parts = [`${translate("Last sync:")} ${formatSyncTime(lastSyncedAt.value)}`];
  if(oldestSyncedAt.value && oldestSyncedAt.value !== lastSyncedAt.value) {
    parts.push(`${translate("oldest:")} ${formatSyncTime(oldestSyncedAt.value)}`);
  }

  return parts.join(", ");
});

const sessionFetchStatus = computed(() => [
  {
    label: translate("User Profile"),
    status: userFetchStatus.value.profile,
    count: userProfile.value?.userId ? 1 : 0,
    refresh: () => userStore.fetchUserProfile(),
  },
  {
    label: translate("Permissions"),
    status: userFetchStatus.value.permissions,
    count: userStore.permissions?.length || 0,
    refresh: () => userStore.fetchPermissions(),
  },
]);

const getStatusIcon = (status: string) => {
  switch (status) {
    case "success": return checkmarkCircle;
    case "error": return closeCircle;
    default: return syncOutline;
  }
};

const getStatusColor = (status: string) => {
  switch (status) {
    case "success": return "success";
    case "error": return "danger";
    case "pending": return "warning";
    default: return "medium";
  }
};

const getStatusLabel = (status: string) => {
  switch (status) {
    case "success": return "Fetched";
    case "error": return "Failed";
    case "pending": return "Fetching";
    default: return "Not Fetched";
  }
};

const browserTimeZone = ref({
  label: "",
  id: Intl.DateTimeFormat().resolvedOptions().timeZone,
});

defineProps({
  showBrowserTimeZone: { type: Boolean, default: true },
  showDateTime: { type: Boolean, default: true },
  dateTimeFormat: { type: String, default: "t ZZZZ" },
});

onMounted(async () => {
  void maarg.load();

  try {
    const zones = await loadTimeZones();
    const match = zones.find((tz: any) => tz.id?.toLowerCase() === browserTimeZone.value.id.toLowerCase());
    if(match?.label) {browserTimeZone.value.label = match.label;}
  } catch {
    /* optional timezone label lookup */
  }
});

async function updateProductStore(storeId: string) {
  const match = productStores.value.find((s: any) => s.productStoreId === storeId);
  if(match) {
    await productStore.setProductStorePreference(match, userStore.current.userId);
  }
}

async function changeTimeZone() {
  const timeZoneModal = await modalController.create({
    component: TimeZoneModal,
  });
  await timeZoneModal.present();

  const { data } = await timeZoneModal.onDidDismiss();
  if(data && data.timeZoneId) {
    await userStore.setUserTimeZone(data.timeZoneId);
  }
}

async function logout() {
  await useAuth().logout();
}

function goToLaunchpad() {
  window.location.href = import.meta.env.VITE_LOGIN_URL || "/";
}

async function openLogs() {
  const logsModal = await modalController.create({
    component: DxpLogsModal,
  });

  return logsModal.present();
}
</script>

<style scoped>
ion-card > ion-button {
  margin: var(--spacer-xs);
}
section {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  align-items: start;
}
.user-profile {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(400px, 1fr));
}
hr {
  border-top: 1px solid var(--border-medium);
}
.section-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: var(--spacer-xs) 10px 0px;
}
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
}
</style>
