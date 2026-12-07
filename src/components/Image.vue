<template>
  <img :src="url" alt="" data-testid="image-component" @error="useFallback">
</template>

<script setup lang="ts">
import { computed } from "vue";
import defaultImageUrl from "@/assets/images/defaultImage.png";

const props = defineProps<{ src?: string }>();
const url = computed(() => {
  if(!props.src) {return defaultImageUrl;}
  if(props.src.startsWith("http") || props.src.includes("assets/")) {return props.src;}

  return (import.meta.env.VITE_RESOURCE_URL || "") + props.src;
});

function useFallback(event: Event) {
  const image = event.currentTarget as HTMLImageElement;
  if(image.getAttribute("src") !== defaultImageUrl) {image.src = defaultImageUrl;}
}
</script>
