<template>
  <ion-page>
    <ion-header :translucent="true">
      <ion-toolbar>
        <ion-back-button slot="start" data-testid="bulk-upload-back-btn" default-href="/transfers/create-order" />
        <ion-title>{{ translate("Bulk upload") }}</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <div class="main">
        <ion-item lines="full">
          <ion-label>{{ translate("Transfer orders") }}</ion-label>
          <ion-label class="ion-text-right ion-padding-end">
            {{ uploadedFile.name }}
          </ion-label>
          <input id="transferOrderInputFile" ref="file" class="ion-hide" type="file" data-testid="bulk-upload-file-input" @change="parse">
          <label for="transferOrderInputFile" data-testid="bulk-upload-file-label">{{ translate("Upload") }}</label>
        </ion-item>

        <ion-button data-testid="bulk-download-template-btn" color="medium" expand="block" @click="downloadTemplate">
          {{ translate("Download template") }}
          <ion-icon slot="end" :icon="downloadOutline" />
        </ion-button>

        <ion-list class="field-mappings">
          <ion-item-divider color="light">
            <ion-label>{{ translate("Required") }} </ion-label>
          </ion-item-divider>
          <ion-item v-for="(fieldValues, field) in getFilteredFields(fields, true)" :key="field">
            <ion-select v-model="fieldMapping[field]" :data-testid="`bulk-field-select-${field}`" interface="popover" :disabled="!content.length" :placeholder="translate('Select')">
              <ion-label slot="label" class="ion-text-wrap">
                {{ translate(fieldValues.label) }}
                <p>{{ fieldValues.description }}</p>
              </ion-label>
              <ion-select-option v-for="(prop, index) in fileColumns" :key="index">
                {{ prop }}
              </ion-select-option>
            </ion-select>
          </ion-item>

          <ion-item-divider color="light">
            <ion-label>{{ translate("Optional") }} </ion-label>
          </ion-item-divider>
          <ion-item v-for="(fieldValues, field) in getFilteredFields(fields, false)" :key="field">
            <ion-select v-model="fieldMapping[field]" :data-testid="`bulk-field-select-${field}`" interface="popover" :disabled="!content.length" :placeholder="translate('Select')">
              <ion-label slot="label" class="ion-text-wrap">
                {{ translate(fieldValues.label) }}
                <p>{{ fieldValues.description }}</p>
              </ion-label>
              <ion-select-option v-for="(prop, index) in fileColumns" :key="index">
                {{ prop }}
              </ion-select-option>
            </ion-select>
          </ion-item>
        </ion-list>

        <ion-button data-testid="bulk-upload-submit-btn" :disabled="!content.length" expand="block" @click="save">
          {{ translate("Submit") }}
          <ion-icon slot="end" :icon="cloudUploadOutline" />
        </ion-button>

        <ion-list v-if="dataManagerLogs.length" class="system-message-section" data-testid="bulk-upload-systemmessages">
          <ion-list-header>
            <ion-label>
              {{ translate("Recently uploaded files") }}
            </ion-label>
          </ion-list-header>
          <ion-item v-for="dataManagerLog in dataManagerLogs" :key="dataManagerLog.logId" :data-testid="`bulk-upload-message-${dataManagerLog.systemMessageId}`">
            <ion-label>
              <p class="overline">
                {{ dataManagerLog.logId }}
              </p>
              {{ extractFilename(dataManagerLog) }}
            </ion-label>
            <div slot="end" class="system-message-action">
              <ion-note>{{ getFileProcessingStatus(dataManagerLog) }}</ion-note>
              <ion-button size="default" fill="clear" color="medium" @click="openUploadActionPopover($event, dataManagerLog)">
                <ion-icon slot="icon-only" :icon="ellipsisVerticalOutline" />
              </ion-button>
            </div>
          </ion-item>
        </ion-list>
      </div>
    </ion-content>

    <ion-popover :is-open="isUploadPopoverOpen" :event="popoverEvent" show-backdrop="false" @did-dismiss="closeUploadPopover">
      <ion-content>
        <ion-list>
          <ion-list-header>{{ selectedDataManagerLog?.logId }}</ion-list-header>
          <!-- TODO: Implement cancel upload functionality, once API is available -->
          <ion-item v-if="selectedDataManagerLog?.statusId === 'DmlsPending' || selectedDataManagerLog?.statusId === 'DmlsRunning'" button @click="cancelUpload">
            <ion-icon slot="end" />
            {{ translate("Cancel") }}
          </ion-item>
          <ion-item v-if="selectedDataManagerLog?.failedRecordCount > 0" button @click="downloadDataManagerFile('error')">
            <ion-icon slot="end" />
            {{ translate("View error") }}
          </ion-item>
          <ion-item lines="none" button @click="downloadDataManagerFile()">
            <ion-icon slot="end" />
            {{ translate("View file") }}
          </ion-item>
        </ion-list>
      </ion-content>
    </ion-popover>
  </ion-page>
</template>

<script setup>
import { commonUtil, logger, translate } from "@common";
import { IonBackButton, IonButton, IonContent, IonHeader, IonIcon, IonItem, IonItemDivider, IonLabel, IonList, IonListHeader, IonNote, IonPage, IonPopover, IonSelect, IonSelectOption, IonTitle, IonToolbar, onIonViewDidEnter } from "@ionic/vue";
import { saveAs } from "file-saver";
import { cloudUploadOutline, downloadOutline, ellipsisVerticalOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, onBeforeUnmount, ref } from "vue";
import { useOrderStore } from "@/store/order";
import { useUtilStore } from "@/store/util";

const dataManagerLogs = ref([]);
const utilStore = useUtilStore();
const orderStore = useOrderStore();
const refreshInterval = null;
const selectedDataManagerLog = ref(null);
const isUploadPopoverOpen = ref(false);
const popoverEvent = ref(null);

onIonViewDidEnter(async () => {
  resetDefaults();
  await utilStore.fetchDataManagerStatusDesc();
  await fetchDataManagerLogs();
});

onBeforeUnmount(() => {
  clearInterval(refreshInterval);
});

/* ---------- BulkUpload Data ---------- */
const file = ref(null);
const uploadedFile = ref({});
const fileName = ref(null);
const content = ref([]);
const fieldMapping = ref({});
const fileColumns = ref([]);

// We are mapping fields that are needed to create an order
const DEFAULT_MAPPING_FIELDS = {
  externalOrderId: { label: "External Order ID", description: "The unique identifier for the order in the external system", required: true },
  originFacilityId: { label: "Origin Facility ID", description: "The facility ID from which items will be transferred", required: true },
  destinationFacilityId: { label: "Destination Facility ID", description: "The facility ID where items will be received", required: true },
  sku: { label: "SKU", description: "The product SKU", required: true },
  quantity: { label: "Quantity", description: "The quantity to transfer", required: true },
  orderName: { label: "Order Name", description: "Name of the transfer order", required: false },
  productStoreId: { label: "Product Store ID", description: "The product store ID (defaults to current store if empty)", required: false },
  carrierPartyId: { label: "Carrier Party ID", description: "The carrier party ID", required: false },
  shipmentMethodTypeId: { label: "Shipment Method Type ID", description: "The shipment method type ID", required: false },
  statusFlowId: { label: "Status Flow ID", description: "The order lifecycle status flow", required: false },
  shipDate: { label: "Ship Date", description: "The estimated ship date (YYYY-MM-DD)", required: false },
  deliveryDate: { label: "Delivery Date", description: "The estimated delivery date (YYYY-MM-DD)", required: false },
};
const fields = import.meta.env.VITE_MAPPING_FIELDS ? JSON.parse(import.meta.env.VITE_MAPPING_FIELDS) : DEFAULT_MAPPING_FIELDS;

const templateRows = [
  {
    externalOrderId: "EXT-101",
    originFacilityId: "FACILITY_1",
    destinationFacilityId: "FACILITY_2",
    sku: "SKU-12345",
    quantity: "10",
    orderName: "Weekly Transfer",
    productStoreId: "STORE_1",
    carrierPartyId: "USPS",
    shipmentMethodTypeId: "STANDARD",
    statusFlowId: "TO_Fulfill_And_Receive",
    shipDate: "2023-11-01",
    deliveryDate: "2023-11-05"
  },
  {
    externalOrderId: "EXT-101",
    originFacilityId: "FACILITY_1",
    destinationFacilityId: "FACILITY_2",
    sku: "SKU-98765",
    quantity: "5",
    orderName: "",
    productStoreId: "",
    carrierPartyId: "",
    shipmentMethodTypeId: "",
    statusFlowId: "",
    shipDate: "",
    deliveryDate: ""
  }
];

const getDataManagerStatusDesc = computed(() => utilStore.getDataManagerStatusDesc);

/* ---------- Bulk Upload Logic ---------- */
function getFilteredFields(fields, required = true) {
  return Object.keys(fields).reduce((row, key) => {
    if(fields[key].required === required) {row[key] = fields[key];}

    return row;
  }, {});
}
function extractFilename(log, fileType) {
  const fn = fileType === "error"
    ? log.errorFileName
    : log.fileName;

  return fn ? fn.replace(/_\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-\d{3}\.csv$/, ".csv") : "";
}
function resetFieldMapping() { fieldMapping.value = Object.fromEntries(Object.keys(fields).map(key => [key, ""])); }
function resetDefaults() {
  resetFieldMapping();
  uploadedFile.value = {};
  content.value = [];
  fileName.value = null;
  if(file.value) {file.value.value = "";}
}

function downloadTemplate() {
  const columns = Object.keys(fields);
  const rowsWithColumns = templateRows.map(row => {
    if(!columns.length) {return row;}

    return columns.reduce((result, key) => ({ ...result, [key]: row[key] || "" }), {});
  });

  commonUtil.jsonToCsv(rowsWithColumns, {
    parse: {},
    download: true,
    name: "TransferOrderUploadTemplate.csv"
  });
}

async function parse(event) {
  const file = event.target.files[0];
  try {
    if(file) {
      uploadedFile.value = file;
      fileName.value = file.name;
      content.value = await commonUtil.parseCsv(file);
      fileColumns.value = Object.keys(content.value[0]);
      commonUtil.showToast(translate("File uploaded successfully"), { position: "top" });
      resetFieldMapping();
    }
  } catch {
    content.value = [];
    commonUtil.showToast(translate("Please upload a valid csv to continue"), { position: "top" });
  }
}
async function save() {
  const required = Object.keys(getFilteredFields(fields, true));
  const selected = Object.keys(fieldMapping.value).filter(key => fieldMapping.value[key]);
  if(!required.every(field => selected.includes(field))) {return commonUtil.showToast(translate("Select all required fields to continue"), { position: "top" });}
  const uploadedData = content.value.map(row => {
    const dataRow = {};
    Object.keys(fields).forEach(field => {
      const mappedColumn = fieldMapping.value[field];
      if(mappedColumn) {
        dataRow[field] = row[mappedColumn];
      }
    })

    return dataRow;
  });
  const data = commonUtil.jsonToCsv(uploadedData, {
    parse: {},
    download: false,
    name: fileName.value
  });
  const fd = new FormData();
  fd.append("contentFile", data, fileName.value);
  fd.append("fileName", fileName.value.replace(".csv", ""));
  fd.append("configId", "IMP_TRANS_ORD");
  try {
    const resp = await orderStore.uploadTransferOrders({ data: fd, headers: { "Content-Type": "multipart/form-data;" } });
    if(!commonUtil.hasError(resp)) {
      resetDefaults();
      await fetchDataManagerLogs();
      commonUtil.showToast(translate("The transfer orders file uploaded successfully."), { position: "top" });
    } else {throw resp.data;}
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    commonUtil.showToast(`${translate("Failed to upload the file, please try again")}. ${serverError}`, { position: "top" });
  }
}

function openUploadActionPopover(event, dataManagerLog) {
  isUploadPopoverOpen.value = true;
  popoverEvent.value = event;
  selectedDataManagerLog.value = dataManagerLog;
}

function getFileProcessingStatus(dataManagerLog) {
  if(dataManagerLog.failedRecordCount > 0) {return "Error";}

  return getDataManagerStatusDesc.value(dataManagerLog.statusId);
}

async function downloadDataManagerFile(fileType) {
  let logContentId;
  if(fileType === "error") {
    logContentId = selectedDataManagerLog.value?.errorLogContentId;
  } else {
    logContentId = selectedDataManagerLog.value?.logContentId;
  }
  const resp = await utilStore.downloadLogDataManagerFile({
    logContentId,
    configId: "IMP_TRANS_ORD"
  });
  if(resp?.status === 200 && resp.data) {
    downloadCsv(resp.data, extractFilename(selectedDataManagerLog.value, fileType));
    commonUtil.showToast(translate("File downloaded successfully"), { position: "top" });
  } else {throw resp.data;}
}

const downloadCsv = (csv, fileName) => {
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  saveAs(blob, fileName || "TransferOrders.csv");

  return blob;
};


async function cancelUpload() {
  try {
    const resp = await utilStore.cancelDataManagerFileProcessing({ logId: selectedDataManagerLog.value?.logId, statusId: "DmlsCancelled" });
    if(!commonUtil.hasError(resp)) {
      commonUtil.showToast(translate("Transfer Order cancelled successfully."), { position: "top" });
      await fetchDataManagerLogs();
    }
  } catch (err) {
    const serverError = commonUtil.getErrorMessage(err);
    logger.error(err);
    commonUtil.showToast(`${translate("Failed to cancel uploaded transfer order.")} ${serverError}`, { position: "top" });
  }
  closeUploadPopover();
}

function closeUploadPopover() {
  isUploadPopoverOpen.value = false;
}

async function fetchDataManagerLogs() {
  const twentyFourHoursEarlier = DateTime.now().minus({ hours: 24 });
  const resp = await utilStore.getDataManagerLogs({
    configId: "IMP_TRANS_ORD",
    fromDate: twentyFourHoursEarlier.toMillis(),
    pageSize: 100
  });
  if(resp.data?.dataManagerLogs?.length) {
    dataManagerLogs.value = resp.data.dataManagerLogs;
  }
}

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
