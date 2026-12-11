import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("the menu switches count queues and opens cache settings", async ({ page, isMobile }) => {
  await page.goto("/reports");
  await expect(page.locator(".ion-page:not(.ion-page-hidden) ion-title").last()).toHaveText("Inventory Reports");
  for(const [link, path, marker] of [
    ["Assigned Counts", "/assigned", "assigned-list"],
    ["Pending Review", "/pending-review", "pending-review-list"],
    ["Closed Counts", "/closed", "closed-export-history-btn"],
    ["Variances", "/variances", "variance-search"],
    ["Settings", "/settings", "db-status-card"],
  ]) {
    if(isMobile) {await page.locator(".ion-page:not(.ion-page-hidden) ion-menu-button").last().click();}
    const menu = page.locator("ion-menu").first();
    if(path === "/assigned") {
      await expect(menu.locator("ion-item-divider")).toHaveText(["Cycle Count Admin", "Transfers", "Configuration"]);
      await expect(menu.locator("ion-menu-toggle").filter({ hasText: /^Closed Counts$/ }).locator("+ ion-menu-toggle")).toHaveText("Variances");
      await expect(menu.locator("ion-footer")).toBeVisible();
    }
    await menu.locator("ion-item").filter({ hasText: new RegExp(`^${link}$`) }).click();
    await expect(page).toHaveURL(url => url.pathname === path);
    await expect(page.getByTestId(marker)).toBeVisible();
  }
  const settings = page.locator(".ion-page:not(.ion-page-hidden)").last();
  await expect(settings.getByRole("button", { name: /^Primary,/ })).toBeVisible();
  await expect(settings.getByRole("button", { name: /^Secondary,/ })).toBeVisible();
});

test("reselecting Variances keeps the report filters, scroll and browser history", async ({ page, isMobile }) => {
  await page.goto("/reports");
  const drilldown = "/variances?report=product&from=2020-01-01#results";
  await page.goto(drilldown);
  const date = page.getByTestId("variance-from").locator("input");
  await expect(date).toHaveValue("2020-01-01");
  await expect(page.locator(".variance-row").first()).toBeVisible();
  const scroller = page.locator(".ion-page:not(.ion-page-hidden) ion-content .inner-scroll").last();
  const scroll = await scroller.evaluate(el => {
    el.scrollTop = 160;

    return el.scrollTop;
  });
  expect(scroll).toBeGreaterThan(0);
  const history = await page.evaluate(() => window.history.length);
  const menu = page.locator("ion-menu");
  if(isMobile) {await page.locator(".ion-page:not(.ion-page-hidden) ion-menu-button").last().click();}
  await menu.locator("ion-item").filter({ hasText: /^Variances$/ }).click();
  if(isMobile) {await expect(menu).not.toHaveClass(/show-menu/);}
  await expect(page).toHaveURL(url => url.pathname + url.search + url.hash === drilldown);
  await expect(date).toHaveValue("2020-01-01");
  expect(await scroller.evaluate(el => el.scrollTop)).toBe(scroll);
  expect(await page.evaluate(() => window.history.length)).toBe(history);
  await page.goBack();
  await expect(page).toHaveURL(/\/reports$/);
});

test("the highlighted Transfer Orders menu item opens the list from an order detail", async ({ page, isMobile }) => {
  await page.goto("/transfers/orders");
  await page.getByTestId(/^orders-row-/).first().click();
  await expect(page).toHaveURL(/\/transfers\/orders\/[^/?]+/);
  const menu = page.locator("ion-menu");
  if(isMobile) {await menu.evaluate(el => (el as HTMLElement & { open(): Promise<boolean> }).open());}
  const item = menu.locator("ion-item").filter({ hasText: /^Transfer Orders$/ });
  await expect(item).toHaveClass(/selected/);
  await item.click();
  await expect(page).toHaveURL(/\/transfers\/orders$/);
  await expect(page.getByTestId(/^orders-row-/).first()).toBeVisible();
});

for(const [path, input, template, expectedFile, field] of [
  ["/cycle-count-bulk-upload", "bulk-upload-input", "bulk-upload-download-template-btn", "CycleCountTemplate.csv", "countImportName"],
  ["/transfers/bulk-upload", "bulk-upload-file-input", "bulk-download-template-btn", "TransferOrderUploadTemplate.csv", "externalOrderId"],
]) {
  test(`a downloaded template can be opened and mapped on ${path}`, async ({ page }) => {
    await page.goto(path);
    const download = page.waitForEvent("download");
    await page.getByTestId(template).click();
    const csv = await download;
    expect(csv.suggestedFilename()).toBe(expectedFile);
    await page.getByTestId(input).setInputFiles((await csv.path())!);
    const picker = page.getByTestId(`bulk-field-select-${field}`);
    await picker.click();
    await page.getByRole("radio", { name: field, exact: true }).click();
    await expect(picker).toHaveJSProperty("value", field);
  });
}

test("opening a product preserves its displayed identifier", async ({ page }) => {
  await page.goto("/inventory");
  const item = page.getByTestId("inventory-product-primary-id").first();
  await expect(item).toBeVisible();
  const identifier = await item.innerText();
  await item.click();
  await expect(page).toHaveURL(/\/inventory\/[^/?]+/);
  await expect(page.locator(".product-info h2")).toHaveText(identifier);
});

test("a transfer order opens its facility cards and product lines", async ({ page }) => {
  await page.goto("/transfers/orders");
  await page.getByTestId(/^orders-row-/).first().click();
  const detail = page.locator(".ion-page:not(.ion-page-hidden)").last();
  await expect(detail.locator(".header .info ion-card-title")).toHaveCount(2);
  await expect(detail.getByTestId(/^order-item-row-/).first()).toBeVisible();
});

test("a draft transfer books stock from its selected origin without saving the order", async ({ page }) => {
  await page.goto("/transfers/inventory");
  const productLabel = page.locator(".inventory-transfer ion-item ion-label").first();
  await expect(productLabel).toBeVisible();
  const productId = (await productLabel.getByTestId("inventory-transfer-product-id").innerText()).trim();
  await page.goto("/transfers/create-order");
  const search = page.getByTestId("create-order-add-product-input").locator("input");
  await search.fill(productId);
  await expect(page.getByTestId("create-order-add-product-btn")).toBeVisible();
  await page.getByTestId("create-order-add-product-btn").click();
  await search.fill("");
  await expect(page.getByTestId("create-order-add-product-btn")).toBeHidden();
  const line = page.locator(".list-item").filter({ has: page.locator("input[type=number]") });
  const quantity = line.locator("input[type=number]");
  await expect(line).toHaveCount(1);
  await page.getByTestId("create-order-origin-assign-btn").click();
  const facility = page.getByTestId(/^facility-filter-radio-/).first();
  await facility.click();
  const stock = page.waitForResponse(response => {
    const url = new URL(response.url());

    return url.pathname.endsWith("/getInventoryAvailableByFacility") && url.searchParams.get("productId") === productId;
  });
  await page.getByTestId("multi-facility-apply").click();
  const { qoh, atp } = await (await stock).json();
  for(const [action, available] of [["qoh", qoh], ["atp", atp]]) {
    await quantity.fill("17");
    await line.locator("ion-button").click();
    await page.getByTestId(`order-item-action-book-${action}`).click();
    await expect(quantity).toHaveValue(String(Math.max(0, Number(available))));
  }
  await line.locator("ion-checkbox").click();
  await page.getByRole("button", { name: "Custom Qty" }).click();
  const alert = page.locator("ion-alert");
  await alert.locator("input").fill("3");
  await alert.getByRole("button", { name: "Save" }).click();
  await expect(quantity).toHaveValue("3");
  await line.locator("ion-button").click();
  await page.getByTestId("order-item-action-remove").click();
  await expect(page.getByTestId("create-order-empty")).toBeVisible();
});

test("inventory lookup and transfer orders use native results headers for sort and selection", async ({ page }) => {
  await page.goto("/inventory");
  const header = page.getByTestId("inventory-list-header");
  await expect(header).toBeVisible();
  const sort = page.getByTestId("inventory-sort-select");
  await sort.click();
  await page.getByRole("radio", { name: "Product name (A–Z)", exact: true }).click();
  await expect(sort).toHaveText("Product name (A–Z)");
  await header.getByRole("button", { name: "Select", exact: true }).click();
  const all = header.getByRole("checkbox", { name: "Select all products on this page" });
  await all.click();
  await expect(all).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("ion-footer.bulk-actions-footer")).toContainText(/[1-9]\d* selected/);
  await header.getByRole("button", { name: "Done", exact: true }).click();
  await expect(page.locator("ion-footer.bulk-actions-footer")).toHaveCount(0);

  await page.goto("/transfers/orders");
  const orderSort = page.getByTestId("transfers-sort-btn");
  await expect(orderSort).toHaveText("Newest first");
  await orderSort.click();
  await page.getByRole("radio", { name: "Oldest first", exact: true }).click();
  await expect(orderSort).toHaveText("Oldest first");
  await expect(page.getByTestId(/^orders-row-/).first()).toBeVisible();
});

test("completed transfer orders can be selected but offer no status change", async ({ page, isMobile }) => {
  await page.goto("/transfers/orders");
  await page.getByTestId("transfer-filter-status-select").click();
  await page.getByRole("radio", { name: /^(Completed|ORDER_COMPLETED)$/ }).click();
  const rows = page.getByTestId(/^orders-row-/);
  await expect(rows.first().locator("ion-badge")).toHaveText("Completed");
  const header = page.locator("ion-list-header.find-results-header");
  await header.getByRole("button", { name: "Select", exact: true }).click();
  await rows.first().click();
  const footer = page.locator("ion-footer.bulk-actions-footer");
  await expect(footer).toContainText("1 selected");
  await expect(page.getByRole("status").filter({ hasText: "Only Created or Approved orders can be cancelled." })).toBeVisible();
  const actions = isMobile ? page.locator("ion-action-sheet") : footer;
  if(isMobile) {await footer.getByRole("button", { name: "More actions" }).click();}
  await expect(actions.getByRole("button", { name: "Export selected CSV" })).toBeVisible();
  await expect(actions.getByRole("button", { name: /^(Approve|Cancel) orders$/ })).toHaveCount(0);
  if(isMobile) {await actions.getByRole("button", { name: "Close", exact: true }).click();}
  await header.getByRole("checkbox", { name: "Select all loaded transfer orders" }).click();
  await expect(footer).toContainText(`${await rows.count()} selected`);
  await header.getByRole("button", { name: "Done", exact: true }).click();
  await expect(footer).toHaveCount(0);
  await expect(rows.first()).toHaveAttribute("role", "link");
});

test("incoming stock reconciles to the visible order and shipment lines", async ({ page }) => {
  const product = process.env.INVENTORY_E2E_INBOUND_PRODUCT;
  const facility = process.env.INVENTORY_E2E_INBOUND_FACILITY;
  test.skip(!product || !facility, "Provide a product and facility with an outstanding purchase order");
  await page.goto(`/inventory/${encodeURIComponent(product!)}?facilityId=${encodeURIComponent(facility!)}`);
  const chip = page.getByTestId("incoming-stock-trigger");
  await expect(chip).toContainText(/Incoming: [\d.]+ units/);
  await chip.click();
  const modal = page.getByTestId("incoming-stock-modal");
  await expect(modal.locator("ion-item-divider").filter({ hasText: "Purchase orders" })).toBeVisible();
  const amounts = await modal.locator("ion-item ion-note").allTextContents();
  const total = amounts.reduce((sum, text) => sum + parseFloat(text.trim()), 0);
  expect(total).toBeGreaterThan(0);
  await expect(chip).toContainText(`Incoming: ${total} units`);
});
