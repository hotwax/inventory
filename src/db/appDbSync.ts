import { setupAppDbSync } from "@common/db/sync/setupAppDbSync";
import { createSyncService } from "@common/db/sync/syncService";
import workerUrl from "../workers/appSync.worker.ts?worker&url";
import { inventoryDb } from "./inventoryDb";


const appDbSync = setupAppDbSync({
  db: inventoryDb,
  getWorkerUrl: () => new URL(workerUrl, import.meta.url),
  createSyncService: options => createSyncService({
    ...options,
    domains: [{ name: "facility" }, { name: "status" }, { name: "productStore" }],
  }),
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
