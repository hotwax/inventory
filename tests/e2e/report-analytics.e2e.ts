import { type Page, expect } from "@playwright/test";
import { test } from "./fixtures";

async function fitsViewport(page: Page) {
  const dimensions = await page
    .locator(".ion-page:not(.ion-page-hidden) ion-content")
    .last()
    .evaluate(async (el) => {
      const scroll = await (el as HTMLElement & { getScrollElement(): Promise<HTMLElement> }).getScrollElement();

      return { content: scroll.scrollWidth, viewport: scroll.clientWidth };
    });
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 1);
}

test("inventory reports render all metrics and drill into the filtered variances", async ({ page }) => {
  await page.goto("/reports");
  await expect(page.getByText("Cycle count accuracy", { exact: true })).toBeVisible();
  await expect(page.getByText("Cycle count completion by facility", { exact: true })).toBeVisible();
  await expect(page.getByText("Repeat variances", { exact: true })).toBeVisible();
  await fitsViewport(page);
  const adjustments = page.locator("ion-card").filter({ has: page.getByText("Posted adjustments by reason", { exact: true }) });
  const reasons = adjustments.locator("ion-item");
  if(await reasons.count()) {
    await reasons.first().click();
    await expect(page).toHaveURL(/\/variances\?report=reason/);
    await expect(page.getByTestId("variance-list").locator(".list-item").first()).toBeVisible();
  } else {
    await expect(adjustments).toContainText("No posted quantity adjustments");
  }
});

test("the old receiving link opens lane reconciliation on the transfer dashboard", async ({ page }) => {
  await page.goto("/transfers/discrepancies");
  await expect(page).toHaveURL(/\/transfers\/dashboard#receiving$/);
  await expect(page.locator("ion-menu a[href*='discrepancies']")).toHaveCount(0);
  await expect(page.getByTestId("dashboard-stage-approval")).toBeAttached();
  const section = page.locator("section[aria-labelledby='receiving-title']");
  const routes = section.locator("ion-item").filter({ has: page.locator("svg[viewBox='0 0 100 8']") });
  await expect(routes.first().or(section.getByText("No finalized shipment lines for these filters."))).toBeVisible();
  const type = section.locator("ion-select");
  await type.click();
  await page.getByRole("radio", { name: "Over", exact: true }).click();
  await expect(type).toHaveJSProperty("value", "over");
  if(await routes.count()) {
    await routes.first().click();
    await expect(section.getByText(/finalized lines with a discrepancy/)).toBeVisible();
  }
  await fitsViewport(page);
});
