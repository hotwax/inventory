import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("find a purchase order and open its details by URL", async ({ page }) => {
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
  await expect(page.locator("ion-card-subtitle:visible")).toContainText(id);
  await expect(page.getByText("Order items", { exact: false }).last()).toBeVisible();
  await page.goBack();
  await expect(row).toBeVisible();
  await expect(find.getByTestId("purchase-orders-search").locator("input")).toHaveValue(id);
});
