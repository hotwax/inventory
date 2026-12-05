/**
 * Class C operational domains: systemMessages, systemMessageErrors, dataManagerLogs, serviceJobs.
 * Every Class C domain implements refetchOne per AccxUI wiring rules.
 */
import { pageAll, unwrapCollection, workerGet } from "@common/core/workerRemoteApi";
import { defineSyncDomain } from "@common/db/sync/defineSyncDomain";
import { inventoryDb } from "../../db/inventoryDb";

const systemMessageEntity = inventoryDb.entity(inventoryDb.tables.systemMessages);
const systemMessageErrorEntity = inventoryDb.entity(inventoryDb.tables.systemMessageErrors);
const dataManagerLogEntity = inventoryDb.entity(inventoryDb.tables.dataManagerLogs);
const serviceJobEntity = inventoryDb.entity(inventoryDb.tables.serviceJobs);

export const systemMessageDomain = defineSyncDomain({
  name: "systemMessages",
  table: "systemMessages",
  label: "System Messages",
  syncClass: "C",
  async sync(ctx, args: any = {}) {
    try {
      const list = await pageAll({
        ctx,
        url: "oms/systemMessages",
        params: { orderByField: "-initDate", pageSize: 25, ...(args || {}) },
        batchSize: 25,
        maxPages: 2,
      });
      if(list.length > 0) {
        return systemMessageEntity.upsertMany(list);
      }
    } catch {
      return 0;
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    const id = String(pk.systemMessageId || "");
    if(!id) {return 0;}
    const resp = await workerGet(ctx, `oms/systemMessages/${id}`);
    const row = resp?.systemMessage || resp;
    if(row?.systemMessageId) {
      return systemMessageEntity.upsertMany([row]);
    }

    return 0;
  },
});

export const systemMessageErrorDomain = defineSyncDomain({
  name: "systemMessageErrors",
  table: "systemMessageErrors",
  label: "System Message Errors",
  syncClass: "C",
  sync() {
    return Promise.resolve(0);
  },
  async refetchOne(ctx, pk) {
    const id = String(pk.systemMessageId || "");
    if(!id) {return 0;}
    const resp = await workerGet(ctx, `oms/systemMessages/${id}/errors`);
    const list = unwrapCollection(resp, "errors");
    if(list.length > 0) {
      return systemMessageErrorEntity.upsertMany(list.map((e: any) => ({ ...e, systemMessageId: id, errorDate: e.errorDate || Date.now() })),);
    }

    return 0;
  },
});

export const dataManagerLogDomain = defineSyncDomain({
  name: "dataManagerLogs",
  table: "dataManagerLogs",
  label: "Data Manager Logs",
  syncClass: "C",
  async sync(ctx, args: any = {}) {
    try {
      const list = await pageAll({
        ctx,
        url: "oms/dataManager/logs",
        collectionKey: "logs",
        params: { orderByField: "-createdDate", pageSize: 25, ...(args || {}) },
        batchSize: 25,
        maxPages: 2,
      });
      if(list.length > 0) {
        return dataManagerLogEntity.upsertMany(list);
      }
    } catch {
      return 0;
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    const logId = String(pk.logId || "");
    const configId = pk.configId ? String(pk.configId) : undefined;
    const resp = await workerGet(ctx, "oms/dataManager/logs", {
      ...(logId ? { logId } : {}),
      ...(configId ? { configId } : {}),
      pageSize: 25,
    });
    const list = unwrapCollection(resp, "logs");
    if(list.length > 0) {
      return dataManagerLogEntity.upsertMany(list);
    }

    return 0;
  },
});

export const serviceJobDomain = defineSyncDomain({
  name: "serviceJobs",
  table: "serviceJobs",
  label: "Service Jobs",
  syncClass: "C",
  async sync(ctx) {
    try {
      const resp = await workerGet(ctx, "oms/serviceJobs", { pageSize: 50 });
      const list = unwrapCollection(resp, "serviceJobs");
      if(list.length > 0) {
        return serviceJobEntity.upsertMany(list);
      }
    } catch {
      return 0;
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    const jobName = String(pk.jobName || "");
    if(!jobName) {return 0;}
    const resp = await workerGet(ctx, `oms/serviceJobs/${jobName}`);
    const row = resp?.serviceJob || resp;
    if(row?.jobName) {
      return serviceJobEntity.upsertMany([row]);
    }

    return 0;
  },
});
