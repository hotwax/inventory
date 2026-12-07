<template>
  <ion-list class="field-mappings">
    <template v-for="group in groups" :key="group.label">
      <ion-item-divider color="light">
        <ion-label>{{ translate(group.label) }}</ion-label>
      </ion-item-divider>
      <ion-item v-for="[key, field] in group.fields" :key="key">
        <ion-select v-model="mapping[key]" :data-testid="`bulk-field-select-${key}`" interface="popover" :disabled="!columns.length" :placeholder="translate('Select')">
          <ion-label slot="label" class="ion-text-wrap">
            {{ translate(field.label) }}
            <p>{{ field.description }}</p>
          </ion-label>
          <ion-select-option v-if="key === skippableField" value="skip">
            {{ translate("Skip") }}
          </ion-select-option>
          <ion-select-option v-for="column in columns" :key="column" :value="column">
            {{ column }}
          </ion-select-option>
        </ion-select>
      </ion-item>
    </template>
  </ion-list>
</template>

<script setup lang="ts">
import { translate } from "@common";
import { IonItem, IonItemDivider, IonLabel, IonList, IonSelect, IonSelectOption } from "@ionic/vue";
import { computed } from "vue";
import type { CsvField } from "@/composables/useCsvUpload";

const props = defineProps<{ fields: Record<string, CsvField>; columns: string[]; skippableField?: string }>();
const mapping = defineModel<Record<string, string>>({ required: true });
const groups = computed(() => [
  { label: "Required", fields: Object.entries(props.fields).filter(([, field]) => field.required) },
  { label: "Optional", fields: Object.entries(props.fields).filter(([, field]) => !field.required) },
]);
</script>

<style scoped>
.field-mappings {
  border: 1px solid var(--ion-color-medium);
  border-radius: 8px;
  margin-block: var(--spacer-lg);
}

.field-mappings ion-select::part(label) {
  max-width: 80%;
}

.field-mappings ion-select.select-disabled::part(placeholder), .field-mappings ion-select.select-disabled::part(icon) {
  opacity: .3;
}

.field-mappings ion-select ion-label {
  padding-block: var(--spacer-xs)
}

.field-mappings ion-item ion-label[slot="label"], .field-mappings ion-item ion-select.select-disabled {
  opacity: 1;
}

</style>
