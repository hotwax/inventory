import { type ActiveDomain, serviceState, useLiveEntity } from "@common";
import { onIonViewDidLeave, onIonViewWillEnter } from "@ionic/vue";
import { computed, ref, watch } from "vue";
import { useCountProducts } from "@/composables/useCountProducts";
import { activateSyncDomains, createSyncDomainOwner, deactivateSyncDomains } from "@/db/appDbSync";
import { inventoryDb } from "@/db/inventoryDb";
import { useProductCatalogStore } from "@/store/productCatalog";

export function useCycleCountDetail(countId: () => string) {
  const owner = createSyncDomainOwner("countDetail");
  const active = ref(false);
  const productId = ref("");
  const workEffortScope = () => ({ equals: { workEffortId: countId() } });
  const { first: workEffort } = useLiveEntity<any>(inventoryDb.tables.cycleCounts, workEffortScope);
  const { records: reviews, hydrated } = useLiveEntity<any>(inventoryDb.tables.cycleCountReviews, workEffortScope);
  const { records: sessions } = useLiveEntity<any>(inventoryDb.tables.cycleCountProductSessions, () => ({
    equals: { workEffortId: countId(), productId: productId.value },
  }));

  function activate() {
    const args = { workEffortId: countId() };
    const domains: ActiveDomain[] = [{ name: "cycleCounts", args }, { name: "cycleCountReview", args }];
    if(productId.value) {domains.push({ name: "cycleCountProductSessions", args: { ...args, productId: productId.value } });}

    return activateSyncDomains(domains, owner);
  }
  onIonViewWillEnter(() => {
    active.value = true;
    void activate();
  });
  onIonViewDidLeave(() => {
    active.value = false;
    void deactivateSyncDomains(owner);
  });
  watch(countId, () => {
    productId.value = "";
    if(active.value) {void activate();}
  });
  function getCountSessions(id: string) {
    if(productId.value === id) {return;}
    productId.value = id;
    if(active.value) {void activate();}
  }

  const catalog = useProductCatalogStore();
  const countProducts = useCountProducts();
  watch([reviews, active], ([rows, visible]) => {
    if(visible && rows.length) {void catalog.fetchProducts(rows.map(row => row.productId));}
  }, { immediate: true });
  const aggregatedSessionItems = computed(() => reviews.value.map(row => {
    const product = catalog.products[row.productId];

    return { ...row, product, primaryId: countProducts.primaryId(product), secondaryId: countProducts.secondaryId(product) };
  }));
  const syncError = computed(() => serviceState.errors.cycleCountReview || serviceState.errors.cycleCounts || serviceState.errors.cycleCountProductSessions || serviceState.errors.__start);
  const isLoading = computed(() => !syncError.value && (!hydrated.value ||
    (!workEffort.value && !serviceState.syncedAt.cycleCounts) ||
    (!reviews.value.length && !serviceState.syncedAt.cycleCountReview)));
  const totalItems = computed(() => reviews.value.length);
  const submittedItemsCount = computed(() => reviews.value.filter(row => row.decisionOutcomeEnumId).length);
  const firstCountedAt = computed(() => reviews.value.reduce((min, row) => Math.min(min, row.minLastUpdatedAt ?? Infinity), Infinity));
  const lastCountedAt = computed(() => reviews.value.reduce((max, row) => Math.max(max, row.maxLastUpdatedAt ?? 0), 0));

  return { workEffort, sessions, getCountSessions, countProducts, aggregatedSessionItems, totalItems, submittedItemsCount, firstCountedAt, lastCountedAt, isLoading, syncError };
}
