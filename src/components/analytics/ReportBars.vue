<template>
  <ion-list>
    <ion-item
      v-for="row in rows"
      :key="row.id"
      :button="interactive"
      :detail="interactive"
      :data-testid="testPrefix ? testPrefix + row.id : undefined"
      @click="interactive && emit('drillDown', row.id)"
    >
      <ion-label class="ion-text-wrap">
        {{ row.label }}
        <p>{{ row.summary }}</p>
        <svg v-if="row.bars.length" viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
          <rect width="100" height="8" fill="var(--ion-color-light)" />
          <rect
            v-for="(bar, index) in positions(row)"
            :key="index"
            :x="bar.x"
            :width="bar.width"
            height="8"
            :fill="'var(--ion-color-' + bar.color + ')'"
          />
          <line v-if="diverging" x1="50" x2="50" y1="0" y2="8" stroke="var(--ion-color-medium)" vector-effect="non-scaling-stroke" />
        </svg>
      </ion-label>
    </ion-item>
  </ion-list>
</template>
<script setup lang="ts">
import { IonItem, IonLabel, IonList } from "@ionic/vue";
import { computed } from "vue";

export interface ChartRow {
  id: string;
  label: string;
  summary: string;
  bars: { value: number; color: string }[];
}
const props = defineProps<{ rows: ChartRow[]; maximum?: number; diverging?: boolean; interactive?: boolean; testPrefix?: string }>();
const emit = defineEmits<{ drillDown: [string] }>();
const scale = computed(() =>
  props.maximum ||
    props.rows.reduce(
      (max, row) =>
        Math.max(max, props.diverging ? Math.max(0, ...row.bars.map((b) => b.value)) : row.bars.reduce((s, b) => s + b.value, 0)),
      1
    ));
function positions(row: ChartRow) {
  let start = 0;

  return row.bars.map((bar, i) => {
    const width = ((props.diverging ? 50 : 100) * bar.value) / scale.value;
    const x = props.diverging ? (i === 0 ? 50 - width : 50) : start;
    start += width;

    return { x, width, color: bar.color };
  });
}
</script>
<style scoped>
svg {
  display: block;
  width: 100%;
  height: 8px;
  margin-block-start: var(--spacer-xs);
}
</style>
