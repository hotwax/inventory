export type ReceiptMode = "ISSUED" | "ORDERED" | "CLOSE";

export function receiptQuantity(item: Record<string, any>, mode: ReceiptMode) {
  if(mode === "CLOSE") {return 0;}
  const expected = mode === "ISSUED" ? item.totalIssuedQuantity : item.quantity;

  return Math.max(0, Number(expected || 0) - Number(item.receivedQty || 0));
}

export function remainingFulfillment(item: Record<string, any>) {
  return Math.max(0, Number(item.quantity || 0) - Number(item.totalIssuedQuantity || 0));
}
