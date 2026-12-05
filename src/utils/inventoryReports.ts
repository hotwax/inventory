/**
 * Pure report definitions, filter payload builders, KPI aggregators, and CSV formatter
 * for the 6 Tathya-derived customer Inventory DataDocument reports.
 */
export type InventoryReportId =
  | "InvReportCycleCountVariance" |
  "InvReportRecordedVariances" |
  "InvReportOpenTransferShipments" |
  "InvReportReceivingDiscrepancy" |
  "InvReportInventoryLevels" |
  "InvReportInventoryMovements";

export interface ReportColumn {
  key: string;
  label: string;
  align?: "left" | "right";
}

export interface InventoryReportDefinition {
  dataDocumentId: InventoryReportId;
  title: string;
  subtitle: string;
  defaultSortField?: string;
  columns: ReportColumn[];
}

export const INVENTORY_REPORT_CATALOG: InventoryReportDefinition[] = [
  {
    dataDocumentId: "InvReportCycleCountVariance",
    title: "Cycle Count Variance",
    subtitle: "Counted vs system quantities across active and closed cycle counts",
    columns: [
      { key: "inventoryCountImportId", label: "Session ID" },
      { key: "countImportName", label: "Count Name" },
      { key: "facilityId", label: "Facility" },
      { key: "sku", label: "SKU" },
      { key: "systemQuantityOnHand", label: "System QOH", align: "right" },
      { key: "countedQuantity", label: "Counted Qty", align: "right" },
      { key: "countStatusId", label: "Status" },
      { key: "lastUpdatedStamp", label: "Updated" },
    ],
  },
  {
    dataDocumentId: "InvReportRecordedVariances",
    title: "Recorded Variances",
    subtitle: "Posted inventory item adjustments and variance reasons",
    columns: [
      { key: "physicalInventoryId", label: "Physical Inv ID" },
      { key: "facilityId", label: "Facility" },
      { key: "sku", label: "SKU" },
      { key: "quantityOnHandVar", label: "QOH Var", align: "right" },
      { key: "availableToPromiseVar", label: "ATP Var", align: "right" },
      { key: "varianceReasonId", label: "Variance Reason" },
      { key: "reasonEnumId", label: "Enum Reason" },
      { key: "changeByUserLoginId", label: "Changed By" },
      { key: "comments", label: "Comments" },
      { key: "createdStamp", label: "Recorded At" },
    ],
  },
  {
    dataDocumentId: "InvReportOpenTransferShipments",
    title: "Open Transfer Shipments",
    subtitle: "In-transit and open outbound/inbound transfer shipment lines",
    columns: [
      { key: "shipmentId", label: "Shipment ID" },
      { key: "externalId", label: "External ID" },
      { key: "orderId", label: "Order ID" },
      { key: "shipmentTypeId", label: "Type" },
      { key: "statusId", label: "Status" },
      { key: "originFacilityId", label: "Origin" },
      { key: "destinationFacilityId", label: "Destination" },
      { key: "sku", label: "SKU" },
      { key: "quantity", label: "Qty", align: "right" },
    ],
  },
  {
    dataDocumentId: "InvReportReceivingDiscrepancy",
    title: "Receiving Discrepancies",
    subtitle: "Transfer receipts with over/under/rejected quantities vs ordered",
    columns: [
      { key: "receiptId", label: "Receipt ID" },
      { key: "orderName", label: "Order Name" },
      { key: "orderId", label: "Order ID" },
      { key: "shipmentId", label: "Shipment" },
      { key: "facilityId", label: "Facility" },
      { key: "sku", label: "SKU" },
      { key: "orderedQuantity", label: "Ordered", align: "right" },
      { key: "quantityAccepted", label: "Accepted", align: "right" },
      { key: "quantityRejected", label: "Rejected", align: "right" },
      { key: "receivedByUserLoginId", label: "Received By" },
    ],
  },
  {
    dataDocumentId: "InvReportInventoryLevels",
    title: "Inventory Levels & Negative Stock",
    subtitle: "Current QOH and ATP per item and facility",
    columns: [
      { key: "inventoryItemId", label: "Item ID" },
      { key: "facilityId", label: "Facility ID" },
      { key: "facilityName", label: "Facility" },
      { key: "facilityTypeId", label: "Type" },
      { key: "sku", label: "SKU" },
      { key: "productName", label: "Product Name" },
      { key: "quantityOnHand", label: "QOH", align: "right" },
      { key: "availableToPromise", label: "ATP", align: "right" },
      { key: "unitCost", label: "Unit Cost", align: "right" },
    ],
  },
  {
    dataDocumentId: "InvReportInventoryMovements",
    title: "Inventory Movement Log",
    subtitle: "Detailed QOH/ATP delta ledger linked to orders, shipments, and counts",
    columns: [
      { key: "inventoryItemId", label: "Item ID" },
      { key: "facilityId", label: "Facility" },
      { key: "sku", label: "SKU" },
      { key: "quantityOnHandDiff", label: "QOH Diff", align: "right" },
      { key: "availableToPromiseDiff", label: "ATP Diff", align: "right" },
      { key: "reasonEnumId", label: "Reason" },
      { key: "orderId", label: "Order ID" },
      { key: "shipmentId", label: "Shipment" },
      { key: "workEffortId", label: "Count ID" },
      { key: "effectiveDate", label: "Effective Date" },
    ],
  },
];

export interface ReportFilterOptions {
  dataDocumentId: InventoryReportId;
  facilityId?: string;
  searchQuery?: string;
  pageIndex?: number;
  pageSize?: number;
}

export function buildDataDocumentPayload(options: ReportFilterOptions) {
  const customParametersMap: Record<string, string> = {};
  if(options.facilityId && options.facilityId.trim()) {
    customParametersMap.facilityId = options.facilityId.trim();
  }
  if(options.searchQuery && options.searchQuery.trim()) {
    customParametersMap.sku = options.searchQuery.trim();
  }

  return {
    dataDocumentId: options.dataDocumentId,
    pageIndex: options.pageIndex ?? 0,
    pageSize: options.pageSize ?? 50,
    customParametersMap,
  };
}

export interface ReportSummary {
  totalRows: number;
  negativeStockRows: number;
  totalUnits: number;
  discrepancyRows: number;
  totalShortageUnits: number;
  totalAbsVariance: number;
}

export function computeReportSummary(reportId: InventoryReportId, rows: Record<string, any>[]): ReportSummary {
  const summary: ReportSummary = {
    totalRows: rows.length,
    negativeStockRows: 0,
    totalUnits: 0,
    discrepancyRows: 0,
    totalShortageUnits: 0,
    totalAbsVariance: 0,
  };

  for(const row of rows) {
    if(reportId === "InvReportInventoryLevels") {
      const qoh = Number(row.quantityOnHand ?? row.quantityOnHandTotal ?? 0);
      summary.totalUnits += qoh;
      if(qoh < 0 || Number(row.availableToPromise ?? 0) < 0) {
        summary.negativeStockRows += 1;
      }
    } else if(reportId === "InvReportReceivingDiscrepancy") {
      const ordered = Number(row.orderedQuantity ?? 0);
      const accepted = Number(row.quantityAccepted ?? 0);
      const rejected = Number(row.quantityRejected ?? 0);
      const diff = ordered - accepted;
      if(diff !== 0 || rejected > 0) {
        summary.discrepancyRows += 1;
        summary.totalShortageUnits += Math.max(0, diff);
      }
    } else if(reportId === "InvReportRecordedVariances") {
      const varQty = Math.abs(Number(row.quantityOnHandVar ?? 0));
      summary.totalAbsVariance += varQty;
      summary.totalUnits += Number(row.quantityOnHandVar ?? 0);
    } else if(reportId === "InvReportCycleCountVariance") {
      const sys = Number(row.systemQuantityOnHand ?? 0);
      const cnt = Number(row.countedQuantity ?? 0);
      summary.totalAbsVariance += Math.abs(cnt - sys);
      summary.totalUnits += cnt;
    } else if(reportId === "InvReportOpenTransferShipments") {
      summary.totalUnits += Number(row.quantity ?? 0);
    } else if(reportId === "InvReportInventoryMovements") {
      const diff = Number(row.quantityOnHandDiff ?? 0);
      summary.totalUnits += diff;
      summary.totalAbsVariance += Math.abs(diff);
    }
  }

  return summary;
}

function escapeCsvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  if(/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, "\"\"")}"`;
  }

  return text;
}

export function formatReportCsv(reportId: InventoryReportId, rows: Record<string, any>[]): string {
  const def = INVENTORY_REPORT_CATALOG.find((r) => r.dataDocumentId === reportId);
  const columns = def?.columns ?? Object.keys(rows[0] || {}).map((key) => ({ key, label: key }));
  const headerLine = columns.map((c) => escapeCsvCell(c.label)).join(",");
  const dataLines = rows.map((row) =>
    columns.map((c) => escapeCsvCell(row[c.key])).join(","),);

  return [headerLine, ...dataLines].join("\n");
}

const DAY_MS = 24 * 60 * 60 * 1000;
const WEEK_MS = 7 * DAY_MS;

export interface WeekBucket {
  start: number;
  end: number;
  label: string;
}

export function axisCeiling(max: number): number {
  if(max <= 0) {return 10;}
  const magnitude = 10 ** Math.floor(Math.log10(max));
  const scaled = max / magnitude;
  const step = scaled <= 1.2 ? 1.2 : scaled <= 2 ? 2 : scaled <= 5 ? 5 : 10;

  return Math.ceil(step * magnitude);
}

export function weekOverWeek(values: number[]): number | null {
  if(values.length < 2) {return null;}
  const current = values[values.length - 1] ?? 0;
  const previous = values[values.length - 2] ?? 0;
  if(previous === 0) {return current === 0 ? 0 : null;}

  return (current - previous) / Math.abs(previous);
}

export function buildWeekBuckets(weekCount: number, nowMs = Date.now()): WeekBucket[] {
  const nowDate = new Date(nowMs);
  const day = nowDate.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const currentMonday = Date.UTC(nowDate.getUTCFullYear(), nowDate.getUTCMonth(), nowDate.getUTCDate() + diffToMonday);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const buckets: WeekBucket[] = [];
  for(let i = weekCount - 1; i >= 0; i--) {
    const start = currentMonday - i * WEEK_MS;
    const d = new Date(start);
    buckets.push({
      start,
      end: start + WEEK_MS,
      label: `${months[d.getUTCMonth()]} ${d.getUTCDate()}`,
    });
  }

  return buckets;
}

function parseRowTimestamp(value: unknown): number | null {
  if(typeof value === "number" && Number.isFinite(value)) {return value;}
  if(!value) {return null;}
  const parsed = Date.parse(String(value));

  return Number.isFinite(parsed) ? parsed : null;
}

export function bucketIndexForDate(value: unknown, buckets: WeekBucket[]): number {
  const ts = parseRowTimestamp(value);
  if(ts === null || !buckets.length) {return -1;}
  for(let i = 0; i < buckets.length; i++) {
    if(ts >= buckets[i].start && ts < buckets[i].end) {return i;}
  }

  return -1;
}

export interface InventoryReasonSeries {
  key: string;
  label: string;
  tone: string;
  counts: number[];
  total: number;
}

export interface FacilityMetricSeries {
  facilityId: string;
  facilityName: string;
  weeklyValues: number[];
  total: number;
}

const CHART_TONES = ["primary", "secondary", "tertiary", "success", "warning", "danger", "dark", "medium"];

export function buildInventoryDiagnosticsSummary(
  datasets: Partial<Record<InventoryReportId, Record<string, any>[]>>,
  weekCount: number,
  facilityNameLookup: (facilityId: string) => string = (id) => id,
  nowMs = Date.now(),
) {
  const weeks = buildWeekBuckets(weekCount, nowMs);
  const cycleCountRows = datasets.InvReportCycleCountVariance || [];
  const varianceRows = datasets.InvReportRecordedVariances || [];
  const openShipRows = datasets.InvReportOpenTransferShipments || [];
  const discrepancyRows = datasets.InvReportReceivingDiscrepancy || [];
  const levelRows = datasets.InvReportInventoryLevels || [];
  const movementRows = datasets.InvReportInventoryMovements || [];

  // Weekly movement & variance series
  const movementByWeek = new Array(weekCount).fill(0);
  const varianceByWeek = new Array(weekCount).fill(0);
  const countVarianceByWeek = new Array(weekCount).fill(0);
  const discrepancyByWeek = new Array(weekCount).fill(0);

  const reasonBuckets = new Map<string, number[]>();
  const facilityVarianceMap = new Map<string, number[]>();
  const facilityStackedMap = new Map<string, { cycleCount: number; variance: number; discrepancy: number; transfer: number }>();

  const ensureStacked = (facId: string) => {
    const id = facId || "UNASSIGNED";
    let entry = facilityStackedMap.get(id);
    if(!entry) {
      entry = { cycleCount: 0, variance: 0, discrepancy: 0, transfer: 0 };
      facilityStackedMap.set(id, entry);
    }

    return entry;
  };

  for(const row of movementRows) {
    const diff = Math.abs(Number(row.quantityOnHandDiff ?? 0));
    const idx = bucketIndexForDate(row.effectiveDate || row.createdStamp, weeks);
    if(idx >= 0) {movementByWeek[idx] += diff;}
    const reason = String(row.reasonEnumId || row.varianceReasonId || "GENERAL_MOVEMENT");
    if(!reasonBuckets.has(reason)) {reasonBuckets.set(reason, new Array(weekCount).fill(0));}
    if(idx >= 0) {reasonBuckets.get(reason)![idx] += diff;}
  }

  for(const row of varianceRows) {
    const absVar = Math.abs(Number(row.quantityOnHandVar ?? 0));
    const idx = bucketIndexForDate(row.createdStamp || row.physicalInventoryDate, weeks);
    if(idx >= 0) {varianceByWeek[idx] += absVar;}
    const facId = String(row.facilityId || "UNASSIGNED");
    if(!facilityVarianceMap.has(facId)) {facilityVarianceMap.set(facId, new Array(weekCount).fill(0));}
    if(idx >= 0) {facilityVarianceMap.get(facId)![idx] += absVar;}
    ensureStacked(facId).variance += absVar;

    const reason = String(row.varianceReasonId || row.reasonEnumId || "VARIANCE_ADJUSTMENT");
    if(!reasonBuckets.has(reason)) {reasonBuckets.set(reason, new Array(weekCount).fill(0));}
    if(idx >= 0) {reasonBuckets.get(reason)![idx] += absVar;}
  }

  for(const row of cycleCountRows) {
    const sys = Number(row.systemQuantityOnHand ?? 0);
    const cnt = Number(row.countedQuantity ?? 0);
    const diff = Math.abs(cnt - sys);
    const idx = bucketIndexForDate(row.lastUpdatedStamp || row.countImportDate, weeks);
    if(idx >= 0) {countVarianceByWeek[idx] += diff;}
    const facId = String(row.facilityId || "UNASSIGNED");
    if(!facilityVarianceMap.has(facId)) {facilityVarianceMap.set(facId, new Array(weekCount).fill(0));}
    if(idx >= 0) {facilityVarianceMap.get(facId)![idx] += diff;}
    ensureStacked(facId).cycleCount += diff;
  }

  let overReceivedUnits = 0;
  let underReceivedUnits = 0;
  let rejectedUnits = 0;
  const discrepancyByFacility = new Map<string, { facilityId: string; facilityName: string; units: number; count: number }>();

  for(const row of discrepancyRows) {
    const ordered = Number(row.orderedQuantity ?? 0);
    const accepted = Number(row.quantityAccepted ?? 0);
    const rejected = Number(row.quantityRejected ?? 0);
    const delta = accepted - ordered;
    const over = delta > 0 ? delta : 0;
    const under = delta < 0 ? Math.abs(delta) : 0;
    overReceivedUnits += over;
    underReceivedUnits += under;
    rejectedUnits += rejected;

    const totalIssue = over + under + rejected;
    const idx = bucketIndexForDate(row.datetimeReceived || row.lastUpdatedStamp, weeks);
    if(idx >= 0) {discrepancyByWeek[idx] += totalIssue;}
    const facId = String(row.facilityId || row.destinationFacilityId || "UNASSIGNED");
    ensureStacked(facId).discrepancy += totalIssue;
    const cur = discrepancyByFacility.get(facId) || {
      facilityId: facId,
      facilityName: facilityNameLookup(facId),
      units: 0,
      count: 0,
    };
    cur.units += totalIssue;
    if(totalIssue > 0) {cur.count += 1;}
    discrepancyByFacility.set(facId, cur);
  }

  let openTransferUnits = 0;
  const openTransfersByFacility = new Map<string, { facilityId: string; facilityName: string; units: number; lines: number }>();
  for(const row of openShipRows) {
    const qty = Number(row.quantity ?? 0);
    openTransferUnits += qty;
    const destId = String(row.destinationFacilityId || row.originFacilityId || "UNASSIGNED");
    ensureStacked(destId).transfer += qty;
    const cur = openTransfersByFacility.get(destId) || {
      facilityId: destId,
      facilityName: facilityNameLookup(destId),
      units: 0,
      lines: 0,
    };
    cur.units += qty;
    cur.lines += 1;
    openTransfersByFacility.set(destId, cur);
  }

  let totalQoh = 0;
  let totalAtp = 0;
  let negativeAtpSkus = 0;
  const atRiskInventory: Record<string, any>[] = [];
  for(const row of levelRows) {
    const qoh = Number(row.quantityOnHand ?? row.quantityOnHandTotal ?? 0);
    const atp = Number(row.availableToPromise ?? row.availableToPromiseTotal ?? 0);
    totalQoh += qoh;
    totalAtp += atp;
    if(qoh < 0 || atp <= 0) {
      negativeAtpSkus += qoh < 0 || atp < 0 ? 1 : 0;
      atRiskInventory.push({
        ...row,
        facilityName: row.facilityName || facilityNameLookup(String(row.facilityId || "")),
        quantityOnHand: qoh,
        availableToPromise: atp,
      });
    }
  }
  atRiskInventory.sort((a, b) => a.availableToPromise - b.availableToPromise);

  const reasonSeries: InventoryReasonSeries[] = Array.from(reasonBuckets.entries())
    .map(([key, counts], index) => ({
      key,
      label: key.replace(/_/g, " "),
      tone: CHART_TONES[index % CHART_TONES.length],
      counts,
      total: counts.reduce((sum, n) => sum + n, 0),
    }))
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  const facilityVarianceRanking: FacilityMetricSeries[] = Array.from(facilityVarianceMap.entries())
    .map(([facilityId, weeklyValues]) => ({
      facilityId,
      facilityName: facilityNameLookup(facilityId),
      weeklyValues,
      total: weeklyValues.reduce((sum, n) => sum + n, 0),
    }))
    .filter((item) => item.total > 0)
    .sort((a, b) => b.total - a.total);

  const facilityStackedRows = Array.from(facilityStackedMap.entries())
    .map(([facilityId, values]) => ({
      key: facilityId,
      label: facilityNameLookup(facilityId),
      values,
      total: values.cycleCount + values.variance + values.discrepancy + values.transfer,
    }))
    .filter((row) => row.total > 0)
    .sort((a, b) => b.total - a.total);

  const totalCountVar = countVarianceByWeek.reduce((s, n) => s + n, 0);
  const totalCountedUnits = cycleCountRows.reduce((s, r) => s + Math.abs(Number(r.countedQuantity ?? 0)), 0);

  return {
    weeks,
    movementByWeek,
    varianceByWeek,
    countVarianceByWeek,
    discrepancyByWeek,
    reasonSeries,
    facilityVarianceRanking,
    facilityStackedRows,
    openTransfersByFacility: Array.from(openTransfersByFacility.values()).sort((a, b) => b.units - a.units),
    discrepancyByFacility: Array.from(discrepancyByFacility.values()).sort((a, b) => b.units - a.units),
    atRiskInventory,
    totals: {
      totalQoh,
      totalAtp,
      reservedUnits: Math.max(0, totalQoh - totalAtp),
      atpShare: totalQoh > 0 ? Math.max(0, Math.min(1, totalAtp / totalQoh)) : 0,
      negativeAtpSkus,
      stockedSkuRows: levelRows.length,
      openTransferUnits,
      openTransferLines: openShipRows.length,
      overReceivedUnits,
      underReceivedUnits,
      rejectedUnits,
      totalDiscrepancyUnits: overReceivedUnits + underReceivedUnits + rejectedUnits,
      totalCountVar,
      countAccuracyShare: totalCountedUnits + totalCountVar > 0 ? totalCountedUnits / (totalCountedUnits + totalCountVar) : 1,
    },
  };
}
