import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("review suggested replenishments and prepare a draft", async ({ page }) => {
  test.setTimeout(180_000);
  page.setDefaultTimeout(20_000);
  await page.goto("/transfers/plan");
  const current = page.locator(".ion-page:not(.ion-page-hidden)").last();
  const opportunity = current
    .getByTestId("plan-opportunity")
    .filter({ has: page.locator("ion-badge") })
    .first();
  await expect(opportunity).toBeVisible({ timeout: 120_000 });
  await expect(page.getByRole("img", { name: /Sell-through by weeks/ })).toBeVisible();
  const filter = current.getByRole("checkbox", { name: "Only show suggested moves" });
  await expect(filter).toBeChecked();
  const count = current.getByText(/\d+ style and store combinations/);
  const suggested = Number.parseInt(await count.innerText());
  await filter.click();
  await expect.poll(async () => Number.parseInt(await count.innerText())).toBeGreaterThan(suggested);
  await filter.click();
  const reason = current.locator(".find-filters ion-select");
  await reason.click({ timeout: 12000 });
  await page.getByRole("radio", { name: "Below model stock", exact: true }).click();
  await expect(page.locator("ion-select-popover")).toHaveCount(0);
  await expect(reason).toHaveJSProperty("value", "model");
  const matches = await current.getByTestId("plan-opportunity").all();
  if(!matches.length) {await expect(current.getByText(/No model stock is set|No moves match/)).toBeVisible();}
  for(const row of matches) {
    await expect(row).toContainText("SKUs below model stock");
  }
  await reason.click({ timeout: 12000 });
  await page.getByRole("radio", { name: "All opportunities", exact: true }).click();
  await expect(page.locator("ion-select-popover")).toHaveCount(0);
  await opportunity.click({ timeout: 12000 });
  await expect(current.getByText("Stock across stores", { exact: true })).toBeVisible();
  await expect(current.getByText("Available stock by size", { exact: true })).toBeVisible();
  const width = await current.locator("ion-content").evaluate(async (el) => {
    const scroller = await (el as HTMLElement & { getScrollElement(): Promise<HTMLElement> }).getScrollElement();

    return scroller.scrollWidth - scroller.clientWidth;
  });
  expect(width).toBeLessThanOrEqual(1);
  await expect(current.getByRole("region", { name: "Store transfer map" })).toHaveCount(0);
  await expect(current.getByText(/Units sold at the destination in the last four weeks/).first()).toBeVisible();
  await expect(current.getByText(/^Confirmed inbound:/).first()).toBeVisible();
  await expect(current.getByText(/Expected customer returns:.*excluded from supply/).first()).toBeVisible();
  const action = current.getByRole("button", { name: "Draft transfer order", disabled: false }).first();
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
