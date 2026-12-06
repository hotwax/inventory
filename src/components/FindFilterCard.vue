<template>
  <ion-card>
    <ion-card-content class="find-controls">
      <ion-searchbar
        :value="draft"
        :placeholder="placeholder"
        :aria-label="placeholder"
        :data-testid="searchTestId"
        @ion-input="scheduleSearch($event.detail.value || '')"
        @keyup.enter="submit"
      />
      <div class="find-filters">
        <slot />
      </div>
      <ion-button class="clear-filters" fill="clear" size="small" @click="clearFilters">
        {{ translate('Clear filters') }}
      </ion-button>
    </ion-card-content>
  </ion-card>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonButton, IonCard, IonCardContent, IonSearchbar } from "@ionic/vue";
import { onBeforeUnmount, ref, watch } from "vue";

const props = defineProps<{ modelValue: string; placeholder: string; searchTestId: string; debounceMs?: number }>();
const emit = defineEmits<{ search: [value: string]; clear: [] }>();
const draft = ref(props.modelValue);
let timer: ReturnType<typeof setTimeout>;

watch(() => props.modelValue, value => {
  draft.value = value;
});

function submit() {
  clearTimeout(timer);
  if(draft.value !== props.modelValue) {emit("search", draft.value);}
}

function scheduleSearch(value: string) {
  draft.value = value;
  clearTimeout(timer);
  if(props.debounceMs === 0) {submit();} else {timer = setTimeout(submit, props.debounceMs ?? 300);}
}

function clearFilters() {
  clearTimeout(timer);
  draft.value = "";
  emit("clear");
}

onBeforeUnmount(() => clearTimeout(timer));
</script>

<style scoped>
.find-controls {
  display: flex;
  flex-direction: column;
  gap: var(--spacer-sm);
  padding: var(--spacer-sm);
}

.find-filters {
  display: grid;
  gap: var(--spacer-sm);
  grid-template-columns: repeat(auto-fill, minmax(min(16rem, 100%), 1fr));
}

.find-filters > :deep(*) {
  min-width: 0;
}

.find-filters :deep(.lookup-filter) {
  display: flex;
  align-items: center;
}

.find-filters :deep(.lookup-filter > ion-item) {
  flex: 1;
  min-width: 0;
}

.find-filters :deep(ion-select) {
  width: 100%;
  max-width: none;
}

.clear-filters {
  align-self: flex-end;
}
</style>
