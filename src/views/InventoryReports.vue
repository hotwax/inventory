<template>
  <ion-page data-testid="reports-page">
    <ion-header>
      <ion-toolbar>
        <ion-menu-button slot="start" /><ion-title>{{ t("Inventory Reports") }}</ion-title>
        <ion-buttons slot="end">
          <ion-button
            :aria-label="t('Refresh')"
            data-testid="report-refresh-btn"
            @click="load"
          >
            <ion-icon slot="icon-only" :icon="refreshOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-card>
        <ion-card-content>
          <FacilityFilterItem v-model:facility-id="facility" :facilities="facilities" data-testid="report-facility-select" />
          <ReportPeriodFields v-model:from="from" v-model:through="through" />
        </ion-card-content>
      </ion-card>
      <p v-if="!period" class="ion-padding-horizontal" role="alert">
        {{ t("Choose a valid date range.") }}
      </p>
      <ion-progress-bar v-else-if="loading" type="indeterminate" :aria-label="t('Loading reports')" />
      <ion-item
        v-if="failed"
        role="alert"
      >
        <ion-label>{{ t("The complete report could not be loaded.") }}</ion-label><ion-button slot="end" @click="load">
          {{ t("Retry") }}
        </ion-button>
      </ion-item>
      <template v-if="result">
        <ion-grid>
          <ion-row>
            <ion-col size="12" size-lg="6">
              <ion-card>
                <ion-card-header>
                  <ion-card-title>{{ t("Cycle count accuracy") }}</ion-card-title><ion-card-subtitle>
                    {{
                      t("Exact matches among finalized count lines, by week closed")
                    }}
                  </ion-card-subtitle>
                </ion-card-header>
                <template v-if="countTotals.measured || countTotals.missing">
                  <ion-card-content v-if="countTotals.measured">
                    <strong>{{ (100 * countTotals.exact / countTotals.measured).toFixed(1) }}%</strong>
                    <p>{{ countTotals.exact.toLocaleString() }} / {{ countTotals.measured.toLocaleString() }} {{ t("lines matched in this period") }}</p>
                  </ion-card-content>
                  <ReportBars :rows="accuracy" :maximum="100" />
                </template>
                <ion-card-content v-else>
                  {{ t("No finalized count lines in this period.") }}
                </ion-card-content>
              </ion-card>
            </ion-col>
            <ion-col size="12" size-lg="6">
              <ion-card>
                <ion-card-header>
                  <ion-card-title>{{ t("Posted adjustments by reason") }}</ion-card-title><ion-card-subtitle>
                    {{
                      t("Units removed on the left and added on the right. Select a reason to see its adjustments.")
                    }}
                  </ion-card-subtitle>
                </ion-card-header>
                <ReportBars v-if="adjustments.length" :rows="adjustments" diverging interactive @drill-down="openReason" />
                <ion-card-content v-else>
                  {{ t("No posted quantity adjustments in this period.") }}
                </ion-card-content>
              </ion-card>
            </ion-col>
            <ion-col size="12" size-lg="6">
              <ion-card>
                <ion-card-header>
                  <ion-card-title>{{ t("Cycle count completion by facility") }}</ion-card-title><ion-card-subtitle>
                    {{
                      t("Counts due in the selected period. Canceled counts are excluded.")
                    }}
                  </ion-card-subtitle>
                </ion-card-header>
                <ReportBars v-if="completion.length" :rows="completion" />
                <ion-card-content v-else>
                  {{ t("No counts due in this period.") }}
                </ion-card-content>
              </ion-card>
            </ion-col>
            <ion-col size="12" size-lg="6">
              <ion-card>
                <ion-card-header>
                  <ion-card-title>{{ t("Repeat variances") }}</ion-card-title><ion-card-subtitle>{{ t("Products adjusted more than once at the same facility") }}</ion-card-subtitle>
                </ion-card-header>
                <ion-card-content v-if="result.repeat.length">
                  <table data-testid="repeat-variances">
                    <thead>
                      <tr>
                        <th scope="col">
                          {{ t("Product / Facility") }}
                        </th><th scope="col">
                          {{ t("Adjustments") }}
                        </th><th scope="col">
                          {{ t("Units (+ / −)") }}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr v-for="row in result.repeat.slice(0, limit)" :key="JSON.stringify([row.product, row.facility])">
                        <th scope="row">
                          <router-link :to="varianceLink(row.product, row.facility)">
                            {{ row.sku || row.product }}
                          </router-link>
                          <p>{{ seed.facilityName(row.facility) }}</p>
                        </th>
                        <td>{{ row.adjustments.size }}<p>{{ t("Last posted") }} {{ commonUtil.formatDateTimeValue(row.last) }}</p></td>
                        <td>+{{ row.added }} / −{{ row.removed }}</td>
                      </tr>
                    </tbody>
                  </table>
                  <ion-button v-if="result.repeat.length > limit" fill="clear" @click="limit += 20">
                    {{ t("Show more products") }}
                  </ion-button>
                </ion-card-content>
                <ion-card-content v-else>
                  {{ t("No repeat adjustments in this period.") }}
                </ion-card-content>
              </ion-card>
            </ion-col>
          </ion-row>
        </ion-grid>
      </template>
    </ion-content>
  </ion-page>
</template>
<script setup lang="ts">
import { commonUtil, translate as t } from "@common";
import { useSeedData } from "@common/db";
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonCol,
  IonContent,
  IonGrid,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonMenuButton,
  IonPage,
  IonProgressBar,
  IonRow,
  IonTitle,
  IonToolbar
} from "@ionic/vue";
import { refreshOutline } from "ionicons/icons";
import { computed, ref, watch } from "vue";
import { useRouter } from "vue-router";
import ReportBars from "@/components/analytics/ReportBars.vue";
import ReportPeriodFields from "@/components/analytics/ReportPeriodFields.vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import { useInventoryReports } from "@/composables/useInventoryReports";

const { result, loading, failed, load, from, through, period, facility } = useInventoryReports();
const { facilities } = useInventoryFacilities();
const seed = useSeedData(),
  router = useRouter(),
  limit = ref(20);
watch(result, () => {
  limit.value = 20;
});
const countTotals = computed(() => (result.value?.weeks || []).reduce((total, week) => ({
  exact: total.exact + week.exact, measured: total.measured + week.measured, missing: total.missing + week.missing
}), { exact: 0, measured: 0, missing: 0 }));
const accuracy = computed(() =>
  (result.value?.weeks || []).map((w) => {
    const pct = w.measured ? (100 * w.exact) / w.measured : 0;

    return {
      id: w.label, label: w.label,
      summary: w.measured ? undefined : w.missing ? t("No comparable counts") : t("No counts"),
      metrics: [
        ...(w.measured ? [{ label: t("Accuracy"), value: `${pct.toFixed(1) }%` },
          { label: t("Lines matched"), value: `${w.exact.toLocaleString() } / ${ w.measured.toLocaleString()}` }] : []),
        ...(w.missing ? [{ label: t("Missing quantities"), value: w.missing }] : [])
      ],
      bars: w.measured ? [{ value: pct, color: "primary" }] : []
    };
  }));
const adjustments = computed(() =>
  (result.value?.reasons || []).map((r) => {
    const label = seed.enumDescription(r.id);

    return {
      id: r.id,
      label: label && label !== r.id ? label : r.description || r.id || t("No reason recorded"),
      metrics: [{ label: t("Units removed"), value: r.removed.toLocaleString() }, { label: t("Units added"), value: r.added.toLocaleString() }],
      bars: [
        { value: r.removed, color: "warning" },
        { value: r.added, color: "primary" }
      ]
    };
  }));
const completion = computed(() =>
  (result.value?.facilities || []).map((f) => ({
    id: f.id,
    label: seed.facilityName(f.id) || t("Unknown facility"),
    metrics: [
      { label: t("On time"), value: f.onTime }, { label: t("Closed late"), value: f.late }, { label: t("Overdue"), value: f.overdue },
      ...(f.upcoming ? [{ label: t("Not yet due"), value: f.upcoming }] : []),
      ...(f.unknown ? [{ label: t("Missing close date"), value: f.unknown }] : [])
    ],
    bars: [
      { value: f.onTime, color: "success" },
      { value: f.late, color: "warning" },
      { value: f.overdue, color: "danger" },
      { value: f.upcoming, color: "medium" },
      { value: f.unknown, color: "light-shade" }
    ]
  })));
function openReason(id: string) {
  void router.push({
    path: "/variances",
    query: { report: "reason", reason: id, facilityId: facility.value, from: from.value, through: through.value }
  });
}
function varianceLink(productId: string, facilityId: string) {
  return { path: "/variances", query: { report: "product", productId, facilityId, from: from.value, through: through.value } };
}
</script>

<style scoped>
table { width: 100%; border-collapse: collapse; }
th, td { padding: var(--spacer-xs); text-align: start; overflow-wrap: anywhere; border-bottom: 1px solid var(--ion-color-step-150, var(--ion-color-light)); }
tbody th { font-weight: normal; }
</style>
