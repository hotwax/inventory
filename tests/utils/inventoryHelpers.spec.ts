import { describe, expect, it } from "vitest";
import { OrderActionValidator } from "@/utils/orderActionValidator";
import { getPrimaryProductIdentifier, getSecondaryProductIdentifier } from "@/utils/productIdentifier";
import { buildTrendPoints, calculateSalesVelocityBreakdown } from "@/utils/replenishmentMetrics";
import { ageInDays, facilityBacklog, rowsForStage, sumCount } from "@/utils/transferDashboard";

describe("OrderActionValidator", () => {
  it("allows ADD_ITEMS and CANCEL only in ORDER_CREATED or un-impacted ORDER_APPROVED", () => {
    const created = { statusId: "ORDER_CREATED", items: [] };
    expect(OrderActionValidator.validateFooterAction(created, "ADD_ITEMS", new Set(), false).allowed).toBe(true);
    expect(OrderActionValidator.validateFooterAction(created, "CANCEL", new Set(), false).allowed).toBe(true);

    const received = {
      statusId: "ORDER_APPROVED",
      statusFlowId: "TO_Fulfill_And_Receive",
      items: [{ orderItemSeqId: "001", receivedQty: 2, statusId: "ITEM_COMPLETED" }],
      shipments: [],
    };
    expect(OrderActionValidator.validateFooterAction(received, "CANCEL", new Set(), true).allowed).toBe(false);
  });

  it("blocks RECEIVE for TO_Fulfill_Only orders", () => {
    const order = { statusId: "ORDER_APPROVED", statusFlowId: "TO_Fulfill_Only" };
    const item = { statusId: "ITEM_PENDING_FULFILL" };
    expect(OrderActionValidator.validateItemAction(order, item, "RECEIVE").allowed).toBe(false);
    expect(OrderActionValidator.validateItemAction(order, item, "FULFILL").allowed).toBe(true);
  });
});

describe("transferDashboard helpers", () => {
  it("groups stage counts and builds facility backlog sorted by aged count", () => {
    const now = Date.UTC(2026, 5, 10);
    const rows = [
      { itemStatusId: "ITEM_CREATED", orderCount: "4", originFacilityId: "FAC_A", oldestOrderDate: now - 5 * 86400000 },
      { itemStatusId: "ITEM_PENDING_FULFILL", orderCount: "2", originFacilityId: "FAC_B", oldestOrderDate: now - 1 * 86400000 },
    ];
    expect(sumCount(rowsForStage(rows, "approval"))).toBe(4);
    expect(ageInDays(now - 3 * 86400000, now)).toBe(3);

    const backlog = facilityBacklog([
      { itemStatusId: "ITEM_CREATED", originFacilityId: "FAC_A", orderCount: 4 },
      { itemStatusId: "ITEM_PENDING_FULFILL", originFacilityId: "FAC_B", orderCount: 2 },
    ]);
    expect(backlog[0].facilityId).toBe("FAC_A");
    expect(backlog[0].total).toBe(4);
  });
});

describe("replenishmentMetrics & productIdentifier helpers", () => {
  it("calculates sales velocity across POS, store-ship-to-home, and online orders", () => {
    const now = Date.UTC(2026, 5, 15);
    const breakdown = calculateSalesVelocityBreakdown(
      [
        { orderId: "O1", quantityOnHandDiff: -3, createdStamp: now - 86400000, lastAvailableToPromise: 10, availableToPromiseDiff: -3 },
        { orderId: "O2", quantityOnHandDiff: -2, createdStamp: now - 2 * 86400000, lastAvailableToPromise: 7, availableToPromiseDiff: -2 },
      ],
      {
        O1: { orderId: "O1", orderTypeId: "SALES_ORDER", shipmentMethodTypeId: "POS_COMPLETED" },
        O2: { orderId: "O2", orderTypeId: "SALES_ORDER", salesChannelEnumId: "WEB_SALES_CHANNEL" },
      },
      now,
      10
    );
    expect(breakdown.inStoreUnits).toBe(3);
    expect(breakdown.onlineUnits).toBe(2);
    expect(breakdown.totalUnits).toBe(5);
    expect(breakdown.unitsPerDay).toBe(0.5);

    const points = buildTrendPoints([
      { effectiveDate: now - 1000, lastAvailableToPromise: 10, availableToPromiseDiff: -3 },
    ]);
    expect(points).toHaveLength(1);
    expect(points[0].atp).toBe(7);
  });

  it("resolves SKU fallback identifiers cleanly", () => {
    const product = { productId: "P-1", internalName: "GOLD-RING-6", productName: "Parker Ring" };
    expect(getPrimaryProductIdentifier({}, product)).toBe("GOLD-RING-6");
    expect(getSecondaryProductIdentifier({}, product)).toBe("P-1");
  });
});
