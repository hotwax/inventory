import { api, commonUtil, translate as t } from "@common";
import { useSeedData } from "@common/db";
import { DateTime } from "luxon";
import { type InjectionKey, inject, provide, watch } from "vue";
import { useDataDocument } from "@/composables/useDataDocument";
import { useInventoryFacilities } from "@/composables/useInventoryFacilities";
import { useReportData } from "@/composables/useReportData";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";
import { useUserStore } from "@/store/user";
import { type ExpectedReturn, type ModelStock, type SupplyLine, type SupplyReceipt, confirmedLine, key, planningSupply } from "@/utils/planningSupply";
import { type Balance, type Feature, type Move, type Movement, type Origin, type Position, type Style, type Variant, activeAt, localSale, planStyles } from "@/utils/transferPlanning";

const { batches, allRows } = useDataDocument();
// Moqui exposes an inclusive lower bound. ProductFacility.reorderPoint has six decimal places.
const minimumPositiveModel = "0.000001";

async function readModels(stores: string[], signal: AbortSignal, productId?: string) {
  const models: ModelStock[] = [];
  for(let pageIndex = 0; stores.length; pageIndex++) {
    signal.throwIfAborted();
    const response = await api({
      url: "oms/productFacilities", method: "GET", signal,
      params: { facilityId: stores.join(","), facilityId_op: "in", reorderPoint_from: minimumPositiveModel, ...(productId && { productId }),
        pageIndex, pageSize: 500, orderByField: "facilityId,productId" },
    });
    if(commonUtil.hasError(response) || !Array.isArray(response.data)) {throw new Error("Could not read model stock");}
    models.push(...response.data);
    if(response.data.length < 500) {break;}
  }

  return models;
}

interface OrderSupplyRow extends Omit<SupplyLine, "facilityId" | "orderFacilityId"> {
  shipGroupSeqId?: string;
  purchaseFacilityId?: string;
}
interface OrderRoute {
  orderId: string;
  shipGroupSeqId: string;
  facilityId: string;
  orderFacilityId?: string;
}

async function readSupply(products: string[], stores: string[], models: ModelStock[], signal: AbortSignal, focused: boolean) {
  if(!products.length || !stores.length) {return planningSupply(models, [], [], []);}
  const readLines = (orderTypeId: string, statuses: string, itemStatuses: string) => {
    const params = { orderTypeId, orderStatusId: statuses, orderStatusId_op: "in", itemStatusId: itemStatuses, itemStatusId_op: "in" };
    const order = "orderId,orderItemSeqId";

    return focused ? batches<OrderSupplyRow>("InvPlanOrderSupply", "productId", products, params, order, signal)
      : allRows<OrderSupplyRow>("InvPlanOrderSupply", params, order, signal);
  };
  const activeItems = "ITEM_APPROVED,ITEM_PENDING_FULFILL,ITEM_PENDING_RECEIPT";
  const [transfers, purchases, returns] = await Promise.all([
    readLines("TRANSFER_ORDER", "ORDER_CREATED,ORDER_APPROVED,ORDER_HOLD", `ITEM_CREATED,${activeItems}`),
    readLines("PURCHASE_ORDER", "ORDER_APPROVED,ORDER_SENT", activeItems),
    batches<ExpectedReturn>("InvPlanReturns", "facilityId", stores, {
      ...(focused && { productId: products.join(","), productId_op: "in" }), headerStatusId: "RETURN_REQUESTED,RETURN_ACCEPTED", headerStatusId_op: "in",
      returnHeaderTypeId: "CUSTOMER_RETURN",
    }, "returnId,returnItemSeqId", signal),
  ]);
  const skus = new Set(products);
  const lines = [...transfers, ...purchases].filter((line) => skus.has(line.productId));
  const groups = await batches<OrderRoute>("InvPlanRoutes", "orderId", lines.map((l) => l.orderId), {}, "orderId,shipGroupSeqId", signal);
  const routes = new Map(groups.map((group) => [key(group.orderId, group.shipGroupSeqId), group]));
  const relevant: SupplyLine[] = [];
  for(const line of lines) {
    const route = line.shipGroupSeqId && routes.get(key(line.orderId, line.shipGroupSeqId));
    if(line.orderTypeId === "TRANSFER_ORDER") {
      if(route && (stores.includes(route.facilityId) || stores.includes(route.orderFacilityId ?? ""))) {
        relevant.push({ ...line, ...route });
      }
    } else {
      const facilityId = line.purchaseFacilityId || (route && route.facilityId);
      if(facilityId && stores.includes(facilityId)) {relevant.push({ ...line, facilityId });}
    }
  }
  const receipts = await batches<SupplyReceipt>(
    "InvOpsTransferReceipts", "orderId", relevant.filter(confirmedLine).map((l) => l.orderId),
    {}, "receiptId", signal, "receiptId,orderId,orderItemSeqId,quantityAccepted,quantityRejected"
  );

  return planningSupply(models, relevant, receipts, returns);
}

async function readVariants(seeds: string[], now: number, signal: AbortSignal) {
  const parents = (await batches<Variant>(
    "InvPlanVariants", "productId", seeds, { productAssocTypeId: "PRODUCT_VARIANT" },
    "productId,styleId,fromDate", signal
  )).filter((v) => activeAt(v, now));
  const variants = (await batches<Variant>(
    "InvPlanVariants", "styleId", parents.map((v) => v.styleId), { productAssocTypeId: "PRODUCT_VARIANT" },
    "styleId,productId,fromDate", signal
  )).filter((v) => activeAt(v, now));
  const linked = new Set(variants.map((v) => v.productId));
  const standalone = [...new Set(seeds)].filter((id) => !linked.has(id));
  if(standalone.length) {
    const catalog = useProductCatalogStore();
    await catalog.fetchProducts(standalone);
    signal.throwIfAborted();
    for(const id of standalone) {
      const product = catalog.getProduct(id);
      variants.push({ styleId: id, styleName: product.productName || product.internalName || id, productId: id, sku: product.internalName || id, fromDate: 0 });
    }
  }

  return variants;
}

type ProposedMove = Pick<Move, "from" | "to" | "productId" | "quantity">;

export function useTransferPlanReader() {
  const user = useUserStore();
  const { readRetailStores } = useInventoryFacilities();

  async function readPlan(signal: AbortSignal, focus?: ProposedMove) {
    const today = DateTime.now().setZone(user.current.userTimeZone || "local").startOf("day");
    const end = today.toMillis(), start = today.minus({ days: 28 }).toMillis(), now = Date.now();
    const stores = (await readRetailStores()).filter((s) => !focus || s.facilityId === focus.to || s.facilityId === focus.from);
    const ids = stores.map((s) => s.facilityId);
    const scope = { facilityId: ids.join(","), facilityId_op: "in" };
    const movementFilter = { effectiveDate_from: start, effectiveDate_thru: now, quantityOnHandDiff: "0", quantityOnHandDiff_not: "Y" };
    // At draft time, re-evaluate the same rules using just the two stores and the selected style.
    const focused = focus ? await readVariants([focus.productId], now, signal) : undefined;
    const [movements, models] = await Promise.all([
      focused
        ? batches<Movement>("InvPlanMovements", "productId", focused.map((v) => v.productId), { ...movementFilter, ...scope }, "inventoryItemId,inventoryItemDetailSeqId", signal)
        : batches<Movement>("InvPlanMovements", "facilityId", ids, movementFilter, "inventoryItemId,inventoryItemDetailSeqId", signal),
      readModels(ids, signal, focus?.productId),
    ]);
    const sales = movements.filter((m) => m.effectiveDate < end && localSale(m));
    const candidates = [...new Set([...models, ...sales].map((r) => r.productId))];
    const variants = focused ?? await readVariants(candidates, now, signal);
    const products = variants.map((v) => v.productId);
    const [features, stock, origins, supply] = await Promise.all([
      batches<Feature>(
        "InvPlanFeatures", "productId", products,
        { productFeatureApplTypeId: "STANDARD_FEATURE", featureType: "SIZE,COLOR", featureType_op: "in" }, "productId,productFeatureId,fromDate", signal
      ),
      batches<Balance>("InvPlanStock", "productId", products, scope, "productId,facilityId", signal, "productId,facilityId,qoh,atp"),
      batches<Origin>("InvPlanOrigins", "orderId", movements.flatMap((m) => m.returnId && m.orderId ? [m.orderId] : []), {}, "orderId", signal),
      readSupply(products, ids, models, signal, !!focus),
    ]);

    return {
      stores, start, end,
      storesWithModels: new Set(models.map((m) => m.facilityId)),
      period: [today.minus({ days: 28 }).toLocaleString(), today.minus({ days: 1 }).toLocaleString()].join(" – "),
      styles: planStyles(stores, variants, features.filter((f) => activeAt(f, now)), stock, movements, origins, supply, end),
    };
  }

  async function canDraft(m: ProposedMove) {
    const fresh = await readPlan(new AbortController().signal, m);
    const current = fresh.styles.flatMap((s) => s.positions).filter((p) => p.store.facilityId === m.to)
      .flatMap((p) => p.moves).find((candidate) => candidate.productId === m.productId && candidate.from === m.from);

    return !!current && !current.hasDraft && current.quantity >= m.quantity;
  }

  return { readPlan, canDraft };
}

function createTransferPlanning() {
  const user = useUserStore();
  const { readPlan, canDraft } = useTransferPlanReader();
  const seed = useSeedData(), productStore = useProductStore();
  async function prepareDraft(m: Move) {
    if(!(await canDraft(m))) {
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
  const report = useReportData(() => user.current.userTimeZone, (signal) => readPlan(signal));

  return { ...report, prepareDraft, summary: formatPlanningPosition };
}

// Resolve catalog metadata in batches for plotted and listed styles without blocking the report.
export function usePlanningPhotos(styles: () => Style[]) {
  const catalog = useProductCatalogStore();
  const photoFor = (style: Style): string | undefined => {
    for(const id of style.photoProductIds) {
      const url = catalog.getProduct(id).mainImageUrl;
      if(url) {return url;}
    }
  };
  watch(styles, async (current, _, onCleanup) => {
    let active = true;
    onCleanup(() => { active = false; });
    const missing = [...new Set(current)].filter((style) => !photoFor(style));
    await catalog.fetchProducts(missing.map((style) => style.photoProductIds[0]));
    if(active) {
      await catalog.fetchProducts(missing.filter((style) => !photoFor(style)).flatMap((style) => style.photoProductIds.slice(1)));
    }
  }, { immediate: true });

  return photoFor;
}

const planningKey: InjectionKey<ReturnType<typeof createTransferPlanning>> = Symbol("transferPlanning");
export function useTransferPlanningProvider() {
  provide(planningKey, createTransferPlanning());
}
export function useTransferPlanning() {
  return inject(planningKey)!;
}

function formatPlanningPosition(p: Position) {
  return t("{weeks} weeks of supply, {sell} sell-through, {broken} broken sizes", {
    weeks: p.weeks?.toFixed(1) ?? "—",
    sell: p.sellThrough == null ? "—" : `${Math.round(p.sellThrough * 100)}%`,
    broken: p.broken.length,
  });
}
