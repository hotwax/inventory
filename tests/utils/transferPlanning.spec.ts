import { describe, expect, it } from "vitest";
import { type SupplyLine, planningSupply } from "@/utils/planningSupply";
import { type Balance, type Movement, type Origin, key, planStyles } from "@/utils/transferPlanning";


const stores = ["dest", "source"].map((facilityId) => ({ facilityId }));
const v = { productId: "sku", sku: "ITEM_9", styleId: "style", styleName: "Style", fromDate: 0 };
const size = { productId: "sku", featureType: "SIZE", label: "9", fromDate: 0 };
const order: Origin = { orderTypeId: "SALES_ORDER", salesChannelEnumId: "POS_SALES_CHANNEL", originFacilityId: "dest" };
const sale: Movement = { ...order, productId: "sku", facilityId: "dest", itemIssuanceId: "issue", quantityOnHandDiff: -2, effectiveDate: 1 };
const positions: Balance[] = [
  { productId: "sku", facilityId: "dest", qoh: 0, atp: 0 },
  { productId: "sku", facilityId: "source", qoh: 3, atp: 3 },
];
function plan(events = [sale], stock = positions, supply = planningSupply([], [], [], [])) {
  return planStyles(stores, [v], [size], stock, events, [{ ...order, orderId: "returned" }], supply, 10)[0].positions[0];
}
describe("retail transfer planning", () => {
  it("restores a sold-out size without consuming protected source units or duplicating an open move", () => {
    expect(plan()).toMatchObject({ weeks: 0, sellThrough: 1, broken: ["9"], moves: [{ quantity: 1, from: "source", to: "dest" }] });
    expect(plan([sale], positions, { ...planningSupply([], [], [], []), inbound: new Map([[key("dest", "sku"), 1]]) }).moves).toEqual([]);
    expect(plan([sale], positions, { ...planningSupply([], [], [], []), outbound: new Set([key("source", "sku")]) }).moves).toEqual([]);
    expect(plan([sale], [positions[0], { ...positions[1], qoh: 1 }]).moves).toEqual([]);
  });
  it("separates local POS demand, remote fulfillment, local returns and receipts after the window", () => {
    const events = [
      sale,
      { ...sale, originFacilityId: "other" },
      { ...sale, quantityOnHandDiff: 1, itemIssuanceId: undefined, returnId: "r", orderId: "returned" },
      { ...sale, itemIssuanceId: undefined, receiptId: "today", quantityOnHandDiff: 2, effectiveDate: 10 },
    ];
    const p = plan(events, [{ ...positions[0], qoh: 3, atp: 3 }, positions[1]]);
    expect(p).toMatchObject({ sold: 2, weeks: 6, sellThrough: 0.25, broken: [] });
    expect(plan([sale, { ...sale, quantityOnHandDiff: 3, itemIssuanceId: undefined }]).sellThrough).toBeNull();
  });
  it("only considers sizes from the same color for a multicolor style photo", () => {
    const ids = ["tan8", "tan9", "black8"];
    const styles = planStyles(stores, ids.map((productId) => ({ ...v, productId })), ids.map((productId) => ({
      productId, fromDate: 0, featureType: "COLOR", label: productId.startsWith("tan") ? "Tan" : "Black",
    })), [], ids.map((productId) => ({ ...sale, productId })), [], planningSupply([], [], [], []), 10);
    expect(styles.map((style) => style.photoProductIds)).toEqual([["tan8", "tan9"], ["black8"]]);
  });
  it("does not mark a size broken if another variant of the same size is available", () => {
    const alt = { ...v, productId: "other" };
    const [style] = planStyles(
      stores,
      [v, alt],
      [size, { ...size, productId: "other" }],
      [...positions, { ...positions[0], productId: "other", atp: 2, qoh: 2 }],
      [sale],
      [],
      planningSupply([], [], [], []),
      10
    );
    expect(style.photoProductIds).toEqual(["sku", "other", "style"]);
    expect(style.positions[0]).toMatchObject({ sellingSizes: 1, broken: [], weeks: 4, moves: [] });
    expect(style.positions[1].weeks).toBeNull();
  });
});

describe("model stock and confirmed supply", () => {
  const model = (facilityId: string, reorderPoint: number) => ({ facilityId, productId: "sku", reorderPoint });
  const line: SupplyLine = { orderId: "T", orderItemSeqId: "1", facilityId: "elsewhere", orderFacilityId: "dest", productId: "sku",
    orderTypeId: "TRANSFER_ORDER", orderStatusId: "ORDER_APPROVED", itemStatusId: "ITEM_PENDING_RECEIPT", quantity: 8, cancelQuantity: 2 };
  const receipt = { receiptId: "R", orderId: "T", orderItemSeqId: "1", quantityAccepted: 2, quantityRejected: 1 };
  const customerReturn = { productId: "sku", facilityId: "dest", returnQuantity: 4, receivedQuantity: 1 };
  const stock = [{ ...positions[0], qoh: 2, atp: 1 }, { ...positions[1], qoh: 12, atp: 12 }];

  it("fills a model without local sales, net of outstanding approved PO and transfer lines; returns stay separate", () => {
    const po = { ...line, orderId: "P", orderTypeId: "PURCHASE_ORDER", orderStatusId: "ORDER_SENT", facilityId: "dest", quantity: 2, cancelQuantity: 0 };
    const supply = planningSupply(
      [model("dest", 10), model("source", 8)], [line, po, { ...po, orderStatusId: "ORDER_CREATED" }],
      [receipt, receipt], [customerReturn, { ...customerReturn, needsInventoryReceive: "N" }, { ...customerReturn, itemStatusId: "RETURN_COMPLETED" }]
    );
    expect(plan([], stock, supply)).toMatchObject({ sold: 0, shortages: [{ gap: 3 }], expectedReturns: 3, moves: [
      { belowModel: true, brokenSize: false, quantity: 3, inbound: 5, expectedReturns: 3, reserve: 8 },
    ] });
  });

  it("makes one move for both reasons and never consumes the source model", () => {
    const supply = planningSupply([model("dest", 8), model("source", 10)], [], [], []);
    const both = plan([sale], [positions[0], stock[1]], supply);
    expect(both.moves).toHaveLength(1);
    expect(both.moves[0]).toMatchObject({ belowModel: true, brokenSize: true, quantity: 2 });
    expect(plan([sale], [positions[0], { ...stock[1], qoh: 10 }], supply).moves).toEqual([]);
    const covered = planningSupply([model("dest", 3)], [line], [receipt], []);
    expect(plan([sale], positions, covered).moves).toEqual([]);
  });

  it("allocates a donor's surplus only once when two stores need the same SKU", () => {
    const other = "destination-2";
    const pipeline = planningSupply([model("source", 2), model("dest", 4), model(other, 4)], [], [], []);
    const [style] = planStyles(
      [...stores, { facilityId: other }], [v], [size], [...positions, { ...positions[0], facilityId: other }],
      [sale], [], pipeline, 10
    );
    expect(style.positions.flatMap((p) => p.moves)).toMatchObject([{ to: "dest", quantity: 1, belowModel: true, brokenSize: true }]);
    expect(style.positions.find((p) => p.store.facilityId === other)?.shortages).toMatchObject([{ productId: "sku", gap: 4 }]);
  });

  it("keeps an unapproved transfer separate from confirmed units and prevents a duplicate draft", () => {
    const pending = planningSupply([model("dest", 5)], [{ ...line, orderStatusId: "ORDER_CREATED" }], [], []);
    expect(plan([sale], positions, pending).moves[0]).toMatchObject({ quantity: 2, inbound: 0, pendingOrderIds: [line.orderId] });
  });
});
