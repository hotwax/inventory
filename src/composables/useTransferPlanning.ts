import { useSeedData } from "@common/db";
import { DateTime } from "luxon";
import { useDataDocument } from "@/composables/useDataDocument";
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import { useReportData } from "@/composables/useReportData";
import { useProductStore } from "@/store/productStore";
import { useUserStore } from "@/store/user";
import {
  type Balance,
  type Feature,
  type Move,
  type Movement,
  type Origin,
  type Variant,
  activeAt,
  key,
  localSale,
  planStyles,
} from "@/utils/transferPlanning";

const { batches } = useDataDocument();
interface Transfer {
  orderId: string;
  shipGroupSeqId: string;
  productId: string;
}
interface Route {
  orderId: string;
  shipGroupSeqId: string;
  orderFacilityId: string;
  facilityId: string;
}
async function openTransfers(products: string[], signal: AbortSignal) {
  const transfers = await batches<Transfer>(
    "InvPlanTransfers",
    "productId",
    products,
    {
      orderTypeId: "TRANSFER_ORDER",
      orderStatusId: "ORDER_CREATED,ORDER_APPROVED,ORDER_HOLD",
      orderStatusId_op: "in",
      itemStatusId: "ITEM_CREATED,ITEM_APPROVED,ITEM_PENDING_FULFILL,ITEM_PENDING_RECEIPT",
      itemStatusId_op: "in",
    },
    "orderId,orderItemSeqId",
    signal
  );
  const groups = await batches<Route>(
    "InvPlanRoutes",
    "orderId",
    transfers.map((t) => t.orderId),
    {},
    "orderId,shipGroupSeqId",
    signal
  );
  const routes = new Map(groups.map((r) => [key(r.orderId, r.shipGroupSeqId), r]));
  const inbound = new Set<string>(),
    outbound = new Set<string>();
  for(const line of transfers) {
    const route = routes.get(key(line.orderId, line.shipGroupSeqId));
    if(route) {
      inbound.add(key(route.orderFacilityId, line.productId));
      outbound.add(key(route.facilityId, line.productId));
    }
  }

  return { inbound, outbound };
}

export function useTransferPlanning() {
  const user = useUserStore();
  const { readRetailStores } = useInventoryFacilities();

  const seed = useSeedData();
  const productStore = useProductStore();
  async function prepareDraft(m: Move) {
    const signal = new AbortController().signal;
    const [stock, pending] = await Promise.all([
      batches<Balance>(
        "InvPlanStock",
        "facilityId",
        [m.from, m.to],
        { productId: m.productId },
        "productId,facilityId",
        signal,
        "productId,facilityId,qoh,atp"
      ),
      openTransfers([m.productId], signal),
    ]);
    const src = stock.find((b) => b.facilityId === m.from),
      dst = stock.find((b) => b.facilityId === m.to);
    if(
      !src ||
      !dst ||
      Math.min(src.atp, src.qoh) - m.reserve < m.quantity ||
      dst.atp > 0 ||
      pending.inbound.has(key(m.to, m.productId)) ||
      pending.outbound.has(key(m.from, m.productId))
    ) {
      return { error: "This move has changed. Refresh the plan before drafting." } as const;
    }
    const stores = await seed.getProductStores();
    const candidates = new Set([productStore.currentProductStore.productStoreId, ...stores.map((s) => s.productStoreId)].filter(Boolean));
    for(const storeId of candidates) {
      const members = await seed.getProductStoreFacilities(storeId);
      if([m.to, m.from].every((id) => members.some((s) => s.facilityId === id))) {
        return { plan: { from: m.from, to: m.to, productId: m.productId, sku: m.sku, quantity: m.quantity, storeId } } as const;
      }
    }

    return { error: "These facilities do not share a product store." } as const;
  }
  const report = useReportData(
    () => user.current.userTimeZone,
    async (signal) => {
      const today = DateTime.now()
        .setZone(user.current.userTimeZone || "local")
        .startOf("day");
      const end = today.toMillis(),
        start = today.minus({ days: 28 }).toMillis(),
        now = Date.now();
      const stores = await readRetailStores();
      const ids = stores.map((s) => s.facilityId);
      const movements = await batches<Movement>(
        "InvPlanMovements",
        "facilityId",
        ids,
        { effectiveDate_from: start, effectiveDate_thru: now, quantityOnHandDiff: "0", quantityOnHandDiff_not: "Y" },
        "inventoryItemId,inventoryItemDetailSeqId",
        signal
      );
      const sales = movements.filter((m) => m.effectiveDate < end && localSale(m));
      const sold = await batches<Variant>(
        "InvPlanVariants",
        "productId",
        sales.map((m) => m.productId),
        { productAssocTypeId: "PRODUCT_VARIANT" },
        "productId,styleId,fromDate",
        signal
      );
      const variants = (
        await batches<Variant>(
          "InvPlanVariants",
          "styleId",
          sold.filter((v) => activeAt(v, now)).map((v) => v.styleId),
          { productAssocTypeId: "PRODUCT_VARIANT" },
          "styleId,productId,fromDate",
          signal
        )
      ).filter((v) => activeAt(v, now));
      const products = variants.map((v) => v.productId);
      const [features, stock, origins, inbound] = await Promise.all([
        batches<Feature>(
          "InvPlanFeatures",
          "productId",
          products,
          { productFeatureApplTypeId: "STANDARD_FEATURE", featureType: "SIZE,COLOR", featureType_op: "in" },
          "productId,productFeatureId,fromDate",
          signal
        ),
        batches<Balance>(
          "InvPlanStock",
          "productId",
          products,
          { facilityId: ids.join(","), facilityId_op: "in" },
          "productId,facilityId",
          signal,
          "productId,facilityId,qoh,atp"
        ),
        batches<Origin>(
          "InvPlanOrigins",
          "orderId",
          movements.flatMap((m) => (m.returnId && m.orderId ? [m.orderId] : [])),
          {},
          "orderId",
          signal
        ),
        openTransfers(
          sales.map((m) => m.productId),
          signal
        ),
      ]);

      return {
        stores,
        start,
        end,
        period: [DateTime.fromMillis(start, { zone: today.zone }).toLocaleString(), today.minus({ days: 1 }).toLocaleString()].join(" – "),
        styles: planStyles(
          stores,
          variants,
          features.filter((f) => activeAt(f, now)),
          stock,
          movements,
          origins,
          inbound,
          end
        ),
      };
    }
  );

  return { ...report, prepareDraft };
}
