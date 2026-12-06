<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button :aria-label="translate('Close')" @click="closeModal">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate("Select time zone") }}</ion-title>
    </ion-toolbar>
    <ion-toolbar>
      <ion-searchbar v-model="queryString" :placeholder="translate('Search time zones')" @ion-focus="selectSearchBarText($event)" @keyup.enter="queryString = $event.target.value; findTimeZone()" @keydown="preventSpecialCharacters($event)" />
    </ion-toolbar>
  </ion-header>

  <ion-content>
    <ion-radio-group v-model="timeZoneId">
      <ion-list v-if="showBrowserTimeZone">
        <ion-list-header>{{ translate("Browser time zone") }}</ion-list-header>
        <ion-item>
          <ion-radio label-placement="end" justify="start" :value="browserTimeZone.id">
            <ion-label>
              {{ browserTimeZone.label }} ({{ browserTimeZone.id }})
              <p v-if="showDateTime">
                {{ getCurrentTime(browserTimeZone.id, dateTimeFormat) }}
              </p>
            </ion-label>
          </ion-radio>
        </ion-item>
      </ion-list>
      <ion-list>
        <ion-list-header v-if="showBrowserTimeZone">
          {{ translate("Select a different time zone") }}
        </ion-list-header>
        <div v-if="isLoading" class="empty-state">
          <ion-item lines="none">
            <ion-spinner slot="start" name="crescent" />
            {{ translate("Fetching time zones") }}
          </ion-item>
        </div>
        <div v-else-if="!filteredTimeZones.length" class="empty-state">
          <p>{{ translate("No time zone found") }}</p>
        </div>
        <div v-else>
          <ion-item v-for="timeZone in filteredTimeZones" :key="timeZone.id">
            <ion-radio label-placement="end" justify="start" :value="timeZone.id">
              <ion-label>
                {{ timeZone.label }} ({{ timeZone.id }})
                <p v-if="showDateTime">
                  {{ getCurrentTime(timeZone.id, dateTimeFormat) }}
                </p>
              </ion-label>
            </ion-radio>
          </ion-item>
        </div>
      </ion-list>
    </ion-radio-group>
    <ion-fab slot="fixed" vertical="bottom" horizontal="end">
      <ion-fab-button :disabled="!timeZoneId" @click="setUserTimeZone">
        <ion-icon :icon="save" />
      </ion-fab-button>
    </ion-fab>
  </ion-content>
</template>

<script setup lang="ts">
import { logger, translate } from "@common";
import {
  IonButton,
  IonButtons,
  IonContent,
  IonFab,
  IonFabButton,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonRadio,
  IonRadioGroup,
  IonSearchbar,
  IonSpinner,
  IonTitle,
  IonToolbar,
  modalController,
} from "@ionic/vue";
import { closeOutline, save } from "ionicons/icons";
import { computed, onBeforeMount, ref } from "vue";
import { useTimeZones } from "@/composables/useTimeZones";
import { useUserStore } from "@/store/user";
import { getCurrentTime } from "@/utils/dateTime";

const userStore = useUserStore();
const userProfile = computed(() => userStore.current);
const { loadTimeZones } = useTimeZones();

const queryString = ref("");
const filteredTimeZones = ref<any[]>([]);
const timeZones = ref<any[]>([]);
const timeZoneId = ref("");
const isLoading = ref(true);
const browserTimeZone = ref({
  label: "",
  id: Intl.DateTimeFormat().resolvedOptions().timeZone,
});

const props = defineProps({
  showBrowserTimeZone: { type: Boolean, default: true },
  showDateTime: { type: Boolean, default: true },
  dateTimeFormat: { type: String, default: "t ZZZZ" },
});

onBeforeMount(async () => {
  isLoading.value = true;
  try {
    timeZones.value = await loadTimeZones();
  } catch (error) {
    logger.error(error);
  }

  if(userProfile.value?.timeZone) {
    timeZoneId.value = userProfile.value.timeZone;
  }

  if(props.showBrowserTimeZone) {
    browserTimeZone.value.label =
      timeZones.value.find((tz: any) => tz.id?.toLowerCase() === browserTimeZone.value.id.toLowerCase())?.label || "";
  }
  findTimeZone();
  isLoading.value = false;
});

function closeModal() {
  modalController.dismiss({ dismissed: true });
}

function findTimeZone() {
  const searchedString = queryString.value.toLowerCase();
  filteredTimeZones.value = timeZones.value.filter((tz: any) => tz.id?.toLowerCase().includes(searchedString) || tz.label?.toLowerCase().includes(searchedString),);
  if(props.showBrowserTimeZone) {
    filteredTimeZones.value = filteredTimeZones.value.filter((tz: any) => tz.id?.toLowerCase() !== browserTimeZone.value.id.toLowerCase(),);
  }
}

function selectSearchBarText(event: any) {
  event.target.getInputElement().then((element: any) => element.select());
}

function setUserTimeZone() {
  modalController.dismiss({ timeZoneId: timeZoneId.value });
}

function preventSpecialCharacters($event: any) {
  if(/[`!@#$%^&*()_+\-=\\|,.<>?~]/.test($event.key)) {$event.preventDefault();}
}
</script>
