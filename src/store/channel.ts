import { api, commonUtil, logger } from "@common";
import { defineStore } from "pinia";
import { useProductStore } from "@/store/productStore";

export const useChannelStore = defineStore("channel", {
  state: () => ({ inventoryChannels: [] as any[] }),
  actions: {
    async fetchInventoryChannels() {
      const store = useProductStore();
      const { productStoreId } = store.currentProductStore;
      if(!productStoreId) {
        this.inventoryChannels = [];

        return;
      }
      try {
        const response = await api({
          url: `admin/productStores/${productStoreId}/facilityGroups`,
          method: "GET",
          params: { productStoreId, facilityGroupTypeId: "CHANNEL_FAC_GROUP", pageNoLimit: true },
        });
        if(store.currentProductStore.productStoreId !== productStoreId) {return;}
        if(commonUtil.hasError(response)) {throw response.data;}
        this.inventoryChannels = response.data || [];
        await this.fetchGroupFacilities();
      } catch (error) {
        if(store.currentProductStore.productStoreId === productStoreId) {this.inventoryChannels = [];}
        logger.error("Failed to load inventory channels", error);
      }
    },
    async fetchGroupFacilities(facilityGroupId?: string) {
      const groups = this.inventoryChannels.filter(group => !facilityGroupId || group.facilityGroupId === facilityGroupId);
      await Promise.all(groups.map(async group => {
        try {
          const response = await api({
            url: `admin/facilityGroups/${group.facilityGroupId}/facilities`,
            method: "GET",
            params: { facilityGroupId: group.facilityGroupId, pageNoLimit: true },
          });
          if(commonUtil.hasError(response)) {throw response.data;}
          const config = response.data.filter((facility: any) => facility.facilityTypeId === "CONFIGURATION");
          group.selectedConfigFacility = config.length === 1 ? config[0] : undefined;
          group.facilityMembershipLoadState = config.length > 1 ? "ambiguous" : "loaded";
          group.selectedFacilities = response.data.filter((facility: any) =>
            facility.parentFacilityTypeId !== "VIRTUAL_FACILITY" && facility.facilityTypeId !== "VIRTUAL_FACILITY");
        } catch (error) {
          group.facilityMembershipLoadState = "error";
          logger.error("Failed to load channel facilities", error);
        }
      }));
    },
    updateFacilityAssociationWithGroup(payload: { facilityGroupId: string; facilityId: string; [key: string]: any }) {
      return api({
        url: `admin/facilityGroups/${payload.facilityGroupId}/facilities/${payload.facilityId}/association`,
        method: "POST",
        data: payload,
      });
    },
  },
});
