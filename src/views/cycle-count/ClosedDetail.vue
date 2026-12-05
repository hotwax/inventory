<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-back-button slot="start" default-href="/closed" />
        <ion-title>{{ translate("Closed count") }}</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <p v-if="syncError" role="status" class="ion-padding">
        {{ translate("Could not refresh cycle counts.") }}
      </p>
      <template v-if="isLoading">
        <div v-if="isLoading" class="loading-overlay">
          <ion-progress-bar type="indeterminate" />
        </div>
      </template>
      <template v-else-if="workEffort">
        <div class="header">
          <ion-card>
            <ion-item lines="none">
              <ion-label>
                <p class="overline" data-testid="closed-detail-work-effort-id">
                  {{ workEffort?.workEffortId }}
                </p>
                <h1 data-testid="closed-detail-name">
                  {{ workEffort?.workEffortName }}
                </h1>
              </ion-label>
            </ion-item>
            <ion-item>
              <ion-icon slot="start" :icon="businessOutline" data-testid="closed-detail-facility-icon" />
              <ion-label data-testid="closed-detail-facility-name">
                {{ productStore.getFacilityName(workEffort?.facilityId) }}
              </ion-label>
            </ion-item>
            <ion-item class="due-date" data-testid="closed-detail-due-date-item">
              <ion-icon slot="start" :icon="calendarClearOutline" data-testid="closed-detail-due-date-icon" />
              <div>
                <p class="overline" data-testid="closed-detail-due-date-label">
                  {{ translate("Due Date") }}
                </p>
                <div v-if="workEffort.estimatedCompletionDate" data-testid="closed-detail-due-date-val-wrapper">
                  <ion-datetime-button datetime="datetime" :disabled="true" data-testid="closed-detail-due-date-btn" />
                  <ion-modal keep-contents-mounted="true" data-testid="closed-detail-due-date-modal">
                    <ion-datetime id="datetime" :value="getDateTime(workEffort.estimatedCompletionDate)" :disabled="true" data-testid="closed-detail-due-date-picker" />
                  </ion-modal>
                </div>
              </div>
            </ion-item>
          </ion-card>
          <ion-card>
            <ion-item data-testid="closed-detail-first-counted-item">
              <ion-label data-testid="closed-detail-first-counted-label">
                {{ translate("First item counted") }}
              </ion-label>
              <ion-note slot="end" data-testid="closed-detail-first-counted-val">
                {{ aggregatedSessionItems.length !== 0 ? commonUtil.getDateTimeWithOrdinalSuffix(firstCountedAt) : '-' }}
              </ion-note>
            </ion-item>
            <ion-item data-testid="closed-detail-last-counted-item">
              <ion-label data-testid="closed-detail-last-counted-label">
                {{ translate("Last item counted") }}
              </ion-label>
              <ion-note slot="end" data-testid="closed-detail-last-counted-val">
                {{ aggregatedSessionItems.length !== 0 ? commonUtil.getDateTimeWithOrdinalSuffix(lastCountedAt) : '-' }}
              </ion-note>
            </ion-item>
          </ion-card>

          <CountReviewSummary :total="totalItems" :submitted="submittedItemsCount" :filtered-items="filteredSessionItems" />
        </div>

        <SmartFilterSortBar
          v-model:search="search"
          queue="closed"
        />
        <div v-if="filteredSessionItems?.length" class="results ion-margin-top">
          <CountReviewItems
            :items="filteredSessionItems"
            :sessions="sessions"
            prefix="closed-detail"
            closed
            show-decision
            @select-product="getCountSessions"
          />
        </div>
        <div v-else class="empty-state">
          <p>{{ translate("No Results") }}</p>
        </div>
      </template>
      <template v-else>
        <p class="empty-state">
          {{ translate("Cycle Count Not Found") }}
        </p>
      </template>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, translate } from "@common"
import { IonBackButton, IonCard, IonContent, IonDatetime, IonDatetimeButton, IonHeader, IonIcon, IonItem, IonLabel, IonModal, IonNote, IonPage, IonProgressBar, IonTitle, IonToolbar } from "@ionic/vue";
import { businessOutline, calendarClearOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { defineProps } from "vue";
import CountReviewItems from "@/components/CountReviewItems.vue";
import CountReviewSummary from "@/components/CountReviewSummary.vue";

import SmartFilterSortBar from "@/components/SmartFilterSortBar.vue";
import { useCountReviewFilters } from "@/composables/useCountReviewFilters";
import { useCycleCountDetail } from "@/composables/useCycleCountDetail";
import { useProductStore } from "@/store/productStore";


const productStore = useProductStore();

const props = defineProps({
  workEffortId: { type: String, required: true }
})

const { workEffort, aggregatedSessionItems, sessions, getCountSessions, isLoading, syncError, firstCountedAt, lastCountedAt, totalItems, submittedItemsCount } = useCycleCountDetail(() => props.workEffortId);
const { search, filteredSessionItems } = useCountReviewFilters(aggregatedSessionItems, "closed");



const getDateTime = (time: any) => {
  return time ? DateTime.fromMillis(time).toISO() : ""
}

</script>

<style scoped>

.header {
  display: grid;
}



.loading-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 9999;
  pointer-events: all;
}
</style>
