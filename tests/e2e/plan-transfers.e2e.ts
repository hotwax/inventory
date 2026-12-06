import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("review live stock, inspect transfer routes and prepare a draft", async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto("/transfers/plan");
  const current = page.locator(".ion-page:not(.ion-page-hidden)").last();
  const opportunity = current
    .getByTestId("plan-opportunity")
    .filter({ has: page.locator("ion-badge") })
    .first();
  await expect(opportunity).toBeVisible({ timeout: 120_000 });
  await page.getByText("Store map", { exact: true }).click();
  const overview = page.getByRole("region", { name: "Store transfer map" });
  await expect(overview).toBeVisible();
  await expect(overview.locator(".leaflet-overlay-pane path.leaflet-interactive").first()).toBeAttached();
  await page.getByText("Opportunities", { exact: true }).click();
  await opportunity.click();
  await expect(current.getByText("Stock across stores", { exact: true })).toBeVisible();
  const map = current.getByRole("region", { name: "Store transfer map" });
  await expect(map).toBeVisible();
  await map.getByRole("button", { name: "Zoom in" }).click();
  await expect(current.getByText("Shipped routes", { exact: true })).toBeVisible();
  const action = current.getByRole("button", { name: "Draft transfer order" }).first();
  await action.click();
  await expect(page).toHaveURL(/\/transfers\/plan\/draft$/, { timeout: 20000 });
  await expect(page.getByTestId("create-order-origin-chip")).toBeVisible();
  await expect(page.getByTestId("create-order-destination-chip")).toBeVisible();
  const input = page.getByRole("spinbutton", { name: "Qty" });
  await expect(input).toHaveValue(/^[1-9]\d*$/);
  const qty = Number(await input.inputValue());
  // Exercise the real editor up to its write boundary without creating a live store order.
  await page.route("**/oms/transferOrders", (route) => route.abort());
  const pending = page.waitForRequest((request) => request.url().endsWith("/oms/transferOrders") && request.method() === "POST");
  await page.getByRole("textbox", { name: "Transfer name" }).fill("Planning QA");
  await page.getByTestId("create-order-submit-btn").click();
  const { payload } = (await pending).postDataJSON();
  expect(payload.statusId).toBe("ORDER_CREATED");
  expect(payload.shipGroups[0].facilityId).not.toBe(payload.shipGroups[0].orderFacilityId);
  expect(payload.shipGroups[0].items[0]).toMatchObject({ quantity: qty, statusId: "ITEM_CREATED", productId: expect.any(String) });
});
