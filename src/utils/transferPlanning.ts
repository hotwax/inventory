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
  destinationAtp: number;
  reserve: number;
}
export interface Position {
  store: Store;
  sold: number;
  atp: number | null;
  weeks: number | null;
  sellThrough: number | null;
  broken: string[];
  sellingSizes: number;
  bySize: Record<string, number | null>;
  moves: Move[];
}
export interface Style {
  id: string;
  name: string;
  positions: Position[];
}
export const key = (store: string, sku: string) => JSON.stringify([store, sku]);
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
  pending: { inbound: Set<string>; outbound: Set<string> },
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
  for(const v of variants) {
    const id = key(v.styleId, attrs.get(v.productId)?.get("COLOR") || "");
    const members = groups.get(id) ?? new Map<string, Variant>();
    members.set(v.productId, v);
    groups.set(id, members);
  }
  const styles: Style[] = [];
  for(const [id, members] of groups) {
    const first = [...members.values()][0];
    const color = attrs.get(first.productId)?.get("COLOR");
    const name = first.styleName || first.styleId;
    const style: Style = { id, name: color && !name.toLowerCase().includes(color.toLowerCase()) ? [name, color].join(" / ") : name, positions: [] };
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
        const size = attrs.get(v.productId)?.get("SIZE");
        if(!size) {
          continue;
        }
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
        bySize: Object.fromEntries([...sizes].map(([size, s]) => [size, s.known && !s.unknown ? s.atp : null])),
        moves: [],
      };
      for(const [size, s] of sizes) {
        if(!s.sold) {
          continue;
        }
        position.sellingSizes++;
        if(s.atp || s.unknown) {
          continue;
        }
        position.broken.push(size);
        if(s.items.some((v) => pending.inbound.has(key(dest, v.productId)))) {
          continue;
        }
        const choices: Move[] = [];
        for(const v of s.items) {
          const units = activity.get(key(dest, v.productId))?.sold ?? 0;
          if(!units) {
            continue;
          }
          for(const source of stores) {
            const from = source.facilityId,
              donor = stock.get(key(from, v.productId));
            if(from === dest || !donor || pending.outbound.has(key(from, v.productId))) {
              continue;
            }
            const reserve = Math.max(1, Math.ceil((activity.get(key(from, v.productId))?.sold ?? 0) / 4));
            const quantity = Math.min(Math.ceil(units / 4), Math.floor(Math.min(donor.atp, donor.qoh) - reserve));
            if(quantity > 0) {
              choices.push({
                productId: v.productId,
                sku: v.sku,
                size,
                from,
                to: dest,
                quantity,
                sold: units,
                sourceAtp: donor.atp,
                destinationAtp: stock.get(key(dest, v.productId))!.atp,
                reserve,
              });
            }
          }
        }
        choices.sort((a, b) => b.quantity - a.quantity || b.sourceAtp - b.reserve - (a.sourceAtp - a.reserve) || a.from.localeCompare(b.from));
        if(choices.length) {
          position.moves.push(choices[0]);
        }
      }
      style.positions.push(position);
    }
    if(style.positions.some((p) => p.sold)) {
      styles.push(style);
    }
  }

  return styles;
}
