import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:5175";

export default defineConfig({
  testDir: "./tests/e2e",
  testMatch: "**/*.e2e.ts",
  outputDir: ".tmp/playwright",
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 20_000 },
  use: { baseURL },
  projects: [
    { name: "desktop", use: { viewport: { width: 1514, height: 1000 } } },
    { name: "phone", use: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: "pnpm dev --port 5175 --strictPort",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
