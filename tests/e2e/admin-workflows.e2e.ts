import { readFile } from "node:fs/promises";
import { expect } from "@playwright/test";
import Papa from "papaparse";
import { test } from "./fixtures";

for(const queue of ["assigned", "closed"]) {
  test(`the ${queue} count opens the same record shown in the queue`, async ({ page }) => {
    await page.goto(`/${queue}`);
    const row = page.locator(".count-results .list-item").first();
    const id = await row.getByTestId(`${queue}-item-id`).innerText();
    await row.click();
    await expect(page.getByTestId(`${queue}-detail-work-effort-id`)).toContainText(id.trim());
    if(queue === "closed") {
      await page.goto("/closed");
      await page.getByTestId("closed-export-history-btn").click();
      await expect(page.getByTestId("export-history-list")).toBeVisible();
      await expect(page.getByTestId("export-history-header-label")).toBeVisible();
    }
  });
}

test("a count draft retains product selections when switching views", async ({ page }) => {
  await page.goto("/transfers/inventory");
  const label = page.locator(".inventory-transfer ion-item ion-label p").first();
  const productId = (await label.innerText()).split(" · ")[0];
  await page.goto("/create-cycle-count");
  await page.getByTestId("create-count-search-input").locator("input").fill(productId);
  const first = page.getByTestId(/^create-count-product-checkbox-/).first();
  await expect(first).toBeVisible();
  const id = await first.getAttribute("data-testid");
  await first.click();
  await page.getByTestId("create-count-selected-only-toggle").click();
  await expect(page.getByTestId(/^create-count-product-row-/)).toHaveCount(1);
  await expect(page.getByTestId(id!)).toHaveJSProperty("checked", true);
  await page.getByTestId("create-count-selected-only-toggle").click();
  await expect(page.getByTestId(id!)).toHaveJSProperty("checked", true);
  await page.getByTestId("create-count-facility-chip").click();
  await page.getByTestId("multi-facility-cancel").click();
  await expect(page.getByTestId("create-count-page-title")).toBeVisible();
});

test("permission history and group selection dismiss without saving", async ({ page }) => {
  await page.goto("/store-permissions");
  await page.getByTestId("store-permissions-history-item-INVCOUNT_APP_VIEW").click();
  await expect(page.getByTestId("store-permissions-history-modal-title")).toBeVisible();
  await page.getByTestId("store-permissions-history-modal-close-btn").click();
  await page.getByTestId(/^store-permissions-add-(btn-small|group-btn)-INVCOUNT_APP_VIEW$/).click();
  await expect(page.getByTestId("store-permissions-select-groups-modal-searchbar")).toBeVisible();
  await page.getByTestId("store-permissions-select-groups-modal-close-btn").click();
  await expect(page.getByTestId(/^store-permissions-add-(btn-small|group-btn)-INVCOUNT_APP_VIEW$/)).toBeVisible();
});

test("store permission cards retain their assignments across navigation when OMS is unavailable", async ({ page, context }) => {
  await page.goto("/store-permissions");
  const groups = page.getByTestId(/^store-permissions-active-group-id-/);
  await expect(groups.first()).toBeVisible();
  const assignments = await groups.allTextContents();
  await page.goto("/reports");
  await context.route("**/oms/dataDocumentView", route => {
    return route.request().postDataJSON()?.dataDocumentId === "SecurityGroupAndPermission"
      ? route.abort("internetdisconnected") : route.continue();
  });
  await page.goto("/store-permissions");
  await expect(groups).toHaveText(assignments.map(id => id.trim()));
  await expect(page.getByText("Could not refresh security groups.")).toBeVisible();
  await expect(groups).toHaveText(assignments.map(id => id.trim()));
  await context.unroute("**/oms/dataDocumentView");
  await page.getByRole("button", { name: "Retry" }).click();
  await expect(page.getByText("Could not refresh security groups.")).toBeHidden();
  await expect(groups).toHaveText(assignments.map(id => id.trim()));
});

test("a dashboard stage opens transfer orders with the matching status", async ({ page }) => {
  await page.goto("/transfers/dashboard");
  await page.getByTestId("dashboard-stage-approval").click();
  await expect(page).toHaveURL(/\/transfers\/orders$/);
  await expect(page.getByTestId("transfer-filter-status-select")).toHaveJSProperty("value", "ORDER_CREATED");
});

test("inventory transfer product search selects a real SKU and clears it", async ({ page }) => {
  await page.goto("/transfers/inventory");
  const picker = page.getByTestId("inventory-transfers-product-search-btn");
  await picker.click();
  const modal = page.locator("ion-modal").last();
  const row = modal.locator("ion-list ion-item").first();
  await expect(row).toBeVisible();
  await row.click();
  await expect(modal).toHaveCount(0);
  await expect(picker).not.toContainText("Search products");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(picker).toContainText("Search products");
  await page.getByRole("button", { name: "Create inventory transfer" }).click();
  const form = page.locator("ion-modal").last();
  await expect(form.locator("ion-fab-button")).toHaveJSProperty("disabled", true);
  await form.getByRole("button", { name: "Close" }).click();
});

test("each report loads its own rows and exports the active report", async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto("/reports");
  await expect(page.getByText("Dashboard totals use up to 200 rows per report.")).toBeVisible();
  const tabs = page.getByTestId(/^report-tab-/);
  await expect(page.locator("main.diagnostics table.report-table")).toHaveCount(0);
  await page.getByTestId("report-open-details-btn").click();
  await expect(tabs.first()).toBeVisible();
  const ids = await tabs.evaluateAll(elements => elements.map(element => element.getAttribute("data-testid")!));
  expect(ids.length).toBeGreaterThan(1);
  const explorer = page.locator("ion-modal").filter({ has: tabs.first() });
  const exportButton = page.getByTestId("report-export-csv-btn");
  let exports = 0;
  for(const id of ids) {
    const report = id.slice("report-tab-".length);
    await page.getByTestId(id).click();
    await expect(explorer.locator("ion-title")).toHaveText((await page.getByTestId(id).innerText()).trim());
    await expect(page.getByTestId("report-total-rows")).toBeVisible({ timeout: 60_000 });
    const rowCount = await explorer.locator("tbody tr").count();
    await expect(page.getByTestId("report-total-rows")).toHaveText(`Showing ${rowCount} rows`);
    if(!rowCount) {
      await expect(exportButton).toHaveJSProperty("disabled", true);
      continue;
    }
    const downloading = page.waitForEvent("download");
    await exportButton.click();
    const download = await downloading;
    expect(download.suggestedFilename()).toBe(`${report}.csv`);
    const file = await download.path();
    const csv = Papa.parse<string[]>(await readFile(file!, "utf8"), { skipEmptyLines: true });
    expect(csv.errors).toEqual([]);
    expect(csv.data[0]).toEqual(await explorer.locator("thead th").allInnerTexts());
    expect(csv.data.length - 1).toBe(rowCount);
    exports++;
  }
  expect(exports).toBeGreaterThan(0);
  await explorer.getByRole("button", { name: "Close", exact: true }).click();
  await expect(page.getByTestId("report-open-details-btn")).toBeVisible();
});

test("mis-shipped receipts open the order reported by the OMS", async ({ page, isMobile }) => {
  await page.goto("/transfers/discrepancies");
  if(isMobile) {await page.locator("ion-header ion-menu-button.mobile-only").click();}
  await page.getByTestId(isMobile ? "discrepancy-filter-type-select" : "discrepancies-type-select").click();
  await page.getByRole("radio", { name: "Mis-shipped", exact: true }).click();
  if(isMobile) {
    await page.locator("ion-menu[menu-id=\"discrepancy-filter\"]").getByRole("button", { name: "Done", exact: true }).click();
  }
  const row = page.getByTestId(/^discrepancy-row-/).first();
  await expect(row).toBeVisible();
  const id = (await row.getAttribute("data-testid"))!.slice("discrepancy-row-".length);
  await row.click();
  await expect(page).toHaveURL(new RegExp(`/transfers/orders/${ id }$`));
  await expect(page.locator(".header h1")).toBeVisible();
});

test("the order picker filters inventory transfers using the selected sales order", async ({ page }) => {
  await page.goto("/transfers/inventory");
  const picker = page.getByRole("button", { name: /Order ID.*Select order/i });
  await picker.click();
  const dialog = page.locator("ion-modal").filter({ has: page.getByPlaceholder("Search sales orders") });
  const search = dialog.getByPlaceholder("Search sales orders");
  await search.fill("1");
  await search.press("Enter");
  const order = dialog.locator("ion-list ion-item").first();
  const id = (await order.locator("p").innerText()).trim();
  await order.click();
  await expect(page.getByRole("button", { name: new RegExp(`Order ID.*${id}`) })).toBeVisible();
});

test("a missing transfer order shows recovery actions and hides order actions", async ({ page }) => {
  await page.goto("/transfers/orders/INVENTORY-QA-NONEXISTENT");
  const reload = page.getByRole("button", { name: "Reload", exact: true });
  await expect(reload).toBeVisible();
  await reload.click();
  await expect(reload).toBeVisible();
  await expect(page.getByTestId("order-footer-cancel")).toHaveCount(0);
});

test("cancelling an export with list-only filters keeps the closed queue filtered", async ({ page }) => {
  await page.goto("/closed");
  const row = page.getByTestId("closed-item-id").first();
  const id = (await row.innerText()).trim();
  await page.getByTestId("closed-search-bar").locator("input").fill(id);
  await page.getByTestId("closed-export-fab-btn").click();
  const dialog = page.locator("ion-alert");
  await expect(dialog).toContainText("name, ID, and status filters");
  await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByTestId("closed-item-id")).toHaveText(id);
});
