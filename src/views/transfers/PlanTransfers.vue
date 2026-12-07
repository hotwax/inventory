<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-menu-button slot="start" /><ion-title>{{ t("Plan transfers") }}</ion-title><ion-buttons slot="end">
          <ion-button :aria-label="t('Refresh')" @click="refresh">
            <ion-icon slot="icon-only" :icon="refreshOutline" />
          </ion-button>
        </ion-buttons>
      </ion-toolbar>
    </ion-header>
    <ion-content>
      <ion-progress-bar v-if="loading" type="indeterminate" :aria-label="t('Loading planning data')" />
      <ion-item v-if="failed" role="alert">
        <ion-label>{{ t("The complete report could not be loaded.") }}</ion-label><ion-button slot="end" @click="refresh">
          {{ t("Retry") }}
        </ion-button>
      </ion-item>
      <p v-if="loading && !result" class="ion-padding">
        {{ t("Loading sales and stock across stores…") }}
      </p>
      <template v-if="result && !failed">
        <ion-segment v-if="!selected" v-model="tab">
          <ion-segment-button value="opportunities">
            <ion-label>{{ t("Opportunities") }}</ion-label>
          </ion-segment-button><ion-segment-button value="network">
            <ion-label>{{ t("Store map") }}</ion-label>
          </ion-segment-button>
        </ion-segment>
        <template v-if="tab === 'network' && !selected">
          <TransferNetworkMap
            v-if="network"
            :nodes="network.nodes"
            :lanes="network.lanes"
            :stock="portfolioStock"
            :style-name="t('Available stock across styles with local sales')"
          />
          <ion-item v-else-if="mapFailed" role="alert">
            <ion-label>{{ t("The transfer network could not be loaded.") }}</ion-label><ion-button slot="end" @click="loadNetwork">
              {{ t("Retry") }}
            </ion-button>
          </ion-item>
          <ion-progress-bar v-else type="indeterminate" :aria-label="t('Loading transfer network')" />
        </template>
        <template v-else>
          <ion-card v-if="!selected">
            <ion-card-header>
              <ion-card-title>{{ t("Replenishment opportunities") }}</ion-card-title><ion-card-subtitle>{{ result.period }}</ion-card-subtitle>
            </ion-card-header>
            <ion-card-content>
              <p>
                {{
                  t("Find SKUs below their store’s reorder point and out-of-stock sizes that sold in the last four weeks. Select a store and style to review a move.")
                }}
              </p>
              <ion-searchbar v-model="query" :placeholder="t('Search styles')" />
              <div class="find-filters">
                <FacilityFilterItem v-model:facility-id="facility" :facilities="result.stores" :label="t('Destination store')" />
                <ion-select v-model="reason" :label="t('Opportunity')" fill="outline" label-placement="floating" interface="popover">
                  <ion-select-option value="all">
                    {{ t("All opportunities") }}
                  </ion-select-option>
                  <ion-select-option value="model">
                    {{ t("Below reorder point") }}
                  </ion-select-option>
                  <ion-select-option value="broken">
                    {{ t("Broken size") }}
                  </ion-select-option>
                </ion-select>
                <ion-checkbox v-model="onlyMoves" justify="start" label-placement="end">
                  {{ t("Only show suggested moves") }}
                </ion-checkbox>
              </div>
            </ion-card-content>
          </ion-card>
          <template v-if="!selected">
            <PlanningComparison v-model="chartRowId" :rows="rows" :period="result.period" :photo-for="photoFor" />
            <ion-list>
              <FindResultsHeader :selectable="false" :count-label="listRows.length === 1 ? t('1 style and store combination') : t('{count} style and store combinations', { count: listRows.length })">
                <ResultSortPopover v-model="sort" trigger-id="plan-sort" :options="sortChoices" />
              </FindResultsHeader>
              <ion-item
                v-for="r in visibleRows"
                :key="r.id"
                data-testid="plan-opportunity"
                button
                detail
                @click="review(r.style, r.pos)"
              >
                <ion-thumbnail slot="start">
                  <DxpShopifyImg :src="photoFor(r.style)" size="compact" alt="" />
                </ion-thumbnail>
                <ion-label class="ion-text-wrap">
                  <h2>{{ r.style.name }}</h2>
                  <p>{{ r.pos.store.facilityName || r.pos.store.facilityId }}</p>
                  <p>{{ summary(r.pos) }}</p>
                  <p v-if="r.pos.shortages.length">
                    {{ t("SKUs below reorder point: {count}", { count: r.pos.shortages.length }) }}
                  </p>
                </ion-label>
                <ion-badge v-if="r.pos.moves.length" slot="end">
                  {{ r.pos.moves.length === 1 ? t("1 move") : t("{count} moves", { count: r.pos.moves.length }) }}
                </ion-badge>
              </ion-item>
              <ion-item v-if="!listRows.length">
                <ion-label class="ion-text-wrap">
                  {{ emptyMessage }}
                </ion-label>
              </ion-item>
            </ion-list>
            <ion-infinite-scroll :disabled="limit >= listRows.length" @ion-infinite="more">
              <ion-infinite-scroll-content />
            </ion-infinite-scroll>
          </template>
          <template v-else>
            <ion-button fill="clear" @click="selection = undefined">
              <ion-icon slot="start" :icon="arrowBackOutline" />{{ t("All opportunities") }}
            </ion-button>
            <ion-card>
              <PlanningStyleHeader :name="selected.style.name" :facility="name(selected.pos.store.facilityId)" :photo="photoFor(selected.style)" />
              <ion-card-content>
                {{ result.period }}
                <p>{{ summary(selected.pos) }}</p>
                <p v-if="selected.pos.expectedReturns">
                  {{ t("Expected customer returns at this store: {count} units across this style", { count: selected.pos.expectedReturns }) }}
                </p>
                <p>{{ t("Recently selling sizes with no available stock") }} {{ selected.pos.broken.join(", ") || t("None") }}</p>
              </ion-card-content>
              <ion-list>
                <ion-list-header>
                  <ion-label>{{ t("Suggested moves") }}</ion-label>
                </ion-list-header>
                <ion-item v-for="m in selected.pos.moves" :key="m.productId">
                  <ion-label class="ion-text-wrap">
                    <h2>{{ m.size ? t("Size {size}", { size: m.size }) + " (" + m.sku + ")" : m.sku }}</h2>
                    <p>{{ m.belowModel && m.brokenSize ? t("Below reorder point and broken size") : m.belowModel ? t("Below reorder point") : t("Broken size") }}</p>
                    <p>{{ t("From {origin} to {destination}", { origin: name(m.from), destination: name(m.to) }) }}</p>
                    <p>{{ t("Units sold at the destination in the last four weeks") }} {{ m.sold }}</p>
                    <p v-if="m.model">
                      {{ t("Destination reorder point: {model}. On hand: {qoh}.", { model: m.model, qoh: m.qoh }) }}
                    </p>
                    <p>{{ t("Confirmed inbound: {count}", { count: m.inbound }) }}</p>
                    <p>{{ t("Expected customer returns: {count} (excluded from supply)", { count: m.expectedReturns }) }}</p>
                    <p>{{ t("Suggested quantity") }} {{ m.quantity }}</p>
                    <p>{{ t("Source stock would change from {current} to {projected}", { current: m.sourceAtp, projected: m.sourceAtp - m.quantity }) }}</p>
                    <p>{{ t("Destination stock would change from {current} to {projected}", { current: m.destinationAtp, projected: m.destinationAtp + m.quantity }) }}</p>
                    <p v-if="m.sourceModel">
                      {{ t("Source reorder point: {count}", { count: m.sourceModel }) }}
                    </p>
                    <p v-if="m.hasDraft">
                      {{ t("An open transfer is awaiting approval for this SKU at the destination.") }}
                    </p>
                    <ion-button v-if="canCreate" :disabled="preparing || m.hasDraft" fill="outline" @click="draft(m)">
                      {{ t("Draft transfer order") }}
                    </ion-button>
                  </ion-label>
                </ion-item>
                <ion-item v-for="short in unfilled" :key="short.productId">
                  <ion-label class="ion-text-wrap">
                    <h2>{{ short.sku }}</h2>
                    <p>{{ t("{count} units below reorder point with no available source", { count: short.gap }) }}</p>
                    <p>{{ t("Confirmed inbound: {count}", { count: short.inbound }) }}</p>
                    <p>{{ t("Expected customer returns: {count} (excluded from supply)", { count: short.expected }) }}</p>
                  </ion-label>
                </ion-item>
                <ion-item v-if="!selected.pos.moves.length && !unfilled.length">
                  <ion-label class="ion-text-wrap">
                    {{
                      t(
                        "No store can supply a move after inbound orders and source stock protection are considered."
                      )
                    }}
                  </ion-label>
                </ion-item>
              </ion-list>
            </ion-card>
            <ion-card>
              <ion-card-header>
                <ion-card-title>{{ t("Stock across stores") }}</ion-card-title>
              </ion-card-header>
              <ion-item v-for="p in selected.style.positions" :key="p.store.facilityId">
                <ion-label class="ion-text-wrap">
                  <h2>{{ name(p.store.facilityId) }}</h2>
                  <p>{{ t("Available {available}, sold locally {sold}", { available: p.atp ?? t("Unknown"), sold: p.sold }) }}</p>
                  <p>{{ summary(p) }}</p>
                </ion-label>
              </ion-item>
            </ion-card>
            <SizeRun :positions="selected.style.positions" />
          </template>
        </template>
        <ion-accordion-group>
          <ion-accordion value="metrics">
            <ion-item slot="header">
              <ion-label>{{ t("How planning metrics are calculated") }}</ion-label>
            </ion-item>
            <div slot="content" class="ion-padding">
              <p>
                {{
                  t(
                    "Weeks of supply divides available units by average weekly local POS units sold. Sell-through divides net local units sold by opening on-hand plus receipts and nonlocal returns."
                  )
                }}
              </p>
              <p>
                {{
                  t(
                    "A broken size sold locally during the period and has no available units today. A dash means supply, demand or movement history does not support a reliable rate."
                  )
                }}
              </p>
              <p>
                {{
                  t(
                    "The planner compares each SKU’s reorder point with stock on hand plus confirmed inbound. For a broken size with no reorder point shortage, the target is one week of local sales. The source keeps the greatest of its reorder point, one unit, or one week of local sales."
                  )
                }}
              </p>
              <p>{{ t("Confirmed inbound includes outstanding units on approved purchase and transfer lines, after cancellations and receipts. Expected customer returns are shown separately until received.") }}</p>
            </div>
          </ion-accordion>
        </ion-accordion-group>
      </template>
    </ion-content>
  </ion-page>
</template>
<script setup lang="ts">
import { DxpShopifyImg, FindResultsHeader, ResultSortPopover, commonUtil, translate as t } from "@common";
import type { InfiniteScrollCustomEvent } from "@ionic/vue";
import {
  IonAccordion,
  IonAccordionGroup,
  IonBadge,
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonCheckbox,
  IonContent,
  IonHeader,
  IonIcon,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonMenuButton,
  IonPage,
  IonProgressBar,
  IonSearchbar,
  IonSegment,
  IonSegmentButton,
  IonSelect,
  IonSelectOption,
  IonThumbnail,
  IonTitle,
  IonToolbar,
} from "@ionic/vue";
import { arrowBackOutline, refreshOutline } from "ionicons/icons";
import { computed, ref, watch } from "vue";
import Actions from "@/authorization/actions";
import PlanningComparison from "@/components/analytics/PlanningComparison.vue";
import PlanningStyleHeader from "@/components/analytics/PlanningStyleHeader.vue";
import SizeRun from "@/components/analytics/SizeRun.vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import TransferNetworkMap from "@/components/TransferNetworkMap.vue";
import { useTransferNetwork } from "@/composables/useTransferNetwork";
import { usePlanningPhotos, useTransferPlanning } from "@/composables/useTransferPlanning";
import router from "@/router";

import { useUserStore } from "@/store/user";
import { type Move, type Position, type Style, key } from "@/utils/transferPlanning";

const { result, failed, loading, load, prepareDraft } = useTransferPlanning();
const tab = ref("opportunities");
const { result: network, failed: mapFailed, load: loadNetwork } = useTransferNetwork(() => tab.value === "network");
const refresh = () => Promise.all([load(), loadNetwork()]);
const facility = ref(""),
  query = ref(""),
  onlyMoves = ref(true),
  reason = ref("all"),
  sort = ref("moves"),
  limit = ref(35),
  preparing = ref(false);
const chartRowId = ref("");
const sortChoices = [
  { value: "moves", label: "Suggested moves first" },
  { value: "weeks", label: "Lowest weeks of supply" },
  { value: "sell", label: "Highest sell-through" },
  { value: "broken", label: "Most broken sizes" },
];
const portfolioStock = computed(() => {
  const stock = new Map<string, number>();
  for(const style of result.value?.styles ?? []) {
    for(const p of style.positions) {
      if(p.atp != null) {
        stock.set(p.store.facilityId, (stock.get(p.store.facilityId) ?? 0) + p.atp);
      }
    }
  }

  return stock;
});
const selection = ref<{ style: string; facility: string }>();
const selected = computed(() => {
  const style = result.value?.styles.find((s) => s.id === selection.value?.style);
  const pos = style?.positions.find((p) => p.store.facilityId === selection.value?.facility);

  return style && pos ? { style, pos } : undefined;
});
const unfilled = computed(() => {
  const pos = selected.value?.pos;
  const suggested = new Set(pos?.moves.map((m) => m.productId));

  return pos?.shortages.filter((s) => !suggested.has(s.productId)) ?? [];
});
const user = useUserStore();
const canCreate = computed(() => user.hasPermission(Actions.APP_TRANSFER_ORDER_CREATE));
const name = (id: string) => result.value?.stores.find((s) => s.facilityId === id)?.facilityName || id;
function summary(p: Position) {
  return t("{weeks} weeks of supply, {sell} sell-through, {broken} broken sizes", {
    weeks: p.weeks?.toFixed(1) ?? "—",
    sell: p.sellThrough == null ? "—" : `${Math.round(p.sellThrough * 100)}%`,
    broken: p.broken.length,
  });
}
const emptyMessage = computed(() => {
  const configured = result.value?.storesWithModels;
  if(reason.value === "model" && !(facility.value ? configured?.has(facility.value) : configured?.size)) {
    return t("No reorder points are set for these stores. You can set them by SKU in Inventory Lookup.");
  }

  return onlyMoves.value ? t("No moves match. Turn off the suggested moves filter to see shortages without an available source.") : t("No styles match these filters.");
});

function matchesOpportunity(p: Position) {
  if(facility.value && p.store.facilityId !== facility.value) {return false;}
  if(onlyMoves.value) {
    return p.moves.some((m) => reason.value === "all" || (reason.value === "model" ? m.belowModel : m.brokenSize));
  }
  if(reason.value === "model") {return p.shortages.length > 0;}
  if(reason.value === "broken") {return p.broken.length > 0;}

  return p.sold > 0 || p.shortages.length > 0;
}
const rows = computed(() => {
  const matches = result.value?.styles.filter((s) => s.name.toLowerCase().includes(query.value.trim().toLowerCase())) ?? [];
  const rank = (p: Position) =>
    sort.value === "weeks"
      ? -(p.weeks ?? Infinity)
      : sort.value === "sell"
        ? p.sellThrough ?? -1
        : sort.value === "broken"
          ? p.broken.length
          : p.moves.length;

  return matches
    .flatMap((style) => style.positions.filter(matchesOpportunity).map((pos) => ({ id: key(style.id, pos.store.facilityId), style, pos })))
    .sort((a, b) => rank(b.pos) - rank(a.pos) || b.pos.sold - a.pos.sold || a.style.name.localeCompare(b.style.name));
});
const listRows = computed(() => chartRowId.value ? rows.value.filter((r) => r.id === chartRowId.value) : rows.value);
const visibleRows = computed(() => listRows.value.slice(0, limit.value));
const photoFor = usePlanningPhotos(() => [
  ...visibleRows.value, ...rows.value.filter((r) => r.pos.weeks != null && r.pos.sellThrough != null),
].map((r) => r.style));
watch([query, facility, onlyMoves, reason], () => { chartRowId.value = ""; });
watch(rows, (next) => {
  if(chartRowId.value && !next.some((r) => r.id === chartRowId.value)) {chartRowId.value = "";}
});
watch([query, facility, onlyMoves, reason, sort], () => {
  limit.value = 35;
});
function more(e: InfiniteScrollCustomEvent) {
  limit.value += 35;
  void e.target.complete();
}
function review(style: Style, pos: Position) {
  selection.value = { style: style.id, facility: pos.store.facilityId };
}
async function draft(m: Move) {
  if(preparing.value || !selected.value || !canCreate.value) {
    return;
  }
  preparing.value = true;
  try {
    const outcome = await prepareDraft(m);
    if(outcome.plan) {
      await router.push({ name: "PlannedTransferOrder", state: { plan: outcome.plan } });
    } else {
      commonUtil.showToast(t(outcome.error));
    }
  } catch {
    commonUtil.showToast(t("Could not verify this move. Try again."));
  } finally {
    preparing.value = false;
  }
}
</script>
