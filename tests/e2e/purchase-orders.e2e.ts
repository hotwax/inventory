import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("find a purchase order and open its details by URL", async ({ page, isMobile }) => {
  await page.goto("/purchase-orders");
  const find = page.locator(".ion-page:visible").last();
  const row = find.locator("[data-testid^=\"purchase-order-row-\"]").first();
  await expect(row).toBeVisible();
  const id = (await row.getAttribute("data-testid"))!.slice("purchase-order-row-".length);
  await find.getByTestId("purchase-orders-search").locator("input").fill(id);
  await expect(page).toHaveURL(new RegExp(`keyword=${ id}`));
  await expect(row).toHaveAttribute("data-testid", `purchase-order-row-${ id}`);
  await row.click();
  await expect(page).toHaveURL(new RegExp(`/purchase-orders/${ id }$`));
  await page.reload();
  const detail = page.getByTestId("purchase-detail");
  await expect(detail.locator(".id")).toContainText(id);
  await expect(detail.locator(".header .info ion-card-title")).toHaveText(["Supplier", "Receiving facility"]);
  if(isMobile) {await detail.getByRole("button", { name: "Timeline" }).click();}
  await expect(detail.getByTestId("purchase-timeline")).toBeVisible();
  await expect(detail.getByRole("heading", { name: "Items", exact: true })).toBeVisible();
  const status = detail.locator("ion-chip").nth(1);
  if(await status.count()) {
    await status.click();
    await expect(status).toHaveAttribute("aria-pressed", "true");
    await expect(detail.getByTestId(/^purchase-line-/).first()).toBeVisible();
  }
  await page.goBack();
  await expect(row).toBeVisible();
  await expect(find.getByTestId("purchase-orders-search").locator("input")).toHaveValue(id);
});

test("purchase orders support sorting and selection without changing an order", async ({ page }) => {
  await page.goto("/purchase-orders");
  const list = page.locator(".ion-page:visible").last();
  const header = list.locator("ion-list-header");
  const sort = header.getByTestId("purchase-order-sort");
  await sort.click();
  await page.getByRole("radio", { name: "Oldest first", exact: true }).click();
  await expect(sort).toHaveText("Oldest first");
  await header.getByRole("button", { name: "Select", exact: true }).click();
  const all = header.getByRole("checkbox", { name: "Select all loaded purchase orders" });
  const rows = list.getByTestId(/^purchase-order-row-/);
  await expect(all).toBeVisible();
  await rows.first().click();
  await expect(all).toHaveJSProperty("indeterminate", true);
  const footer = list.locator("ion-footer");
  await expect(footer).toContainText("1 selected");
  await all.click();
  await expect(all).toHaveAttribute("aria-checked", "true");
  await expect(footer).toContainText(`${await rows.count()} selected`);
  await header.getByRole("button", { name: "Done", exact: true }).click();
  await expect(footer).toHaveCount(0);
  await expect(page).toHaveURL(url => url.pathname === "/purchase-orders");
});
