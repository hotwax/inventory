/**
 * Class B reference & config domains for the Inventory app.
 * Uses deep @common/db imports only so sync workers compile into a single IIFE chunk.
 */
import { unwrapCollection, workerGet } from "@common/core/workerRemoteApi";
import { commonDomains } from "@common/db/domain/commonDomains";
import { defineSyncDomain } from "@common/db/sync/defineSyncDomain";
import { inventoryDb } from "../../db/inventoryDb";

const facilityEntity = inventoryDb.entity(inventoryDb.tables.facilities);
const productStoreEntity = inventoryDb.entity(inventoryDb.tables.productStores);
const facilityPermissionEntity = inventoryDb.entity(inventoryDb.tables.facilityPermissions);
const productStoreSettingEntity = inventoryDb.entity(inventoryDb.tables.productStoreSettings);
const enumGroupMemberEntity = inventoryDb.entity(inventoryDb.tables.enumGroupMembers);

export const seedDomains = [
  commonDomains.productStore,
  commonDomains.status,
  commonDomains.enum,
  commonDomains.enumType,
  commonDomains.facility,
  commonDomains.facilityType,
  commonDomains.facilityGroup,
  commonDomains.groupFacility,
  commonDomains.geo,
  commonDomains.carrier,
  commonDomains.shipmentMethodType,
  commonDomains.paymentMethodType,
  commonDomains.roleType,
  commonDomains.shopifyShop,
  commonDomains.carrierShipmentMethod,
  commonDomains.statusFlowTransition,
  commonDomains.productStoreFacility,
  commonDomains.productStoreFacilityGroup,
  commonDomains.productStoreShipmentMethod,
  commonDomains.product,
];

export const facilityPermissionsDomain = defineSyncDomain({
  name: "facilityPermissions",
  table: "facilityPermissions",
  label: "Facility Count Permissions",
  syncClass: "B",
  async sync() {
    const facilities = await facilityEntity.all();
    const rows = facilities.map((fac: any) => ({
      facilityId: fac.facilityId,
      facilityName: fac.facilityName || fac.facilityId,
      facilityTypeId: fac.facilityTypeId || "",
      allowVarianceApproval: fac.allowVarianceApproval || "N",
      requireBarcodeScan: fac.requireBarcodeScan || "N",
      hideSystemQty: fac.hideSystemQty || "N",
      allowDirectVariance: fac.allowDirectVariance || "N",
      lastUpdatedStamp: Date.now(),
    }));
    if(rows.length > 0) {
      return facilityPermissionEntity.upsertMany(rows);
    }

    return 0;
  },
  async refetchOne(_ctx, pk) {
    const facilityId = String(pk.facilityId || "");
    if(!facilityId) {return 0;}
    const fac = await facilityEntity.get(facilityId);
    if(!fac) {return 0;}

    return facilityPermissionEntity.upsertMany([{
      facilityId: fac.facilityId,
      facilityName: fac.facilityName || fac.facilityId,
      facilityTypeId: fac.facilityTypeId || "",
      allowVarianceApproval: pk.allowVarianceApproval ?? "Y",
      requireBarcodeScan: pk.requireBarcodeScan ?? "N",
      hideSystemQty: pk.hideSystemQty ?? "N",
      allowDirectVariance: pk.allowDirectVariance ?? "N",
      lastUpdatedStamp: Date.now(),
    }]);
  },
});

export const productStoreSettingsDomain = defineSyncDomain({
  name: "productStoreSettings",
  table: "productStoreSettings",
  label: "Product Store Settings",
  syncClass: "B",
  async sync(ctx) {
    const stores = await productStoreEntity.all();
    let written = 0;
    for(const store of stores) {
      try {
        const resp = await workerGet(ctx, `admin/productStores/${store.productStoreId}/settings`, { pageSize: 100 });
        const list = unwrapCollection(resp, "settings");
        if(list.length > 0) {
          written += await productStoreSettingEntity.upsertMany(list.map((s: any) => ({ ...s, productStoreId: store.productStoreId })),);
        }
      } catch {
        // Store settings endpoint may return 404 when empty; skip cleanly
      }
    }

    return written;
  },
  async refetchOne(ctx, pk) {
    const storeId = String(pk.productStoreId || "");
    if(!storeId) {return 0;}
    const resp = await workerGet(ctx, `admin/productStores/${storeId}/settings`, { pageSize: 100 });
    const list = unwrapCollection(resp, "settings");
    if(list.length > 0) {
      return productStoreSettingEntity.upsertMany(list.map((s: any) => ({ ...s, productStoreId: storeId })));
    }

    return 0;
  },
});

export const enumGroupMembersDomain = defineSyncDomain({
  name: "enumGroupMembers",
  table: "enumGroupMembers",
  label: "Enum Group Members",
  syncClass: "B",
  async sync(ctx) {
    try {
      const resp = await workerGet(ctx, "admin/enums", { enumGroupId: "INV_VARIANCE_REASONS", pageSize: 100 });
      const list = unwrapCollection(resp);
      if(list.length > 0) {
        const rows = list.map((row: any) => ({
          enumGroupId: row.enumGroupId || "INV_VARIANCE_REASONS",
          enumId: row.enumId,
          fromDate: row.fromDate || 0,
          thruDate: row.thruDate,
          sequenceNum: row.sequenceNum || 0,
        }));

        return enumGroupMemberEntity.upsertMany(rows);
      }
    } catch {
      // Instance may have no enum groups configured
    }

    return 0;
  },
});
