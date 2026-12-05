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
    currentProductStore: {
      facilities: [] as any[],
    } as any,
    settings: {
      productIdentifier: {
        productIdentificationPref: defaultIdentifiers(),
        productIdentificationOptions: [] as any[],
        sampleProducts: [] as any[],
        currentSampleProduct: null as any,
      },
    } as any,
    facilities: [] as any[],
    configFacilities: [] as any[],
    productStores: [] as any[],
    facilityAddresses: {} as any,
    currentFacility: {} as any,
    selectedInventoryFacilityId: "",
  }),

  getters: {
    facilitiesById: state => new Map(state.facilities.map(facility => [facility.facilityId, facility])),
    getFacilityName() {
      return (id: string): string => this.facilitiesById.get(id)?.facilityName || id;
    },
    getStoreFacilityName() {
      const names = new Map(this.productStoreFacilities.map((facility: any) => [facility.facilityId, facility.facilityName]));

      return (id: string): string => String(names.get(id) || id || "");
    },
    productStoreFacilities: (state) => state.currentProductStore?.facilities || state.facilities || [],
    getCurrentFacility: (state) => state.currentFacility || state.facilities?.[0] || {},
    identifierSettings: state => state.settings.productIdentifier,
  },

  actions: {
    setSelectedInventoryFacilityId(facilityId: string) {
      this.selectedInventoryFacilityId = facilityId || "";
    },
    async setCurrentProductStore(store: any) {
      if(store?.productStoreId !== this.currentProductStore.productStoreId) {
        this.identifierSettings.productIdentificationPref = defaultIdentifiers();
      }
      this.currentProductStore = { ...store, facilities: [] };
      this.configFacilities = [];
      if(store?.productStoreId) {
        await Promise.all([this.fetchIdentifierPreference(store.productStoreId), this.fetchProductStoreFacilities(store.productStoreId)]);
      }
    },

    async fetchAllFacilities() {
      let facilities: any[] = [];
      try {
        const resp = await api({
          url: "/oms/facilities",
          method: "GET",
          params: {
            parentTypeId: "VIRTUAL_FACILITY",
            parentTypeId_op: "equals",
            parentTypeId_not: "Y",
            facilityTypeId: "VIRTUAL_FACILITY",
            facilityTypeId_op: "equals",
            facilityTypeId_not: "Y",
            pageSize: 250,
          },
        });
        if(!commonUtil.hasError(resp)) {
          facilities = resp.data;
        } else {
          throw resp.data;
        }
      } catch (err) {
        logger.error("Failed to fetch facilities", err);
      }
      this.facilities = facilities;
    },


    async fetchFacilitiesByProductStore(productStoreId: string): Promise<any[]> {
      let facilities: any[] = [];
      if(!productStoreId) {return facilities;}
      try {
        const resp = await api({
          url: `/admin/productStores/${productStoreId}/facilities`,
          method: "get",
          params: {
            productStoreId,
            facilityTypeId: "VIRTUAL_FACILITY",
            facilityTypeId_op: "equals",
            facilityTypeId_not: "Y",
            parentFacilityTypeId: "VIRTUAL_FACILITY",
            parentFacilityTypeId_op: "equals",
            parentFacilityTypeId_not: "Y",
            fieldsToSelect: ["facilityId", "facilityName"],
            pageSize: 200,
          },
        });
        if(!commonUtil.hasError(resp)) {
          facilities = resp.data;
        } else {
          throw resp.data;
        }
      } catch (error) {
        logger.error(error);
      }

      return facilities;
    },

    async fetchProductStoreFacilities(productStoreId?: string) {
      const storeId = productStoreId || this.currentProductStore?.productStoreId || "";
      if(!this.currentProductStore) {this.currentProductStore = {};}
      if(!storeId) {return;}
      const facilities = await this.fetchFacilitiesByProductStore(storeId);
      if(this.currentProductStore.productStoreId === storeId) {this.currentProductStore.facilities = facilities;}
    },

    fetchProductStoreDetails(payload: any): Promise<any> {
      return api({
        url: `/admin/productStores/${payload.productStoreId}`,
        method: "GET",
      });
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

    async fetchAllProductStores() {
      let stores: any[] = [];
      try {
        const resp = await api({
          url: "/admin/productStores",
          method: "GET",
          params: { fieldsToSelect: ["productStoreId", "storeName"], pageSize: 250 },
        });
        if(!commonUtil.hasError(resp)) {
          stores = resp.data;
        } else {
          throw resp.data;
        }
      } catch (err) {
        logger.error("Failed to fetch product stores", err);
      }
      this.productStores = stores;

    },

    async fetchProductStorePreference(userId: string) {
      let selectedStore = this.productStores[0];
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
        if(preferredStoreId) {
          const store = this.productStores?.find((s: any) => s.productStoreId === preferredStoreId);
          if(store) {selectedStore = store;}
        }
      } catch (err) {
        logger.error("Favourite product store not found", err);
      }
      if(selectedStore?.productStoreId) {
        await this.setCurrentProductStore(selectedStore);
      }
    },

    async fetchConfigFacilities() {
      const { productStoreId } = this.currentProductStore;
      if(!productStoreId) {return;}
      try {
        const response = await api({
          url: `admin/productStores/${productStoreId}/facilities`,
          method: "GET",
          params: { productStoreId, facilityTypeId: "CONFIGURATION" },
        });
        if(commonUtil.hasError(response)) {throw response.data;}
        if(this.currentProductStore.productStoreId === productStoreId) {this.configFacilities = response.data;}
      } catch (error) {
        logger.error("Failed to fetch configuration facilities", error);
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
  persist: true,
});
