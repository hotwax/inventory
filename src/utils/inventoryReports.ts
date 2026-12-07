import { DateTime } from "luxon";

export type ReportingPeriod = { from: number; thru: number; zone: string };
export type CountDecision = { closedAt: number; systemQuantity?: number; countedQuantity?: number; lineCount: number };
export type DueCount = { facilityId: string; statusId: string; dueAt: number; closedAt?: number };
export type Posted = {
  physicalInventoryId: string;
  inventoryItemId: string;
  facilityId: string;
  productId: string;
  sku?: string;
  reasonEnumId?: string;
  varianceReasonId?: string;
  legacyReasonDescription?: string;
  quantityOnHandVar?: number;
  createdStamp: number;
};

export function inventorySummary(decisions: CountDecision[], due: DueCount[], posted: Posted[], period: ReportingPeriod, now: number) {
  const local = (ms: number) => DateTime.fromMillis(ms, { zone: period.zone });
  const weeks = new Map<string, { label: string; exact: number; measured: number; missing: number }>();
  for(let d = local(period.from).startOf("week"); d.toMillis() <= period.thru; d = d.plus({ weeks: 1 })) {
    weeks.set(d.toISODate()!, { label: d.toFormat("MMM d, yyyy"), exact: 0, measured: 0, missing: 0 });
  }
  for(const row of decisions) {
    const week = weeks.get(local(row.closedAt).startOf("week").toISODate()!);
    if(!week) {
      continue;
    }
    const n = Number(row.lineCount);
    if(row.countedQuantity == null || row.systemQuantity == null) {
      week.missing += n;
      continue;
    }
    week.measured += n;
    if(Number(row.countedQuantity) === Number(row.systemQuantity)) {
      week.exact += n;
    }
  }
  const facilities = new Map<string, { id: string; onTime: number; late: number; overdue: number; upcoming: number; unknown: number }>();
  for(const row of due) {
    if(row.statusId === "CYCLE_CNT_CNCL" || !row.dueAt) {
      continue;
    }
    const f = facilities.get(row.facilityId) || { id: row.facilityId, onTime: 0, late: 0, overdue: 0, upcoming: 0, unknown: 0 };
    if(row.statusId === "CYCLE_CNT_CLOSED") {
      f[!row.closedAt ? "unknown" : row.closedAt <= row.dueAt ? "onTime" : "late"]++;
    } else {
      f[row.dueAt < now ? "overdue" : "upcoming"]++;
    }
    facilities.set(f.id, f);
  }
  const reasons = new Map<string, { id: string; description?: string; added: number; removed: number }>();
  const items = new Map<
    string,
    { product: string; sku: string; facility: string; added: number; removed: number; adjustments: Set<string>; last: number }
  >();
  for(const row of posted) {
    const quantity = Number(row.quantityOnHandVar);
    if(!Number.isFinite(quantity) || !quantity) {
      continue;
    }
    const reason = row.reasonEnumId || row.varianceReasonId || "";
    const r = reasons.get(reason) || {
      id: reason,
      added: 0,
      removed: 0,
      description: reason === row.varianceReasonId ? row.legacyReasonDescription : undefined,
    };
    const key = JSON.stringify([row.productId, row.facilityId]);
    const item = items.get(key) || {
      product: row.productId,
      sku: row.sku || row.productId,
      facility: row.facilityId,
      added: 0,
      removed: 0,
      adjustments: new Set<string>(),
      last: 0,
    };
    const side = quantity > 0 ? "added" : "removed";
    r[side] += Math.abs(quantity);
    item[side] += Math.abs(quantity);
    item.adjustments.add(row.physicalInventoryId);
    item.last = Math.max(item.last, row.createdStamp);
    reasons.set(reason, r);
    items.set(key, item);
  }

  return {
    weeks: [...weeks.values()],
    reasons: [...reasons.values()].sort((a, b) => b.added + b.removed - (a.added + a.removed)),
    facilities: [...facilities.values()].sort((a, b) => b.overdue - a.overdue || b.late - a.late || a.id.localeCompare(b.id)),
    repeat: [...items.values()]
      .filter((i) => i.adjustments.size > 1)
      .sort((a, b) => b.adjustments.size - a.adjustments.size || b.last - a.last),
  };
}
