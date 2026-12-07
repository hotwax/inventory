import { api, commonUtil, logger, useSolrSearch } from "@common";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";

/**
 * Solr-backed product lookups for the ProductFacility-first inventory list.
 *
 * The list is driven by the ProductFacility entity, which carries only productId — names, SKUs and
 * images come from Solr afterwards. Product *search* also lives here: users pick a style (a virtual
 * product) and then its variants, rather than the list itself being a product search.
 *
 * Routed through the shared useSolrSearch composable rather than the product store's searchProducts
 * call, because that one posts to the OFBiz-only `searchProducts` path and 404s against Moqui.
 */

export interface ProductSummary {
  productId: string;
  productName?: string;
  parentProductName?: string;
  title?: string;
  sku?: string;
  mainImageUrl?: string;
  groupId?: string;
  productFeatures?: string[];
  internalName?: string;
  goodIdentifications?: any[];
}

function toSummary(doc: any): ProductSummary {
  return {
    productId: doc.productId,
    productName: doc.productName,
    parentProductName: doc.parentProductName,
    title: doc.title,
    sku: doc.sku,
    mainImageUrl: doc.mainImageUrl,
    groupId: doc.groupId,
    productFeatures: doc.productFeatures,
    internalName: doc.internalName,
    goodIdentifications: doc.goodIdentifications
  };
}

function docsOf(resp: any): any[] {
  return resp?.data?.response?.docs ?? [];
}

function numFoundOf(resp: any): number {
  return resp?.data?.response?.numFound ?? 0;
}

// Identifiers are exact values, not Solr syntax. Quotes preserve spaces and colons.
function quoteIdentifier(value: string): string {
  return `"${ value.replace(/\\/g, "\\\\").replace(/"/g, "\\\"") }"`;
}

export function useProductSearch() {
  const { runSolrQuery } = useSolrSearch();
  const catalog = useProductCatalogStore();

  /**
   * Restrict a product query to the selected store.
   *
   * Membership comes from the ProductStoreProduct entity, which the indexer folds into the PRODUCT
   * document as productStoreIds. Without this the modal searches the whole catalogue and offers
   * products belonging to another store entirely.
   *
   * Yields no clause when no store is selected yet, so an early search still returns something
   * rather than silently matching nothing.
   */
  function storeScope(): string[] {
    const productStoreId = useProductStore().currentProductStore?.productStoreId;

    return productStoreId ? [`productStoreIds:${quoteIdentifier(productStoreId)}`] : [];
  }

  function query(filter: string[], params: Record<string, any>, search = "*:*") {
    return runSolrQuery({
      json: {
        query: search,
        filter,
        params,
        collection: "enterpriseSearch"
      }
    });
  }

  // Fields a retailer might actually type: a style name, a variant SKU or barcode, an internal name,
  // or a bare productId off a label.
  const KEYWORD_FIELDS = "productId productName internalName sku upc goodIdentifications parentProductName groupName keywordSearchText";

  /** Search transferable SKUs directly, including products without a parent style. */
  async function searchStockProducts(keyword: string, { pageIndex = 0, pageSize = 25 } = {}) {
    const terms = keyword.trim().split(/\s+/).filter(Boolean);
    const search = terms.map(term => `${term.replace(/[^\p{L}\p{N}_]/gu, "\\$&") }*`).join(" ");
    const resp = await query(
      ["docType:PRODUCT", "-isVirtual:true"],
      {
        rows: pageSize, start: pageIndex * pageSize, defType: "edismax",
        qf: KEYWORD_FIELDS, "q.op": "AND", sort: "score desc, productId asc",
        group: true, "group.field": "productId", "group.ngroups": true, "group.limit": 1
      },
      search || "*:*"
    );
    const grouped = resp?.data?.grouped?.productId;
    if(!grouped) {throw new Error("Missing grouped product search results");}
    // Historical stock adjustments can refer to products absent from the search index.
    if(!Number(grouped.ngroups) && keyword.trim()) {
      for(const field of ["productId", "internalName"]) {
        const response = await api({
          url: "oms/products", method: "GET",
          params: { [field]: keyword.trim(), isVirtual: "Y", isVirtual_not: "Y", pageIndex, pageSize, orderByField: "productId" }
        });
        if(commonUtil.hasError(response) || !Array.isArray(response.data)) {throw response;}
        if(response.data.length) {
          return { products: response.data.map(toSummary), total: Number(response.headers["x-total-count"] ?? response.data.length) };
        }
      }
    }
    const products: ProductSummary[] = [];
    for(const group of grouped.groups) {
      const doc = group.doclist.docs[0];
      if(doc?.productId) {products.push(toSummary(doc));}
    }

    return { products, total: Number(grouped.ngroups) };
  }

  /**
   * Search styles for the product-search modal.
   *
   * The results are always styles, but the *match* is not restricted to them: searching only
   * isVirtual documents means a variant SKU, barcode or productId finds nothing, which is exactly
   * what a retailer reaches for first. So the query runs across every product document and each hit
   * is collapsed to its style — groupId, which on a style is its own productId — then deduped so the
   * modal still lists one row per style.
   */
  async function searchStyles(keyword: string, { pageIndex = 0, pageSize = 25 } = {}) {
    const trimmed = keyword?.trim();

    // Without a keyword there is nothing to collapse, so list styles directly and page accurately.
    if(!trimmed) {
      try {
        const resp = await query(
          ["docType:PRODUCT", "isVirtual:true", ...storeScope()],
          { rows: pageSize, start: pageIndex * pageSize, sort: "productId asc" }
        );

        return { styles: docsOf(resp).map(toSummary), total: numFoundOf(resp) };
      } catch (err) {
        logger.error("Failed to list product styles", err);
        throw err;
      }
    }

    try {
      const resp = await runSolrQuery({
        json: {
          query: `${trimmed}*`,
          filter: ["docType:PRODUCT", ...storeScope()],
          params: {
            rows: pageSize,
            start: pageIndex * pageSize,
            sort: "score desc, productId asc",
            group: true,
            "group.field": "groupId",
            "group.ngroups": true,
            "group.limit": 1,
            defType: "edismax",
            qf: KEYWORD_FIELDS,
            fl: "productId,groupId"
          },
          collection: "enterpriseSearch"
        }
      });

      // Use standard grouping: OMS groupId is SortableTextField, not a collapse-compatible StrField.
      const grouped = resp?.data?.grouped?.groupId;
      const styleIds: string[] = [];
      (grouped?.groups || []).forEach((group: any) => {
        const doc = group.doclist?.docs?.[0];
        const styleId = doc?.groupId || doc?.productId;
        if(styleId && !styleIds.includes(styleId)) {styleIds.push(styleId);}
      });

      const pageIds = styleIds;
      if(!pageIds.length) {return { styles: [], total: grouped?.ngroups ?? 0 };}

      await catalog.fetchProducts(pageIds);

      return {
        styles: pageIds.map((id) => catalog.products[id] || { productId: id }),
        total: grouped.ngroups
      };
    } catch (err) {
      logger.error("Failed to search product styles", err);
      throw err;
    }
  }

  /** List the variants of a style. Variants carry the parent's productId in groupId. */
  async function fetchVariants(groupId: string, { pageIndex = 0, pageSize = 200 } = {}) {
    if(!groupId) {return { variants: [], total: 0 };}

    try {
      const resp = await query(
        ["docType:PRODUCT", "isVariant:true", `groupId:${quoteIdentifier(groupId)}`, ...storeScope()],
        { rows: pageSize, start: pageIndex * pageSize, sort: "productId asc" }
      );

      return { variants: docsOf(resp).map(toSummary), total: numFoundOf(resp) };
    } catch (err) {
      logger.error("Failed to fetch product variants", err);
      throw err;
    }
  }

  return { fetchVariants, searchStyles, searchStockProducts };
}
