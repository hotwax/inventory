import { describe, expect, it } from "vitest";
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
function plan(events = [sale], stock = positions, inbound = new Set<string>(), outbound = new Set<string>()) {
  return planStyles(stores, [v], [size], stock, events, [{ ...order, orderId: "returned" }], { inbound, outbound }, 10)[0].positions[0];
}
describe("retail transfer planning", () => {
  it("restores a sold-out size without consuming protected source units or duplicating an open move", () => {
    expect(plan()).toMatchObject({ weeks: 0, sellThrough: 1, broken: ["9"], moves: [{ quantity: 1, from: "source", to: "dest" }] });
    expect(plan([sale], positions, new Set([key("dest", "sku")])).moves).toEqual([]);
    expect(plan([sale], positions, new Set(), new Set([key("source", "sku")])).moves).toEqual([]);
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
  it("does not mark a size broken if another variant of the same size is available", () => {
    const alt = { ...v, productId: "other" };
    const [style] = planStyles(
      stores,
      [v, alt],
      [size, { ...size, productId: "other" }],
      [...positions, { ...positions[0], productId: "other", atp: 2, qoh: 2 }],
      [sale],
      [],
      { inbound: new Set(), outbound: new Set() },
      10
    );
    expect(style.positions[0]).toMatchObject({ sellingSizes: 1, broken: [], weeks: 4, moves: [] });
    expect(style.positions[1].weeks).toBeNull();
  });
});
