import { type BrowserContext, test as base, expect } from "@playwright/test";

type Session = Awaited<ReturnType<BrowserContext["storageState"]>>;

// Sign in through the local app once per worker. Keep the session in memory.
export const test = base.extend<Record<never, never>, { signedIn: Session }>({
  signedIn: [async ({ browser }, use, workerInfo) => {
    const page = await browser.newPage({ baseURL: workerInfo.project.use.baseURL });
    let session: Session;
    try {
      await page.goto("/login");
      const next = page.getByRole("button", { name: "Next", exact: true });
      const username = page.locator("input[name=\"username\"]");
      await expect(next.or(username)).toBeVisible();
      const instance = process.env.INVENTORY_E2E_OMS;
      if(instance) {
        if(!await next.isVisible()) {await page.locator(".login-container ion-chip").click();}
        await page.locator("input[name=instanceUrl]").fill(instance);
      }
      if(await next.isVisible()) {await next.click();}
      if(instance) {await expect(page.locator(".login-container ion-chip")).toContainText(instance);}
      const { INVENTORY_E2E_USERNAME, INVENTORY_E2E_PASSWORD } = process.env;
      if(INVENTORY_E2E_USERNAME || INVENTORY_E2E_PASSWORD) {
        if(!INVENTORY_E2E_USERNAME || !INVENTORY_E2E_PASSWORD) {throw new Error("Supply both Inventory E2E credentials");}
        await username.fill(INVENTORY_E2E_USERNAME);
        await page.locator("input[name=\"password\"]").fill(INVENTORY_E2E_PASSWORD);
        await page.getByRole("button", { name: "Login", exact: true }).click();
      } else {
        const devUser = page.getByText("Configured dev user", { exact: true });
        await expect(devUser, "Configure the default OMS dev login or supply Inventory E2E credentials").toBeVisible();
        await devUser.click();
      }
      await expect(page).toHaveURL(/\/reports\/?$/);
      session = await page.context().storageState();
    } finally {
      await page.close();
    }
    await use(session);
  }, { scope: "worker", timeout: 90_000 }],
  storageState: async ({ signedIn }, use) => { await use(signedIn); },
});
