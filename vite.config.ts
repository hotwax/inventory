import path from "path"
import legacy from "@vitejs/plugin-legacy"
import vue from "@vitejs/plugin-vue"
import { createLogger, defineConfig, loadEnv } from "vite"
import { VitePWA } from "vite-plugin-pwa"
import { versionInfoUtil } from "../../common/utils/versionInfoUtil"
import { commonEnvPlugin } from "../../common/vite/commonEnvPlugin"
import { localApiServerDiscoveryPlugin } from "../../common/vite/localApiServerDiscoveryPlugin"
import manifest from "./manifest.json"
import pkg from "./package.json"

const projectRoot = path.resolve(new URL(".", import.meta.url).pathname)
const commonRoot = path.resolve(projectRoot, "../../common")

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "")
  let appBuild = ""
  try {
    appBuild = env.VITE_APP_VERSION_CONFIG && env.VITE_APP_VERSION_CONFIG !== "undefined" ? JSON.parse(env.VITE_APP_VERSION_CONFIG).buildVersion : ""
  } catch (err) {
    createLogger().warn(`Failed to parse VITE_APP_VERSION_CONFIG: ${err}`)
  }

  return {
    base: appBuild ? `/${appBuild}/` : "/",
    server: {
      port: 5175
    },
    plugins: [
      commonEnvPlugin(),
      localApiServerDiscoveryPlugin(),
      vue(),
      legacy(),
      VitePWA({
        registerType: "autoUpdate",
        selfDestroying: true,
        manifest: manifest as any,
        devOptions: {
          enabled: false
        }
      })
    ],
    define: {
      "import.meta.env.VITE_APP_VERSION_INFO": JSON.stringify(JSON.stringify(versionInfoUtil.getVersionInfo(pkg.version)))
    },
    resolve: {
      dedupe: ["vue", "vue-router", "@ionic/vue", "@ionic/vue-router", "pinia", "luxon", "vue-i18n", "mitt", "vue-logger-plugin"],
      alias: {
        "@": path.resolve(projectRoot, "src"),
        "@common": commonRoot
      }
    },
    optimizeDeps: {
      include: ["luxon", "mitt", "pinia", "vue-router", "vue-i18n", "vue-logger-plugin", "cron-parser", "axios", "axios-cache-adapter", "papaparse", "file-saver"],
      esbuildOptions: {
        target: "esnext"
      }
    },
    test: {
      environment: "jsdom",
      globals: true
    },
    build: {
      outDir: appBuild ? `dist/${appBuild}` : "dist",
      rollupOptions: {}
    }
  }
})
