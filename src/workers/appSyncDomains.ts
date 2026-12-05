/**
 * Central domain registry for the Inventory app sync worker.
 * Deep imports only — no Vue, no @common barrel.
 */
import type { SyncDomain } from "@common/db/types";
import {
  cycleCountProductSessionsDomain,
  cycleCountReviewDomain,
  cycleCountSessionsDomain,
  cycleCountsDomain,
} from "./domains/cycleCountDomain";
import {
  inventoryMovementDomain,
  inventoryReportDomain,
  productFacilitySnapshotDomain,
} from "./domains/inventoryDomain";
import {
  dataManagerLogDomain,
  serviceJobDomain,
  systemMessageDomain,
  systemMessageErrorDomain,
} from "./domains/opsLogDomains";
import {
  enumGroupMembersDomain,
  facilityPermissionsDomain,
  productStoreSettingsDomain,
  seedDomains,
} from "./domains/referenceDomains";
import {
  inventoryTransferDomain,
  transferDiscrepancyDomain,
  transferOrderDetailDomain,
  transferOrderDomain,
} from "./domains/transferDomain";

export const DOMAIN = {
  // Picked framework seed domains (Class B + product search-triggered)
  productStores: "productStore",
  statuses: "status",
  enums: "enum",
  enumTypes: "enumType",
  facilities: "facility",
  facilityTypes: "facilityType",
  facilityGroups: "facilityGroup",
  groupFacilities: "groupFacility",
  geos: "geo",
  carriers: "carrier",
  shipmentMethodTypes: "shipmentMethodType",
  paymentMethodTypes: "paymentMethodType",
  roleTypes: "roleType",
  shopifyShops: "shopifyShop",
  carrierShipmentMethods: "carrierShipmentMethod",
  statusFlowTransitions: "statusFlowTransition",
  productStoreFacilities: "productStoreFacility",
  productStoreFacilityGroups: "productStoreFacilityGroup",
  productStoreShipmentMethods: "productStoreShipmentMethod",
  products: "product",

  // App-own Class B reference domains
  facilityPermissions: "facilityPermissions",
  productStoreSettings: "productStoreSettings",
  enumGroupMembers: "enumGroupMembers",

  // App-own Class A live domains
  cycleCounts: "cycleCounts",
  cycleCountSessions: "cycleCountSessions",
  cycleCountReview: "cycleCountReview",
  cycleCountProductSessions: "cycleCountProductSessions",
  transferOrders: "transferOrders",
  transferOrderDetail: "transferOrderDetail",
  inventoryTransfers: "inventoryTransfers",
  transferDiscrepancies: "transferDiscrepancies",
  inventoryReports: "inventoryReports",
  productFacilities: "productFacilities",
  inventoryMovements: "inventoryMovements",

  // App-own Class C ops/log domains
  systemMessages: "systemMessages",
  systemMessageErrors: "systemMessageErrors",
  dataManagerLogs: "dataManagerLogs",
  serviceJobs: "serviceJobs",
} as const;

export const appSyncDomains: SyncDomain[] = [
  ...seedDomains,
  facilityPermissionsDomain,
  productStoreSettingsDomain,
  enumGroupMembersDomain,
  cycleCountsDomain,
  cycleCountSessionsDomain,
  cycleCountReviewDomain,
  cycleCountProductSessionsDomain,
  transferOrderDomain,
  transferOrderDetailDomain,
  inventoryTransferDomain,
  transferDiscrepancyDomain,
  inventoryReportDomain,
  productFacilitySnapshotDomain,
  inventoryMovementDomain,
  systemMessageDomain,
  systemMessageErrorDomain,
  dataManagerLogDomain,
  serviceJobDomain,
];
