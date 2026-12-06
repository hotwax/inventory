import { api, logger } from "@common";
import { defineStore } from "pinia";



export interface MaargInstanceInfo {
  instancePurpose?: string;
  instanceName?: string;
  omsInstanceUrl?: string | null;
  componentRelease?: string;
}

export interface MaargComponent {
  name: string;
  version: string;
}

export interface MaargConfig {
  instanceInfo: MaargInstanceInfo;
  components: MaargComponent[];
  fetchedAt: number;
}

export const useMaargStore = defineStore("maarg", {
  state: () => ({ config: null as MaargConfig | null, request: 0 }),
  actions: {
    async load() {
      if(this.config) {return;}
      const request = ++this.request;
      try {
        const { data } = await api({ url: "admin/maarg", method: "get" });
        if(request === this.request && data?.instanceInfo) {
          this.config = {
            instanceInfo: data.instanceInfo,
            components: data.components || [],
            fetchedAt: Date.now(),
          };
        }
      } catch (error) {
        logger.error("Failed to load Maarg configuration", error);
      }
    },
    clear() {
      this.request++;
      this.config = null;
    },
  },
});
