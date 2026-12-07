/**
 * App-specific IndexedDB schema for the unified Inventory app.
 * Uses only deep @common/db imports so sync workers compile into a single IIFE chunk.
 */
import { defineEntity } from "@common/db/model/defineEntity";
import { defineSchema } from "@common/db/model/defineSchema";

export const inventorySchema = defineSchema({
  countPermissions: defineEntity({
    primaryKey: "permissionId",
    fields: {
      permissionId: "text",
      groups: [{ groupId: "text", groupName: "text", fromDate: "date" }],
    },
  }),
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

});
