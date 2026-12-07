<template>
  <ion-card v-if="sizes.length">
    <ion-card-header>
      <ion-card-title>{{ t("Available stock by size") }}</ion-card-title><ion-card-subtitle>
        {{
          t("A dash means no recorded balance. Highlighted zeroes identify sizes that sold locally.")
        }}
      </ion-card-subtitle>
    </ion-card-header>
    <ion-card-content class="size-run">
      <table>
        <thead>
          <tr>
            <th scope="col">
              {{ t("Store") }}
            </th>
            <th v-for="size in sizes" :key="size" scope="col">
              {{ size }}
            </th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="p in positions" :key="p.store.facilityId">
            <th scope="row">
              {{ p.store.facilityName || p.store.facilityId }}
            </th>
            <td v-for="size in sizes" :key="size">
              <ion-badge v-if="p.broken.includes(size)" color="warning">
                {{ p.bySize[size] }}
              </ion-badge><span v-else>{{ p.bySize[size] ?? "—" }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </ion-card-content>
  </ion-card>
</template>
<script setup lang="ts">
import { translate as t } from "@common";
import { IonBadge, IonCard, IonCardContent, IonCardHeader, IonCardSubtitle, IonCardTitle } from "@ionic/vue";
import { computed } from "vue";
import type { Position } from "@/utils/transferPlanning";

const props = defineProps<{ positions: Position[] }>();
const sizes = computed(() =>
  [...new Set(props.positions.flatMap((p) => Object.keys(p.bySize)))].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })));
</script>
<style scoped>
.size-run {
  overflow-x: auto;
}
table {
  width: 100%;
}
th,
td {
  padding: var(--spacer-xs, 0.4rem);
  text-align: center;
  white-space: nowrap;
}
th:first-child {
  text-align: start;
}
</style>
