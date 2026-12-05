import { commonDomains } from "@common/db/domain/commonDomains";
import { cycleCountProductSessionsDomain, cycleCountReviewDomain, cycleCountsDomain } from "./domains/cycleCountDomain";

export const appSyncDomains = [
  commonDomains.facility, commonDomains.status, commonDomains.productStore,
  commonDomains.productStoreFacility, commonDomains.carrier, commonDomains.shipmentMethodType, commonDomains.productStoreShipmentMethod,
  cycleCountsDomain, cycleCountReviewDomain, cycleCountProductSessionsDomain,
];
