/**
 * Class A domains for Tathya Inventory Reports (DataDocuments), Inventory Find (productFacilities),
 * and Inventory Movements audit trail.
 */
import { workerGet, workerPost } from "@common/core/workerRemoteApi";
import { defineSyncDomain } from "@common/db/sync/defineSyncDomain";
import { inventoryDb } from "../../db/inventoryDb";

const reportSnapshotEntity = inventoryDb.entity(inventoryDb.tables.inventoryReportSnapshots);
const productFacilityEntity = inventoryDb.entity(inventoryDb.tables.productFacilities);
const inventoryMovementEntity = inventoryDb.entity(inventoryDb.tables.inventoryMovements);

export const DEFAULT_REPORT_IDS = [
  "InvReportCycleCountVariance",
  "InvReportRecordedVariances",
  "InvReportOpenTransferShipments",
  "InvReportReceivingDiscrepancy",
  "InvReportInventoryLevels",
  "InvReportInventoryMovements",
] as const;

export const inventoryReportDomain = defineSyncDomain({
  name: "inventoryReports",
  table: "inventoryReportSnapshots",
  label: "Inventory Reports (DataDocuments)",
  syncClass: "A",
  intervalMs: 120_000,
  async sync(ctx, args: any = {}) {
    const reportId = String(args?.dataDocumentId || args?.reportId || "InvReportInventoryLevels");
    const resp = await workerPost(ctx, "oms/dataDocumentView", {
      dataDocumentId: reportId,
      pageSize: args?.pageSize || 50,
      pageIndex: args?.pageIndex || 0,
      customParametersMap: args?.customParametersMap || {},
    });
    const list = Array.isArray(resp?.entityValueList) ? resp.entityValueList : [];
    const rows = list.map((row: any, idx: number) => ({
      reportId,
      rowKey: String(row.inventoryItemId && row.inventoryItemDetailSeqId
        ? `${row.inventoryItemId}:${row.inventoryItemDetailSeqId}`
        : row.receiptId || row.physicalInventoryId || row.shipmentItemSeqId
          ? `${row.shipmentId || ""}:${row.shipmentItemSeqId || row.receiptId || row.physicalInventoryId || idx}`
          : row.inventoryItemId || `${row.inventoryCountImportId || ""}:${row.importItemSeqId || idx}`,),
      facilityId: String(row.facilityId || row.originFacilityId || ""),
      productId: String(row.productId || ""),
      sku: String(row.sku || row.internalName || ""),
      statusId: String(row.statusId || row.countStatusId || ""),
      eventDate: row.lastUpdatedStamp || row.createdStamp || row.effectiveDate || row.datetimeReceived || row.createdDate,
      payload: row,
    }));
    if(rows.length > 0) {
      return reportSnapshotEntity.upsertMany(rows);
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    return (await inventoryReportDomain.sync(ctx, pk)) ?? 0;
  },
});

export const productFacilitySnapshotDomain = defineSyncDomain({
  name: "productFacilities",
  table: "productFacilities",
  label: "Inventory Find Snapshots",
  syncClass: "A",
  intervalMs: 90_000,
  async sync(ctx, args: any = {}) {
    const resp = await workerGet(ctx, "oms/productFacilities/inventory", {
      pageSize: args?.pageSize || 50,
      pageIndex: args?.pageIndex || 0,
      ...(args?.facilityId ? { facilityId: args.facilityId } : {}),
      ...(args?.productStoreId ? { productStoreId: args.productStoreId } : {}),
    });
    const list = Array.isArray(resp?.productFacilities)
      ? resp.productFacilities
      : Array.isArray(resp?.inventoryList)
        ? resp.inventoryList
        : Array.isArray(resp)
          ? resp
          : [];
    const rows = list
      .filter((r: any) => r?.productId && r?.facilityId)
      .map((r: any) => ({
        ...r,
        productId: String(r.productId),
        facilityId: String(r.facilityId),
        quantityOnHandTotal: Number(r.quantityOnHandTotal ?? r.quantityOnHand ?? 0),
        availableToPromiseTotal: Number(r.availableToPromiseTotal ?? r.availableToPromise ?? 0),
        computedAtp: Number(r.computedAtp ?? r.availableToPromiseTotal ?? 0),
      }));
    if(rows.length > 0) {
      return productFacilityEntity.upsertMany(rows);
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    return (await productFacilitySnapshotDomain.sync(ctx, pk)) ?? 0;
  },
});

export const inventoryMovementDomain = defineSyncDomain({
  name: "inventoryMovements",
  table: "inventoryMovements",
  label: "Inventory Movement History",
  syncClass: "A",
  intervalMs: 120_000,
  async sync(ctx, args: any = {}) {
    const customParametersMap: Record<string, unknown> = {};
    if(args?.productId) {customParametersMap.productId = args.productId;}
    if(args?.facilityId) {customParametersMap.facilityId = args.facilityId;}

    const resp = await workerPost(ctx, "oms/dataDocumentView", {
      dataDocumentId: "InvReportInventoryMovements",
      pageSize: args?.pageSize || 50,
      pageIndex: args?.pageIndex || 0,
      customParametersMap,
    });
    const list = Array.isArray(resp?.entityValueList) ? resp.entityValueList : [];
    const rows = list
      .filter((r: any) => r?.inventoryItemId && r?.inventoryItemDetailSeqId)
      .map((r: any) => ({
        ...r,
        inventoryItemId: String(r.inventoryItemId),
        inventoryItemDetailSeqId: String(r.inventoryItemDetailSeqId),
      }));
    if(rows.length > 0) {
      return inventoryMovementEntity.upsertMany(rows);
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    return (await inventoryMovementDomain.sync(ctx, pk)) ?? 0;
  },
});
