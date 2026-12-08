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
    <ion-content ref="content">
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
        <ion-segment v-model="tab">
          <ion-segment-button value="opportunities">
            <ion-label>{{ t("Opportunities") }}</ion-label>
          </ion-segment-button><ion-segment-button value="network">
            <ion-label>{{ t("Store map") }}</ion-label>
          </ion-segment-button>
        </ion-segment>
        <template v-if="tab === 'network'">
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
          <ion-card>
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
          <PlanningComparison v-model="chartRowId" :rows="rows" :period="result.period" :photo-for="photoFor" />
          <ion-list>
            <ion-list-header class="find-results-header">
              <ion-label>{{ listRows.length === 1 ? t('1 style and store combination') : t('{count} style and store combinations', { count: listRows.length }) }}</ion-label>
              <ResultSortPopover v-model="sort" trigger-id="plan-sort" :options="sortChoices" />
            </ion-list-header>
            <ion-item
              v-for="r in visibleRows"
              :key="r.id"
              data-testid="plan-opportunity"
              detail
              :router-link="opportunityHref(r.style, r.pos)"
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
        <PlanningMetrics />
      </template>
    </ion-content>
  </ion-page>
</template>
<script setup lang="ts">
import { DxpShopifyImg, translate as t } from "@common";
import type { InfiniteScrollCustomEvent } from "@ionic/vue";
import {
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
import { refreshOutline } from "ionicons/icons";
import { computed, nextTick, ref, watch } from "vue";
import { onBeforeRouteLeave } from "vue-router";
import PlanningComparison from "@/components/analytics/PlanningComparison.vue";
import PlanningMetrics from "@/components/analytics/PlanningMetrics.vue";
import ResultSortPopover from "@/components/common/ResultSortPopover.vue";
import FacilityFilterItem from "@/components/FacilityFilterItem.vue";
import TransferNetworkMap from "@/components/TransferNetworkMap.vue";
import { useTransferNetwork } from "@/composables/useTransferNetwork";
import { usePlanningPhotos, useTransferPlanning } from "@/composables/useTransferPlanning";
import router from "@/router";

import { type Position, type Style, key } from "@/utils/transferPlanning";

const { summary, result, failed, loading, load } = useTransferPlanning();
const saved = window.history.state?.transferPlanList;
const content = ref<InstanceType<typeof IonContent>>();
const tab = ref("opportunities");
const { result: network, failed: mapFailed, load: loadNetwork } = useTransferNetwork(() => tab.value === "network");
const refresh = () => Promise.all([load(), loadNetwork()]);
const facility = ref<string>(saved?.facility ?? ""),
  query = ref<string>(saved?.query ?? ""),
  onlyMoves = ref<boolean>(saved?.onlyMoves ?? true),
  reason = ref<string>(saved?.reason ?? "all"),
  sort = ref<string>(saved?.sort ?? "moves"),
  limit = ref<number>(saved?.limit ?? 35);
const chartRowId = ref<string>(saved?.chartRowId ?? "");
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
  if(result.value && chartRowId.value && !next.some((r) => r.id === chartRowId.value)) {chartRowId.value = "";}
});
watch([query, facility, onlyMoves, reason, sort], () => {
  limit.value = 35;
});
function more(e: InfiniteScrollCustomEvent) {
  limit.value += 35;
  void e.target.complete();
}
function opportunityHref(style: Style, pos: Position) {
  return router.resolve({ name: "TransferOpportunity", params: { styleId: style.productId, facilityId: pos.store.facilityId, color: style.color } }).href;
}

// The browser keeps this entry across a reload of the detail page. A separately opened link starts clean.
onBeforeRouteLeave(async (to, from) => {
  if(to.name !== "TransferOpportunity" || window.history.state?.current !== from.fullPath) {return;}
  const scroller = await content.value?.$el.getScrollElement();
  window.history.replaceState({ ...window.history.state, transferPlanList: {
    facility: facility.value, query: query.value, onlyMoves: onlyMoves.value, reason: reason.value,
    sort: sort.value, limit: limit.value, chartRowId: chartRowId.value, scrollTop: scroller?.scrollTop ?? 0,
  } }, "");
});
let restoreTop = saved?.scrollTop ?? 0;
watch([result, content], async ([plan, element]) => {
  if(!plan || !element || !restoreTop) {return;}
  await nextTick();
  await element.$el.scrollToPoint(0, restoreTop, 0);
  restoreTop = 0;
}, { flush: "post" });
</script>
