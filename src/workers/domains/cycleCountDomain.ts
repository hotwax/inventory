/**
 * Class A domains for Cycle Count Admin: cycleCounts, cycleCountSessions (+ items), cycleCountReviews.
 */
import { pageAll, unwrapCollection, workerGet } from "@common/core/workerRemoteApi";
import { defineSyncDomain } from "@common/db/sync/defineSyncDomain";
import { inventoryDb } from "../../db/inventoryDb";

const cycleCountEntity = inventoryDb.entity(inventoryDb.tables.cycleCounts);
const cycleCountSessionEntity = inventoryDb.entity(inventoryDb.tables.cycleCountSessions);
const cycleCountItemEntity = inventoryDb.entity(inventoryDb.tables.cycleCountItems);
const cycleCountReviewEntity = inventoryDb.entity(inventoryDb.tables.cycleCountReviews);

export const cycleCountsDomain = defineSyncDomain({
  name: "cycleCounts",
  table: "cycleCounts",
  label: "Cycle Counts",
  syncClass: "A",
  intervalMs: 60_000,
  async sync(ctx, args: any = {}) {
    const params: Record<string, unknown> = {
      orderByField: "-createdDate",
      pageSize: 50,
    };
    if(args?.statusId) {params.statusId = args.statusId;}
    if(args?.facilityId) {params.facilityId = args.facilityId;}

    const list = await pageAll({
      ctx,
      url: "inventory-cycle-count/cycleCounts/workEfforts",
      collectionKey: "cycleCounts",
      params,
      batchSize: 50,
      maxPages: 4,
    });
    if(list.length > 0) {
      return cycleCountEntity.upsertMany(list);
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    const workEffortId = String(pk.workEffortId || "");
    if(!workEffortId) {return 0;}
    const resp = await workerGet(ctx, `inventory-cycle-count/cycleCounts/workEfforts/${workEffortId}`);
    const record = resp?.workEffort || resp;
    if(record?.workEffortId) {
      return cycleCountEntity.upsertMany([record]);
    }

    return 0;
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

    const params: Record<string, unknown> = {
      pageSize: 50,
    };
    if(args?.facilityId) {params.facilityId = args.facilityId;}
    if(args?.decisionStatusId) {params.decisionStatusId = args.decisionStatusId;}

    const list = await pageAll({
      ctx,
      url: `inventory-cycle-count/cycleCounts/workEfforts/${encodeURIComponent(workEffortId)}/reviews`,
      params,
      batchSize: 50,
      maxPages: 4,
    });
    if(list.length > 0) {
      const normalized = list.map((row: any) => ({
        ...row,
        workEffortId: String(row.workEffortId || workEffortId),
        productId: String(row.productId || ""),
        facilityId: String(row.facilityId || ""),
      }));

      return cycleCountReviewEntity.upsertMany(normalized);
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    return (await cycleCountReviewDomain.sync(ctx, pk)) ?? 0;
  },
});
