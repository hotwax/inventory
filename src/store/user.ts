import { api, commonUtil, cookieHelper, logger, translate, useAuth } from "@common";
import { Settings } from "luxon";
import { defineStore } from "pinia";
import { startAppDbSync, stopAppDbSync } from "@/db/appDbSync";

import { useChannelStore } from "@/store/channel";
import { useInventoryTransferStore } from "@/store/inventoryTransfer";
import { useMaargStore } from "@/store/maarg";
import { useOrderStore } from "@/store/order";
import { useProductCatalogStore } from "@/store/productCatalog";
import { useProductStore } from "@/store/productStore";
import { useUtilStore } from "@/store/util";

function resetInventorySession() {
  useProductCatalogStore().$reset();
  useProductStore().$reset();
  useOrderStore().$reset();
  useInventoryTransferStore().$reset();
  useChannelStore().$reset();
  useUtilStore().$reset();
  useMaargStore().clear();
}

const ALLOWED_APP_PERMISSIONS = [
  "INVENTORY_APP_VIEW",
  "INVCOUNT_APP_VIEW",
  "TRANSFERS_APP_VIEW",
  "ORDER_ROUTING_APP_VIEW",
  "COMMON_ADMIN",
];

export const useUserStore = defineStore("user", {
  state: () => ({
    current: {} as any,
    permissions: [] as string[],
    oms: "",
    instanceUrl: "",
    fetchStatus: {
      profile: "" as string,
      permissions: "pending" as string,
      lastFetched: 0 as number,
    },
    appVersion: undefined as string | undefined,
    uiFilters: {
      assigned: { status: "", countType: "", facilityIds: [] as string[] },
      pendingReview: { countType: "", facilityIds: [] as string[] },
      closed: { countType: "", facilityIds: [] as string[], createdFrom: "", createdTo: "", closedFrom: "", closedTo: "" },
      reviewDetail: { status: "all", compliance: "all", sort: "alphabetic", threshold: { unit: "units", value: 2 } },
      sessionDetail: { sort: "assigned" },
    } as Record<string, any>,
  }),

  getters: {
    isAuthenticated: () => useAuth().isAuthenticated.value,
    getUserProfile: (state) => state.current,
    getUserTimeZone: (state) => state.current?.timeZone,
    getCurrentTimeZone: (state) => state.current?.timeZone,
    getUserPermissions: (state) => state.permissions,
    permissionsStatus: (state) => state.fetchStatus.permissions,
    getAppVersion: (state) => state.appVersion,
    getInstanceUrl: (state) => state.instanceUrl,
    getListPageFilters: (state) => (segment: string) => state.uiFilters[segment] || {},
    getDetailPageFilters: (state) => state.uiFilters.reviewDetail,
    getSessionDetailFilters: (state) => state.uiFilters.sessionDetail,
    hasPermission: (state) => (permissionId: string): boolean => {
      const checkPermission = (id: string): boolean => {
        if(!id) {return true;}
        if(id.includes(" OR ")) {
          return id.split(" OR ").some((p: string) => checkPermission(p.trim()));
        }
        if(id.includes(" AND ")) {
          return id.split(" AND ").every((p: string) => checkPermission(p.trim()));
        }

        return state.permissions.includes(id);
      };

      return checkPermission(permissionId);
    },
  },

  actions: {
    updateUiFilter(page: string, key: string, value: any) {
      if(!this.uiFilters[page]) {this.uiFilters[page] = {};}
      this.uiFilters[page][key] = value;
    },

    updateThreshold(newConfig: any) {
      this.uiFilters.reviewDetail.threshold = newConfig;
    },

    setPermissions(perms: string[]) {
      const normalized = Array.isArray(perms) ? perms : [];
      const configuredPerm = import.meta.env.VITE_APP_PERMISSION_ID;
      const allowedSet = new Set(ALLOWED_APP_PERMISSIONS);
      if(configuredPerm) {allowedSet.add(configuredPerm);}

      const hasAccess = normalized.some((p) => allowedSet.has(p));
      if(!hasAccess) {
        this.permissions = [];
        this.fetchStatus.permissions = "error";

        return false;
      }
      this.permissions = normalized;
      this.fetchStatus.permissions = "success";

      return true;
    },

    async fetchUserProfile() {
      this.fetchStatus.profile = "pending";
      try {
        const resp = await api({
          url: "admin/user/profile",
          method: "get",
          baseURL: commonUtil.getMaargURL(),
        });
        if(commonUtil.hasError(resp)) {throw resp;}
        this.current = resp.data;
        if(this.current?.userId) {
          useAuth().updateUserId?.(this.current.userId);
        }
        if(this.current?.timeZone) {
          Settings.defaultZone = this.current.timeZone;
        }
        this.fetchStatus.profile = "success";
        this.fetchStatus.lastFetched = Date.now();
      } catch (error) {
        this.fetchStatus.profile = "error";
        logger.error("Failed to fetch user profile", error);

        return Promise.reject(error);
      }
    },

    async fetchPermissions() {
      this.fetchStatus.permissions = "pending";
      const serverPermissions: string[] = [];
      const viewSize = 200;
      let viewIndex = 0;

      try {
        let resp: any;
        do {
          resp = await api({
            url: "admin/user/permissions",
            method: "get",
            baseURL: commonUtil.getMaargURL(),
            params: { viewIndex, viewSize },
          });
          if(resp?.status === 200 && resp.data?.docs?.length && !commonUtil.hasError(resp)) {
            serverPermissions.push(...resp.data.docs.map((p: any) => p.permissionId));
            viewIndex++;
          } else {
            resp = null;
          }
        } while(resp);

        const ok = await this.setPermissions(serverPermissions);
        if(!ok) {
          const msg = "You do not have permission to access the app.";
          commonUtil.showToast(translate(msg));

          return Promise.reject(new Error(msg));
        }
      } catch (error) {
        this.fetchStatus.permissions = "error";

        return Promise.reject(error);
      }
    },

    async postLogin(payload?: { user?: any; token?: string; oms?: string }) {
      resetInventorySession();
      this.fetchStatus.permissions = "pending";
      try {
        await stopAppDbSync();
      } catch (error) {
        logger.error("Failed to clear local DB on login", error);
      }

      if(payload?.oms) {
        this.oms = payload.oms;
      } else if(typeof cookieHelper === "function") {
        const cookieOms = (cookieHelper()?.get("oms") as string) || "";
        if(cookieOms) {this.oms = cookieOms;}
      }

      if(payload?.user) {
        this.current = payload.user;
        if(!this.setPermissions(payload.user.permissions || [])) {
          throw new Error("You do not have permission to access the app.");
        }
      } else {
        await this.fetchUserProfile();
        await this.fetchPermissions();
      }

      try {
        void startAppDbSync();
      } catch (error) {
        logger.error("Failed to start sync after login", error);
      }

      try {
        const pStore = useProductStore();
        await pStore.fetchAllProductStores();
        await pStore.fetchAllFacilities();
        await pStore.fetchProductStorePreference(this.current.userId);
      } catch (error) {
        logger.error("Failed to hydrate product store preferences on login", error);
      }
    },

    async postLogout() {
      resetInventorySession();
      this.$reset();
      useAuth().clearAuth?.();
      try {
        await stopAppDbSync();
      } catch {
        /* never block logout on cache cleanup */
      }
    },

    async setUserTimeZone(tzId: string) {
      if(this.current?.timeZone === tzId) {return;}
      try {
        const resp: any = await api({
          url: "admin/user/profile",
          method: "POST",
          baseURL: commonUtil.getMaargURL(),
          data: { userId: this.current?.userId, timeZone: tzId },
        });
        if(resp?.status === 200) {
          this.current.timeZone = tzId;
          Settings.defaultZone = tzId;
          commonUtil.showToast(translate("Time zone updated successfully"));
        } else {
          throw resp;
        }
      } catch (err) {
        logger.error("Failed to update timezone", err);
      }
    },
  },

  persist: { pick: ["current", "permissions", "oms", "instanceUrl", "fetchStatus", "appVersion", "uiFilters"] },
});
