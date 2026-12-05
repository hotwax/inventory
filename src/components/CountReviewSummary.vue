<template>
  <div class="statistics">
    <ion-card>
      <ion-item lines="none">
        <ion-label>
          {{ translate("Review progress", { progressRate: Math.floor(progress * 100) }) }}
          <p>{{ translate("submitted counts", { submittedItemsCount: submitted, totalItems: total }) }}</p>
        </ion-label>
      </ion-item>
      <ion-card-content><ion-progress-bar :value="progress" /></ion-card-content>
    </ion-card>
    <ion-card>
      <ion-item lines="full">
        <ion-label>
          <p class="overline">
            {{ translate("Overall variance (Filtered)") }}
          </p>
          <h3>{{ translate("filtered variance", { overallFilteredVarianceQtyProposed: variance }) }}</h3>
          <p>{{ translate("filtered variance based", { filteredSessionItemsCount: filteredItems.length }) }}</p>
        </ion-label>
      </ion-item>
    </ion-card>
  </div>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonCard, IonCardContent, IonItem, IonLabel, IonProgressBar } from "@ionic/vue";
import { computed } from "vue";

const props = defineProps<{ submitted: number; total: number; filteredItems: { proposedVarianceQuantity: number }[] }>();
const progress = computed(() => props.total ? props.submitted / props.total : 0);
const variance = computed(() => props.filteredItems.reduce((sum, item) => sum + Number(item.proposedVarianceQuantity || 0), 0));
</script>

<style scoped>
h3 {
  font-size: 1.2rem;
}
</style>
