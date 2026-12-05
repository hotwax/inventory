/**
 * Class A domains for Transfers: transferOrders, transferOrderItems + transferOrderShipments,
 * standalone inventoryTransfers, and receiving transferDiscrepancies.
 */
import { pageAll, unwrapCollection, workerGet, workerPost } from "@common/core/workerRemoteApi";
import { defineSyncDomain } from "@common/db/sync/defineSyncDomain";
import { inventoryDb } from "../../db/inventoryDb";

const transferOrderEntity = inventoryDb.entity(inventoryDb.tables.transferOrders);
const transferOrderItemEntity = inventoryDb.entity(inventoryDb.tables.transferOrderItems);
const transferOrderShipmentEntity = inventoryDb.entity(inventoryDb.tables.transferOrderShipments);
const inventoryTransferEntity = inventoryDb.entity(inventoryDb.tables.inventoryTransfers);
const transferDiscrepancyEntity = inventoryDb.entity(inventoryDb.tables.transferDiscrepancies);

export const transferOrderDomain = defineSyncDomain({
  name: "transferOrders",
  table: "transferOrders",
  label: "Transfer Orders",
  syncClass: "A",
  intervalMs: 60_000,
  async sync(ctx, args: any = {}) {
    const params: Record<string, unknown> = {
      orderTypeId: "TRANSFER_ORDER",
      orderByField: "-orderDate",
      pageSize: 50,
    };
    if(args?.orderStatusId) {params.orderStatusId = args.orderStatusId;}
    if(args?.productStoreId) {params.productStoreId = args.productStoreId;}

    const list = await pageAll({
      ctx,
      url: "oms/transferOrders",
      collectionKey: "orders",
      params,
      batchSize: 50,
      maxPages: 4,
    });
    if(list.length > 0) {
      return transferOrderEntity.upsertMany(list);
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    const orderId = String(pk.orderId || "");
    if(!orderId) {return 0;}
    const resp = await workerGet(ctx, `oms/transferOrders/${orderId}`);
    const order = resp?.order || resp;
    if(order?.orderId) {
      return transferOrderEntity.upsertMany([order]);
    }

    return 0;
  },
});

export const transferOrderDetailDomain = defineSyncDomain({
  name: "transferOrderDetail",
  table: "transferOrderItems",
  label: "Transfer Order Detail",
  syncClass: "A",
  intervalMs: 60_000,
  async sync(ctx, args: any = {}) {
    const orderId = String(args?.orderId || "");
    if(!orderId) {return 0;}

    const resp = await workerGet(ctx, `oms/transferOrders/${orderId}`);
    const order = resp?.order || resp;
    if(!order?.orderId) {return 0;}

    await transferOrderEntity.upsertMany([order]);
    const items = Array.isArray(order.items) ? order.items : [];
    if(items.length > 0) {
      await transferOrderItemEntity.upsertMany(items.map((item: any) => ({ ...item, orderId: item.orderId || orderId })),);
    }
    const shipments = Array.isArray(order.shipments) ? order.shipments : [];
    if(shipments.length > 0) {
      await transferOrderShipmentEntity.upsertMany(shipments.map((s: any) => ({ ...s, primaryOrderId: s.primaryOrderId || orderId })),);
    }

    return items.length;
  },
  async refetchOne(ctx, pk) {
    return (await transferOrderDetailDomain.sync(ctx, pk)) ?? 0;
  },
});

export const inventoryTransferDomain = defineSyncDomain({
  name: "inventoryTransfers",
  table: "inventoryTransfers",
  label: "Inventory Transfers",
  syncClass: "A",
  intervalMs: 60_000,
  async sync(ctx, args: any = {}) {
    const params: Record<string, unknown> = {
      orderByField: "-sendDate",
      pageSize: 50,
    };
    if(args?.statusId) {params.statusId = args.statusId;}
    if(args?.facilityId) {params.facilityId = args.facilityId;}

    const list = await pageAll({
      ctx,
      url: "oms/inventoryTransfers",
      params,
      batchSize: 50,
      maxPages: 4,
    });
    if(list.length > 0) {
      return inventoryTransferEntity.upsertMany(list);
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    const id = String(pk.inventoryTransferId || "");
    if(!id) {return 0;}
    const resp = await workerGet(ctx, "oms/inventoryTransfers", { inventoryTransferId: id });
    const list = unwrapCollection(resp);
    if(list.length > 0) {
      return inventoryTransferEntity.upsertMany(list);
    }

    return 0;
  },
});

export const transferDiscrepancyDomain = defineSyncDomain({
  name: "transferDiscrepancies",
  table: "transferDiscrepancies",
  label: "Transfer Receiving Discrepancies",
  syncClass: "A",
  intervalMs: 90_000,
  async sync(ctx, args: any = {}) {
    const resp = await workerPost(ctx, "oms/dataDocumentView", {
      dataDocumentId: "InvReportReceivingDiscrepancy",
      pageSize: args?.pageSize || 100,
      pageIndex: args?.pageIndex || 0,
      customParametersMap: args?.facilityId ? { facilityId: args.facilityId } : {},
    });
    const list = Array.isArray(resp?.entityValueList) ? resp.entityValueList : [];
    const rows = list.map((r: any) => {
      const ordered = Number(r.orderedQuantity ?? 0);
      const accepted = Number(r.quantityAccepted ?? 0);
      const rejected = Number(r.quantityRejected ?? 0);

      return {
        ...r,
        receiptId: String(r.receiptId || ""),
        orderId: String(r.orderId || ""),
        orderItemSeqId: String(r.orderItemSeqId || "00001"),
        orderedQuantity: ordered,
        quantityAccepted: accepted,
        quantityRejected: rejected,
        discrepancyQty: accepted - ordered,
      };
    });
    if(rows.length > 0) {
      return transferDiscrepancyEntity.upsertMany(rows);
    }

    return 0;
  },
  async refetchOne(ctx, pk) {
    return (await transferDiscrepancyDomain.sync(ctx, pk)) ?? 0;
  },
});
