// Pure helpers for the planner dashboard. They take the grouped rows the TransferDash* DataDocuments return
// (counts arrive as strings) and shape them for the page. No API, store or composable use here.

export type StageId = "approval" | "fulfillment" | "inTransit" | "receiveOnly";

export interface StageDefinition {
  id: StageId;
  label: string;
  overdueDays: number;
  // Filters that open this stage in the Transfers list.
  listQuery: Record<string, string>;
}

// Item status is the stage of a transfer order. Fulfill and receive orders reach ITEM_PENDING_RECEIPT only once
// shipped, so they are counted from the in-transit document; receive-only orders wait for receipt from approval.
export const STAGES: StageDefinition[] = [
  { id: "approval", label: "Awaiting approval", overdueDays: 2, listQuery: { orderStatusId: "ORDER_CREATED" } },
  { id: "fulfillment", label: "Awaiting fulfillment", overdueDays: 3, listQuery: { itemStatusId: "ITEM_PENDING_FULFILL" } },
  { id: "inTransit", label: "In transit", overdueDays: 7, listQuery: { itemStatusId: "ITEM_PENDING_RECEIPT", statusFlowId: "TO_Fulfill_And_Receive" } },
  { id: "receiveOnly", label: "Awaiting receipt", overdueDays: 7, listQuery: { itemStatusId: "ITEM_PENDING_RECEIPT", statusFlowId: "TO_Receive_Only" } }
];

// TransferDashOpenOrders filters for each stage it counts (in transit comes from TransferDashInTransit).
export const OPEN_ORDER_STAGE_FILTERS: Partial<Record<StageId, Record<string, string>>> = {
  approval: { itemStatusId: "ITEM_CREATED" },
  fulfillment: { itemStatusId: "ITEM_PENDING_FULFILL" },
  receiveOnly: { itemStatusId: "ITEM_PENDING_RECEIPT", statusFlowId: "TO_Receive_Only" }
};

const DAY_MILLIS = 24 * 60 * 60 * 1000;

export function cutoffMillis(days: number, now = Date.now()) {
  return now - days * DAY_MILLIS;
}

export function ageInDays(timestamp: number | string | undefined, now = Date.now()) {
  if(!timestamp) {return 0;}

  return Math.max(0, Math.floor((now - Number(timestamp)) / DAY_MILLIS));
}

export function sumCount(rows: any[], field = "orderCount") {
  return rows.reduce((total, row) => total + Number(row[field] || 0), 0);
}

export function oldestTimestamp(rows: any[], field: string) {
  const timestamps = rows.map((row) => Number(row[field])).filter((value) => value > 0);

  return timestamps.length ? Math.min(...timestamps) : undefined;
}

// Rows of a stage from the grouped totals (itemStatusId, statusFlowId).
export function rowsForStage(rows: any[], stageId: StageId) {
  const filters = OPEN_ORDER_STAGE_FILTERS[stageId];
  if(!filters) {return [];}

  return rows.filter((row) => Object.entries(filters).every(([field, value]) => row[field] === value));
}

export interface FacilityBacklog {
  facilityId: string;
  approval: number;
  fulfillment: number;
  receipt: number;
  total: number;
}

// Open orders per facility from rows grouped by originFacilityId, destinationFacilityId and itemStatusId.
// Approval and fulfillment are outbound work at the origin; receipt is inbound work at the destination.
export function facilityBacklog(laneRows: any[]): FacilityBacklog[] {
  const byFacility: Record<string, FacilityBacklog> = {};
  const entry = (facilityId: string) => {
    if(!byFacility[facilityId]) {byFacility[facilityId] = { facilityId, approval: 0, fulfillment: 0, receipt: 0, total: 0 };}

    return byFacility[facilityId];
  };

  laneRows.forEach((row) => {
    const count = Number(row.orderCount || 0);
    if(row.itemStatusId === "ITEM_CREATED" && row.originFacilityId) {entry(row.originFacilityId).approval += count;}
    if(row.itemStatusId === "ITEM_PENDING_FULFILL" && row.originFacilityId) {entry(row.originFacilityId).fulfillment += count;}
    if(row.itemStatusId === "ITEM_PENDING_RECEIPT" && row.destinationFacilityId) {entry(row.destinationFacilityId).receipt += count;}
  });

  return Object.values(byFacility)
    .map((backlog) => ({ ...backlog, total: backlog.approval + backlog.fulfillment + backlog.receipt }))
    .sort((first, second) => second.total - first.total);
}
