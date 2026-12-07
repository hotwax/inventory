<template>
  <ion-card>
    <ion-card-header>
      <ion-card-title>{{ t("Sell-through and weeks of supply") }}</ion-card-title>
      <ion-card-subtitle>{{ t("Styles high on the left are selling through with little stock remaining.") }}</ion-card-subtitle>
    </ion-card-header>
    <ion-card-content>
      <template v-if="points.length">
        <div class="chart-body">
          <div class="plot-area">
            <svg
              ref="plot"
              class="comparison"
              role="group"
              :aria-description="t('Use the left and right arrow keys to explore points. Press Enter to filter the list.')"
              :aria-label="t('Sell-through by weeks of supply for the filtered style and store combinations')"
              @pointermove="inspect"
              @pointerleave="hovered = ''"
              @click="clickPlot"
            >
              <defs>
                <path :id="brokenMarker" d="M0 -5.5 5.5 0 0 5.5 -5.5 0Z" fill="var(--ion-color-primary-shade)" />
                <circle :id="otherMarker" r="3.5" fill="none" stroke="var(--ion-color-dark)" stroke-width="1.75" />
              </defs>
              <g fill="var(--ion-color-dark)">
                <text x="0" y="0" dy="-1.2em">{{ t("Sell-through") }}</text>
                <text x="50%" y="100%" dy="2.8em" text-anchor="middle">{{ t("Weeks of supply") }}</text>
                <g v-for="tick in [0, 50, 100]" :key="tick">
                  <line x2="100%" :y1="percentY(tick) + '%'" :y2="percentY(tick) + '%'" stroke="var(--ion-color-medium-shade)" :stroke-dasharray="tick ? '2 4' : undefined" />
                  <text dx="-8" :y="percentY(tick) + '%'" dy=".35em" text-anchor="end">{{ tick }}%</text>
                </g>
                <g v-for="tick in [0, 4, 8, 12]" :key="tick">
                  <line :x1="weeksX(tick) + '%'" :x2="weeksX(tick) + '%'" y2="100%" stroke="var(--ion-color-medium-shade)" :stroke-dasharray="tick ? '2 4' : undefined" />
                  <text :x="weeksX(tick) + '%'" y="100%" dy="1.3em" text-anchor="middle">{{ tick === 12 ? "12+" : tick }}</text>
                </g>
              </g>
              <g
                v-for="p in points"
                :key="p.key"
                class="point"
                role="button"
                :data-point="p.key"
                :tabindex="p.key === tabStop ? 0 : -1"
                :aria-label="rowLabel(representative(p))"
                :aria-pressed="selectedPoint === p"
                :aria-description="p.rows.length > 1 ? sharedLabel(p) : undefined"
                :class="{ inspecting: previewPoint === p }"
                :aria-describedby="previewPoint === p ? briefId : undefined"
                @focus="focused = p.key"
                @blur="focused = ''"
                @keydown.esc.prevent="clearPoint"
                @keydown.enter.prevent="activate(p)"
                @keydown.space.prevent="activate(p)"
                @keydown.right.prevent="step(p, 1)"
                @keydown.left.prevent="step(p, -1)"
              >
                <circle class="hit-area" :cx="p.x + '%'" :cy="p.y + '%'" r="9" fill="transparent" />
                <use :x="p.x + '%'" :y="p.y + '%'" :href="representative(p).pos.broken.length ? '#' + brokenMarker : '#' + otherMarker" />
              </g>
            </svg>
          </div>
          <ion-card
            v-if="preview && previewPoint"
            :id="briefId"
            class="point-brief"
            :class="{ 'place-left': previewPoint.x > 50 }"
            data-testid="plan-transfers-point-brief-card"
          >
            <PlanningStyleHeader :name="preview.style.name" :facility="facilityName(preview)" :photo="photoFor(preview.style)" />
            <ion-card-content>
              <p>{{ t("Style ID: {id}", { id: preview.style.productId }) }}</p>
              <p>{{ t("Units sold locally: {units} ({period})", { units: preview.pos.sold, period }) }}</p>
              <p>{{ t("Available units: {units}", { units: preview.pos.atp }) }}</p>
              <p>{{ metrics(preview) }}</p>
              <p v-if="preview.pos.broken.length">
                {{ t("Missing sizes: {sizes}", { sizes: preview.pos.broken.join(", ") }) }}
              </p>
              <p v-if="previewPoint.rows.length > 1">
                {{ sharedLabel(previewPoint) }}
              </p>
            </ion-card-content>
          </ion-card>
        </div>
        <div class="legend">
          <span><svg aria-hidden="true" width="16" height="16" viewBox="-8 -8 16 16"><use :href="'#' + brokenMarker" /></svg>{{ t("Broken size") }}</span>
          <span><svg aria-hidden="true" width="16" height="16" viewBox="-8 -8 16 16"><use :href="'#' + otherMarker" /></svg>{{ t("No broken sizes") }}</span>
        </div>
        <p>{{ t("Select a point to filter the list by style and store.") }}</p>
        <div v-if="selectedPoint && selectedRow" class="point-selection">
          <ion-item lines="none">
            <ion-select
              v-if="selectedPoint.rows.length > 1"
              v-model="selectedId"
              :label="t('Styles and stores at this point')"
              label-placement="stacked"
              interface="popover"
              data-testid="plan-transfers-shared-point-select"
            >
              <ion-select-option v-for="r in selectedPoint.rows" :key="r.id" :value="r.id">
                {{ rowLabel(r) }}
              </ion-select-option>
            </ion-select>
            <ion-label v-else class="ion-text-wrap">
              {{ selectedRow.style.name }}
              <p>{{ facilityName(selectedRow) }}</p>
            </ion-label>
          </ion-item>
          <ion-button fill="clear" data-testid="plan-transfers-clear-point-btn" @click="clearPoint">
            {{ t("Clear selection") }}
          </ion-button>
        </div>
      </template>
      <p v-else>
        {{ t("No positions have both a known sell-through and weeks of supply.") }}
      </p>
    </ion-card-content>
  </ion-card>
</template>
<script setup lang="ts">
import { translate as t } from "@common";
import { IonButton, IonCard, IonCardContent, IonCardHeader, IonCardSubtitle, IonCardTitle, IonItem, IonLabel, IonSelect, IonSelectOption } from "@ionic/vue";
import { computed, ref, useId } from "vue";
import PlanningStyleHeader from "@/components/analytics/PlanningStyleHeader.vue";
import type { Position, Style } from "@/utils/transferPlanning";

interface Row { id: string; style: Style; pos: Position }
interface Point { key: string; x: number; y: number; rows: Row[] }

const props = defineProps<{ rows: Row[]; period: string; photoFor: (style: Style) => string | undefined }>();
const selectedId = defineModel<string>({ required: true });
const brokenMarker = useId(), otherMarker = useId(), briefId = useId();
const plot = ref<SVGSVGElement>();
const hovered = ref(""), focused = ref("");
const percentY = (percent: number) => 100 - percent;
const weeksX = (weeks: number) => Math.min(12, weeks) / 12 * 100;
const facilityName = (r: Row) => r.pos.store.facilityName || r.pos.store.facilityId;
const rowLabel = (r: Row) => t("{style} at {facility}", { style: r.style.name, facility: facilityName(r) });
const sharedLabel = (p: Point) => t("{count} style and store combinations share this point.", { count: p.rows.length });
const metrics = (r: Row) => t("{weeks} weeks, {percent}% sell-through", {
  weeks: r.pos.weeks?.toFixed(1), percent: Math.round(r.pos.sellThrough! * 100),
});

const points = computed(() => {
  const grouped = new Map<string, Point>();
  for(const r of props.rows) {
    if(r.pos.weeks == null || r.pos.sellThrough == null) {continue;}
    const x = weeksX(r.pos.weeks), y = percentY(r.pos.sellThrough * 100);
    const key = `${x},${y}`;
    const p = grouped.get(key);
    if(p) {p.rows.push(r);} else {grouped.set(key, { key, x, y, rows: [r] });}
  }

  return [...grouped.values()].sort((a, b) => a.x - b.x || a.y - b.y);
});
const selectedPoint = computed(() => points.value.find((p) => p.rows.some((r) => r.id === selectedId.value)));
const representative = (p: Point) => p.rows.find((r) => r.id === selectedId.value) ?? p.rows[0];
const selectedRow = computed(() => selectedPoint.value && representative(selectedPoint.value));
const previewPoint = computed(() => points.value.find((p) => p.key === (hovered.value || focused.value)) ?? selectedPoint.value);
const preview = computed(() => previewPoint.value && representative(previewPoint.value));
const tabStop = computed(() => focused.value || selectedPoint.value?.key || points.value[0]?.key);
function step(point: Point, direction: number) {
  const index = points.value.indexOf(point) + direction;
  plot.value?.querySelectorAll<SVGGElement>(".point")[index]?.focus({ preventScroll: true });
  hovered.value = "";
}
// In a dense plot, the topmost hit area can belong to a neighbouring mark.
function nearest(event: MouseEvent) {
  const bounds = plot.value!.getBoundingClientRect();
  let best: Point | undefined, distance = 12 ** 2;
  for(const p of points.value) {
    const dx = bounds.left + bounds.width * p.x / 100 - event.clientX;
    const dy = bounds.top + bounds.height * p.y / 100 - event.clientY;
    const squared = dx * dx + dy * dy;
    if(squared <= distance) {
      best = p;
      distance = squared;
    }
  }

  return best;
}
function inspect(event: PointerEvent) {
  hovered.value = event.pointerType === "touch" ? "" : nearest(event)?.key ?? "";
}
function clickPlot(event: MouseEvent) {
  const point = event.detail ? nearest(event) : points.value.find((p) => p.key === (event.target as Element).closest(".point")?.getAttribute("data-point"));
  if(point) {
    step(point, 0);
    activate(point);
  }
}
function activate(point: Point) {
  hovered.value = "";
  selectedId.value = representative(point).id;
}
function clearPoint() {
  selectedId.value = "";
  hovered.value = "";
  focused.value = "";
}
</script>
<style scoped>
.point-selection { display: flex; flex-wrap: wrap; align-items: center; }
.point-selection ion-item { flex: 1 1 16rem; min-width: 0; }
.chart-body { position: relative; }
.point { cursor: pointer; }
.point:focus { outline: none; }
.point.inspecting .hit-area, .point:focus-visible .hit-area, .point[aria-pressed="true"] .hit-area { stroke: var(--ion-color-primary); stroke-width: 2; }
.point-brief { position: absolute; inset-block-start: 0; inset-inline-end: 0; margin: 0; max-inline-size: 48%; border: 1px solid var(--ion-color-medium); pointer-events: none; z-index: 1; }
.point-brief.place-left { inset-inline-end: auto; inset-inline-start: 0; }
@media (hover: none), (max-width: 600px) {
  .point-brief { position: static; max-inline-size: none; margin-block-end: var(--spacer-sm); }
}
.plot-area { padding: 2rem 1.25rem 3.25rem 3.25rem; }
.comparison { display: block; width: 100%; height: clamp(9rem, 16vw, 13rem); overflow: visible; }
.legend { display: flex; flex-wrap: wrap; gap: var(--spacer-base); margin-bottom: var(--spacer-xs); }
.legend span { display: inline-flex; align-items: center; gap: var(--spacer-xs); }
</style>
