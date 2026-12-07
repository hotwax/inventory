export type StageId = "approval" | "fulfillment" | "inTransit" | "receiveOnly";

export interface StageDefinition {
  id: StageId;
  label: string;
  // Filters that open this stage in the Transfers list.
  listQuery: Record<string, string>;
}

// Item status is the stage of a transfer order. Fulfill and receive orders reach ITEM_PENDING_RECEIPT only once
// shipped, so they are counted from the in-transit document; receive-only orders wait for receipt from approval.
export const STAGES: StageDefinition[] = [
  { id: "approval", label: "Awaiting approval", listQuery: { orderStatusId: "ORDER_CREATED" } },
  { id: "fulfillment", label: "Awaiting fulfillment", listQuery: { itemStatusId: "ITEM_PENDING_FULFILL" } },
  { id: "inTransit", label: "In transit", listQuery: { itemStatusId: "ITEM_PENDING_RECEIPT", statusFlowId: "TO_Fulfill_And_Receive" } },
  { id: "receiveOnly", label: "Awaiting receipt", listQuery: { itemStatusId: "ITEM_PENDING_RECEIPT", statusFlowId: "TO_Receive_Only" } }
];
