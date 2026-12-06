import { commonDomains } from "@common/db/domain/commonDomains";
import { countPermissionsDomain } from "./domains/countPermissions";
import { cycleCountProductSessionsDomain, cycleCountReviewDomain, cycleCountsDomain } from "./domains/cycleCountDomain";

export const appSyncDomains = [
  commonDomains.facility, commonDomains.status, commonDomains.enum, commonDomains.enumType, commonDomains.productStore,
  commonDomains.productStoreFacility, commonDomains.carrier, commonDomains.shipmentMethodType, commonDomains.productStoreShipmentMethod,
  countPermissionsDomain, cycleCountsDomain, cycleCountReviewDomain, cycleCountProductSessionsDomain,
];
