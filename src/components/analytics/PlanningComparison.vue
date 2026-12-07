<template>
  <ion-card>
    <ion-card-header>
      <ion-card-title>{{ t("Sell-through and weeks of supply") }}</ion-card-title>
      <ion-card-subtitle>{{ t("Styles high on the left are selling through with little stock remaining.") }}</ion-card-subtitle>
    </ion-card-header>
    <ion-card-content>
      <template v-if="points.length">
        <div class="plot-area">
          <svg
            class="comparison"
            role="img"
            :aria-label="t('Sell-through by weeks of supply for the filtered style and store combinations')"
          >
            <defs>
              <path :id="brokenMarker" d="M0 -5.5 5.5 0 0 5.5 -5.5 0Z" fill="var(--ion-color-primary-shade)" />
              <circle :id="otherMarker" r="3.5" fill="none" stroke="var(--ion-color-dark)" stroke-width="1.75" />
            </defs>
            <g fill="var(--ion-color-dark)">
              <text x="0" y="0" dy="-1.2em">{{ t("Sell-through") }}</text>
              <text x="50%" y="100%" dy="2.8em" text-anchor="middle">{{ t("Weeks of supply") }}</text>
              <g v-for="tick in [0, 50, 100]" :key="tick">
                <line x2="100%" :y1="percentY(tick)" :y2="percentY(tick)" stroke="var(--ion-color-medium-shade)" :stroke-dasharray="tick ? '2 4' : undefined" />
                <text dx="-8" :y="percentY(tick)" dy=".35em" text-anchor="end">{{ tick }}%</text>
              </g>
              <g v-for="tick in [0, 4, 8, 12]" :key="tick">
                <line :x1="weeksX(tick)" :x2="weeksX(tick)" y2="100%" stroke="var(--ion-color-medium-shade)" :stroke-dasharray="tick ? '2 4' : undefined" />
                <text :x="weeksX(tick)" y="100%" dy="1.3em" text-anchor="middle">{{ tick === 12 ? "12+" : tick }}</text>
              </g>
            </g>
            <g v-for="p in points" :key="p.id">
              <title>{{ p.label }}</title>
              <use :href="p.broken ? '#' + brokenMarker : '#' + otherMarker" :x="p.x" :y="p.y" />
            </g>
          </svg>
        </div>
        <div class="legend">
          <span><svg aria-hidden="true" width="16" height="16" viewBox="-8 -8 16 16"><use :href="'#' + brokenMarker" /></svg>{{ t("Broken size") }}</span>
          <span><svg aria-hidden="true" width="16" height="16" viewBox="-8 -8 16 16"><use :href="'#' + otherMarker" /></svg>{{ t("No broken sizes") }}</span>
        </div>
        <p>{{ t("Each point represents a style at one store with both measures available.") }}</p>
      </template>
      <p v-else>
        {{ t("No positions have both a known sell-through and weeks of supply.") }}
      </p>
    </ion-card-content>
  </ion-card>
</template>
<script setup lang="ts">
import { translate as t } from "@common";
import { IonCard, IonCardContent, IonCardHeader, IonCardSubtitle, IonCardTitle } from "@ionic/vue";
import { computed, useId } from "vue";
import type { Position, Style } from "@/utils/transferPlanning";

const props = defineProps<{ rows: { style: Style; pos: Position }[] }>();
const brokenMarker = useId(), otherMarker = useId();
const percentY = (percent: number) => `${100 - percent}%`;
const weeksX = (weeks: number) => `${Math.min(12, weeks) / 12 * 100}%`;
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
            x: weeksX(pos.weeks),
            y: percentY(pos.sellThrough * 100),
            broken: pos.broken.length > 0,
          },
        ])
    .sort((a, b) => Number(a.broken) - Number(b.broken)));
</script>
<style scoped>
.plot-area { padding: 2rem 1.25rem 3.25rem 3.25rem; }
.comparison { display: block; width: 100%; height: clamp(9rem, 16vw, 13rem); overflow: visible; }
.legend { display: flex; flex-wrap: wrap; gap: var(--spacer-base); margin-bottom: var(--spacer-xs); }
.legend span { display: inline-flex; align-items: center; gap: var(--spacer-xs); }
</style>
