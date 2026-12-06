<template>
  <ion-page>
    <ion-header :translucent="true">
      <ion-toolbar>
        <ion-buttons slot="start">
          <ion-menu-button data-testid="settings-menu-btn" />
        </ion-buttons>
        <ion-title data-testid="bulk-upload-page-title">
          {{ translate("Draft bulk") }}
        </ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="main">
        <ion-item lines="full" data-testid="bulk-upload-file-item">
          <ion-label data-testid="bulk-upload-file-label">
            {{ translate("Cycle count") }}
          </ion-label>
          <ion-label class="ion-text-right ion-padding-end" data-testid="bulk-upload-filename">
            {{ fileName }}
          </ion-label>
          <input id="inventoryCountInputFile" ref="file" class="ion-hide" type="file" data-testid="bulk-upload-input" @change="parse">
          <label for="inventoryCountInputFile" data-testid="bulk-upload-label">{{ translate("Upload") }}</label>
        </ion-item>

        <ion-button color="medium" expand="block" data-testid="bulk-upload-download-template-btn" @click="downloadTemplate">
          {{ translate("Download template") }}
          <ion-icon slot="end" :icon="downloadOutline" />
        </ion-button>



        <CsvFieldMapping v-model="fieldMapping" :fields="fields" :columns="fileColumns" skippable-field="productSku" />

        <ion-button :disabled="!content.length" expand="block" data-testid="bulk-upload-submit-btn" @click="save">
          {{ translate("Submit") }}
          <ion-icon slot="end" :icon="cloudUploadOutline" />
        </ion-button>

        <ion-list v-if="systemMessages.length" class="system-message-section" data-testid="bulk-upload-recent-list">
          <ion-list-header data-testid="bulk-upload-recent-header">
            <ion-label data-testid="bulk-upload-recent-title">
              {{ translate("Recently uploaded counts") }}
            </ion-label>
            <ion-label class="ion-text-end" data-testid="bulk-upload-next-run">
              {{ nextExecutionRemaining.includes("ago") ? translate("Last run") : translate("Next run") }} {{ nextExecutionRemaining }}
            </ion-label>
          </ion-list-header>
          <ion-item v-for="systemMessage in systemMessages" :key="systemMessage.systemMessageId" :data-testid="'bulk-upload-recent-item-' + systemMessage.systemMessageId">
            <ion-label data-testid="bulk-upload-recent-item-label">
              <p class="overline" data-testid="bulk-upload-recent-item-id">
                {{ systemMessage.systemMessageId }}
              </p>
              <h2 data-testid="bulk-upload-recent-item-filename">
                {{ extractFilename(systemMessage.messageText) }}
              </h2>
            </ion-label>
            <div slot="end" class="system-message-action" data-testid="bulk-upload-recent-item-actions">
              <ion-note data-testid="bulk-upload-recent-item-status">
                {{ getFileProcessingStatus(systemMessage) }}
              </ion-note>
              <ion-button size="default" fill="clear" color="medium" :data-testid="'bulk-upload-recent-item-popover-btn-' + systemMessage.systemMessageId" @click="openUploadActionPopover($event, systemMessage)">
                <ion-icon slot="icon-only" :icon="ellipsisVerticalOutline" />
              </ion-button>
            </div>
          </ion-item>
        </ion-list>
      </div>
    </ion-content>



    <ion-popover :is-open="isUploadPopoverOpen" :event="popoverEvent" show-backdrop="false" data-testid="bulk-upload-popover" @did-dismiss="closeUploadPopover">
      <ion-content data-testid="bulk-upload-popover-content">
        <ion-list data-testid="bulk-upload-popover-list">
          <ion-list-header data-testid="bulk-upload-popover-header">
            {{ selectedSystemMessage?.systemMessageId }}
          </ion-list-header>
          <ion-item v-if="selectedSystemMessage?.statusId === 'SmsgReceived'" button data-testid="bulk-upload-cancel-btn" @click="cancelUpload">
            <ion-icon slot="end" />
            {{ translate("Cancel") }}
          </ion-item>
          <ion-item v-if="selectedSystemMessage?.statusId === 'SmsgError' || selectedSystemMessage?.failCount > 0" button data-testid="bulk-upload-view-error-btn" @click="openErrorModal">
            <ion-icon slot="end" />
            {{ translate("View error") }}
          </ion-item>
          <ion-item lines="none" button data-testid="bulk-upload-view-file-btn" @click="viewFile">
            <ion-icon slot="end" />
            {{ translate("View file") }}
          </ion-item>
        </ion-list>

        <ion-modal :is-open="isErrorModalOpen" :keep-contents-mounted="true" data-testid="bulk-upload-error-modal" @did-dismiss="closeErrorModal">
          <ion-header>
            <ion-toolbar>
              <ion-buttons slot="start">
                <ion-button :aria-label="translate('Close')" data-testid="bulk-upload-error-modal-close-btn" @click="closeErrorModal">
                  <ion-icon slot="icon-only" :icon="closeOutline" />
                </ion-button>
              </ion-buttons>
              <ion-title data-testid="bulk-upload-error-modal-title">
                {{ translate("Import Error") }}
              </ion-title>
            </ion-toolbar>
          </ion-header>
          <ion-content data-testid="bulk-upload-error-modal-content">
            <ion-list data-testid="bulk-upload-error-modal-list">
              <ion-item lines="full" data-testid="bulk-upload-error-modal-guide-item">
                <ion-icon slot="start" :icon="bookOutline" />
                {{ translate("View upload guide") }}
                <ion-button slot="end" size="default" color="medium" fill="clear" data-testid="bulk-upload-error-modal-guide-btn" @click="viewUploadGuide">
                  <ion-icon slot="icon-only" :icon="openOutline" />
                </ion-button>
              </ion-item>

              <ion-item lines="none" data-testid="bulk-upload-error-modal-msg-item">
                <ion-label class="ion-text-wrap" data-testid="bulk-upload-error-modal-msg">
                  <template v-if="systemMessageError?.errorText">
                    {{ systemMessageError.errorText }}
                  </template>
                  <template v-else>
                    {{ translate("No data found") }}
                  </template>
                </ion-label>
              </ion-item>
            </ion-list>
          </ion-content>
        </ion-modal>
      </ion-content>
    </ion-popover>
  </ion-page>
</template>

<script setup>
import { commonUtil, logger, translate } from "@common";
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonMenuButton, IonModal, IonNote, IonPage, IonPopover, IonTitle, IonToolbar, onIonViewDidEnter } from "@ionic/vue";
import { bookOutline, closeOutline, cloudUploadOutline, downloadOutline, ellipsisVerticalOutline, openOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { onBeforeUnmount, ref } from "vue";
import CsvFieldMapping from "@/components/CsvFieldMapping.vue";
import { useCsvUpload } from "@/composables/useCsvUpload";
import { useInventoryCountImport } from "@/composables/useInventoryCountImport";
import { useInventoryCountRun } from "@/composables/useInventoryCountRun";



const systemMessages = ref([]);
const nextExecutionTimestamp = ref(null);
let refreshInterval = null;
let countdownInterval = null;


onIonViewDidEnter(async () => {
  resetDefaults();

  await fetchSystemMessages();
  await fetchJobExecutionTime();

  startCountdownTimer();

  refreshInterval = setInterval(async () => {
    await fetchSystemMessages();
    await fetchJobExecutionTime();
  }, 15000);
});

onBeforeUnmount(() => {
  clearInterval(refreshInterval);
  clearInterval(countdownInterval);
});

async function fetchSystemMessages() {
  systemMessages.value = await useInventoryCountRun().getCycleCntImportSystemMessages();
}

async function fetchJobExecutionTime() {
  const jobResp = await useInventoryCountImport().getServiceJobDetail("consume_AllReceivedSystemMessages_frequent");

  if(!commonUtil.hasError(jobResp) && jobResp.data?.jobDetail?.nextExecutionDateTime) {
    nextExecutionTimestamp.value = jobResp.data.jobDetail.nextExecutionDateTime;
  }
}

function startCountdownTimer() {
  countdownInterval = setInterval(() => {
    if(!nextExecutionTimestamp.value) {return;}
    const timeDiff = DateTime.fromMillis(nextExecutionTimestamp.value).diff(DateTime.local());
    nextExecutionRemaining.value = DateTime.local().plus(timeDiff).toRelative();
  }, 1000);
}
/* ---------- Existing BulkUpload Data ---------- */

const DEFAULT_INVCOUNT_FIELDS = {
  countImportName: { label: "Count name", required: true },
  purposeType: { label: "Count Type", required: false, description: "Defaults to 'DIRECTED_COUNT'" },
  productSku: { label: "Product SKU", required: true, description: "Products will not be deduplicated. Make sure products are only added to a count once." },
  facility: { label: "Facility ID", required: false, description: "Internal Facility ID, If a file includes multiple facilities, a count is created for every facility. All items with no facility location will be added to the same count." },
  externalFacility: { label: "External Facility ID", required: false, description: "If a file includes multiple facilities, a count is created for every facility. All items with no facility location will be added to the same count." },
  estimatedCompletionDate: { label: "Due date", description: "Format: MM-dd-yyyy HH:mm:ss Ex: 12-31-2023 23:59:59", required: false },
  estimatedStartDate: { label: "Start date", description: "Format: MM-dd-yyyy HH:mm:ss Ex: 12-31-2023 23:59:59", required: false },
};
const fields = import.meta.env.VITE_MAPPING_INVCOUNT ? JSON.parse(import.meta.env.VITE_MAPPING_INVCOUNT) : DEFAULT_INVCOUNT_FIELDS;

const templateRows = [
  {
    countImportName: "Weekly store audit",
    purposeType: "DIRECTED_COUNT",
    productSku: "SKU-12345",
    facility: "FACILITY_100",
    estimatedCompletionDate: "02-20-2001 02:00:00",
    estimatedStartDate: "07-21-2003 08:20:00"
  },
  {
    countImportName: "Distribution center spot check",
    purposeType: "HARD_COUNT",
    productSku: "",
    facility: "FACILITY_DC_01",
    estimatedCompletionDate: "02-20-2001 02:00:00",
    estimatedStartDate: "07-21-2003 08:20:00"
  }
];



/* ---------- UploadActionPopover Logic ---------- */
const isUploadPopoverOpen = ref(false);
const popoverEvent = ref(null);
const selectedSystemMessage = ref(null);
const isErrorModalOpen = ref(false);
const systemMessageError = ref({});
const nextExecutionRemaining = ref("…");

function openUploadActionPopover(event, systemMessage) {
  isUploadPopoverOpen.value = true;
  popoverEvent.value = event;
  selectedSystemMessage.value = systemMessage;
}
function closeUploadPopover() {
  isUploadPopoverOpen.value = false;
}
function openErrorModal() {
  isErrorModalOpen.value = true;
  getCycleCountImportErrorsFromServer();
}
function closeErrorModal() {
  isErrorModalOpen.value = false;
  closeUploadPopover();
}
function viewUploadGuide() {
  window.open("https://docs.hotwax.co/documents/retail-operations/inventory/cycle-count/bulk-upload", "_blank", "noreferrer");
}
async function getCycleCountImportErrorsFromServer() {
  try {
    const resp = await useInventoryCountRun().getCycleCountImportErrors({ systemMessageId: selectedSystemMessage.value?.systemMessageId });
    if(!commonUtil.hasError(resp)) {systemMessageError.value = resp?.data[0];}
  } catch (err) { logger.error(err); }
}
async function viewFile() {
  try {
    const resp = await useInventoryCountRun().getCycleCountUploadedFileData({ systemMessageId: selectedSystemMessage.value?.systemMessageId });
    if(!commonUtil.hasError(resp)) {commonUtil.downloadCsv(resp.data.csvData, extractFilename(selectedSystemMessage.value.messageText) || "CycleCountImport.csv");} else {throw resp.data;}
  } catch (err) {
    commonUtil.showToast(translate("Failed to download uploaded cycle count file."));
    logger.error(err);
  }
  closeUploadPopover();
}
async function cancelUpload() {
  try {
    const resp = await useInventoryCountRun().cancelCycleCountFileProcessing({ systemMessageId: selectedSystemMessage.value?.systemMessageId, statusId: "SmsgCancelled" });
    if(!commonUtil.hasError(resp)) {
      commonUtil.showToast(translate("Cycle count cancelled successfully."));
      systemMessages.value = await useInventoryCountRun().getCycleCntImportSystemMessages();
    }
  } catch (err) {
    commonUtil.showToast(translate("Failed to cancel uploaded cycle count."));
    logger.error(err);
  }
  closeUploadPopover();
}

/* ---------- Bulk Upload Logic ---------- */
function extractFilename(path) {
  if(!path) {return;}
  const fn = path.substring(path.lastIndexOf("/") + 1);

  return fn.replace(/_\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-\d{3}\.csv$/, ".csv");
}
function getFileProcessingStatus(systemMessage) {
  if(systemMessage.statusId === "SmsgConsumed") {return "processed";}
  if(systemMessage.statusId === "SmsgConsuming") {return "processing";}
  if(systemMessage.statusId === "SmsgCancelled") {return "cancelled";}
  if(systemMessage.statusId === "SmsgError") {return "error";}

  return systemMessage.failCount > 0 ? "retry pending" : "pending";
}
const { file, fileName, content, fieldMapping, mapped, fileColumns, resetDefaults, downloadTemplate, parse } =
  useCsvUpload(fields, templateRows, "CycleCountTemplate.csv");

async function save() {
  if(!mapped.value) {return commonUtil.showToast(translate("Select all required fields to continue"));}
  const uploadedData = content.value.map(row => ({
    countImportName: row[fieldMapping.value.countImportName],
    purposeType: row[fieldMapping.value.purposeType] || "DIRECTED_COUNT",
    idValue: fieldMapping.value.productSku === "skip" ? "" : row[fieldMapping.value.productSku],
    idType: "SKU",
    estimatedCompletionDate: row[fieldMapping.value.estimatedCompletionDate],
    estimatedStartDate: row[fieldMapping.value.estimatedStartDate],
    facilityId: row[fieldMapping.value.facility],
    externalFacilityId: row[fieldMapping.value.externalFacility],
  }));
  const data = commonUtil.jsonToCsv(uploadedData, {
    parse: {},
    download: false,
    name: fileName.value
  });
  const fd = new FormData();
  fd.append("contentFile", data, fileName.value);
  fd.append("fileName", fileName.value.replace(".csv", ""));
  try {
    const resp = await useInventoryCountImport().bulkUploadInventoryCounts({ data: fd, headers: { "Content-Type": "multipart/form-data;" } });
    if(!commonUtil.hasError(resp)) {
      resetDefaults();
      systemMessages.value = await useInventoryCountRun().getCycleCntImportSystemMessages();
      commonUtil.showToast(translate("The cycle counts file uploaded successfully."));
    } else {throw resp.data;}
  } catch (err) {
    logger.error(err);
    commonUtil.showToast(translate("Failed to upload the file, please try again"));
  }
}

</script>

<style scoped>
.main {
  max-width: 560px;
  margin: var(--spacer-sm) auto 0;
}
.system-message-section {
  margin-bottom: var(--spacer-sm);
}
.system-message-action>ion-button {
  vertical-align: middle;
}
</style>
