import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";

function resolveIdent(product: any, pref: string): string {
  const parsedGoodIds = Array.isArray(product?.goodIdentifications)
    ? product.goodIdentifications.map((gi: any) => {
      if(typeof gi === "string" && gi.includes("/")) {
        const [type, value] = gi.split("/", 2);

        return { type: type?.trim(), value: value?.trim() };
      }

      return gi;
    })
    : [];

  if(!pref) {return "";}
  if(["SKU", "SHOPIFY_PROD_SKU"].includes(pref)) {
    return parsedGoodIds.find((gi: any) => gi?.type === "SKU")?.value || "";
  }
  if(pref === "internalName") {return product.internalName || "";}
  if(pref === "productId") {return product.productId || "";}
  if(pref === "parentProductName" || pref === "groupName") {return product.parentProductName || "";}
  if(pref === "title") {return product.title || "";}
  if(pref === "primaryProductCategoryName") {return product.primaryProductCategoryName || "";}

  return parsedGoodIds.find((gi: any) => gi?.type === pref)?.value || "";
}

const primaryId = (product?: any) => {
  if(!product) {return "";}
  const pref = useProductStore().getPrimaryId;

  return resolveIdent(product, pref) || resolveIdent(product, "SKU") || product.productId || "";
};

const secondaryId = (product?: any) => {
  if(!product) {return "";}
  const pref = useProductStore().getSecondaryId;

  return resolveIdent(product, pref) || product.productId || "";
};

export function useCountProducts() {
  const catalog = useProductCatalogStore();
  async function getByIds(ids: string[]) {
    await catalog.fetchProducts(ids);

    return new Map(ids.filter(id => catalog.products[id]).map(id => [id, catalog.products[id]]));
  }

  return { getByIds, primaryId, secondaryId };
}
