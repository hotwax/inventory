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
            {{ fileName }}
          </ion-label>
          <input id="transferOrderInputFile" ref="file" class="ion-hide" type="file" data-testid="bulk-upload-file-input" @change="parse">
          <label for="transferOrderInputFile" data-testid="bulk-upload-file-label">{{ translate("Upload") }}</label>
        </ion-item>

        <ion-button data-testid="bulk-download-template-btn" color="medium" expand="block" @click="downloadTemplate">
          {{ translate("Download template") }}
          <ion-icon slot="end" :icon="downloadOutline" />
        </ion-button>

        <CsvFieldMapping v-model="fieldMapping" :fields="fields" :columns="fileColumns" />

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
import { IonBackButton, IonButton, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonNote, IonPage, IonPopover, IonTitle, IonToolbar, onIonViewDidEnter } from "@ionic/vue";
import { cloudUploadOutline, downloadOutline, ellipsisVerticalOutline } from "ionicons/icons";
import { DateTime } from "luxon";
import { computed, onBeforeUnmount, ref } from "vue";
import CsvFieldMapping from "@/components/CsvFieldMapping.vue";
import { useCsvUpload } from "@/composables/useCsvUpload";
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
function extractFilename(log, fileType) {
  const fn = fileType === "error"
    ? log.errorFileName
    : log.fileName;

  return fn ? fn.replace(/_\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-\d{3}\.csv$/, ".csv") : "";
}
const { file, fileName, content, fieldMapping, mapped, fileColumns, resetDefaults, downloadTemplate, parse } =
  useCsvUpload(fields, templateRows, "TransferOrderUploadTemplate.csv");

async function save() {
  if(!mapped.value) {return commonUtil.showToast(translate("Select all required fields to continue"), { position: "top" });}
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
    commonUtil.downloadCsv(resp.data, extractFilename(selectedDataManagerLog.value, fileType) || "TransferOrders.csv");
    commonUtil.showToast(translate("File downloaded successfully"), { position: "top" });
  } else {throw resp.data;}
}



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
.system-message-section {
  margin-bottom: var(--spacer-sm);
}
.system-message-action>ion-button {
  vertical-align: middle;
}
</style>
