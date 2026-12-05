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
            {{ uploadedFile.name }}
          </ion-label>
          <input id="inventoryCountInputFile" ref="file" class="ion-hide" type="file" data-testid="bulk-upload-input" @change="parse">
          <label for="inventoryCountInputFile" data-testid="bulk-upload-label">{{ translate("Upload") }}</label>
        </ion-item>

        <ion-button color="medium" expand="block" data-testid="bulk-upload-download-template-btn" @click="downloadTemplate">
          {{ translate("Download template") }}
          <ion-icon slot="end" :icon="downloadOutline" />
        </ion-button>



        <ion-list class="field-mappings">
          <ion-item-divider color="light" data-testid="bulk-upload-required-divider">
            <ion-label>{{ translate("Required") }} </ion-label>
          </ion-item-divider>
          <ion-item v-for="(fieldValues, field) in getFilteredFields(fields, true)" :key="field" :data-testid="'bulk-upload-required-field-' + field">
            <ion-select v-model="fieldMapping[field]" interface="popover" :disabled="!content.length" :placeholder="translate('Select')" :data-testid="'bulk-upload-required-field-select-' + field">
              <ion-label slot="label" class="ion-text-wrap" :data-testid="'bulk-upload-required-field-label-' + field">
                {{ translate(fieldValues.label) }}
                <p :data-testid="'bulk-upload-required-field-desc-' + field">
                  {{ fieldValues.description }}
                </p>
              </ion-label>
              <ion-select-option v-if="field === 'productSku'" value="skip" data-testid="bulk-upload-field-option-skip">
                {{ translate("Skip") }}
              </ion-select-option>
              <ion-select-option v-for="(prop, index) in fileColumns" :key="index" :value="prop" :data-testid="'bulk-upload-required-field-option-' + field + '-' + index">
                {{ prop }}
              </ion-select-option>
            </ion-select>
          </ion-item>

          <ion-item-divider color="light" data-testid="bulk-upload-optional-divider">
            <ion-label>{{ translate("Optional") }} </ion-label>
          </ion-item-divider>
          <ion-item v-for="(fieldValues, field) in getFilteredFields(fields, false)" :key="field" :data-testid="'bulk-upload-optional-field-' + field">
            <ion-select v-model="fieldMapping[field]" interface="popover" :disabled="!content.length" :placeholder="translate('Select')" :data-testid="'bulk-upload-optional-field-select-' + field">
              <ion-label slot="label" class="ion-text-wrap" :data-testid="'bulk-upload-optional-field-label-' + field">
                {{ translate(fieldValues.label) }}
                <p :data-testid="'bulk-upload-optional-field-desc-' + field">
                  {{ fieldValues.description }}
                </p>
              </ion-label>
              <ion-select-option v-for="(prop, index) in fileColumns" :key="index" :value="prop" :data-testid="'bulk-upload-optional-field-option-' + field + '-' + index">
                {{ prop }}
              </ion-select-option>
            </ion-select>
          </ion-item>
        </ion-list>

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
          <ion-item v-if="selectedSystemMessage?.statusId === 'SmsgError'" button data-testid="bulk-upload-view-error-btn" @click="openErrorModal">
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
                <ion-button data-testid="bulk-upload-error-modal-close-btn" @click="closeErrorModal">
                  <ion-icon :icon="close" />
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
import { IonButton, IonButtons, IonContent, IonHeader, IonIcon, IonItem, IonItemDivider, IonLabel, IonList, IonListHeader, IonMenuButton, IonModal, IonNote, IonPage, IonPopover, IonSelect, IonSelectOption, IonTitle, IonToolbar, onIonViewDidEnter } from "@ionic/vue";
import { saveAs } from "file-saver";
import { bookOutline, close, cloudUploadOutline, downloadOutline, ellipsisVerticalOutline, openOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import Papa from "papaparse"
import { onBeforeUnmount, ref } from "vue";
import { useInventoryCountImport } from "@/composables/useInventoryCountImport";
import { useInventoryCountRun } from "@/composables/useInventoryCountRun";
import { getUploadFileParamName } from "@/utils/uiUtils";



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
const file = ref(null);
const uploadedFile = ref({});
const fileName = ref(null);
const content = ref([]);
const fieldMapping = ref({});
const fileColumns = ref([]);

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
    if(!commonUtil.hasError(resp)) {downloadCsv(resp.data.csvData, extractFilename(selectedSystemMessage.value.messageText));} else {throw resp.data;}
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
function getFilteredFields(fields, required = true) {
  return Object.keys(fields).reduce((row, key) => {
    if(fields[key].required === required) {row[key] = fields[key];}

    return row;
  }, {});
}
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

  return "pending";
}
function resetFieldMapping() { fieldMapping.value = Object.fromEntries(Object.keys(fields).map(key => [key, ""])); }
function resetDefaults() {
  resetFieldMapping();
  uploadedFile.value = {};
  content.value = [];
  fileName.value = null;
  file.value.value = "";

}

function downloadTemplate() {
  const columns = Object.keys(fields);
  const rowsWithColumns = templateRows.map(row => {
    if(!columns.length) {return row;}

    return columns.reduce((result, key) => ({ ...result, [key]: row[key] || "" }), {});
  });

  jsonToCsv(rowsWithColumns, {
    parse: {},
    download: true,
    name: "CycleCountTemplate.csv"
  });
}

async function parse(event) {
  const file = event.target.files[0];
  try {
    if(file) {
      uploadedFile.value = file;
      fileName.value = file.name;
      content.value = await parseCsv(file);
      fileColumns.value = Object.keys(content.value[0]);
      commonUtil.showToast(translate("File uploaded successfully"));
      resetFieldMapping();
    }
  } catch {
    content.value = [];
    commonUtil.showToast(translate("Please upload a valid csv to continue"));
  }
}
async function save() {
  const required = Object.keys(getFilteredFields(fields, true));
  const selected = Object.keys(fieldMapping.value).filter(key => fieldMapping.value[key]);
  if(!required.every(field => selected.includes(field))) {return commonUtil.showToast(translate("Select all required fields to continue"));}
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
  const data = jsonToCsv(uploadedData, {
    parse: {},
    download: false,
    name: fileName.value
  });
  const fd = new FormData();
  fd.append(getUploadFileParamName(), data, fileName.value);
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

const parseCsv = (file, options) => {
  return new Promise ((resolve, reject) => {
    Papa.parse(file, {
      header: true,
      skipEmptyLines: true,
      complete(results) {
        if(results.errors.length) {
          reject(results.error)
        } else {
          resolve(results.data)
        }
      },
      ...options
    });
  })
}

const jsonToCsv = (file, options) => {
  const csv = Papa.unparse(file, {
    ...options.parse
  });

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });

  if(options.download) {
    saveAs(blob, options.name ? options.name : "default.csv");
  }

  return blob;
};

const downloadCsv = (csv, fileName) => {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  saveAs(blob, fileName || "CycleCountImport.csv");

  return blob;
};

</script>

<style scoped>
.main {
  max-width: 560px;
  margin: var(--spacer-sm) auto 0;
}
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

.system-message-section {
  margin-bottom: var(--spacer-sm);
}
.system-message-action>ion-button {
  vertical-align: middle;
}
</style>
