<template>
  <!-- Multi-series weekly trend. Each column is a week; tapping a column selects it. -->
  <div class="weekly-chart">
    <ion-note class="axis-max">
      {{ formatNumber(maxValue) }}
    </ion-note>
    <svg
      class="plot"
      :viewBox="`0 0 100 ${height}`"
      width="100%"
      :height="height"
      preserveAspectRatio="none"
      role="img"
      :aria-label="label"
    >
      <line
        v-for="tick in ticks"
        :key="tick"
        x1="0"
        x2="100"
        :y1="yFor(tick)"
        :y2="yFor(tick)"
        stroke="var(--ion-color-light-shade)"
        vector-effect="non-scaling-stroke"
      />
      <rect
        v-if="selectedIndex !== null && weeks.length"
        :x="columnX(selectedIndex) - columnWidth / 2"
        y="0"
        :width="columnWidth"
        :height="height"
        fill="var(--ion-color-light)"
      />
      <g v-for="item in series" :key="item.key" :stroke="`var(--ion-color-${item.tone})`" fill="none">
        <polyline
          v-if="item.values.length > 1"
          :points="item.values.map((value, index) => `${columnX(index)},${yFor(value)}`).join(' ')"
          :stroke-width="item.emphasis ? 3 : 2"
          :stroke-opacity="item.muted ? 0.25 : 1"
          vector-effect="non-scaling-stroke"
          stroke-linejoin="round"
          stroke-linecap="round"
        />
        <line
          v-for="(value, index) in item.values"
          :key="index"
          :x1="columnX(index)"
          :x2="columnX(index)"
          :y1="yFor(value)"
          :y2="yFor(value)"
          :stroke-width="index === selectedIndex ? 9 : 6"
          :stroke-opacity="item.muted ? 0.25 : 1"
          vector-effect="non-scaling-stroke"
          stroke-linecap="round"
        />
      </g>
      <rect
        v-for="(week, index) in weeks"
        :key="week"
        class="hit"
        :x="columnX(index) - columnWidth / 2"
        y="0"
        :width="columnWidth"
        :height="height"
        fill="transparent"
        @click="emit('select', index)"
      />
    </svg>
    <div class="axis-weeks">
      <ion-note v-for="(week, index) in weeks" :key="week" :color="index === selectedIndex ? 'dark' : 'medium'">
        {{ showWeekLabel(index) ? week : "" }}
      </ion-note>
    </div>
  </div>
</template>

<script setup lang="ts">
import { IonNote } from "@ionic/vue";
import { computed } from "vue";
import { axisCeiling } from "@/utils/inventoryReports";

export interface ChartSeries {
  key: string;
  values: number[];
  tone: string;
  emphasis?: boolean;
  muted?: boolean;
}

const props = withDefaults(defineProps<{
  weeks: string[];
  series: ChartSeries[];
  selectedIndex: number | null;
  label: string;
  height?: number;
}>(), { height: 160 });

const emit = defineEmits<{ (e: "select", index: number): void }>();

const inset = 8;

const maxValue = computed(() => {
  const highlighted = props.series.filter((item) => !item.muted);
  const scaled = highlighted.length ? highlighted : props.series;
  const max = Math.max(0, ...scaled.flatMap((item) => item.values));

  return axisCeiling(max);
});

const ticks = computed(() => [0, 0.25, 0.5, 0.75, 1].map((fraction) => maxValue.value * fraction));
const columnWidth = computed(() => (props.weeks.length ? 100 / props.weeks.length : 100));

function columnX(index: number) {
  return columnWidth.value * index + columnWidth.value / 2;
}

function yFor(value: number) {
  const inner = props.height - inset * 2;
  const fraction = maxValue.value ? Math.min(1, Math.max(0, value / maxValue.value)) : 0;

  return props.height - inset - fraction * inner;
}

function showWeekLabel(index: number) {
  const step = Math.max(1, Math.ceil(props.weeks.length / 8));

  return (props.weeks.length - 1 - index) % step === 0;
}

function formatNumber(value: number) {
  return Math.round(value).toLocaleString();
}
</script>

<style scoped>
.axis-max {
  display: block;
  margin-bottom: var(--spacer-2xs);
}

.plot {
  display: block;
}

.hit {
  cursor: pointer;
}

.axis-weeks {
  display: flex;
  margin-top: var(--spacer-2xs);
}

.axis-weeks ion-note {
  flex: 1 1 0;
  text-align: center;
  font-size: 0.75rem;
}
</style>
