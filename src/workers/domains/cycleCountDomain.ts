/**
 * Class A domains for Cycle Count Admin: cycleCounts, cycleCountSessions (+ items), cycleCountReviews.
 */
import { pageAll, unwrapCollection, workerGet } from "@common/core/workerRemoteApi";
import { defineSyncDomain } from "@common/db/sync/defineSyncDomain";
import { inventoryDb } from "../../db/inventoryDb";
import { type CountQueue, queueStatuses } from "../../types/cycleCount";

const cycleCountEntity = inventoryDb.entity(inventoryDb.tables.cycleCounts);
const cycleCountSessionEntity = inventoryDb.entity(inventoryDb.tables.cycleCountSessions);
const cycleCountItemEntity = inventoryDb.entity(inventoryDb.tables.cycleCountItems);
const cycleCountReviewEntity = inventoryDb.entity(inventoryDb.tables.cycleCountReviews);

async function syncCount(ctx: Parameters<typeof workerGet>[0], workEffortId: string) {
  const record = await workerGet(ctx, `inventory-cycle-count/cycleCounts/workEfforts/${encodeURIComponent(workEffortId)}`);
  if(record?.workEffortId !== workEffortId) {throw new Error("Invalid cycle count response");}
  const queue = Object.entries(queueStatuses).find(([, statuses]) => statuses.includes(record.statusId))?.[0];

  return cycleCountEntity.upsertMany([{ ...record, queue }]);
}

export const cycleCountsDomain = defineSyncDomain({
  name: "cycleCounts",
  table: "cycleCounts",
  label: "Cycle Counts",
  syncClass: "A",
  intervalMs: 60_000,
  async sync(ctx, args: { queue?: CountQueue; workEffortId?: string } = {}) {
    if(args.workEffortId) {return syncCount(ctx, args.workEffortId);}
    const queue = args.queue;
    if(!queue || !queueStatuses[queue]) {return 0;}
    const counts = await pageAll({
      ctx, url: "inventory-cycle-count/cycleCounts/workEfforts", collectionKey: "cycleCounts",
      params: { statusId: queueStatuses[queue].join(","), statusId_op: "in" },
      batchSize: 100, maxPages: Number.MAX_SAFE_INTEGER,
      keyOf: row => row.workEffortId, strictCollection: true, requireComplete: true,
    });
    if(counts.some(count => !count.workEffortId || !queueStatuses[queue].includes(count.statusId))) {
      throw new Error("Invalid cycle count queue response");
    }
    const { written } = await cycleCountEntity.snapshotReplace(counts.map(count => ({ ...count, queue })), { field: "queue", value: queue });

    return written;
  },
  refetchOne(ctx, pk) {
    return syncCount(ctx, String(pk.workEffortId));
  },
});

export const cycleCountSessionsDomain = defineSyncDomain({
  name: "cycleCountSessions",
  table: "cycleCountSessions",
  label: "Cycle Count Sessions & Items",
  syncClass: "A",
  intervalMs: 60_000,
  async sync(ctx, args: any = {}) {
    const workEffortId = String(args?.workEffortId || "");
    if(!workEffortId) {return 0;}

    const resp = await workerGet(ctx, `inventory-cycle-count/cycleCounts/workEfforts/${workEffortId}/sessions`, {
      pageSize: 100,
    });
    const sessions = unwrapCollection(resp, "sessions");
    if(sessions.length > 0) {
      await cycleCountSessionEntity.upsertMany(sessions.map((s: any) => ({ ...s, workEffortId: s.workEffortId || workEffortId })),);
      const itemRows: any[] = [];
      for(const s of sessions) {
        if(Array.isArray(s.items)) {
          for(const item of s.items) {
            itemRows.push({
              ...item,
              workEffortId,
              inventoryCountImportId: item.inventoryCountImportId || s.inventoryCountImportId,
              importItemSeqId: item.importItemSeqId || item.itemSeqId || String(itemRows.length + 1),
            });
          }
        }
      }
      if(itemRows.length > 0) {
        await cycleCountItemEntity.upsertMany(itemRows);
      }
    }

    return sessions.length;
  },
  async refetchOne(ctx, pk) {
    const workEffortId = String(pk.workEffortId || "");
    if(!workEffortId) {return 0;}

    return (await cycleCountSessionsDomain.sync(ctx, { workEffortId })) ?? 0;
  },
});

export const cycleCountReviewDomain = defineSyncDomain({
  name: "cycleCountReview",
  table: "cycleCountReviews",
  label: "Cycle Count Variance Review",
  syncClass: "A",
  intervalMs: 60_000,
  async sync(ctx, args: any = {}) {
    const workEffortId = String(args?.workEffortId || "");
    if(!workEffortId) {return 0;}

    const reviews = await pageAll({
      ctx, url: `inventory-cycle-count/cycleCounts/workEfforts/${encodeURIComponent(workEffortId)}/reviews`,
      batchSize: 250, maxPages: Number.MAX_SAFE_INTEGER, strictCollection: true, requireComplete: true,
      keyOf: row => JSON.stringify([row.productId, row.facilityId]),
    });
    if(reviews.some(row => !row.productId || !row.facilityId || row.workEffortId !== workEffortId)) {
      throw new Error("Invalid cycle count review response");
    }
    const { written } = await cycleCountReviewEntity.snapshotReplace(reviews, { field: "workEffortId", value: workEffortId });

    return written;
  },
  async refetchOne(ctx, pk) {
    return (await cycleCountReviewDomain.sync(ctx, pk)) ?? 0;
  },
});


export const cycleCountProductSessionsDomain = defineSyncDomain({
  name: "cycleCountProductSessions",
  table: "cycleCountProductSessions",
  label: "Sessions counting a product",
  syncClass: "A",
  intervalMs: 60_000,
  async sync(ctx, args: any = {}) {
    const { workEffortId, productId } = args;
    if(!workEffortId || !productId) {return 0;}
    const rows = await workerGet(ctx, `inventory-cycle-count/cycleCounts/workEfforts/${encodeURIComponent(workEffortId)}/count`, { productId });
    if(!Array.isArray(rows) || rows.some(row => !row.inventoryCountImportId)) {throw new Error("Invalid count sessions response");}
    const { written } = await inventoryDb.entity(inventoryDb.tables.cycleCountProductSessions).snapshotReplace(
      rows.map(row => ({ ...row, workEffortId, productId })),
      { field: "[workEffortId+productId]", value: [workEffortId, productId] },
    );

    return written;
  },
  async refetchOne(ctx, pk) {
    return (await cycleCountProductSessionsDomain.sync(ctx, pk)) ?? 0;
  },
});
