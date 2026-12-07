<template>
  <ion-accordion-group>
    <ion-accordion value="metrics">
      <ion-item slot="header">
        <ion-label>{{ t("How planning metrics are calculated") }}</ion-label>
      </ion-item>
      <div slot="content" class="ion-padding">
        <p>
          {{
            t(
              "Weeks of supply divides available units by average weekly local POS units sold. Sell-through divides net local units sold by opening on-hand plus receipts and nonlocal returns."
            )
          }}
        </p>
        <p>
          {{
            t(
              "A broken size sold locally during the period and has no available units today. A dash means supply, demand or movement history does not support a reliable rate."
            )
          }}
        </p>
        <p>
          {{
            t(
              "The planner compares each SKU’s reorder point with stock on hand plus confirmed inbound. For a broken size with no reorder point shortage, the target is one week of local sales. The source keeps the greatest of its reorder point, one unit, or one week of local sales."
            )
          }}
        </p>
        <p>{{ t("Confirmed inbound includes outstanding units on approved purchase and transfer lines, after cancellations and receipts. Expected customer returns are shown separately until received.") }}</p>
      </div>
    </ion-accordion>
  </ion-accordion-group>
</template>
<script setup lang="ts">
import { translate as t } from "@common";
import { IonAccordion, IonAccordionGroup, IonItem, IonLabel } from "@ionic/vue";
</script>
