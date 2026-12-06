<template>
  <ion-page>
    <ion-header>
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button data-testid="settings-menu-btn" />
        </ion-buttons>
        <ion-title data-testid="store-permissions-page-title">
          {{ translate("Store permissions") }}
        </ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="permission-cards">
        <ion-card data-testid="store-permissions-view-card">
          <ion-item button detail lines="full" :router-link="'/tabs/count'" data-testid="store-permissions-view-item">
            <ion-icon size="medium" :icon="storefrontOutline" class="ion-margin-end" />
            <ion-label data-testid="store-permissions-view-label">
              {{ translate("Store View") }}
            </ion-label>
          </ion-item>
        </ion-card>
      </div>
      <ion-item v-if="syncError" lines="none">
        <ion-label>{{ translate("Could not refresh security groups.") }}</ion-label>
        <ion-button slot="end" fill="clear" @click="refreshPermissions">
          {{ translate("Retry") }}
        </ion-button>
      </ion-item>
      <div v-if="records.length" class="permission-cards">
        <ion-card v-for="permission in permissionCards" :key="permission.id" :data-testid="'store-permissions-card-' + permission.id">
          <ion-card-header :data-testid="'store-permissions-header-' + permission.id">
            <ion-card-title :data-testid="'store-permissions-title-' + permission.id">
              {{ translate(permission.title) }}
            </ion-card-title>
          </ion-card-header>
          <ion-card-content :data-testid="'store-permissions-content-' + permission.id">
            <p :data-testid="'store-permissions-desc-' + permission.id">
              {{ translate(permission.description) }}
            </p>
          </ion-card-content>
          <ion-list :data-testid="'store-permissions-list-' + permission.id">
            <ion-item-divider color="light" :data-testid="'store-permissions-divider-' + permission.id">
              <ion-label :data-testid="'store-permissions-divider-label-' + permission.id">
                {{ translate('Security groups') }}
              </ion-label>
              <ion-button v-if="(activeGroupsByPermission[permission.id] || []).length" slot="end" fill="clear" size="small" :data-testid="'store-permissions-add-btn-small-' + permission.id" @click="openSelectGroupsModal(permission)">
                {{ translate('Add') }}
                <ion-icon slot="end" :icon="addCircleOutline" />
              </ion-button>
            </ion-item-divider>
            <ion-button v-if="!(activeGroupsByPermission[permission.id] || []).length" fill="outline" expand="block" class="ion-margin" :data-testid="'store-permissions-add-group-btn-' + permission.id" @click="openSelectGroupsModal(permission)">
              <ion-icon slot="start" :icon="addOutline" />
              {{ translate('Add security group') }}
            </ion-button>

            <ion-item button :data-testid="'store-permissions-history-item-' + permission.id" @click="openHistory(permission)">
              <ion-label :data-testid="'store-permissions-history-label-' + permission.id">
                {{ translate('View history') }}
              </ion-label>
              <ion-icon slot="end" :icon="timeOutline" />
            </ion-item>

            <ion-item v-for="group in activeGroupsByPermission[permission.id]" :key="group.groupId + '-' + group.fromDate" :data-testid="'store-permissions-active-group-item-' + permission.id + '-' + group.groupId">
              <ion-label :data-testid="'store-permissions-active-group-label-' + permission.id + '-' + group.groupId">
                <span :data-testid="'store-permissions-active-group-name-' + permission.id + '-' + group.groupId">{{ group.groupName || group.groupId }}</span>
                <p :data-testid="'store-permissions-active-group-id-' + permission.id + '-' + group.groupId">
                  {{ group.groupId }}
                </p>
              </ion-label>
              <ion-button slot="end" color="medium" fill="clear" :data-testid="'store-permissions-active-group-actions-btn-' + permission.id + '-' + group.groupId" @click="openGroupActionsPopover(permission.id, group, $event)">
                <ion-icon slot="icon-only" :icon="ellipsisVerticalOutline" />
              </ion-button>
            </ion-item>
          </ion-list>
        </ion-card>
      </div>

      <ion-item v-else-if="!syncError" lines="none">
        <ion-label>{{ translate("Loading security groups…") }}</ion-label>
      </ion-item>

      <!-- History modal -->
      <ion-modal :is-open="isHistoryModalOpen" data-testid="store-permissions-history-modal" @did-dismiss="closeHistoryModal">
        <ion-header data-testid="store-permissions-history-modal-header">
          <ion-toolbar data-testid="store-permissions-history-modal-toolbar">
            <ion-buttons slot="start">
              <ion-button :aria-label="translate('Close')" data-testid="store-permissions-history-modal-close-btn" @click="closeHistoryModal">
                <ion-icon slot="icon-only" :icon="closeOutline" />
              </ion-button>
            </ion-buttons>
            <ion-title data-testid="store-permissions-history-modal-title">
              {{ translate("Security group history") }}
              <template v-if="historyPermissionTitle">
                - {{ historyPermissionTitle }}
              </template>
            </ion-title>
          </ion-toolbar>
        </ion-header>

        <ion-content data-testid="store-permissions-history-modal-content">
          <ion-list v-if="historyRecords.length" data-testid="store-permissions-history-list">
            <ion-item v-for="record in historyRecords" :key="`${record.groupId}-${record.fromDate}`" :data-testid="'store-permissions-history-item-' + record.groupId">
              <ion-label data-testid="store-permissions-history-item-label">
                {{ record.groupName || record.groupId }}
                <p>{{ record.groupId }}</p>
              </ion-label>
              <ion-note slot="end" data-testid="store-permissions-history-item-note">
                {{ getDateTime(record.fromDate) }}
                -
                {{
                  record.thruDate ? getDateTime(record.thruDate) : translate("Current")
                }}
              </ion-note>
            </ion-item>
          </ion-list>
          <div v-else class="empty-state" data-testid="store-permissions-history-empty-state">
            <p>{{ translate("No history found.") }}</p>
          </div>
        </ion-content>
      </ion-modal>

      <!-- Select security groups modal -->
      <ion-modal :is-open="isSelectGroupsModalOpen" data-testid="store-permissions-select-groups-modal" @did-dismiss="closeSelectGroupsModal">
        <ion-header data-testid="store-permissions-select-groups-modal-header">
          <ion-toolbar data-testid="store-permissions-select-groups-modal-toolbar">
            <ion-buttons slot="start">
              <ion-button :aria-label="translate('Close')" data-testid="store-permissions-select-groups-modal-close-btn" @click="closeSelectGroupsModal">
                <ion-icon slot="icon-only" :icon="closeOutline" />
              </ion-button>
            </ion-buttons>
            <ion-title data-testid="store-permissions-select-groups-modal-title">
              {{ translate("Select security groups") }}
            </ion-title>
          </ion-toolbar>
        </ion-header>

        <ion-content data-testid="store-permissions-select-groups-modal-content">
          <ion-searchbar v-model="modalQuery" :placeholder="translate('Search security groups')" data-testid="store-permissions-select-groups-modal-searchbar" />

          <template v-if="filteredSecurityGroups.length">
            <ion-list data-testid="store-permissions-select-groups-modal-list">
              <ion-item v-for="securityGroup in filteredSecurityGroups" :key="securityGroup.groupId" :data-testid="'store-permissions-select-groups-modal-item-' + securityGroup.groupId">
                <ion-checkbox :checked="isGroupSelected(securityGroup.groupId)" :data-testid="'store-permissions-select-groups-modal-checkbox-' + securityGroup.groupId" @ion-change="toggleGroupSelection(securityGroup)">
                  <ion-label :data-testid="'store-permissions-select-groups-modal-label-' + securityGroup.groupId">
                    {{ securityGroup.groupName || securityGroup.groupId }}
                    <p>{{ securityGroup.groupId }}</p>
                  </ion-label>
                </ion-checkbox>
              </ion-item>
            </ion-list>
          </template>

          <div v-else class="empty-state" data-testid="store-permissions-select-groups-modal-empty-state">
            <p>{{ translate("No security groups found") }}</p>
          </div>

          <ion-fab slot="fixed" vertical="bottom" horizontal="end" data-testid="store-permissions-select-groups-modal-fab">
            <ion-fab-button data-testid="store-permissions-select-groups-modal-save-btn" @click="saveSelectedSecurityGroups">
              <ion-icon :icon="saveOutline" />
            </ion-fab-button>
          </ion-fab>
        </ion-content>
      </ion-modal>

      <!-- Security group actions popover -->
      <ion-popover :is-open="groupActionsPopoverState.isOpen" :event="groupActionsPopoverState.event" data-testid="store-permissions-actions-popover" @did-dismiss="closeGroupActionsPopover">
        <ion-content data-testid="store-permissions-actions-popover-content">
          <ion-list v-if="groupActionsPopoverState.group" data-testid="store-permissions-actions-popover-list">
            <ion-list-header data-testid="store-permissions-actions-popover-header">
              {{
                groupActionsPopoverState.group.groupName ||
                  groupActionsPopoverState.group.groupId
              }}
            </ion-list-header>
            <ion-item data-testid="store-permissions-actions-popover-date-item">
              <ion-label data-testid="store-permissions-actions-popover-date-label">
                {{ getDateTime(groupActionsPopoverState.group.fromDate) }}
                <p>{{ translate("added to group") }}</p>
              </ion-label>
            </ion-item>
            <ion-item button lines="none" data-testid="store-permissions-actions-popover-remove-btn" @click="confirmRemoveGroupFromPermission">
              {{ translate("Remove") }}
            </ion-item>
          </ion-list>
        </ion-content>
      </ion-popover>
    </ion-content>
  </ion-page>
</template>

<script setup lang="ts">
import { commonUtil, logger, translate } from "@common";
import { serviceState, useLiveEntity } from "@common/db";
import { IonButton, IonButtons, IonCard, IonCardContent, IonCardHeader, IonCardTitle, IonCheckbox, IonContent, IonFab, IonFabButton, IonHeader, IonIcon, IonItem, IonItemDivider, IonLabel, IonList, IonListHeader, IonMenuButton, IonModal, IonNote, IonPage, IonPopover, IonSearchbar, IonTitle, IonToolbar, alertController, onIonViewDidLeave, onIonViewWillEnter } from "@ionic/vue";
import { addCircleOutline, addOutline, closeOutline, ellipsisVerticalOutline, saveOutline, storefrontOutline, timeOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, ref } from "vue";
import { useSecurity } from "@/composables/useSecurity";
import { activateSyncDomains, createSyncDomainOwner, deactivateSyncDomains, resyncDomain } from "@/db/appDbSync";
import { inventoryDb } from "@/db/inventoryDb";
import { type CountPermission, type PermissionMeta, permissionCards } from "@/types/countPermission";


const { createSecurityGroupPermission, getSecurityGroupAndPermissions, updateSecurityGroupPermission } = useSecurity();
const { records } = useLiveEntity<CountPermission>(inventoryDb.tables.countPermissions);
const activeGroupsByPermission = computed(() => Object.fromEntries(records.value.map(row => [row.permissionId, row.groups])));
const syncError = computed(() => serviceState.errors.countPermissions || serviceState.errors.__start);
const owner = createSyncDomainOwner("countPermissions");

// History modal state
const isHistoryModalOpen = ref(false);
const historyRecords = ref<any[]>([]);
const historyPermission = ref<PermissionMeta | null>(null);

// Select-groups modal state
const isSelectGroupsModalOpen = ref(false);
const selectGroupsPermission = ref<PermissionMeta | null>(null);
const allSecurityGroupsForPermission = ref<any[]>([]);
const modalQuery = ref("");
const modalSelectedGroups = ref<any[]>([]);
const modalOriginalSelectedGroups = ref<any[]>([]);

// Popover state
const groupActionsPopoverState = ref<{
  isOpen: boolean;
  event: any | null;
  permissionId: string | null;
  group: any | null;
}>({
  isOpen: false,
  event: null,
  permissionId: null,
  group: null,
});

/**
 * Lifecycle
 */
onIonViewWillEnter(() => activateSyncDomains([{ name: "countPermissions" }], owner));
onIonViewDidLeave(() => deactivateSyncDomains(owner));

async function refreshPermissions() {
  try {
    await resyncDomain("countPermissions");
  } catch (error) {
    logger.error("Failed to refresh store count permissions", error);
  }
}

function getDateTime(time: any) {
  if(!time) {return "";}
  const millis =
    typeof time === "string" ? parseInt(time as string, 10) : (time as number);

  return DateTime.fromMillis(millis).toLocaleString(DateTime.DATETIME_MED);
}

const historyPermissionTitle = computed(() =>
  historyPermission.value ? translate(historyPermission.value.title) : "");

/**
 * History modal handlers
 */
async function openHistory(permission: PermissionMeta) {
  historyPermission.value = permission;
  try {
    const resp = await getSecurityGroupAndPermissions({
      permissionId: permission.id,
      filterByDate: false,
      orderByField: "-thruDate",
      groupTypeEnumId: "PRM_CLASS_TYPE",
      groupTypeEnumId_op: "equals",
      groupTypeEnumId_not: "Y",
      pageSize: 250,
    });
    if(commonUtil.hasError(resp)) {throw resp?.data;}
    const docs = (resp?.data && (resp.data.entityValueList)) || [];
    historyRecords.value = docs;
  } catch (error) {
    logger.error(error);
    historyRecords.value = [];
  }
  isHistoryModalOpen.value = true;
}

function closeHistoryModal() {
  isHistoryModalOpen.value = false;
}

/**
 * Select security groups modal handlers
 */
async function openSelectGroupsModal(permission: PermissionMeta) {
  selectGroupsPermission.value = permission;
  modalQuery.value = "";

  // Original selection = current active groups
  const currentActive = activeGroupsByPermission.value[permission.id] || [];
  modalOriginalSelectedGroups.value = currentActive.map((g: any) => ({
    groupId: g.groupId,
    groupName: g.groupName,
    fromDate: g.fromDate,
  }));

  try {
    // Get all security groups that have ever been associated with this permission
    const resp = await getSecurityGroupAndPermissions({
      // permissionId: permission.id,
      filterByDate: false,
      fieldsToSelect: "groupId,groupName",
      groupTypeEnumId: "PRM_CLASS_TYPE",
      groupTypeEnumId_op: "equals",
      groupTypeEnumId_not: "Y",
      distinct: "true",
      pageSize: 250,
    });
    if(commonUtil.hasError(resp)) {throw resp?.data;}
    const docs = (resp?.data && (resp.data.entityValueList)) || [];

    const seen = new Set<string>();
    const allGroups: any[] = [];
    docs.forEach((doc: any) => {
      if(!seen.has(doc.groupId)) {
        seen.add(doc.groupId);
        allGroups.push({
          groupId: doc.groupId,
          groupName: doc.groupName,
        });
      }
    });
    allSecurityGroupsForPermission.value = allGroups;
  } catch (error) {
    logger.error(error);
    allSecurityGroupsForPermission.value = [];
  }

  // Initial selection = active groups
  modalSelectedGroups.value = [...modalOriginalSelectedGroups.value];
  isSelectGroupsModalOpen.value = true;
}

function closeSelectGroupsModal() {
  isSelectGroupsModalOpen.value = false;
}

const filteredSecurityGroups = computed(() => {
  const query = modalQuery.value.trim().toLowerCase();
  if(!query) {return allSecurityGroupsForPermission.value;}

  return allSecurityGroupsForPermission.value.filter((group: any) => {
    const idMatch = group.groupId
      .toLowerCase()
      .includes(query.toLowerCase());
    const nameMatch =
      group.groupName &&
      group.groupName.toLowerCase().includes(query.toLowerCase());

    return idMatch || nameMatch;
  });
});

function isGroupSelected(securityGroupId: string) {
  return modalSelectedGroups.value.some((securityGroup: any) => securityGroup.groupId === securityGroupId);
}

function toggleGroupSelection(updatedSecurityGroup: any) {
  const exists = modalSelectedGroups.value.some((group: any) => group.groupId === updatedSecurityGroup.groupId);
  if(exists) {
    modalSelectedGroups.value = modalSelectedGroups.value.filter((group: any) => group.groupId !== updatedSecurityGroup.groupId);
  } else {
    modalSelectedGroups.value.push(updatedSecurityGroup);
  }
}

async function saveSelectedSecurityGroups() {
  if(!selectGroupsPermission.value) {return;}

  const permissionId = selectGroupsPermission.value.id;
  const originalIds = modalOriginalSelectedGroups.value.map((g: any) => g.groupId);
  const currentIds = modalSelectedGroups.value.map((g: any) => g.groupId);

  const groupsToCreateIds = currentIds.filter((id: string) => !originalIds.includes(id));
  const grantsToRemove = modalOriginalSelectedGroups.value.filter(group => !currentIds.includes(group.groupId));

  try {
    // Create new SecurityGroupPermission records
    for(const groupId of groupsToCreateIds) {
      const payload = {
        groupId,
        permissionId,
        fromDate: Date.now(),
      };
      const resp = await createSecurityGroupPermission(payload);
      if(commonUtil.hasError(resp)) {throw resp?.data;}
    }

    // Expire removed SecurityGroupPermission associations
    for(const group of grantsToRemove) {
      const resp = await updateSecurityGroupPermission({
        groupId: group.groupId, permissionId, fromDate: group.fromDate, thruDate: Date.now(),
      });
      if(commonUtil.hasError(resp)) {throw resp?.data;}
    }

    commonUtil.showToast(translate("Security groups updated successfully."));
  } catch (error) {
    logger.error(error);
    commonUtil.showToast(translate("Something went wrong."));
  } finally {
    isSelectGroupsModalOpen.value = false;
    await refreshPermissions();
  }
}

/**
 * Popover handlers (date added + remove)
 */
function openGroupActionsPopover(permissionId: string, group: any, ev: any) {
  groupActionsPopoverState.value = {
    isOpen: true,
    event: ev,
    permissionId,
    group,
  };
}

function closeGroupActionsPopover() {
  groupActionsPopoverState.value = {
    isOpen: false,
    event: null,
    permissionId: null,
    group: null,
  };
}

async function confirmRemoveGroupFromPermission() {
  const state = groupActionsPopoverState.value;
  if(!state.group || !state.permissionId) {return;}

  const permissionId = state.permissionId;
  const group = state.group;

  const alert = await alertController.create({
    header: translate("Remove security group"),
    message: translate("Removing this security group may limit access to certain features or data. Are you sure you want to continue?"),
    buttons: [
      {
        text: translate("Keep Group"),
        role: "cancel",
      },
      {
        text: translate("Remove"),
        handler: async () => {
          try {
            const payload: any = {
              groupId: group.groupId,
              permissionId,
              thruDate: Date.now(),
            };
            if(group.fromDate) {
              payload.fromDate = group.fromDate;
            }

            const resp = await updateSecurityGroupPermission(payload);
            if(commonUtil.hasError(resp)) {throw resp?.data;}

            commonUtil.showToast(translate("Security group removed successfully."));

            await refreshPermissions();
          } catch (error) {
            logger.error(error);
            commonUtil.showToast(translate("Something went wrong."));
          } finally {
            closeGroupActionsPopover();
          }
        },
      },
    ],
  });
  await alert.present();
}
</script>

<style scoped>
.permission-cards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(325px, 1fr));
  align-items: start;
}
.empty-state {
  text-align: center;
  padding: 16px;
  color: var(--ion-color-medium);
}
</style>
