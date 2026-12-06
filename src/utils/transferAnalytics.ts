import { DateTime } from "luxon";
import type { ReportingPeriod } from "@/utils/inventoryReports";

export interface ShipmentLine {
  orderId: string;
  orderItemSeqId: string;
  shipmentId: string;
  shipmentItemSeqId: string;
  productId: string;
  quantity: number;
  originFacilityId?: string;
  destinationFacilityId?: string;
  statusFlowId: string;
  shipmentTypeId: string;
  shipmentStatus: string;
  itemStatus: string;
  externalId?: string;
  orderName?: string;
}
export interface Receipt {
  statusFlowId?: string;
  facilityId?: string;
  receiptId: string;
  orderId?: string;
  orderItemSeqId?: string;
  shipmentId?: string;
  shipmentItemSeqId?: string;
  productId?: string;
  quantityAccepted?: number;
  quantityRejected?: number;
  datetimeReceived: number;
}
export interface Dispatch {
  shipmentId: string;
  orderId: string;
  statusDate: number;
}
export interface StageItem {
  orderId: string;
  orderName?: string;
  itemStatus: string;
  orderStatus: string;
  statusFlowId: string;
  orderDate: number;
}
export const ageBuckets = ["0–2 days", "3–7 days", "8–14 days", "15+ days"] as const;
const key = (...parts: (string | undefined)[]) => JSON.stringify(parts);
const forReceiving = (l: ShipmentLine) =>
  l.statusFlowId === "TO_Fulfill_And_Receive" &&
  ["OUT_TRANSFER", "IN_TRANSFER"].includes(l.shipmentTypeId) &&
  l.itemStatus !== "ITEM_CANCELLED" &&
  Number(l.quantity) > 0 &&
  ["SHIPMENT_SHIPPED", "SHIPMENT_DELIVERED", "PURCH_SHIP_SHIPPED", "PURCH_SHIP_RECEIVED"].includes(l.shipmentStatus);

export function reconcileTransfers(raw: ShipmentLine[], receipts: Receipt[], dispatches: Dispatch[]) {
  const dates = new Map<string, number>();
  for(const d of dispatches) {
    dates.set(d.shipmentId, Math.min(d.statusDate, dates.get(d.shipmentId) ?? Infinity));
  }
  const eligible = raw.filter(forReceiving);
  const allocKey = (l: ShipmentLine) => key(l.shipmentId, l.orderId, l.orderItemSeqId, l.productId);
  const byAllocation = new Map<string, ShipmentLine[]>();
  for(const l of eligible) {
    const k = allocKey(l);
    byAllocation.set(k, [...(byAllocation.get(k) || []), l]);
  }
  // Older OMS transfers have a receiving shipment named INTR<outboundShipmentId>.
  // Use the shipped allocation once and allow receipts to reference either leg.
  const mirror = new Map<ShipmentLine, ShipmentLine>();
  for(const l of eligible) {
    if(l.shipmentTypeId !== "IN_TRANSFER" || !l.externalId?.startsWith("INTR")) {
      continue;
    }
    const matches = byAllocation.get(key(l.externalId.slice(4), l.orderId, l.orderItemSeqId, l.productId)) || [];
    const from = matches.length === 1 ? matches[0] : matches.find((m) => m.shipmentItemSeqId === l.shipmentItemSeqId);
    if(from) {
      mirror.set(l, from);
    }
  }
  const entries = eligible
    .filter((l) => !mirror.has(l))
    .map((line) => ({
      line,
      shippedAt: dates.get(line.shipmentId),
      accepted: 0,
      rejected: 0,
      wrong: 0,
      receipts: [] as Receipt[],
      uncertain: false,
      closed: line.itemStatus === "ITEM_COMPLETED" || line.shipmentStatus === "PURCH_SHIP_RECEIVED",
    }));
  type Entry = (typeof entries)[number];
  const byLine = new Map(entries.map((entry) => [entry.line, entry]));
  const index = new Map<string, Set<Entry>>();
  const add = (k: string, entry: Entry) => {
    if(!index.has(k)) {
      index.set(k, new Set());
    }
    index.get(k)!.add(entry);
  };
  for(const line of eligible) {
    const e = byLine.get(mirror.get(line) || line)!;
    if(line.shipmentStatus === "PURCH_SHIP_RECEIVED") {
      e.closed = true;
    }
    e.shippedAt ??= dates.get(line.shipmentId);
    add(key("shipment", line.shipmentId, line.shipmentItemSeqId), e);
    add(key("header", line.shipmentId), e);
    add(key("item", line.orderId, line.orderItemSeqId), e);
    add(key("order", line.orderId), e);
  }
  const unmatched: Receipt[] = [];
  for(const r of new Map(receipts.map((r) => [r.receiptId, r])).values()) {
    const exact = r.shipmentId && r.shipmentItemSeqId;
    const k = exact
      ? key("shipment", r.shipmentId, r.shipmentItemSeqId)
      : r.shipmentId
        ? key("header", r.shipmentId)
        : r.orderItemSeqId
          ? key("item", r.orderId, r.orderItemSeqId)
          : key("order", r.orderId);
    let possible = [...(index.get(k) || [])].filter((e) => (!r.orderId || e.line.orderId === r.orderId) && (!r.orderItemSeqId || e.line.orderItemSeqId === r.orderItemSeqId));
    if(!exact && possible.length > 1 && r.productId) {
      const matching = possible.filter((e) => e.line.productId === r.productId);
      if(matching.length) {
        possible = matching;
      }
    }
    if(possible.length !== 1 || (!exact && !r.orderItemSeqId && possible[0]?.line.productId !== r.productId)) {
      unmatched.push(r);
      // A stale line reference is not evidence that the shipped units were missing.
      const candidates = possible.length
        ? possible
        : [...(index.get(r.shipmentId ? key("header", r.shipmentId) : key("item", r.orderId, r.orderItemSeqId)) || [])];
      for(const e of candidates) {
        e.uncertain = true;
      }
      continue;
    }
    const e = possible[0];
    e.receipts.push(r);
    const a = Number(r.quantityAccepted || 0),
      b = Number(r.quantityRejected || 0);
    if(r.productId && e.line.productId !== r.productId) {
      e.wrong += a + b;
    } else {
      e.accepted += a;
      e.rejected += b;
    }
  }

  return {
    unmatched,
    lines: entries.map((e) => {
      const shipped = Number(e.line.quantity);
      const delta = e.accepted + e.rejected + e.wrong - shipped;

      return {
        ...e,
        shipped,
        short: e.closed && !e.uncertain ? Math.max(0, -delta) : 0,
        over: Math.max(0, delta),
        outstanding: e.closed || e.uncertain ? 0 : Math.max(0, shipped - e.accepted - e.rejected),
      };
    }),
  };
}

type Reconciled = ReturnType<typeof reconcileTransfers>;
export function transferQueues(items: StageItem[], reconciled: Reconciled, zone: string, now: number) {
  const stages = {
    approval: new Map<string, number>(),
    fulfillment: new Map<string, number>(),
    inTransit: new Map<string, number>(),
    receiveOnly: new Map<string, number>(),
  };
  for(const i of items) {
    const stage =
      i.itemStatus === "ITEM_CREATED" && i.orderStatus === "ORDER_CREATED"
        ? "approval"
        : i.itemStatus === "ITEM_PENDING_FULFILL"
          ? "fulfillment"
          : i.itemStatus === "ITEM_PENDING_RECEIPT" && i.statusFlowId === "TO_Receive_Only"
            ? "receiveOnly"
            : undefined;
    if(stage) {
      stages[stage].set(i.orderId, i.orderDate);
    }
  }
  const aging = new Map<string, number[]>();
  let unknownDispatch = 0;
  const day = (ms: number) => DateTime.fromMillis(ms, { zone }).startOf("day");
  const today = day(now);
  for(const l of reconciled.lines) {
    const dest = l.line.destinationFacilityId || "";
    if(l.outstanding > 0) {
      const prior = stages.inTransit.get(l.line.orderId);
      stages.inTransit.set(l.line.orderId, Math.min(prior || Infinity, l.shippedAt || Infinity));
      if(!l.shippedAt) {
        unknownDispatch += l.outstanding;
        continue;
      }
      const days = today.diff(day(l.shippedAt), "days").days;
      const buckets = aging.get(dest) || [0, 0, 0, 0];
      buckets[days < 3 ? 0 : days < 8 ? 1 : days < 15 ? 2 : 3] += l.outstanding;
      aging.set(dest, buckets);
    }
  }

  return {
    stages,
    unknownDispatch,
    aging: [...aging].sort((a, b) => b[1][3] - a[1][3] || b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0)),
  };
}

export function receivingSummary(reconciled: Reconciled, period: ReportingPeriod) {
  type Line = Reconciled["lines"][number];
  const lanes = new Map<
    string,
    {
      key: string;
      origin: string;
      dest: string;
      finalized: number;
      affected: number;
      short: number;
      over: number;
      rejected: number;
      wrong: number;
      details: Line[];
    }
  >();
  const openExceptions: Line[] = [];
  let excluded = 0;
  for(const l of reconciled.lines) {
    const origin = l.line.originFacilityId || "",
      dest = l.line.destinationFacilityId || "";
    if(!l.shippedAt || l.shippedAt < period.from || l.shippedAt > period.thru) {continue;}
    if(l.uncertain) {
      if(l.closed) {excluded++;}
      continue;
    }
    if(!l.closed) {
      if(l.over || l.rejected || l.wrong) {openExceptions.push(l);}
      continue;
    }
    const k = key(origin, dest);
    const lane = lanes.get(k) || { key: k, origin, dest, finalized: 0, affected: 0, short: 0, over: 0, rejected: 0, wrong: 0, details: [] };
    lane.finalized++;
    if(l.short || l.over || l.rejected || l.wrong) {
      lane.affected++;
      lane.short += l.short;
      lane.over += l.over;
      lane.rejected += l.rejected;
      lane.wrong += l.wrong;
      lane.details.push(l);
    }
    lanes.set(k, lane);
  }

  return {
    excluded, openExceptions,
    lanes: [...lanes.values()].sort((a, b) => b.affected / b.finalized - a.affected / a.finalized || b.finalized - a.finalized),
    unmatched: reconciled.unmatched.filter((r) => r.datetimeReceived >= period.from && r.datetimeReceived <= period.thru),
  };
}
