<template>
  <ion-page data-testid="reports-page">
    <ion-header>
      <ion-toolbar>
        <ion-menu-button slot="start" />
        <ion-title>{{ translate("Inventory Reports") }}</ion-title>
        <ion-buttons slot="end">
          <ion-button data-testid="report-open-details-btn" @click="detailsOpen = true">
            {{ translate("View reports") }}
          </ion-button>
          <ion-button data-testid="report-refresh-btn" :aria-label="translate('Refresh')" @click="reloadAll">
            <ion-icon slot="icon-only" :icon="refreshOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <main class="diagnostics">
        <!-- Week range and facility scope controls matching Order Routing Dashboard -->
        <section class="range">
          <ion-chip
            v-for="count in WEEK_OPTIONS"
            :key="count"
            :outline="count !== weekCount"
            :color="count === weekCount ? 'primary' : undefined"
            @click="changeWeeks(count)"
          >
            <ion-label>{{ translate("{count} weeks", { count }) }}</ion-label>
          </ion-chip>
          <div class="range-filter">
            <FacilityFilterItem
              data-testid="report-facility-select"
              :facilities="reportFacilities"
              :facility-id="selectedFacilityId"
              @update:facility-id="filterByFacility"
            />
          </div>
        </section>

        <ion-note>{{ translate("Dashboard totals use up to {count} rows per report.", { count: DASHBOARD_SIZE }) }}</ion-note>
        <section class="kpis">
          <StatCard v-if="dashboardStatus.inventory === 'ready'" :title="translate('Stocked Units (QOH)')" :stat="formatNumber(diag.totals.totalQoh)">
            <template #subtitle>
              <ion-note>{{ translate("{atp} ATP ({share})", { atp: formatNumber(diag.totals.totalAtp), share: formatPercent(diag.totals.atpShare) }) }}</ion-note>
            </template>
          </StatCard>
          <StatCard v-if="dashboardStatus.accuracy === 'ready'" :title="translate('Cycle Count Accuracy')" :stat="formatPercent(diag.totals.countAccuracyShare)">
            <template #subtitle>
              <ion-note>{{ translate("{units} variance units across counts", { units: formatNumber(diag.totals.totalCountVar) }) }}</ion-note>
            </template>
            <Sparkline :points="diag.countVarianceByWeek" color="secondary" :label="translate('Cycle count variance by week')" />
          </StatCard>
          <StatCard v-if="dashboardStatus.adjustments === 'ready'" :title="translate('Posted Adjustments')" :stat="formatNumber(diag.varianceByWeek[selected] ?? 0)">
            <template #subtitle>
              <DeltaNote :values="diag.varianceByWeek" :index="selected" />
            </template>
            <Sparkline :points="diag.varianceByWeek" :label="translate('Recorded variances by week')" />
          </StatCard>
          <StatCard v-if="dashboardStatus.transfers === 'ready'" :title="translate('Open Transfer Units')" :stat="formatNumber(diag.totals.openTransferUnits)">
            <template #subtitle>
              <ion-note>{{ translate("{lines} active shipment lines", { lines: formatNumber(diag.totals.openTransferLines) }) }}</ion-note>
            </template>
          </StatCard>
          <StatCard v-if="dashboardStatus.discrepancies === 'ready'" :title="translate('Receiving Discrepancies')" :stat="formatNumber(diag.totals.totalDiscrepancyUnits)">
            <template #subtitle>
              <ion-note>{{ translate("Short: {short} · Over: {over}", { short: formatNumber(diag.totals.underReceivedUnits), over: formatNumber(diag.totals.overReceivedUnits) }) }}</ion-note>
            </template>
          </StatCard>
          <StatCard v-if="dashboardStatus.weeklyMovements === 'ready'" :title="translate('Weekly Movements')" :stat="formatNumber(diag.movementByWeek[selected] ?? 0)">
            <template #subtitle>
              <DeltaNote :values="diag.movementByWeek" :index="selected" />
            </template>
            <Sparkline :points="diag.movementByWeek" color="tertiary" :label="translate('Inventory movements by week')" />
          </StatCard>
        </section>

        <!-- Primary 2:1 Trend Row matching Order Routing Dashboard -->
        <section class="routing-row">
          <ion-card>
            <ion-card-header>
              <div class="card-head">
                <div>
                  <ion-card-title>{{ translate("Inventory movements & variances by reason") }}</ion-card-title>
                  <ion-card-subtitle>{{ translate("Units adjusted or moved in week of {week}", { week: weekLabels[selected] || "-" }) }}</ion-card-subtitle>
                </div>
                <div class="head-chips">
                  <ion-chip :outline="reasonView !== 'chart'" :color="reasonView === 'chart' ? 'primary' : undefined" @click="reasonView = 'chart'">
                    <ion-icon :icon="analyticsOutline" />
                    <ion-label>{{ translate("Chart") }}</ion-label>
                  </ion-chip>
                  <ion-chip :outline="reasonView !== 'table'" :color="reasonView === 'table' ? 'primary' : undefined" @click="reasonView = 'table'">
                    <ion-icon :icon="gridOutline" />
                    <ion-label>{{ translate("Table") }}</ion-label>
                  </ion-chip>
                </div>
              </div>
            </ion-card-header>
            <SectionState :status="dashboardStatus.movements" :empty="!diag.reasonSeries.length" :empty-message="translate('No inventory movements recorded in these weeks')">
              <template v-if="reasonView === 'chart'">
                <ion-card-content>
                  <WeeklyLineChart
                    :weeks="weekLabels"
                    :series="chartSeries"
                    :selected-index="selected"
                    :label="translate('Inventory movements by reason each week')"
                    @select="selectWeek"
                  />
                </ion-card-content>
                <ion-list lines="full">
                  <ion-item v-for="item in diag.reasonSeries" :key="item.key" button @click="openReport('InvReportInventoryMovements')">
                    <ion-button slot="start" fill="clear" @click.stop="toggleFocus(item.key)">
                      <ion-icon slot="icon-only" :icon="focusedReason && focusedReason !== item.key ? ellipseOutline : ellipse" :color="item.tone" />
                    </ion-button>
                    <ion-label class="ion-text-wrap">
                      {{ item.label }}
                      <p>{{ translate("Cumulative {count} units across window", { count: formatNumber(item.total) }) }}</p>
                    </ion-label>
                    <ion-label slot="end" class="ion-text-end">
                      {{ formatNumber(item.counts[selected] ?? 0) }}
                    </ion-label>
                  </ion-item>
                </ion-list>
              </template>
              <div v-else class="table-scroll">
                <ion-list lines="full" class="week-table" :style="{ '--week-count': weekLabels.length }">
                  <ion-item>
                    <div class="week-row">
                      <ion-note>{{ translate("Reason") }}</ion-note>
                      <ion-note v-for="(week, idx) in weekLabels" :key="week" class="ion-text-end week-cell" :color="idx === selected ? 'primary' : undefined" @click="selectWeek(idx)">
                        {{ week }}
                      </ion-note>
                    </div>
                  </ion-item>
                  <ion-item v-for="item in diag.reasonSeries" :key="item.key">
                    <div class="week-row">
                      <ion-label class="ion-text-wrap">
                        {{ item.label }}
                      </ion-label>
                      <ion-text v-for="(count, idx) in item.counts" :key="idx" class="ion-text-end" :color="idx === selected ? 'primary' : undefined">
                        {{ formatNumber(count) }}
                      </ion-text>
                    </div>
                  </ion-item>
                </ion-list>
              </div>
            </SectionState>
          </ion-card>

          <ion-card>
            <ion-card-header>
              <ion-card-title>{{ translate("Cycle count variance by week") }}</ion-card-title>
              <ion-card-subtitle>{{ translate("Absolute counted vs system delta per week") }}</ion-card-subtitle>
            </ion-card-header>
            <SectionState :status="dashboardStatus.counts" :empty="!diag.countVarianceByWeek.some(Boolean) && !diag.facilityVarianceRanking.length" :empty-message="translate('No cycle count variance recorded in these weeks')">
              <ion-card-content>
                <WeeklyBarChart
                  :weeks="weekLabels"
                  :values="diag.countVarianceByWeek"
                  :selected-index="selected"
                  tone="tertiary"
                  :max-labels="3"
                  :label="translate('Cycle count variance by week')"
                  @select="selectWeek"
                />
              </ion-card-content>
              <ion-list lines="full">
                <ion-list-header>
                  <ion-label>{{ translate("Top variance locations") }}</ion-label>
                </ion-list-header>
                <ion-item v-for="fac in visible(diag.facilityVarianceRanking, 'variance')" :key="fac.facilityId" button @click="filterByFacility(fac.facilityId)">
                  <ion-label>{{ fac.facilityName }}</ion-label>
                  <div slot="end" class="trend">
                    <Sparkline :points="fac.weeklyValues" color="tertiary" :height="24" :label="fac.facilityName" />
                  </div>
                  <ion-note slot="end">
                    {{ formatNumber(fac.total) }}
                  </ion-note>
                </ion-item>
                <ion-item v-if="diag.facilityVarianceRanking.length > TOP_COUNT" button :detail="false" lines="none" @click="toggleExpanded('variance')">
                  <ion-label color="primary">
                    {{ expanded.variance ? translate("Show top {count}", { count: TOP_COUNT }) : translate("Show all {count} locations", { count: diag.facilityVarianceRanking.length }) }}
                  </ion-label>
                </ion-item>
              </ion-list>
            </SectionState>
          </ion-card>
        </section>

        <!-- Operational Breakdown Cards -->
        <ion-card>
          <ion-card-header>
            <div class="card-head">
              <div>
                <ion-card-title>{{ translate("Inventory health & ATP watch") }}</ion-card-title>
                <ion-card-subtitle>{{ translate("Available to Promise vs On-Hand & negative stock alerts") }}</ion-card-subtitle>
              </div>
              <div class="head-chips">
                <ion-chip :color="diag.totals.negativeAtpSkus > 0 ? 'danger' : 'success'" :outline="false">
                  <ion-label>{{ diag.totals.negativeAtpSkus }} {{ translate("negative stock SKUs") }}</ion-label>
                </ion-chip>
              </div>
            </div>
          </ion-card-header>
          <SectionState :status="dashboardStatus.inventory" :empty="!diag.totals.stockedSkuRows" :empty-message="translate('No inventory level records found')">
            <ion-card-content>
              <ion-progress-bar :value="diag.totals.atpShare" color="success" />
              <ion-note>{{ translate("{share} of QOH is Available to Promise ({reserved} units reserved)", { share: formatPercent(diag.totals.atpShare), reserved: formatNumber(diag.totals.reservedUnits) }) }}</ion-note>
            </ion-card-content>
            <ion-list lines="full">
              <ion-list-header>
                <ion-label>{{ translate("Lowest ATP SKU / Facility pairs") }}</ion-label>
              </ion-list-header>
              <ion-item v-for="(item, idx) in visible(diag.atRiskInventory, 'health')" :key="`${item.inventoryItemId}-${idx}`" button router-link="/inventory">
                <ion-label class="ion-text-wrap">
                  {{ item.sku || item.productName || item.productId }}
                  <p>{{ item.facilityName }} ({{ item.facilityId }})</p>
                </ion-label>
                <ion-note slot="end" class="ion-text-end" :color="item.availableToPromise < 0 ? 'danger' : 'medium'">
                  ATP {{ formatNumber(item.availableToPromise) }}
                  <p>QOH {{ formatNumber(item.quantityOnHand) }}</p>
                </ion-note>
              </ion-item>
              <ion-item v-if="diag.atRiskInventory.length > TOP_COUNT" button :detail="false" lines="none" @click="toggleExpanded('health')">
                <ion-label color="primary">
                  {{ expanded.health ? translate("Show top {count}", { count: TOP_COUNT }) : translate("Show all {count} alerts", { count: diag.atRiskInventory.length }) }}
                </ion-label>
              </ion-item>
            </ion-list>
          </SectionState>
        </ion-card>

        <ion-card>
          <ion-card-header>
            <div class="card-head">
              <div>
                <ion-card-title>{{ translate("Open transfer shipments") }}</ion-card-title>
                <ion-card-subtitle>{{ translate("Inbound transfer volume pending receipt by destination") }}</ion-card-subtitle>
              </div>
              <div class="head-chips">
                <ion-chip color="secondary" :outline="false" @click="router.push('/transfers/orders')">
                  <ion-label>{{ formatNumber(diag.totals.openTransferUnits) }} {{ translate("units") }}</ion-label>
                </ion-chip>
              </div>
            </div>
          </ion-card-header>
          <SectionState :status="dashboardStatus.transfers" :empty="!diag.openTransfersByFacility.length" :empty-message="translate('No open transfer shipments right now')">
            <ion-list lines="full">
              <ion-item v-for="fac in visible(diag.openTransfersByFacility, 'transfers')" :key="fac.facilityId" button @click="openReport('InvReportOpenTransferShipments')">
                <ion-label class="ion-text-wrap">
                  {{ fac.facilityName }}
                  <p>{{ translate("{count} shipment lines", { count: formatNumber(fac.lines) }) }}</p>
                </ion-label>
                <ion-note slot="end">
                  {{ formatNumber(fac.units) }}
                </ion-note>
              </ion-item>
              <ion-item v-if="diag.openTransfersByFacility.length > TOP_COUNT" button :detail="false" lines="none" @click="toggleExpanded('transfers')">
                <ion-label color="primary">
                  {{ expanded.transfers ? translate("Show top {count}", { count: TOP_COUNT }) : translate("Show all {count} locations", { count: diag.openTransfersByFacility.length }) }}
                </ion-label>
              </ion-item>
            </ion-list>
          </SectionState>
        </ion-card>

        <ion-card>
          <ion-card-header>
            <div class="card-head">
              <div>
                <ion-card-title>{{ translate("Receiving discrepancies") }}</ion-card-title>
                <ion-card-subtitle>{{ translate("Over, under, and rejected transfer receipt quantities") }}</ion-card-subtitle>
              </div>
              <div class="head-chips">
                <ion-chip :color="diag.totals.totalDiscrepancyUnits > 0 ? 'warning' : 'success'" :outline="false" @click="router.push('/transfers/discrepancies')">
                  <ion-label>{{ formatNumber(diag.totals.totalDiscrepancyUnits) }} {{ translate("units") }}</ion-label>
                </ion-chip>
              </div>
            </div>
          </ion-card-header>
          <SectionState :status="dashboardStatus.discrepancies" :empty="!diag.discrepancyByFacility.length" :empty-message="translate('No receiving discrepancies found')">
            <ion-list lines="full">
              <ion-item v-for="fac in visible(diag.discrepancyByFacility, 'discrepancies')" :key="fac.facilityId" button @click="router.push('/transfers/discrepancies')">
                <ion-label class="ion-text-wrap">
                  {{ fac.facilityName }}
                  <p>{{ translate("{count} discrepant receipts", { count: formatNumber(fac.count) }) }}</p>
                </ion-label>
                <ion-note slot="end">
                  {{ formatNumber(fac.units) }}
                </ion-note>
              </ion-item>
            </ion-list>
          </SectionState>
        </ion-card>

        <!-- Stacked operational exception load across facilities -->
        <ion-card class="wide">
          <ion-card-header>
            <ion-card-title>{{ translate("Operational exception load by facility") }}</ion-card-title>
            <ion-card-subtitle>{{ translate("Combined units across cycle count variance, recorded adjustments, receiving discrepancies, and open transfers") }}</ion-card-subtitle>
          </ion-card-header>
          <SectionState :status="dashboardStatus.kpis" :empty="!diag.facilityStackedRows.length" :empty-message="translate('No facility exception metrics to display')">
            <ion-card-content class="legend-chips">
              <ion-chip v-for="seg in exceptionSegments" :key="seg.key" outline>
                <ion-icon :icon="ellipse" :color="seg.tone" />
                <ion-label>{{ translate(seg.label) }}</ion-label>
              </ion-chip>
            </ion-card-content>
            <StackedBarList :rows="visible(diag.facilityStackedRows, 'exceptions')" :segments="exceptionSegments" />
            <ion-list v-if="diag.facilityStackedRows.length > TOP_COUNT" lines="none">
              <ion-item button :detail="false" @click="toggleExpanded('exceptions')">
                <ion-label color="primary">
                  {{ expanded.exceptions ? translate("Show top {count}", { count: TOP_COUNT }) : translate("Show all {count} locations", { count: diag.facilityStackedRows.length }) }}
                </ion-label>
              </ion-item>
            </ion-list>
          </SectionState>
        </ion-card>
      </main>
    </ion-content>
    <ion-modal class="report-details" :aria-label="translate(activeDefinition.title)" :is-open="detailsOpen" @did-dismiss="detailsOpen = false">
      <ion-header>
        <ion-toolbar>
          <ion-buttons slot="start">
            <ion-button :aria-label="translate('Close')" @click="detailsOpen = false">
              <ion-icon slot="icon-only" :icon="closeOutline" />
            </ion-button>
          </ion-buttons>
          <ion-title>{{ translate(activeDefinition.title) }}</ion-title>
          <ion-buttons slot="end">
            <ion-button data-testid="report-export-csv-btn" :aria-label="translate('Export CSV')" :disabled="rows.length === 0" @click="exportCsv">
              <ion-icon slot="icon-only" :icon="downloadOutline" />
            </ion-button>
          </ion-buttons>
        </ion-toolbar>
      </ion-header>
      <ion-content class="ion-padding">
        <div class="report-tabs ion-margin-bottom">
          <ion-chip
            v-for="rep in catalog"
            :key="rep.dataDocumentId"
            :color="activeReportId === rep.dataDocumentId ? 'primary' : undefined"
            :outline="activeReportId !== rep.dataDocumentId"
            :data-testid="`report-tab-${rep.dataDocumentId}`"
            @click="selectReport(rep.dataDocumentId)"
          >
            <ion-label>{{ translate(rep.title) }}</ion-label>
          </ion-chip>
        </div>

        <div class="explorer-filter">
          <ion-searchbar
            v-model="searchQuery"
            :placeholder="translate('Filter by SKU...')"
            data-testid="report-search-input"
            @keyup.enter="reloadTable"
          />
          <ion-button @click="reloadTable">
            {{ translate("Apply") }}
          </ion-button>
        </div>

        <div v-if="!current || current.status === 'loading'" class="ion-text-center ion-padding">
          <ion-spinner name="crescent" />
          <p>{{ translate("Querying DataDocument...") }}</p>
        </div>
        <div v-else-if="current.status === 'error'" class="ion-text-center ion-padding">
          <ion-text color="danger">
            {{ translate("This report could not be loaded. Refresh or filter by SKU and try again.") }}
          </ion-text>
        </div>
        <div v-else-if="rows.length === 0" class="ion-text-center ion-padding">
          <p data-testid="report-total-rows">
            {{ translate("Showing {count} rows", { count: rows.length }) }}
          </p>
          <p>{{ translate("No matching rows returned for this DataDocument.") }}</p>
        </div>
        <div v-else class="table-scroll">
          <p class="ion-margin-bottom" data-testid="report-total-rows">
            {{ translate("Showing {count} rows", { count: rows.length }) }}
          </p>
          <table class="report-table">
            <thead>
              <tr>
                <th v-for="col in activeDefinition.columns" :key="col.key" :class="col.align === 'right' ? 'ion-text-end' : 'ion-text-start'">
                  {{ translate(col.label) }}
                </th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(row, idx) in rows" :key="idx">
                <td v-for="col in activeDefinition.columns" :key="col.key" :class="col.align === 'right' ? 'ion-text-end' : 'ion-text-start'">
                  {{ formatCell(row, col.key) }}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </ion-content>
    </ion-modal>
  </ion-page>
</template>

<script setup lang="ts">
import { Sparkline, StatCard, commonUtil, translate, useSeedData } from "@common";
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonChip,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonMenuButton,
  IonModal,
  IonNote,
  IonPage,
  IonProgressBar,
  IonSearchbar,
  IonSpinner,
  IonText,
  IonTitle,
  IonToolbar,
  onIonViewWillEnter,
} from "@ionic/vue";
import { saveAs } from "file-saver";
import { analyticsOutline, closeOutline, downloadOutline, ellipse, ellipseOutline, gridOutline, refreshOutline } from "ionicons/icons";
import { computed, reactive, ref, watch } from "vue";
import DeltaNote from "@/components/diagnostics/DeltaNote.vue";
import SectionState from "@/components/diagnostics/SectionState.vue";
import StackedBarList from "@/components/diagnostics/StackedBarList.vue";
import WeeklyBarChart from "@/components/diagnostics/WeeklyBarChart.vue";
import WeeklyLineChart from "@/components/diagnostics/WeeklyLineChart.vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import { DASHBOARD_SIZE, useInventoryReports } from "@/composables/useInventoryReports";
import router from "@/router";
import type { InventoryReportId } from "@/utils/inventoryReports";

const WEEK_OPTIONS = [4, 6, 12];
const TOP_COUNT = 5;

const { facilities, facilityName } = useSeedData();
const reportFacilities = computed(() => facilities().map(({ facilityId, facilityName }) => ({ facilityId, facilityName })));
const {
  catalog,
  activeReportId,
  activeDefinition,
  rows,
  current,
  dashboardStatus,
  selectReport: showReport,
  loadDashboard,
  getDiagnostics,
  buildCsv,
} = useInventoryReports();

const weekCount = ref(6);
const selected = ref(5);
const detailsOpen = ref(false);
const reasonView = ref<"chart" | "table">("chart");
const focusedReason = ref<string | null>(null);
const selectedFacilityId = ref("");
const searchQuery = ref("");
const expanded = reactive({ variance: false, health: false, transfers: false, discrepancies: false, exceptions: false });

const diag = computed(() => getDiagnostics(weekCount.value, (id) => facilityName(id) || id));
const weekLabels = computed(() => diag.value.weeks.map((w) => w.label));

watch(weekLabels, (labels) => {
  selected.value = Math.max(0, labels.length - 1);
}, { immediate: true });

const chartSeries = computed(() =>
  diag.value.reasonSeries.map((r) => ({
    key: r.key,
    values: r.counts,
    tone: r.tone,
    emphasis: focusedReason.value === r.key,
    muted: !!focusedReason.value && focusedReason.value !== r.key,
  })),);

const exceptionSegments = [
  { key: "cycleCount", label: "Cycle Count Var", tone: "tertiary" },
  { key: "variance", label: "Adjustments", tone: "primary" },
  { key: "discrepancy", label: "Discrepancies", tone: "warning" },
  { key: "transfer", label: "Open Transfers", tone: "secondary" },
];

function visible<T>(items: T[], key: keyof typeof expanded): T[] {
  return expanded[key] ? items : items.slice(0, TOP_COUNT);
}

function toggleExpanded(key: keyof typeof expanded) {
  expanded[key] = !expanded[key];
}

function changeWeeks(count: number) {
  weekCount.value = count;
}

function selectWeek(idx: number) {
  selected.value = idx;
}

function toggleFocus(key: string) {
  focusedReason.value = focusedReason.value === key ? null : key;
}

function filterByFacility(facilityId: string) {
  selectedFacilityId.value = facilityId;
  void reloadAll();
}

function selectReport(reportId: InventoryReportId) {
  showReport(reportId, selectedFacilityId.value, searchQuery.value);
}

function openReport(reportId: InventoryReportId) {
  selectReport(reportId);
  detailsOpen.value = true;
}

function reloadTable() {
  selectReport(activeReportId.value);
}

function reloadAll() {
  loadDashboard(selectedFacilityId.value);
  reloadTable();
}

function formatCell(row: Record<string, any>, key: string): string {
  const val = row[key];
  if(val === null || val === undefined || val === "") {return "-";}
  if(key === "facilityId" || key === "originFacilityId" || key === "destinationFacilityId") {
    return facilityName(String(val)) || String(val);
  }
  if(key.toLowerCase().includes("stamp") || key.toLowerCase().includes("date")) {
    return commonUtil.formatUtcDate(val, "UTC", "dd MMM yyyy HH:mm") || String(val);
  }

  return String(val);
}

function exportCsv() {
  const csv = buildCsv();
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  saveAs(blob, `${activeReportId.value}.csv`);
}

function formatNumber(value: number) {
  return Math.round(value || 0).toLocaleString();
}

function formatPercent(value: number | null | undefined) {
  if(value === null || value === undefined || Number.isNaN(value)) {return "-";}

  return `${(value * 100).toFixed(1)}%`;
}

onIonViewWillEnter(() => {
  void reloadAll();
});
</script>

<style scoped>
.diagnostics {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(340px, 1fr));
  gap: var(--spacer-sm);
  padding: var(--spacer-base);
  align-items: start;
}

.range,
.kpis,
.routing-row,
.wide {
  grid-column: 1 / -1;
}

.range {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: var(--spacer-xs);
}

.range-filter {
  margin-inline-start: auto;
  min-width: 200px;
}

.kpis {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: var(--spacer-sm);
}

.routing-row {
  display: grid;
  grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
  gap: var(--spacer-sm);
  align-items: start;
}

@media (max-width: 991px) {
  .routing-row {
    grid-template-columns: minmax(0, 1fr);
  }
}

ion-card {
  margin: 0;
}

.card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: var(--spacer-sm);
}

.card-head > div:first-child {
  flex: 1 1 240px;
}

.head-chips,
.legend-chips,
.report-tabs {
  display: flex;
  flex-wrap: wrap;
  gap: var(--spacer-xs);
}

.trend {
  width: 80px;
  height: 24px;
}

.explorer-filter {
  display: flex;
  align-items: center;
  gap: var(--spacer-sm);
  margin-bottom: var(--spacer-sm);
}

.explorer-filter ion-searchbar {
  flex: 1;
}

@media (min-width: 768px) {
  .report-details {
    --width: min(92vw, 1100px);
  }
}

.table-scroll {
  overflow-x: auto;
}

.week-table {
  min-width: calc(240px + var(--week-count, 6) * 80px);
}

.week-row {
  display: grid;
  grid-template-columns: minmax(200px, 1fr) repeat(var(--week-count, 6), minmax(64px, 1fr));
  align-items: center;
  width: 100%;
  gap: var(--spacer-sm);
  padding: var(--spacer-xs) 0;
}

.week-cell {
  cursor: pointer;
}

.report-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 0.875rem;
}

.report-table th,
.report-table td {
  padding: 8px 10px;
  border-bottom: 1px solid var(--ion-color-light-shade);
  white-space: nowrap;
}

.report-table th {
  color: var(--ion-color-medium);
  font-weight: 600;
}
</style>
