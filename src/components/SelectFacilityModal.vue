<template>
  <ion-header>
    <ion-toolbar>
      <ion-buttons slot="start">
        <ion-button data-testid="select-facility-close-btn" @click="closeModal">
          <ion-icon slot="icon-only" :icon="closeOutline" />
        </ion-button>
      </ion-buttons>
      <ion-title>{{ translate("Select facility") }}</ion-title>
    </ion-toolbar>
  </ion-header>
  <ion-content>
    <ion-searchbar v-model="queryString" data-testid="select-facility-searchbar" :placeholder="$t('Search facilities')" @ion-focus="selectSearchBarText($event)" @keyup.enter="queryString = $event.target.value; findFacility()" @keydown="preventSpecialCharacters($event)" />
    <ion-radio-group v-model="selectedFacilityIdValue" data-testid="select-facility-radio-group">
      <ion-item v-for="facility in filteredFacilities" :key="facility.facilityId" :data-testid="`select-facility-row-${facility.facilityId}`">
        <ion-radio label-placement="end" justify="start" :value="facility.facilityId">
          <ion-label>
            {{ facility.facilityName ? facility.facilityName : facility.facilityId }}
            <p>{{ facility.facilityId }}</p>
          </ion-label>
        </ion-radio>
      </ion-item>
    </ion-radio-group>
    <!-- Empty state -->
    <div v-if="!filteredFacilities.length" class="empty-state">
      <p>{{ translate("No facilities found") }}</p>
    </div>
  </ion-content>

  <ion-fab slot="fixed" vertical="bottom" horizontal="end">
    <ion-fab-button data-testid="select-facility-save-btn" :disabled="selectedFacilityIdValue === selectedFacilityId" @click="saveFacility">
      <ion-icon :icon="saveOutline" />
    </ion-fab-button>
  </ion-fab>
</template>

<script setup lang="ts">
import { translate } from "@common"
import { IonButton, IonButtons, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonItem, IonLabel, IonRadio, IonRadioGroup, IonSearchbar, IonTitle, IonToolbar, modalController } from "@ionic/vue";
import { closeOutline, saveOutline } from "ionicons/icons";
import { defineProps, onMounted, ref } from "vue";

const props = defineProps<{ selectedFacilityId: string; facilities: Record<string, any>[] }>();

const selectedFacilityIdValue = ref("");
const filteredFacilities = ref<any[]>([]);
const queryString = ref("");

onMounted(() => {
  selectedFacilityIdValue.value = props.selectedFacilityId
  filteredFacilities.value=props.facilities;
})

const findFacility = () => {
  const searchedString = queryString.value.trim().toLowerCase();
  if(searchedString) {
    filteredFacilities.value = props.facilities.filter((facility: any) =>
      facility.facilityName?.toLowerCase().includes(searchedString) ||
      facility.facilityId?.toLowerCase().includes(searchedString));
  } else {
    filteredFacilities.value = props.facilities;
  }
};

async function selectSearchBarText(event: any) {
  const element = await event.target.getInputElement();
  element.select();
}

function preventSpecialCharacters($event: any) {
  if(/[`!@#$%^&*()_+\-=\\|,.<>?~]/.test($event.key)) {$event.preventDefault();}
}

function closeModal(payload = {}) {
  modalController.dismiss({ ...payload });
}

function saveFacility() {
  closeModal({ selectedFacilityId: selectedFacilityIdValue.value })
}

</script>

<style scoped>
ion-content {
  --padding-bottom: 80px;
}
</style>
