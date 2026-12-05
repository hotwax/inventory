import { api, commonUtil, logger, useSolrSearch } from "@common";
import { defineStore } from "pinia";

import { useProductStore } from "@/store/productStore";
import { getPrimaryProductIdentifier, getSecondaryProductIdentifier } from "@/utils/productIdentifier";

const batchSize = 200;

export const useProductCatalogStore = defineStore("product", {
  state: () => ({ products: {} as Record<string, any> }),
  getters: {
    primaryIdentifier: state => (product: string | Record<string, any>) => {
      const record = typeof product === "string" ? state.products[product] || { productId: product } : product;

      return getPrimaryProductIdentifier(useProductStore().identifierSettings.productIdentificationPref, record);
    },
    secondaryIdentifier: state => (product: string | Record<string, any>) => {
      const record = typeof product === "string" ? state.products[product] || { productId: product } : product;

      return getSecondaryProductIdentifier(useProductStore().identifierSettings.productIdentificationPref, record);
    },
    getProduct: (state) => (productId: string) => state.products[productId] || {},
  },
  actions: {
    rememberProducts(rows: any[]) {
      for(const row of rows) {
        if(row?.productId) {
          this.products[row.productId] = { ...this.products[row.productId], ...row };
        }
      }
    },
    async fetchProducts(ids: string[]) {
      const cache = this.products;
      const missing = [...new Set(ids.filter(id => id && !cache[id]))];
      for(let start = 0; start < missing.length; start += batchSize) {
        const batch = missing.slice(start, start + batchSize);
        try {
          const response = await useSolrSearch().runSolrQuery({
            json: {
              query: "*:*",
              filter: ["docType:PRODUCT", `productId:(${batch.map(id => JSON.stringify(id)).join(" OR ")})`],
              params: { rows: batch.length },
              collection: "enterpriseSearch",
            },
          });
          if(this.products !== cache) {return;}
          this.rememberProducts(response?.data?.response?.docs || []);
          const unindexed = batch.filter(id => !cache[id]);
          if(unindexed.length) {
            const fallback = await api({
              url: "oms/products",
              method: "get",
              params: { productId: unindexed, productId_op: "in", pageSize: unindexed.length },
            });
            if(this.products !== cache) {return;}
            if(!commonUtil.hasError(fallback) && Array.isArray(fallback.data)) {
              this.rememberProducts(fallback.data);
            }
          }
        } catch (error) {
          logger.error("Failed to load product details", error);
        }
      }
    },
  },
});
