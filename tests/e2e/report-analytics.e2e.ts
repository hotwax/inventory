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
    const measures = reasons.first().locator("dl");
    await expect(measures.locator("dt")).toHaveText(["Units removed", "Units added"]);
    await expect(measures.locator("dd")).toHaveCount(2);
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
  const routes = section.getByTestId("receiving-route");
  const summary = section.getByTestId("receiving-summary");
  await expect(summary).toBeVisible();
  if(await routes.count()) {
    await routes.first().click();
    const line = section.locator("[data-testid^=\"discrepancy-row-\"]").first();
    await expect(line).toContainText("View transfer order");
    await routes.first().click();
    await expect(line).toHaveCount(0);
  } else {
    await expect(summary).toContainText(/No matching discrepancies|No finalized shipment lines/);
  }
  const type = section.locator("ion-select");
  await type.click();
  await page.getByRole("radio", { name: "Over", exact: true }).click();
  await expect(type).toHaveJSProperty("value", "over");
  if(await routes.count() === 0) {
    await expect(summary).toContainText(/No matching discrepancies|No finalized shipment lines/);
  }
  await fitsViewport(page);
});

test("variance selection exports only checked records and Done restores the detail action", async ({ page, isMobile }) => {
  await page.goto("/variances");
  const list = page.getByTestId("variance-list");
  const header = list.locator("ion-list-header");
  const first = list.locator(".list-item").first();
  await expect(first).toBeVisible();
  const reference = (await first.locator("ion-label p").first().innerText()).trim();
  await header.getByRole("button", { name: "Select", exact: true }).click();
  await first.click();
  const all = header.getByRole("checkbox", { name: "Select all loaded variances" });
  await expect(all).toHaveAttribute("aria-checked", "mixed");
  await expect(page.locator("ion-footer.bulk-actions-footer")).toContainText("1 selected");
  if(isMobile) {await page.getByRole("button", { name: "More actions" }).click();}
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Export selected CSV", exact: true }).click();
  const file = await download;
  expect(file.suggestedFilename()).toBe("inventory-variances.csv");
  const stream = await file.createReadStream();
  let csv = "";
  for await (const chunk of stream!) {csv += chunk.toString();}
  expect(csv).toContain(reference);
  expect(csv.split("\r\n")).toHaveLength(2);
  await all.click();
  await expect(all).toHaveAttribute("aria-checked", "true");
  await all.click();
  await expect(page.locator("ion-footer.bulk-actions-footer")).toContainText("0 selected");
  await header.getByRole("button", { name: "Done", exact: true }).click();
  await first.click();
  await expect(page.getByRole("dialog", { name: "Variance details" })).toBeVisible();
});
