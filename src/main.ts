import { commonUtil, createDxpI18n, faroUtil, initialiseConfig, logger } from "@common";
import { IonicVue } from "@ionic/vue";
import { createPinia } from "pinia";
import piniaPluginPersistedstate from "pinia-plugin-persistedstate";
import { createApp } from "vue";

import "@ionic/vue/css/core.css";
import "@ionic/vue/css/normalize.css";
import "@ionic/vue/css/structure.css";
import "@ionic/vue/css/typography.css";
import "@ionic/vue/css/palettes/dark.system.css";
import "@ionic/vue/css/padding.css";
import "@ionic/vue/css/float-elements.css";
import "@ionic/vue/css/text-alignment.css";
import "@ionic/vue/css/text-transformation.css";
import "@ionic/vue/css/flex-utils.css";
import "@ionic/vue/css/display.css";

import VueVirtualScroller from "vue-virtual-scroller";
import "vue-virtual-scroller/dist/vue-virtual-scroller.css";

import "./theme/variables.css";
import "@common/css/settings.css";
import "@common/css/theme.css";

import { getLoginProductStoreIds } from "@/db/appDbSync";
import { inventoryDb } from "@/db/inventoryDb";
import App from "./App.vue";
import localeMessages from "./locales";
import router from "./router";
import { useProductStore } from "./store/productStore";
import { useUserStore } from "./store/user";

faroUtil.initialiseFaro();

const pinia = createPinia().use(piniaPluginPersistedstate);
const i18n = createDxpI18n(localeMessages);

const app = createApp(App)
  .use(IonicVue, {
    mode: "md",
    innerHTMLTemplatesEnabled: true,
  })
  .use(logger, {
    level: import.meta.env.VITE_DEFAULT_LOG_LEVEL || "warn",
    afterHooks: [faroUtil.faroLoggerHook],
  })
  .use(i18n)
  .use(pinia)
  .use(router)
  .use(VueVirtualScroller);

inventoryDb.setOmsInstanceResolver(() => commonUtil.getOMSInstanceName());

initialiseConfig({
  async postLogin() {
    const user = useUserStore();
    await user.postLogin();
    try {
      await useProductStore().fetchProductStorePreference(user.current.userId, await getLoginProductStoreIds());
    } catch (error) {
      logger.error("Failed to load the selected product store", error);
    }
  },
  postLogout: useUserStore().postLogout,
  get oms() { return useUserStore().oms; },
  set oms(val: string) { useUserStore().oms = val; },
  get appVersion() { return useUserStore().appVersion; },
  set appVersion(val: string | undefined) { useUserStore().appVersion = val; },
  get current() { return useUserStore().current; },
  set current(val: any) { useUserStore().current = val; },
  router,
});

router.isReady().then(() => {
  app.mount("#app");
});
