export interface InventoryDetailRow {
  createdStamp?: string | number | null;
  effectiveDate?: string | number | null;
  availableToPromiseTotal?: string | number | null;
  availableToPromiseDiff?: string | number | null;
  quantityOnHandDiff?: string | number | null;
  lastAvailableToPromise?: string | number | null;
  orderId?: string | number | null;
}

export interface OrderSummary {
  orderId: string;
  orderName?: string | null;
  orderTypeId?: string | null;
  salesChannelEnumId?: string | null;
  shipmentMethodTypeId?: string | null;
}

export interface SalesVelocityBreakdown {
  inStoreUnits: number;
  inStoreShipToHomeUnits: number;
  onlineUnits: number;
  totalUnits: number;
  unitsPerDay: number;
}

export interface TrendPoint {
  timestamp: number;
  atp: number;
}

export const REPLENISHMENT_TREND_WINDOW_DAYS = 30;

export function toNumber(value: unknown): number | null {
  if(value === null || value === undefined) {return null;}
  if(typeof value === "string" && value.trim() === "") {return null;}

  const parsed = Number(value);

  return Number.isFinite(parsed) ? parsed : null;
}

const replenishmentFields = ["reorderPoint", "maximumStock", "reorderQuantity"] as const;
type ReplenishmentField = typeof replenishmentFields[number];
type ReplenishmentValues = Partial<Record<ReplenishmentField, string | number | null>>;

export function replenishmentChanges(current: ReplenishmentValues, draft: ReplenishmentValues) {
  const changes: Partial<Record<ReplenishmentField, number>> = {};
  for(const field of replenishmentFields) {
    const value = toNumber(draft[field]);
    if(value === toNumber(current[field])) {continue;}
    if(value === null || value < 0 || (field !== "reorderPoint" && !Number.isInteger(value))) {return null;}
    changes[field] = value;
  }

  return Object.keys(changes).length ? changes : null;
}

export function formatUnitsPerDay(value: unknown): string {
  const units = toNumber(value) ?? 0;

  return Number.isInteger(units) ? String(units) : units.toFixed(1);
}

function historyTimestamp(row: InventoryDetailRow): number | null {
  const value = row.createdStamp ?? row.effectiveDate;
  if(value === null || value === undefined || value === "") {return null;}
  if(typeof value === "number") {return Number.isFinite(value) ? value : null;}

  const numericValue = Number(value);
  if(Number.isFinite(numericValue) && value.trim() !== "") {return numericValue;}

  const parsed = Date.parse(value);

  return Number.isFinite(parsed) ? parsed : null;
}

function atpAfterMovement(row: InventoryDetailRow): number | null {
  const previousTotal = toNumber(row.lastAvailableToPromise);
  const diff = toNumber(row.availableToPromiseDiff);

  return previousTotal === null ? null : previousTotal + (diff ?? 0);
}

export function buildTrendPoints(
  rows: InventoryDetailRow[] = [],
  now?: string | number,
  days?: number,
): TrendPoint[] {
  const nowTimestamp = now === undefined ? null : typeof now === "number" ? now : Date.parse(now);
  const hasTrendWindow = typeof nowTimestamp === "number" && Number.isFinite(nowTimestamp) &&
    typeof days === "number" && days > 0;
  const windowStart = hasTrendWindow ? nowTimestamp - days * 24 * 60 * 60 * 1000 : null;

  return rows
    .map((row) => {
      const timestamp = historyTimestamp(row);
      const atp = atpAfterMovement(row);

      return timestamp === null || atp === null ? null : { timestamp, atp };
    })
    .filter((point): point is TrendPoint => point !== null &&
      (!hasTrendWindow || point.timestamp >= windowStart! && point.timestamp <= nowTimestamp!))
    .sort((left, right) => left.timestamp - right.timestamp);
}

function orderSummaryMap(orderSummaries: Record<string, OrderSummary | undefined> | OrderSummary[]): Record<string, OrderSummary | undefined> {
  if(!Array.isArray(orderSummaries)) {return orderSummaries;}

  return orderSummaries.reduce((summaries, summary) => {
    summaries[summary.orderId] = summary;

    return summaries;
  }, {} as Record<string, OrderSummary>);
}

export function calculateSalesVelocity(
  rows: InventoryDetailRow[] = [],
  orderSummaries: Record<string, OrderSummary | undefined> | OrderSummary[] = {},
  now: string | number = Date.now(),
  days = 30,
): number {
  return calculateSalesVelocityBreakdown(rows, orderSummaries, now, days).unitsPerDay;
}

export function calculateSalesVelocityBreakdown(
  rows: InventoryDetailRow[] = [],
  orderSummaries: Record<string, OrderSummary | undefined> | OrderSummary[] = {},
  now: string | number = Date.now(),
  days = 30,
): SalesVelocityBreakdown {
  const nowTimestamp = typeof now === "number" ? now : Date.parse(now);
  if(days <= 0 || !Number.isFinite(nowTimestamp)) {
    return { inStoreUnits: 0, inStoreShipToHomeUnits: 0, onlineUnits: 0, totalUnits: 0, unitsPerDay: 0 };
  }

  const windowStart = nowTimestamp - days * 24 * 60 * 60 * 1000;
  const summaries = orderSummaryMap(orderSummaries);
  const breakdown = rows.reduce((total, row) => {
    const timestamp = historyTimestamp(row);
    const qohDiff = toNumber(row.quantityOnHandDiff);
    const orderId = String(row.orderId ?? "").trim();
    const order = summaries[orderId];
    if(timestamp === null || timestamp < windowStart || timestamp > nowTimestamp || qohDiff === null || qohDiff >= 0 || !orderId || order?.orderTypeId !== "SALES_ORDER") {
      return total;
    }

    const units = Math.abs(qohDiff);
    if(order.shipmentMethodTypeId === "POS_COMPLETED") {
      total.inStoreUnits += units;
    } else if(order.salesChannelEnumId === "POS_SALES_CHANNEL") {
      total.inStoreShipToHomeUnits += units;
    } else {
      total.onlineUnits += units;
    }

    return total;
  }, { inStoreUnits: 0, inStoreShipToHomeUnits: 0, onlineUnits: 0 });
  const totalUnits = breakdown.inStoreUnits + breakdown.inStoreShipToHomeUnits + breakdown.onlineUnits;

  return { ...breakdown, totalUnits, unitsPerDay: totalUnits / days };
}
