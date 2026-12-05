import { exposeWorkerHarness } from "@common/db/sync/pollingWorkerHarness";
import { registerSyncDomain } from "@common/db/sync/syncRegistry";
import { inventoryDb } from "../db/inventoryDb";
import { appSyncDomains } from "./appSyncDomains";

for(const domain of appSyncDomains) {
  registerSyncDomain(domain);
}

exposeWorkerHarness((omsInstance) => {
  inventoryDb.setOmsInstanceResolver(() => omsInstance);

  return inventoryDb.get(omsInstance);
});
