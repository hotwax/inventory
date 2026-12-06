import { api, commonUtil, logger, translate, useSolrSearch } from "@common";
import { defineStore } from "pinia";

function defaultIdentifiers(): { primaryId: string; secondaryId: string } {
  const fallback = { primaryId: "SKU", secondaryId: "productId" };
  try {
    const configured = JSON.parse(import.meta.env.VITE_DEFAULT_PRODUCT_STORE_SETTINGS || "{}");

    return { ...fallback, ...configured.PRDT_IDEN_PREF?.value };
  } catch {
    return fallback;
  }
}

export const useProductStore = defineStore("productStore", {
  state: () => ({
    currentProductStore: { productStoreId: "" },
    settings: {
      productIdentifier: {
        productIdentificationPref: defaultIdentifiers(),
        productIdentificationOptions: [] as any[],
        sampleProducts: [] as any[],
        currentSampleProduct: null as any,
      },
    } as any,
    facilityAddresses: {} as any,
    selectedInventoryFacilityId: "",
  }),

  getters: {
    identifierSettings: state => state.settings.productIdentifier,
  },

  actions: {
    setSelectedInventoryFacilityId(facilityId: string) {
      this.selectedInventoryFacilityId = facilityId || "";
    },
    async setCurrentProductStore(store: { productStoreId: string }) {
      if(store?.productStoreId !== this.currentProductStore.productStoreId) {
        this.identifierSettings.productIdentificationPref = defaultIdentifiers();
      }
      this.currentProductStore = { productStoreId: store.productStoreId };
      if(store?.productStoreId) {
        await this.fetchIdentifierPreference(store.productStoreId);
      }
    },

    async fetchFacilityAddresses(facilityIds: string[]) {
      const facilityAddresses = this.facilityAddresses ? JSON.parse(JSON.stringify(this.facilityAddresses)) : {};
      const addresses = [] as any[];
      const remainingFacilityIds = [] as string[];

      facilityIds.forEach((facilityId) => {
        if(facilityAddresses[facilityId]) { addresses.push(facilityAddresses[facilityId]); } else { remainingFacilityIds.push(facilityId); }
      });

      if(!remainingFacilityIds.length) {return addresses;}

      try {
        const responses = await Promise.allSettled(remainingFacilityIds.map((facilityId) =>
          api({
            url: "/oms/facilityContactMechs",
            method: "get",
            params: {
              contactMechPurposeTypeId: "PRIMARY_LOCATION",
              contactMechTypeId: "POSTAL_ADDRESS",
              facilityId,
            },
          }),),);
        responses.forEach((response: any) => {
          if(response.status === "fulfilled" && response.value?.data?.facilityContactMechs?.length) {
            response.value.data.facilityContactMechs.forEach((facilityAddress: any) => {
              facilityAddresses[facilityAddress.facilityId] = facilityAddress;
              addresses.push(facilityAddress);
            });
          }
        });
      } catch (error) {
        logger.error(error);
      }

      this.facilityAddresses = facilityAddresses;

      return addresses;
    },

    async fetchProductStorePreference(userId: string, storeIds: string[]) {
      let selectedId = storeIds[0];
      try {
        const preferredStoreResp: any = await api({
          url: "admin/user/preferences",
          method: "GET",
          params: {
            pageSize: 1,
            userId,
            preferenceKey: "SELECTED_BRAND",
          },
        });
        const preferredStoreId = preferredStoreResp.data?.[0]?.preferenceValue;
        if(storeIds.includes(preferredStoreId)) {selectedId = preferredStoreId;}
      } catch (err) {
        logger.error("Favourite product store not found", err);
      }
      if(selectedId) {
        await this.setCurrentProductStore({ productStoreId: selectedId });
      }
    },

    async setProductStorePreference(payload: any, userId: string) {
      try {
        await api({
          url: "admin/user/preferences",
          method: "PUT",
          data: {
            userId,
            preferenceKey: "SELECTED_BRAND",
            preferenceValue: payload.productStoreId,
          },
        });
      } catch (error) {
        logger.error("error", error);
      }
      await this.setCurrentProductStore(payload);
    },

    async fetchIdentifierPreference(productStoreId: string) {
      try {
        const resp = await api({
          url: "/oms/dataDocumentView",
          method: "POST",
          data: {
            dataDocumentId: "ProductStoreSetting",
            customParametersMap: { productStoreId, settingTypeEnumId: "PRDT_IDEN_PREF", pageSize: 50 },
          },
        });
        if(commonUtil.hasError(resp)) {throw resp.data;}
        const settings = resp.data?.entityValueList || [];
        const raw = settings[settings.length - 1]?.settingValue;
        if(productStoreId === this.currentProductStore.productStoreId) {
          this.identifierSettings.productIdentificationPref = { ...defaultIdentifiers(), ...(raw ? JSON.parse(raw) : {}) };
        }
      } catch (error) {
        logger.error("Failed to load product identifiers", error);
      }
    },

    async setProductIdentifier(field: "primaryId" | "secondaryId", value: string) {
      const { productStoreId } = this.currentProductStore;
      if(!productStoreId) {return;}
      const identifiers = { ...this.identifierSettings.productIdentificationPref, [field]: value };
      try {
        const resp = await api({
          url: `admin/productStores/${productStoreId}/settings`,
          method: "POST",
          data: { productStoreId, settingTypeEnumId: "PRDT_IDEN_PREF", settingValue: JSON.stringify(identifiers) },
        });
        if(commonUtil.hasError(resp)) {throw resp.data;}
        if(productStoreId === this.currentProductStore.productStoreId) {
          this.identifierSettings.productIdentificationPref = identifiers;
        }
        commonUtil.showToast(translate("Product Store setting updated successfully."));
      } catch (error) {
        logger.error(error);
        commonUtil.showToast(`${translate("Failed to update Product Store setting.")} ${commonUtil.getErrorMessage(error)}`);
      }
    },

    async prepareProductIdentifierOptions() {
      const productIdentificationOptions = [
        { goodIdentificationTypeId: "productId", description: "Product ID" },
        { goodIdentificationTypeId: "groupId", description: "Group ID" },
        { goodIdentificationTypeId: "groupName", description: "Group Name" },
        { goodIdentificationTypeId: "internalName", description: "Internal Name" },
        { goodIdentificationTypeId: "parentProductName", description: "Parent Product Name" },
        { goodIdentificationTypeId: "primaryProductCategoryName", description: "Primary Product Category Name" },
        { goodIdentificationTypeId: "title", description: "Title" },
      ];
      let fetchedGoodIdentificationOptions: any[] = [];
      try {
        const resp: any = await api({
          url: "oms/goodIdentificationTypes",
          method: "get",
          params: { parentTypeId: "HC_GOOD_ID_TYPE", pageSize: 50 },
        });
        if(Array.isArray(resp.data)) {fetchedGoodIdentificationOptions = resp.data;}
      } catch (error) {
        logger.error("Failed to fetch good identification types", error);
      }

      this.settings.productIdentifier.productIdentificationOptions = Array.from(new Set([...productIdentificationOptions, ...fetchedGoodIdentificationOptions]),).sort();
    },

    async fetchIdentifierSamples() {
      try {
        const resp = await useSolrSearch().searchProducts({ viewSize: 10 });
        if(resp.products?.length) {
          this.settings.productIdentifier.sampleProducts = resp.products;
          this.shuffleProduct();
        }
      } catch (error: any) {
        logger.error(error);
      }
    },

    shuffleProduct() {
      if(this.settings.productIdentifier.sampleProducts.length) {
        const randomIndex = Math.floor(Math.random() * this.settings.productIdentifier.sampleProducts.length);
        this.settings.productIdentifier.currentSampleProduct = this.settings.productIdentifier.sampleProducts[randomIndex];
      } else {
        this.settings.productIdentifier.currentSampleProduct = null;
      }
    },
  },
  persist: { pick: ["currentProductStore.productStoreId", "selectedInventoryFacilityId", "settings.productIdentifier.productIdentificationPref"] },
});
