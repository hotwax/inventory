import { setupAppDbSync } from "@common/db/sync/setupAppDbSync";
import { createSyncService } from "@common/db/sync/syncService";
import workerUrl from "../workers/appSync.worker.ts?worker&url";
import { inventoryDb } from "./inventoryDb";


const appDbSync = setupAppDbSync({
  db: inventoryDb,
  getWorkerUrl: () => new URL(workerUrl, import.meta.url),
  createSyncService,
});

export const {
  syncService,
  startAppDbSync,
  stopAppDbSync,
  refreshAfterMutation,
  resyncDomain,
  resyncReferenceData,
  bootstrapState,
  activateSyncDomains,
  deactivateSyncDomains,
  createSyncDomainOwner,
  syncDomainsReady,
  syncDomainsError,
  syncNow,
} = appDbSync;

// Login runs outside a page. Resolve the preference against the directory the worker just seeded.
export async function getLoginProductStoreIds(): Promise<string[]> {
  const stores = await inventoryDb.entity<{ productStoreId: string }>(inventoryDb.tables.productStores).all();

  return stores.map(store => store.productStoreId);
}
