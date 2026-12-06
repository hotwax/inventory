<template>
  <ion-card>
    <ion-card-header>
      <ion-card-title>{{ t("Sell-through and weeks of supply") }}</ion-card-title>
      <ion-card-subtitle>{{ t("Styles high on the left are selling through with little stock remaining.") }}</ion-card-subtitle>
    </ion-card-header>
    <ion-card-content>
      <svg
        v-if="points.length"
        class="comparison"
        viewBox="0 0 500 145"
        role="img"
        :aria-label="t('Sell-through by weeks of supply for the filtered style and store combinations')"
      >
        <g v-for="tick in [0, 50, 100]" :key="tick">
          <line x1="48" x2="482" :y1="110 - tick * 0.94" :y2="110 - tick * 0.94" stroke="var(--ion-color-light-shade)" />
          <text x="41" :y="114 - tick * 0.94" text-anchor="end" fill="currentColor">{{ tick }}%</text>
        </g>
        <text v-for="tick in [0, 4, 8, 12]" :key="tick" :x="48 + tick * 36" y="133" text-anchor="middle" fill="currentColor">
          {{ tick === 12 ? "12+" : tick }}
        </text>
        <circle
          v-for="p in points"
          :key="p.id"
          :cx="p.x"
          :cy="p.y"
          :r="p.broken ? 4 : 2.7"
          :fill="p.broken ? 'var(--ion-color-warning)' : 'var(--ion-color-primary)'"
          :stroke="p.broken ? 'var(--ion-color-dark)' : 'none'"
          stroke-width="0.75"
        >
          <title>{{ p.label }}</title>
        </circle>
      </svg>
      <p v-if="points.length">
        {{ t("Horizontal axis shows weeks of supply. Outlined points have broken sizes. Only positions with both rates are plotted.") }}
      </p>
      <p v-else>
        {{ t("No positions have both a known sell-through and weeks of supply.") }}
      </p>
    </ion-card-content>
  </ion-card>
</template>
<script setup lang="ts">
import { translate as t } from "@common";
import { IonCard, IonCardContent, IonCardHeader, IonCardSubtitle, IonCardTitle } from "@ionic/vue";
import { computed } from "vue";
import type { Position, Style } from "@/utils/transferPlanning";

const props = defineProps<{ rows: { style: Style; pos: Position }[] }>();
const points = computed(() =>
  props.rows
    .flatMap(({ style, pos }) =>
      pos.weeks == null || pos.sellThrough == null
        ? []
        : [
          {
            id: style.id + pos.store.facilityId,
            label: [
              style.name,
              pos.store.facilityName || pos.store.facilityId,
              t("{weeks} weeks, {percent}% sell-through", { weeks: pos.weeks.toFixed(1), percent: Math.round(pos.sellThrough * 100) }),
            ].join(", "),
            x: 48 + Math.min(12, pos.weeks) * 36,
            y: 110 - pos.sellThrough * 94,
            broken: pos.broken.length > 0,
          },
        ])
    .sort((a, b) => Number(a.broken) - Number(b.broken)));
</script>
<style scoped>
.comparison {
  display: block;
  width: 100%;
  max-height: 200px;
}
</style>
