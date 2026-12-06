<template>
  <ion-card>
    <ion-card-header>
      <ion-card-title>{{ t("Store transfer network") }}</ion-card-title><ion-card-subtitle>{{ styleName }}</ion-card-subtitle>
    </ion-card-header>
    <ion-card-content>
      <p>{{ t("{connected} of {total} stores exchanged {units} units.", networkSummary) }}</p>
      {{
        t(
          "Larger circles mean more available stock. Thicker lines mean more units shipped in both directions between stores across all products in the last four complete weeks. Zoom in to separate nearby stores."
        )
      }}
    </ion-card-content>
    <div ref="host" class="network-map" role="region" :aria-label="t('Store transfer map')" />
    <ion-item>
      <ion-select v-model="focus" :label="t('Inspect store')" interface="popover">
        <ion-select-option value="">
          {{ t("All stores") }}
        </ion-select-option>
        <ion-select-option v-for="n in nodes" :key="n.id" :value="n.id">
          {{ n.name }}
        </ion-select-option>
      </ion-select>
    </ion-item>
    <ion-item v-if="selected">
      <ion-label class="ion-text-wrap">
        {{ selected.name }}
        <p>{{ t("Available units") }} {{ stock.get(selected.id) ?? t("Unknown") }}</p>
        <p>{{ t("Connected stores") }} {{ partners }}</p>
        <p v-if="!selected.coordinates">
          {{ t("No mapped US address") }}
        </p>
      </ion-label>
    </ion-item>
    <ion-list>
      <ion-list-header>
        <ion-label>{{ t("Shipped routes") }}</ion-label>
      </ion-list-header>
      <ion-item v-for="l in visibleLanes" :key="l.from + '/' + l.to">
        <ion-label class="ion-text-wrap">
          {{ names.get(l.from) }} → {{ names.get(l.to) }}
        </ion-label><ion-note slot="end">
          {{ l.units === 1 ? t("1 unit") : t("{count} units", { count: l.units }) }}
        </ion-note>
      </ion-item>
      <ion-item v-if="!visibleLanes.length">
        <ion-label>{{ t("No transfers shipped between these stores in this period.") }}</ion-label>
      </ion-item>
    </ion-list>
  </ion-card>
</template>
<script setup lang="ts">
import { translate as t } from "@common";
import {
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonNote,
  IonSelect,
  IonSelectOption,
} from "@ionic/vue";
import * as L from "leaflet";
import "leaflet/dist/leaflet.css";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import states from "@/assets/us-states.json";
import type { Lane, MapNode } from "@/composables/useTransferNetwork";

const props = defineProps<{ nodes: MapNode[]; lanes: Lane[]; stock: Map<string, number | null>; styleName: string }>();
const host = ref<HTMLElement>(),
  focus = ref("");
const selected = computed(() => props.nodes.find((n) => n.id === focus.value));

const names = computed(() => new Map(props.nodes.map((n) => [n.id, n.name])));
const visibleLanes = computed(() => props.lanes.filter((l) => !focus.value || l.from === focus.value || l.to === focus.value));
const networkSummary = computed(() => ({
  connected: new Set(props.lanes.flatMap((l) => [l.from, l.to])).size,
  total: props.nodes.length,
  units: props.lanes.reduce((n, l) => n + l.units, 0),
}));
const partners = computed(() => new Set(visibleLanes.value.map((l) => (l.from === focus.value ? l.to : l.from))).size);
let map: L.Map | undefined, layer: L.LayerGroup | undefined, observer: ResizeObserver | undefined;
function frame() {
  if(!map) {
    return;
  }
  if(selected.value?.coordinates) {
    map.setView(selected.value.coordinates, 13);

    return;
  }
  const points = props.nodes.flatMap((n) => (n.coordinates ? [n.coordinates] : []));
  if(points.length) {
    map.fitBounds(L.latLngBounds(points).pad(0.2), { maxZoom: 11 });
  }
}
function draw() {
  if(!layer) {
    return;
  }
  layer.clearLayers();
  const coords = new Map(props.nodes.map((n) => [n.id, n.coordinates]));
  const links = new Map<string, { from: string; to: string; units: number }>();
  for(const lane of visibleLanes.value) {
    const [from, to] = [lane.from, lane.to].sort();
    const id = JSON.stringify([from, to]);
    const total = links.get(id) ?? { from, to, units: 0 };
    total.units += lane.units;
    links.set(id, total);
  }
  const max = Math.max(1, ...[...links.values()].map((l) => l.units));
  for(const l of links.values()) {
    const from = coords.get(l.from),
      to = coords.get(l.to);
    if(!from || !to) {
      continue;
    }
    const text = document.createElement("span");
    text.textContent = t("{first} ↔ {second}: {count} units", { first: names.value.get(l.from), second: names.value.get(l.to), count: l.units });
    L.polyline([from, to], { color: "#4875ac", weight: 1 + 7 * Math.sqrt(l.units / max), opacity: 0.65 })
      .bindTooltip(text)
      .addTo(layer);
  }
  const peak = Math.max(1, ...[...props.stock.values()].map((v) => v ?? 0));
  for(const n of props.nodes) {
    if(!n.coordinates) {
      continue;
    }
    const units = props.stock.get(n.id);
    const marker = L.circleMarker(n.coordinates, {
      radius: 5 + 17 * Math.sqrt((units ?? 0) / peak),
      color: "#234665",
      weight: 2,
      fillColor: units == null ? "#aaa" : units > 0 ? "#36a59a" : "#fff",
      fillOpacity: 0.85,
    }).addTo(layer);
    const text = document.createElement("span");
    text.textContent = [n.name, t("Available units"), units ?? t("Unknown")].join(" ");
    marker.bindTooltip(text);
    marker.on("click", () => {
      focus.value = n.id;
    });
  }
}
onMounted(() => {
  if(!host.value) {
    return;
  }
  map = L.map(host.value, { zoomSnap: 0.25, minZoom: 2, maxZoom: 17, scrollWheelZoom: false, attributionControl: false }).setView([38, -97], 4);
  L.geoJSON(states as Parameters<typeof L.geoJSON>[0], {
    interactive: false,
    style: { color: "#8995a0", weight: 1, fillColor: "#e5e9ed", fillOpacity: 1 },
  }).addTo(map);
  layer = L.layerGroup().addTo(map);
  draw();
  frame();
  observer = new ResizeObserver(() => {
    if(host.value?.clientWidth && host.value.clientHeight) {
      map?.invalidateSize();
      frame();
    }
  });
  observer.observe(host.value);
});
watch([() => props.stock, visibleLanes, () => props.nodes], draw);
watch(focus, frame);
onBeforeUnmount(() => {
  observer?.disconnect();
  map?.remove();
});
</script>
<style scoped>
.network-map {
  height: clamp(280px, 40vh, 460px);
  isolation: isolate;
}
</style>
