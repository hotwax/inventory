<template>
  <ion-item lines="none" button detail @click="selectFacility">
    <ion-label>
      {{ label || translate(selectedIds.length > 1 ? "Facilities" : "Facility") }}
      <p>{{ summary }}</p>
    </ion-label>
  </ion-item>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonItem, IonLabel, modalController } from "@ionic/vue";
import { computed } from "vue";
import FacilitySelectModal, { type FacilityOption } from "./FacilitySelectModal.vue";

const props = defineProps<{
  label?: string;
  facilities: FacilityOption[];
  facilityId?: string;
  facilityIds?: string[];
}>();
const emit = defineEmits<{
  "update:facilityId": [id: string];
  "update:facilityIds": [ids: string[]];
}>();

const selectedIds = computed(() => props.facilityIds ?? (props.facilityId ? [props.facilityId] : []));
const summary = computed(() => {
  const ids = selectedIds.value;
  if(!ids.length) {return translate("All facilities");}
  if(ids.length > 1) {return `${ids.length} ${translate("facilities selected")}`;}

  return props.facilities.find(facility => facility.facilityId === ids[0])?.facilityName || ids[0];
});

async function selectFacility() {
  const single = props.facilityIds === undefined;
  const modal = await modalController.create({
    component: FacilitySelectModal,
    componentProps: {
      currentFacilityIds: selectedIds.value,
      facilities: () => props.facilities,
      allowAll: true,
      single,
    },
  });
  await modal.present();
  const { data } = await modal.onDidDismiss<{ facilityIds: string[] }>();
  if(!data) {return;}
  const ids = data.facilityIds;
  if(ids.length === selectedIds.value.length && ids.every(id => selectedIds.value.includes(id))) {return;}
  if(single) {emit("update:facilityId", ids[0] || "");} else {emit("update:facilityIds", ids);}
}
</script>
