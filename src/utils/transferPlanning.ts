import { type PlanningSupply, key, replenishmentNeed } from "./planningSupply";

export interface Variant {
  styleId: string;
  styleName: string;
  productId: string;
  sku: string;
  fromDate: number;
  thruDate?: number;
}
export interface Feature {
  productId: string;
  featureType: string;
  label: string;
  fromDate: number;
  thruDate?: number;
}
export interface Balance {
  productId: string;
  facilityId: string;
  qoh: number;
  atp: number;
}
export interface Origin {
  orderId?: string;
  salesChannelEnumId?: string;
  orderTypeId?: string;
  originFacilityId?: string;
}
export interface Movement extends Origin {
  productId: string;
  facilityId: string;
  effectiveDate: number;
  quantityOnHandDiff: number;
  itemIssuanceId?: string;
  returnId?: string;
  receiptId?: string;
}
export interface Store {
  facilityId: string;
  facilityName?: string;
}
export interface Move {
  productId: string;
  sku: string;
  size: string;
  from: string;
  to: string;
  quantity: number;
  sold: number;
  sourceAtp: number;
  sourceSold: number;
  destinationAtp: number;
  reserve: number;
  belowModel: boolean;
  brokenSize: boolean;
  model: number;
  sourceModel: number;
  qoh: number;
  inbound: number;
  expectedReturns: number;
  pendingOrderIds: string[];
}
export interface Position {
  store: Store;
  sold: number;
  atp: number | null;
  weeks: number | null;
  sellThrough: number | null;
  broken: string[];
  sellingSizes: number;
  shortages: { productId: string; sku: string; gap: number; inbound: number; expected: number }[];
  expectedReturns: number;
  bySize: Record<string, number | null>;
  moves: Move[];
}
export interface Style {
  color: string;
  photoProductIds: string[];
  id: string;
  productId: string;
  name: string;
  positions: Position[];
}
export { key } from "./planningSupply";
export const activeAt = (v: { fromDate: number; thruDate?: number }, now: number) => v.fromDate <= now && (!v.thruDate || v.thruDate > now);
export const localSale = (m: Movement) => m.quantityOnHandDiff < 0 && !!m.itemIssuanceId && localOrder(m, m.facilityId);
function localOrder(o: Origin | undefined, facility: string) {
  return o?.orderTypeId === "SALES_ORDER" && o.salesChannelEnumId === "POS_SALES_CHANNEL" && o.originFacilityId === facility;
}

export function planStyles(
  stores: Store[],
  variants: Variant[],
  features: Feature[],
  balances: Balance[],
  movements: Movement[],
  origins: Origin[],
  pipeline: PlanningSupply,
  end: number
): Style[] {
  const stock = new Map(balances.map((b) => [key(b.facilityId, b.productId), b]));
  const orders = new Map(origins.map((o) => [o.orderId, o]));
  const activity = new Map<string, { delta: number; sold: number; returned: number; receipts: number; uncertain: boolean }>();
  for(const m of movements) {
    const k = key(m.facilityId, m.productId);
    const a = activity.get(k) ?? { delta: 0, sold: 0, returned: 0, receipts: 0, uncertain: false };
    const d = Number(m.quantityOnHandDiff);
    a.delta += d;
    if(m.effectiveDate < end) {
      if(localSale(m)) {
        a.sold -= d;
      } else if(d > 0 && m.returnId && localOrder(orders.get(m.orderId), m.facilityId)) {
        a.returned += d;
      } else if(d > 0 && (m.receiptId || m.returnId)) {
        a.receipts += d;
      } else if(d > 0) {
        a.uncertain = true;
      }
    }
    activity.set(k, a);
  }
  const attrs = new Map<string, Map<string, string>>();
  for(const f of features) {
    const values = attrs.get(f.productId) ?? new Map<string, string>();
    values.set(f.featureType, f.label);
    attrs.set(f.productId, values);
  }
  const groups = new Map<string, Map<string, Variant>>();
  const colorGroups = new Map<string, number>();
  for(const v of variants) {
    const id = key(v.styleId, attrs.get(v.productId)?.get("COLOR") || "");
    if(!groups.has(id)) {colorGroups.set(v.styleId, (colorGroups.get(v.styleId) ?? 0) + 1);}
    const members = groups.get(id) ?? new Map<string, Variant>();
    members.set(v.productId, v);
    groups.set(id, members);
  }
  const styles: Style[] = [];
  const requests: { position: Position; choices: Move[] }[] = [];
  for(const [id, members] of groups) {
    const first = [...members.values()][0];
    const photoProductIds = [...members.keys()];
    // A virtual product shared by multiple colors can show a different color.
    if(colorGroups.get(first.styleId) === 1 && !members.has(first.styleId)) {photoProductIds.push(first.styleId);}
    const color = attrs.get(first.productId)?.get("COLOR");
    const name = first.styleName || first.styleId;
    const style: Style = { id, color: color || "", photoProductIds, productId: first.styleId, name: color && !name.toLowerCase().includes(color.toLowerCase()) ? [name, color].join(" / ") : name, positions: [] };
    for(const store of stores) {
      const dest = store.facilityId;
      let sold = 0,
        net = 0,
        supply = 0,
        atp = 0,
        known = false,
        missingBalance = false,
        valid = true;
      const sizes = new Map<string, { sold: number; atp: number; unknown: boolean; known: boolean; items: Variant[] }>();
      for(const v of members.values()) {
        const k = key(dest, v.productId),
          b = stock.get(k),
          a = activity.get(k);
        const units = a?.sold ?? 0;
        const opening = Number(b?.qoh ?? 0) - (a?.delta ?? 0);
        if(opening < 0 || a?.uncertain || (!b && a)) {
          valid = false;
        }
        known ||= !!b;
        missingBalance ||= !!a && !b;
        sold += units;
        net += units - (a?.returned ?? 0);
        supply += opening + (a?.receipts ?? 0);
        atp += Math.max(0, b?.atp ?? 0);
        const size = attrs.get(v.productId)?.get("SIZE") ?? "";
        const s = sizes.get(size) ?? { sold: 0, atp: 0, unknown: false, known: false, items: [] };
        s.sold += units;
        s.atp += Math.max(0, b?.atp ?? 0);
        s.unknown ||= !!a && !b;
        s.known ||= !!b;
        s.items.push(v);
        sizes.set(size, s);
      }
      const position: Position = {
        store,
        sold,
        atp: known && !missingBalance ? atp : null,
        weeks: sold && known && !missingBalance ? (atp * 4) / sold : null,
        sellThrough: known && valid && supply > 0 && net >= 0 && net <= supply ? net / supply : null,
        broken: [],
        sellingSizes: 0,
        shortages: [],
        expectedReturns: 0,
        bySize: Object.fromEntries([...sizes].filter(([size]) => size).map(([size, s]) => [size, s.known && !s.unknown ? s.atp : null])),
        moves: [],
      };
      for(const [size, s] of sizes) {
        const brokenSize = !!size && s.sold > 0 && !s.atp && !s.unknown;
        if(size && s.sold) {position.sellingSizes++;}
        if(brokenSize) {position.broken.push(size);}
        // Other SKUs of the same size can also fill a size gap. Model targets are per SKU.
        const sizeInbound = s.items.reduce((sum, v) => sum + (pipeline.inbound.get(key(dest, v.productId)) ?? 0), 0);
        const brokenCandidates: Move[] = [];
        for(const v of s.items) {
          const k = key(dest, v.productId), b = stock.get(k), a = activity.get(k);
          const model = pipeline.model.get(k) ?? 0, inbound = pipeline.inbound.get(k) ?? 0;
          const expectedReturns = pipeline.expected.get(k) ?? 0;
          position.expectedReturns += expectedReturns;
          if(!b && (!model || a)) {continue;}
          const qoh = b?.qoh ?? 0, units = a?.sold ?? 0;
          const broken = brokenSize && units > 0;
          const need = replenishmentNeed(model, qoh, inbound, broken, units, sizeInbound);
          if(need.belowModel) {position.shortages.push({ productId: v.productId, sku: v.sku, gap: need.quantity, inbound, expected: expectedReturns });}
          if(!need.quantity) {continue;}
          const choices: Move[] = [];
          for(const source of stores) {
            const from = source.facilityId, sourceKey = key(from, v.productId), donor = stock.get(sourceKey);
            if(from === dest || !donor || pipeline.outbound.has(sourceKey)) {continue;}
            const sourceModel = pipeline.model.get(sourceKey) ?? 0;
            const sourceSold = activity.get(sourceKey)?.sold ?? 0;
            const reserve = Math.max(1, sourceModel, Math.ceil(sourceSold / 4));
            const quantity = Math.min(need.quantity, Math.floor(Math.min(donor.atp, donor.qoh) - reserve));
            if(quantity > 0) {
              choices.push({
                productId: v.productId, sku: v.sku, size, from, to: dest, quantity, sold: units,
                sourceAtp: donor.atp, sourceSold, destinationAtp: b?.atp ?? 0, reserve, sourceModel,
                model, qoh, inbound, expectedReturns, belowModel: need.belowModel, brokenSize: broken,
                pendingOrderIds: [...(pipeline.drafts.get(k) ?? [])],
              });
            }
          }
          if(!choices.length) {continue;}
          if(need.belowModel) {requests.push({ position, choices });} else {brokenCandidates.push(...choices);}
        }
        if(brokenCandidates.length) {requests.push({ position, choices: brokenCandidates });}
      }
      style.positions.push(position);
    }
    if(style.positions.some((p) => p.sold || p.shortages.length)) {
      styles.push(style);
    }
  }

  // Allocate physical units once across the network. Resolve selling size gaps first,
  // then other model deficits, with recent local sales breaking ties.
  const priority = (m: Move) => Number(m.brokenSize) * 2 + Number(m.belowModel);
  requests.sort((a, b) => priority(b.choices[0]) - priority(a.choices[0]) || b.choices[0].sold - a.choices[0].sold ||
    a.choices[0].to.localeCompare(b.choices[0].to) || a.choices[0].productId.localeCompare(b.choices[0].productId));
  const committed = new Map<string, number>(), assigned = new Set<string>();
  for(const { position, choices } of requests) {
    const first = choices[0];
    if(!first.belowModel && position.moves.some((m) => m.size === first.size && m.brokenSize)) {continue;}
    for(const m of choices) {
      const k = key(m.from, m.productId), donor = stock.get(k)!;
      m.quantity = Math.min(m.quantity, Math.floor(Math.min(donor.qoh, donor.atp) - m.reserve) - (committed.get(k) ?? 0));
    }
    const best = choices.filter((m) => m.quantity > 0 && !assigned.has(key(m.to, m.productId))).sort(compareMoves)[0];
    if(!best) {continue;}
    position.moves.push(best);
    assigned.add(key(best.to, best.productId));
    if(!best.pendingOrderIds.length) {
      const k = key(best.from, best.productId);
      committed.set(k, (committed.get(k) ?? 0) + best.quantity);
    }
  }

  return styles;
}

function compareMoves(a: Move, b: Move) {
  return b.quantity - a.quantity || b.sourceAtp - b.reserve - (a.sourceAtp - a.reserve) || a.from.localeCompare(b.from) || a.productId.localeCompare(b.productId);
}
