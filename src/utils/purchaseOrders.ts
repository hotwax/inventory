export const purchaseActions = [
  { status: "ORDER_APPROVED", label: "Approve", from: ["ORDER_CREATED", "ORDER_HOLD"] },
  { status: "ORDER_CANCELLED", label: "Cancel order", from: ["ORDER_CREATED", "ORDER_HOLD", "ORDER_APPROVED"] },
] as const;
export type PurchaseAction = typeof purchaseActions[number];
export function permitsTransition(action: PurchaseAction, status: string) {
  return action.from.some(from => from === status);
}

export function outstandingPurchaseUnits(
  orderStatus: string, line: { statusId: string; quantity: number; cancelQuantity?: number },
  received: { accepted: number; rejected: number } | undefined,
) {
  if(["ORDER_CANCELLED", "ORDER_COMPLETED", "ORDER_REJECTED", "ORDER_EXPIRED"].includes(orderStatus) ||
    ["ITEM_CANCELLED", "ITEM_COMPLETED", "ITEM_REJECTED", "ITEM_EXPIRED"].includes(line.statusId)) {return 0;}

  return Math.max(0, line.quantity - (line.cancelQuantity || 0) - (received?.accepted || 0) - (received?.rejected || 0));
}
