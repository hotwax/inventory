/**
 * App-specific IndexedDB schema for the unified Inventory app.
 * Uses only deep @common/db imports so sync workers compile into a single IIFE chunk.
 */
import { defineEntity } from "@common/db/model/defineEntity";
import { defineSchema } from "@common/db/model/defineSchema";

export const inventorySchema = defineSchema({
  // 1. Cycle Count Admin work efforts
  cycleCounts: defineEntity({
    primaryKey: "workEffortId",
    fields: {
      workEffortId: "text",
      workEffortName: "text",
      workEffortPurposeTypeId: "text",
      queue: "text",
      createdByUserLogin: "text",
      statusId: "text",
      currentStatusId: "text",
      facilityId: "text",
      facilityName: "text",
      countTypeEnumId: "text",
      estimatedStartDate: "date",
      estimatedCompletionDate: "date",
      actualStartDate: "date",
      actualCompletionDate: "date",
      createdDate: "date",
      lastUpdatedStamp: "date",
      totalItems: "count",
      sessionsCount: "count",
    },
    indexes: ["queue", "statusId", "facilityId", "createdDate", "lastUpdatedStamp"],
  }),

  // 2. Cycle Count sessions per work effort (InventoryCountImport)
  cycleCountSessions: defineEntity({
    primaryKey: "inventoryCountImportId",
    fields: {
      inventoryCountImportId: "text",
      workEffortId: "text",
      countImportName: "text",
      statusId: "text",
      facilityId: "text",
      facilityAreaId: "text",
      countTypeEnumId: "text",
      uploadedByUserLogin: "text",
      dueDate: "date",
      createdDate: "date",
      lastUpdatedStamp: "date",
    },
    indexes: ["workEffortId", "statusId", "facilityId", "lastUpdatedStamp"],
  }),

  // 3. Cycle Count items inside a session
  cycleCountItems: defineEntity({
    primaryKey: "workEffortId, inventoryCountImportId, importItemSeqId",
    fields: {
      workEffortId: "text",
      inventoryCountImportId: "text",
      importItemSeqId: "text",
      productId: "text",
      productIdentifier: "text",
      quantity: "count",
      systemQuantityOnHand: "count",
      itemStatusId: "text",
      countedByUserLoginId: "text",
      locationSeqId: "text",
      createdDate: "date",
      lastUpdatedStamp: "date",
    },
    indexes: ["workEffortId", "inventoryCountImportId", "productId", "[workEffortId+productId]"],
  }),

  // 4. Cycle Count Admin Pending Review / Variance Review items
  cycleCountReviews: defineEntity({
    primaryKey: "workEffortId, productId, facilityId",
    fields: {
      workEffortId: "text",
      workEffortName: "text",
      productId: "text",
      internalName: "text",
      productName: "text",
      facilityId: "text",
      countStatusId: "text",
      decisionOutcomeEnumId: "text",
      decisionStatusId: "text",
      quantityOnHand: "count",
      proposedVarianceQuantity: "count",
      detailImageUrl: "text",
      quantity: "count",
      price: "count",
      varianceQuantity: "count",
      systemQuantity: "count",
      countedQuantity: "count",
      systemQuantityOnHand: "count",
      minLastUpdatedAt: "date",
      absProposedVarianceQuantity: "count",
      extendedUnitCost: "count",
      extendedPrice: "count",
      numberOfSessions: "count",
      maxLastUpdatedAt: "date",
      dueDate: "date",
    },
    indexes: ["workEffortId", "facilityId", "decisionStatusId", "maxLastUpdatedAt"],
  }),

  cycleCountProductSessions: defineEntity({
    primaryKey: "workEffortId, productId, inventoryCountImportId",
    fields: {
      workEffortId: "text", productId: "text", inventoryCountImportId: "text",
      countImportName: "text", counted: "count", createdDate: "date", lastUpdatedAt: "date",
      uploadedByUserLogin: "text", statusId: "text",
    },
    indexes: ["[workEffortId+productId]"],
  }),

  // 5. Transfer Orders header list
  transferOrders: defineEntity({
    primaryKey: "orderId",
    fields: {
      orderId: "text",
      orderName: "text",
      externalId: "text",
      orderTypeId: "text",
      statusId: "text",
      statusFlowId: "text",
      productStoreId: "text",
      originFacilityId: "text",
      destinationFacilityId: "text",
      orderDate: "date",
      entryDate: "date",
      lastUpdatedStamp: "date",
      grandTotal: "count",
      itemCount: "count",
    },
    indexes: [
      "statusId",
      "productStoreId",
      "originFacilityId",
      "destinationFacilityId",
      "orderDate",
      "lastUpdatedStamp",
    ],
  }),

  // 6. Transfer Order line items (hydrated in detail domain)
  transferOrderItems: defineEntity({
    primaryKey: "orderId, orderItemSeqId",
    fields: {
      orderId: "text",
      orderItemSeqId: "text",
      productId: "text",
      sku: "text",
      itemDescription: "text",
      statusId: "text",
      quantity: "count",
      cancelQuantity: "count",
      unitPrice: "count",
      shippedQty: "count",
      receivedQty: "count",
      totalIssuedQuantity: "count",
      facilityId: "text",
      orderFacilityId: "text",
      shipGroupSeqId: "text",
    },
    indexes: ["orderId", "productId", "statusId"],
  }),

  // 7. Transfer Order shipments (linked from TransferOrderDetail)
  transferOrderShipments: defineEntity({
    primaryKey: "shipmentId",
    fields: {
      shipmentId: "text",
      primaryOrderId: "text",
      shipmentTypeId: "text",
      statusId: "text",
      originFacilityId: "text",
      destinationFacilityId: "text",
      trackingIdNumber: "text",
      carrierPartyId: "text",
      shipmentMethodTypeId: "text",
      createdDate: "date",
      lastUpdatedStamp: "date",
      items: "structured",
    },
    indexes: ["primaryOrderId", "statusId", "shipmentTypeId"],
  }),

  // 8. Standalone Inventory Transfers
  inventoryTransfers: defineEntity({
    primaryKey: "inventoryTransferId",
    fields: {
      inventoryTransferId: "text",
      statusId: "text",
      inventoryItemId: "text",
      facilityId: "text",
      facilityIdTo: "text",
      productId: "text",
      sku: "text",
      productName: "text",
      sendDate: "date",
      receiveDate: "date",
      quantity: "count",
      comments: "text",
      lastUpdatedStamp: "date",
    },
    indexes: ["statusId", "facilityId", "facilityIdTo", "sendDate", "lastUpdatedStamp"],
  }),

  // 9. Transfer Receiving Discrepancies (from InvReportReceivingDiscrepancy DataDocument)
  transferDiscrepancies: defineEntity({
    primaryKey: "receiptId, orderId, orderItemSeqId",
    fields: {
      receiptId: "text",
      orderId: "text",
      orderItemSeqId: "text",
      orderName: "text",
      shipmentId: "text",
      productId: "text",
      sku: "text",
      facilityId: "text",
      orderedQuantity: "count",
      quantityAccepted: "count",
      quantityRejected: "count",
      discrepancyQty: "count",
      datetimeReceived: "date",
      receivedByUserLoginId: "text",
    },
    indexes: ["orderId", "facilityId", "datetimeReceived"],
  }),

  // 10. Tathya Inventory Report cached snapshots (DataDocument results per reportId)
  inventoryReportSnapshots: defineEntity({
    primaryKey: "reportId, rowKey",
    fields: {
      reportId: "text",
      rowKey: "text",
      facilityId: "text",
      productId: "text",
      sku: "text",
      statusId: "text",
      eventDate: "date",
      payload: "structured",
    },
    indexes: ["reportId", "[reportId+facilityId]", "eventDate"],
  }),

  // 11. Inventory Find & Detail ProductFacility records
  productFacilities: defineEntity({
    primaryKey: "productId, facilityId",
    fields: {
      productId: "text",
      facilityId: "text",
      facilityName: "text",
      facilityTypeId: "text",
      sku: "text",
      productName: "text",
      minimumStock: "count",
      maximumStock: "count",
      reorderQuantity: "count",
      allowBrokering: "text",
      allowPickup: "text",
      lastInventoryCount: "count",
      quantityOnHandTotal: "count",
      availableToPromiseTotal: "count",
      reserveTotal: "count",
      computedAtp: "count",
      productStoreId: "text",
      lastUpdatedStamp: "date",
    },
    indexes: ["facilityId", "productId", "productStoreId", "lastUpdatedStamp"],
  }),

  // 12. Inventory Movements / Audit Log (InventoryItemDetail)
  inventoryMovements: defineEntity({
    primaryKey: "inventoryItemId, inventoryItemDetailSeqId",
    fields: {
      inventoryItemId: "text",
      inventoryItemDetailSeqId: "text",
      productId: "text",
      facilityId: "text",
      effectiveDate: "date",
      quantityOnHandDiff: "count",
      availableToPromiseDiff: "count",
      reasonEnumId: "text",
      orderId: "text",
      shipmentId: "text",
      returnId: "text",
      physicalInventoryId: "text",
      workEffortId: "text",
      description: "text",
    },
    indexes: ["productId", "facilityId", "[productId+facilityId]", "effectiveDate", "orderId"],
  }),

  // 13. Store Permissions for Cycle Count Admin (FacilitySetting)
  facilityPermissions: defineEntity({
    primaryKey: "facilityId",
    fields: {
      facilityId: "text",
      facilityName: "text",
      facilityTypeId: "text",
      allowVarianceApproval: "text",
      requireBarcodeScan: "text",
      hideSystemQty: "text",
      allowDirectVariance: "text",
      lastUpdatedStamp: "date",
    },
    indexes: ["facilityTypeId"],
  }),

  // 14. Product Store Settings (ProductIdentification, inventory prefs, etc.)
  productStoreSettings: defineEntity({
    primaryKey: "productStoreId, settingTypeEnumId",
    fields: {
      productStoreId: "text",
      settingTypeEnumId: "text",
      settingValue: "text",
      fromDate: "date",
      thruDate: "date",
    },
    indexes: ["productStoreId"],
  }),

  // 15. Enum Group Members (grouping reasons / variance types)
  enumGroupMembers: defineEntity({
    primaryKey: "enumGroupId, enumId, fromDate",
    fields: {
      enumGroupId: "text",
      enumId: "text",
      fromDate: "date",
      thruDate: "date",
      sequenceNum: "count",
    },
    indexes: ["enumGroupId"],
  }),

  // 16. System Messages (Class C feed/job messages)
  systemMessages: defineEntity({
    primaryKey: "systemMessageId",
    fields: {
      systemMessageId: "text",
      systemMessageTypeId: "text",
      systemMessageRemoteId: "text",
      statusId: "text",
      isOutgoing: "text",
      initDate: "date",
      processedDate: "date",
      messageText: "text",
    },
    indexes: ["statusId", "systemMessageTypeId", "initDate"],
  }),

  // 17. System Message Errors (Class C)
  systemMessageErrors: defineEntity({
    primaryKey: "systemMessageId, errorDate",
    fields: {
      systemMessageId: "text",
      errorDate: "date",
      errorText: "text",
      attemptedRunId: "text",
    },
    indexes: ["systemMessageId", "errorDate"],
  }),

  // 18. DataManager Logs (Class C — bulk uploads & exports across Cycle Count & Transfers)
  dataManagerLogs: defineEntity({
    primaryKey: "logId",
    fields: {
      logId: "text",
      configId: "text",
      statusId: "text",
      createdDate: "date",
      startDateTime: "date",
      finishDateTime: "date",
      uploadedFileName: "text",
      errorRecordCount: "count",
      processedRecordCount: "count",
      createdByUserLogin: "text",
    },
    indexes: ["configId", "statusId", "[configId+createdDate]", "createdDate"],
  }),

  // 19. Service Jobs (Class C — export/reconcile/scheduled jobs)
  serviceJobs: defineEntity({
    primaryKey: "jobName",
    fields: {
      jobName: "text",
      serviceName: "text",
      description: "text",
      cronExpression: "text",
      paused: "text",
      topic: "text",
      lastRunTime: "date",
      nextExecutionTime: "date",
    },
    indexes: ["serviceName", "paused"],
  }),
});
