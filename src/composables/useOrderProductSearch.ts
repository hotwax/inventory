import { logger, useSolrSearch } from "@common";
import { ref, watch } from "vue";
import { useProductCatalogStore } from "@/store/productCatalog";

export function useOrderProductSearch(initialQuery = "", pageSize = Number(import.meta.env.VITE_VIEW_SIZE) || 20) {
  const { searchProducts } = useSolrSearch();
  const catalog = useProductCatalogStore();
  const keyword = ref(initialQuery);
  const products = ref<any[]>([]);
  const total = ref(0);
  const loading = ref(false);

  async function loadPage() {
    const rows = products.value;
    loading.value = true;
    try {
      const response = await searchProducts({
        keyword: keyword.value.trim(),
        filters: { isVirtual: { value: "false" }, isVariant: { value: "true" } },
        viewSize: pageSize,
        viewIndex: Math.ceil(rows.length / pageSize),
      });
      if(products.value !== rows) {return;}
      const page = response?.products || [];
      catalog.rememberProducts(page);
      rows.push(...page);
      total.value = page.length ? Number(response.total) || rows.length : rows.length;
    } catch (error) {
      logger.error("Failed to search transfer products", error);
    } finally {
      if(products.value === rows) {loading.value = false;}
    }
  }

  watch(keyword, (value, _, onCleanup) => {
    products.value = [];
    total.value = 0;
    loading.value = Boolean(value.trim());
    if(!loading.value) {return;}
    const timer = setTimeout(loadPage, 300);
    onCleanup(() => {
      clearTimeout(timer);
      products.value = [];
    });
  }, { immediate: true, flush: "sync" });

  async function loadMore() {
    if(!loading.value && products.value.length < total.value) {await loadPage();}
  }

  return { keyword, products, total, loading, loadMore };
}
