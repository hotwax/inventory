<template>
  <section>
    <header class="trend-heading">
      <strong>{{ translate("ATP history") }}</strong>
      <ion-note>{{ translate("Last 30 days") }}</ion-note>
    </header>
    <p v-if="!latest">
      {{ translate("No ATP trend data available") }}
    </p>
    <p v-else-if="isSnapshot">
      {{ datedBalance }}
    </p>
    <template v-else>
      <p>{{ translate("Latest ATP: {value}", { value: quantity(latest.atp) }) }}</p>
      <figure :aria-label="description" role="img">
        <div class="quantity-axis" aria-hidden="true">
          <span v-for="value in ticks" :key="value">{{ quantity(value) }}</span>
        </div>
        <!-- Only geometry scales with the plot. All lettering stays in the document layout. -->
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <line v-for="value in ticks" :key="value" x2="100" :y1="y(value)" :y2="y(value)" stroke-opacity=".2" />
          <line v-for="guide in guides" :key="guide.label" x2="100" :y1="y(guide.value)" :y2="y(guide.value)" :stroke-dasharray="guide.dash" />
          <polyline :points="coordinates" fill="none" stroke-width="2" stroke-linejoin="round" />
          <line :x1="x(latest.timestamp)" :x2="x(latest.timestamp)" :y1="y(latest.atp)" :y2="y(latest.atp)" stroke-width="6" stroke-linecap="round" />
        </svg>
        <div class="date-axis" aria-hidden="true">
          <span v-for="date in dates" :key="date">{{ date }}</span>
        </div>
      </figure>
      <div v-if="guides.length" class="guide-key">
        <ion-note v-for="guide in guides" :key="guide.label">
          <svg width="24" height="8" aria-hidden="true"><line y1="4" y2="4" x2="24" :stroke-dasharray="guide.dash" /></svg>
          {{ guide.label }}
        </ion-note>
      </div>
    </template>
  </section>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonNote } from "@ionic/vue";
import { computed } from "vue";
import type { TrendPoint } from "@/utils/replenishmentMetrics";

const props = defineProps<{ points: TrendPoint[]; reorderPoint: number | null; maximumStock: number | null }>();
// buildTrendPoints returns observations in chronological order.
const first = computed(() => props.points[0]);
const latest = computed(() => props.points.at(-1));
const isSnapshot = computed(() => first.value?.timestamp === latest.value?.timestamp &&
  props.points.every(point => point.atp === first.value.atp));
const quantity = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: 2 });
const dayFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const dates = computed(() => !latest.value ? [] : [...new Set([dayFormat.format(first.value.timestamp), dayFormat.format(latest.value.timestamp)])]);
const datedBalance = computed(() => latest.value && translate("ATP on {date}: {value}", { date: dates.value[0], value: quantity(latest.value.atp) }));
const description = computed(() => dates.value.length === 1 ? datedBalance.value : translate("ATP history from {start} to {end}. Latest ATP: {value}.", {
  start: dates.value[0], end: dates.value.at(-1), value: latest.value && quantity(latest.value.atp)
}));

const guides = computed(() => {
  const { reorderPoint, maximumStock } = props;
  if(reorderPoint !== null && reorderPoint === maximumStock) {
    return [{ value: reorderPoint, dash: "4 4", label: translate("Reorder point and maximum stock: {value}", { value: quantity(reorderPoint) }) }];
  }

  return [
    ...(reorderPoint === null ? [] : [{ value: reorderPoint, dash: "4 4", label: translate("Reorder point: {value}", { value: quantity(reorderPoint) }) }]),
    ...(maximumStock === null ? [] : [{ value: maximumStock, dash: "1 3", label: translate("Maximum stock: {value}", { value: quantity(maximumStock) }) }]),
  ];
});
const ticks = computed(() => {
  const values = [...props.points.map(point => point.atp), ...guides.value.map(guide => guide.value)];
  const low = Math.min(0, ...values);
  const high = Math.max(low === 0 ? 1 : 0, ...values);

  return [high, (high + low) / 2, low];
});
function y(value: number) {
  const [high, , low] = ticks.value;

  return 100 * (high - value) / (high - low);
}
function x(timestamp: number) {
  const start = first.value.timestamp, end = latest.value!.timestamp;

  return end === start ? 50 : 100 * (timestamp - start) / (end - start);
}
const coordinates = computed(() => props.points.map(point => `${x(point.timestamp)},${y(point.atp)}`).join(" "));
</script>

<style scoped>
.trend-heading, .guide-key, .date-axis {
  display: flex;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: var(--spacer-xs);
}
figure {
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  gap: var(--spacer-xs);
  margin: var(--spacer-sm) var(--spacer-xs) var(--spacer-sm) 0;
}
figure svg { width: 100%; height: 8rem; overflow: visible; }
line, polyline { stroke: currentColor; vector-effect: non-scaling-stroke; }
.quantity-axis { display: flex; flex-direction: column; justify-content: space-between; text-align: end; }
.quantity-axis span:first-child { transform: translateY(-50%); }
.quantity-axis span:last-child { transform: translateY(50%); }
.date-axis { grid-column: 2; }
.date-axis span:only-child { margin-inline: auto; }
.guide-key { justify-content: flex-start; column-gap: var(--spacer-sm); }
</style>
