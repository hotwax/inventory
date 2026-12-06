import { expect } from "@playwright/test";
import { test } from "./fixtures";

const directoryEndpoints = [
  "/oms/facilities", "/admin/productStores", "/oms/productStores", "/oms/statuses", "/admin/status",
  "/oms/shippingGateways/carrierParties", "/oms/shippingGateways/shipmentMethodTypes",
];

const findPages = [
  { path: "/assigned", ids: ["assigned-facility-modal-btn"], multiple: true },
  { path: "/pending-review", ids: ["pending-review-facility-chip"], multiple: true },
  { path: "/closed", ids: ["closed-facility-chip"], multiple: true },
  { path: "/transfers/orders", ids: ["transfer-filter-origin-select", "transfer-filter-destination-select"] },
  { path: "/transfers/inventory", ids: ["inventory-transfers-source-facility", "inventory-transfers-destination-facility"] },
  { path: "/reports", ids: ["report-facility-select"] },
  { path: "/variances", ids: ["variance-facility"] },
  { path: "/transfers/discrepancies", ids: ["discrepancies-origin-select", "discrepancies-destination-select"] },
];

for(const { path, ids, multiple } of findPages) {
  test(`select and clear facilities on ${path}`, async ({ page, isMobile }) => {
    await page.addInitScript(() => performance.setResourceTimingBufferSize(4000));
    await page.goto(path);
    const mobileMenu = isMobile && path === "/transfers/discrepancies";
    if(mobileMenu) {await page.locator("ion-header ion-menu-button.mobile-only").click();}

    for(const id of ids) {
      const picker = page.getByTestId(mobileMenu ? id.replace("discrepancies-", "discrepancy-filter-") : id);
      const summary = picker.locator("ion-label > p");
      await expect(summary).toHaveText("All facilities");
      await expect(picker.locator("button")).toBeEnabled();
      await picker.click();

      const dialog = page.locator("ion-modal").filter({ has: page.getByTestId("multi-facility-apply") });
      const prefix = multiple ? "facility-filter-checkbox-" : "facility-filter-radio-";
      const first = dialog.getByTestId(new RegExp(`^${ prefix}`)).first();
      const facilityId = await first.locator("ion-label > p").innerText();
      await dialog.getByPlaceholder("Search facilities").fill(facilityId);
      const option = dialog.getByTestId(prefix + facilityId);
      const name = await option.locator("ion-label").evaluate(label => label.firstChild!.textContent!.trim());
      await option.click();
      await dialog.getByRole("button", { name: "Apply", exact: true }).click();
      await expect(summary).toHaveText(name);

      const otherPicker = path === "/transfers/inventory" ? page.getByTestId(ids.find(other => other !== id)!) : undefined;
      if(otherPicker) {
        await otherPicker.click();
        await expect(dialog.getByTestId("facility-filter-all")).toBeVisible();
        await expect(option).toBeVisible();
        await expect(option).toBeDisabled();
        await dialog.getByPlaceholder("Search facilities").fill(facilityId);
        await expect(option).toBeVisible();
        await expect(option).toBeDisabled();
        await dialog.getByTestId("multi-facility-cancel").click();
      }

      if(path === "/pending-review") {
        await picker.click();
        await dialog.getByRole("checkbox", { checked: false }).first().click();
        await dialog.getByRole("button", { name: "Apply", exact: true }).click();
        await expect(summary).toHaveText("2 facilities selected");
      }

      const appliedSummary = await summary.innerText();
      await picker.click();
      const reset = multiple ? dialog.getByRole("button", { name: "Clear all" }) : dialog.getByTestId("facility-filter-all");
      await reset.click();
      await dialog.getByRole("button", { name: "Close", exact: true }).click();
      await expect(summary).toHaveText(appliedSummary);

      await picker.click();
      await reset.click();
      await dialog.getByRole("button", { name: "Apply", exact: true }).click();
      await expect(summary).toHaveText("All facilities");
      if(otherPicker) {
        await otherPicker.click();
        await expect(option).toBeEnabled();
        await dialog.getByTestId("multi-facility-cancel").click();
      }
    }
    // Window resource timings exclude the sync worker. A page-level directory fetch is a regression
    // even when the picker happens to display exactly the same options.
    const requests = await page.evaluate(() => performance.getEntriesByType("resource")
      .map(entry => new URL(entry.name).pathname));
    if(path === "/transfers/orders") {expect(requests.some(url => url.endsWith("/oms/transferOrders"))).toBe(true);}
    const directoryRequests = requests.filter(url => directoryEndpoints.some(endpoint => url.endsWith(endpoint)) ||
      /\/(?:admin|oms)\/productStores\/[^/]+\/(?:facilities|shipmentMethods)$/.test(url));
    expect(directoryRequests).toEqual([]);
  });
}

test("new inventory transfers disable the facility chosen in the opposite picker", async ({ page }) => {
  await page.goto("/transfers/inventory");
  await page.getByRole("button", { name: "Create inventory transfer" }).click();
  const form = page.locator("ion-modal");
  const source = form.locator("ion-select").first();
  const destination = form.locator("ion-select").nth(1);
  const popover = page.locator("ion-popover");
  const options = popover.getByRole("radio");
  await source.click();
  const from = await options.first().innerText();
  await options.first().click();
  await expect(popover).toHaveCount(0);
  await destination.click();
  await expect(options.first()).toHaveText(from);
  await expect(options.first()).toBeDisabled();
  const to = await options.nth(1).innerText();
  await options.nth(1).click();
  await expect(popover).toHaveCount(0);
  await source.click();
  await expect(options.nth(1)).toHaveText(to);
  await expect(options.nth(1)).toBeDisabled();
  await expect(options.first()).toBeEnabled();
});

test("Inventory Lookup requires a facility selection", async ({ page }) => {
  await page.goto("/inventory");
  const picker = page.getByTestId("inventory-facility-switcher");
  await picker.click();
  const dialog = page.locator("ion-modal").filter({ has: page.getByTestId("multi-facility-apply") });
  await expect(dialog.getByRole("checkbox").first()).toBeVisible();
  const selected = dialog.getByRole("checkbox", { checked: true });
  while(await selected.count()) {await selected.first().click();}
  await expect(dialog.getByRole("button", { name: "Apply", exact: true })).toBeDisabled();
  await dialog.getByTestId("multi-facility-cancel").click();
  await expect(picker).toBeVisible();
});

test("facility picker keeps its first and last rows clear of the modal controls", async ({ page }, testInfo) => {
  await page.goto("/transfers/inventory");
  await page.getByTestId("inventory-transfers-source-facility").click();
  const dialog = page.locator("ion-modal").filter({ has: page.getByTestId("multi-facility-apply") });
  const header = dialog.locator("ion-header");
  const options = dialog.getByRole("radio");
  const apply = dialog.getByRole("button", { name: "Apply", exact: true });
  await expect(dialog.getByRole("button", { name: "Close", exact: true })).toBeVisible();
  await expect(options.nth(1)).toBeVisible();
  const bounds = (box: { y: number; height: number }) => box.y + box.height;
  expect((await options.first().boundingBox())!.y).toBeGreaterThanOrEqual(bounds((await header.boundingBox())!));
  await testInfo.attach("facility-picker-top", { body: await dialog.screenshot(), contentType: "image/png" });

  await options.last().evaluate(row => row.closest("ion-content")!.scrollToBottom(0));
  await expect.poll(async () => bounds((await options.last().boundingBox())!)).toBeLessThanOrEqual((await apply.boundingBox())!.y);
  await testInfo.attach("facility-picker-bottom", { body: await dialog.screenshot(), contentType: "image/png" });
});
