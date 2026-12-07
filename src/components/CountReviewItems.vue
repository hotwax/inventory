<template>
  <ion-accordion-group>
    <DynamicScroller :items="items" key-field="productId" :buffer="200" class="virtual-list" :min-item-size="120">
      <template #default="{ item, index, active }">
        <DynamicScrollerItem :item="item" :index="index" :active="active">
          <ion-accordion :value="item.productId" @click="emit('selectProduct', item.productId)">
            <div slot="header" class="list-item count-item-rollup">
              <div class="item-key">
                <slot name="selection" :item="item" />
                <ion-item lines="none">
                  <ion-thumbnail slot="start">
                    <Image :src="item.detailImageUrl" />
                  </ion-thumbnail>
                  <ion-label>
                    <h2>{{ item.primaryId || item.internalName }}</h2>
                    <p>{{ item.secondaryId }}</p>
                  </ion-label>
                </ion-item>
              </div>
              <ion-label class="stat">
                {{ item.quantity ?? '-' }}/{{ (closed ? item.systemQuantity : item.systemQuantityOnHand) ?? '-' }}
                <p>{{ translate("counted/systemic") }}</p>
              </ion-label>
              <ion-label class="stat">
                {{ closed ? item.varianceQuantity : item.proposedVarianceQuantity }}
                <p>{{ translate("variance") }}</p>
              </ion-label>
              <slot v-if="!item.decisionOutcomeEnumId" name="actions" :item="item" />
              <ion-badge v-else-if="showDecision" :color="item.decisionOutcomeEnumId === 'APPLIED' ? (closed ? 'primary' : 'success') : 'danger'">
                {{ item.decisionOutcomeEnumId === "APPLIED" ? translate("Accepted") : translate("Rejected") }}
              </ion-badge>
            </div>
            <div slot="content" @click.stop>
              <ion-list v-if="sessions === null">
                <ion-item v-for="n in item.numberOfSessions" :key="n">
                  <ion-avatar slot="start">
                    <ion-skeleton-text animated />
                  </ion-avatar>
                  <ion-label><ion-skeleton-text animated /></ion-label>
                </ion-item>
              </ion-list>
              <div v-for="session in sessions" v-else :key="session.inventoryCountImportId" class="list-item count-item" :data-testid="`${prefix}-session-item-${session.inventoryCountImportId}`">
                <ion-item lines="none">
                  <ion-icon slot="start" :icon="personCircleOutline" />
                  <ion-label>
                    {{ session.countImportName || "-" }}
                    <p>{{ session.uploadedByUserLogin }}</p>
                  </ion-label>
                </ion-item>
                <ion-label>{{ session.counted }}<p>{{ translate("counted") }}</p></ion-label>
                <ion-label>{{ commonUtil.getDateTimeWithOrdinalSuffix(session.createdDate) }}<p>{{ translate("started") }}</p></ion-label>
                <ion-label>{{ commonUtil.getDateTimeWithOrdinalSuffix(session.lastUpdatedAt) }}<p>{{ translate("last updated") }}</p></ion-label>
                <ion-button v-if="!closed" fill="clear" color="medium" :aria-label="translate('Last Counted')" @click="emit('sessionMenu', $event, session, item)">
                  <ion-icon slot="icon-only" :icon="ellipsisVerticalOutline" />
                </ion-button>
              </div>
            </div>
          </ion-accordion>
        </DynamicScrollerItem>
      </template>
    </DynamicScroller>
  </ion-accordion-group>
</template>

<script setup lang="ts">
import { commonUtil, translate } from "@common";
import { IonAccordion, IonAccordionGroup, IonAvatar, IonBadge, IonButton, IonIcon, IonItem, IonLabel, IonList, IonSkeletonText, IonThumbnail } from "@ionic/vue";
import { ellipsisVerticalOutline, personCircleOutline } from "ionicons/icons";
import { DynamicScroller, DynamicScrollerItem } from "vue-virtual-scroller";
import Image from "@/components/Image.vue";

defineProps<{ items: any[]; sessions: any[] | null; prefix: string; closed?: boolean; showDecision?: boolean }>();
const emit = defineEmits<{
  selectProduct: [productId: string];
  sessionMenu: [event: Event, session: any, item: any];
}>();
</script>

<style scoped>
.list-item.count-item-rollup {
  --columns-desktop: 5;
  border-top : 1px solid var(--ion-color-medium);
}

.list-item > ion-item {
  width: 100%;
}

.list-item.count-item {
  --columns-desktop: 5;
}

.list-item .item-key {
  padding-inline-start: var(--spacer-sm);
  display: flex;
  flex-wrap: nowrap;
  align-items: center;
  justify-self: stretch;
}

.item-key ion-item {
  flex: 1;
}

.virtual-list {
  display: block;
  width: 100%;
  max-height: calc(100vh - 260px);
  overflow-y: auto;
}

.virtual-list ion-item {
  --min-height: 64px;
  border-bottom: 1px solid var(--ion-color-light);
}
</style>
