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

test("receiving discrepancies switch dispatch periods and link to the affected order line", async ({ page }) => {
  await page.goto("/transfers/discrepancies");
  await expect(page).toHaveURL(/\/transfers\/dashboard#receiving$/);
  await expect(page.locator("ion-menu a[href*='discrepancies']")).toHaveCount(0);
  const section = page.locator("section[aria-labelledby='receiving-title']");
  const dates = section.locator("input[type=date]");
  const periods = section.getByRole("group", { name: "Dispatch period" });
  const summary = section.getByTestId("receiving-summary");
  await expect(periods.getByRole("button", { name: "6 weeks" })).toHaveAttribute("aria-pressed", "true");
  const original = await section.getByText(/^Dispatched /).innerText();
  await expect(dates).toHaveCount(0);
  await periods.getByRole("button", { name: "2 weeks", exact: true }).click();
  await expect(section.getByText(/^Dispatched /)).not.toHaveText(original);
  await expect(summary).toBeVisible();
  if(await summary.getByText("Every checked line matches").count()) {
    const units = summary.locator("ion-col ion-card-title");
    await expect(units).toHaveCount(2);
    await expect(units.last()).toHaveText(await units.first().innerText());
    await expect(summary.getByText("Units shipped")).toBeVisible();
    await expect(summary.getByText("Units received")).toBeVisible();
  }
  await periods.getByRole("button", { name: "Custom", exact: true }).click();
  const end = await dates.last().inputValue();
  await dates.first().fill(end);
  await expect(dates.first()).toHaveValue(end);
  await periods.getByRole("button", { name: "12 weeks", exact: true }).click();
  await expect(dates).toHaveCount(0);
  await periods.getByRole("button", { name: "6 weeks", exact: true }).click();
  await expect(section.getByText(/^Dispatched /)).toHaveText(original);
  await expect(summary).toBeVisible();
  const types = section.getByRole("group", { name: "Discrepancy Type" });
  const anyAffected = await section.locator("[data-testid^='discrepancy-row-']").count();
  for(const name of ["Short", "Over", "Rejected", "Wrong item", "All"]) {
    await types.getByRole("button", { name, exact: true }).click();
    await expect(types.getByRole("button", { pressed: true })).toHaveText(name);
    if(name !== "All") {
      const badges = section.locator("[data-testid^='discrepancy-row-'] ion-badge");
      for(const label of await badges.allTextContents()) {expect(label.trim()).toContain(name);}
      if(anyAffected && !await badges.count()) {
        await expect(summary).toContainText("No discrepancies of this type");
        await summary.getByRole("button", { name: "Show all discrepancy types" }).click();
        await expect(types.getByRole("button", { pressed: true })).toHaveText("All");
      }
    }
  }
  await fitsViewport(page);
  const line = section.locator("[data-testid^='discrepancy-row-']").first();
  if(await line.count()) {
    const href = await line.locator("a").getAttribute("href");
    const seq = new URL(href!, page.url()).searchParams.get("orderItemSeqId");
    expect(seq).toBeTruthy();
    await line.click();
    await expect(page).toHaveURL(url => url.searchParams.get("orderItemSeqId") === seq);
    await expect(page.getByTestId(`order-item-row-${seq}`)).toBeVisible();
    await page.getByRole("button", { name: "Show all order items" }).click();
    await expect(page).toHaveURL(url => !url.searchParams.has("orderItemSeqId"));
  } else {
    await expect(summary).toContainText(/Every checked line matches|No finalized lines to compare/);
  }
});

test("variance selection exports only checked records and Done restores the detail action", async ({ page, isMobile }) => {
  await page.goto("/variances");
  const list = page.getByTestId("variance-list");
  const header = list.locator("ion-list-header");
  const first = list.locator(".list-item").first();
  await expect(first).toBeVisible();
  const nativeLabel = page.getByTestId("variance-user-login").locator("ion-label");
  const fontSize = (el: Element) => getComputedStyle(el).fontSize;
  await expect(first.locator("ion-label").first()).toHaveCSS("font-size", await nativeLabel.evaluate(fontSize));
  await expect(first.locator("ion-label p").first()).toHaveCSS("font-size", await nativeLabel.locator("p").evaluate(fontSize));
  await fitsViewport(page);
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
  await list.locator(".variance-row").first().getByRole("button").press("Enter");
  await expect(page.getByRole("dialog", { name: "Variance details" })).toBeVisible();
});
