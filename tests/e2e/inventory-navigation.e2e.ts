import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("the menu switches count queues and opens cache settings", async ({ page, isMobile }) => {
  await page.goto("/reports");
  await expect(page.getByTestId("report-export-csv-btn")).toBeVisible();
  for(const [link, path, marker] of [
    ["Assigned Counts", "/assigned", "assigned-list"],
    ["Pending Review", "/pending-review", "pending-review-list"],
    ["Closed Counts", "/closed", "closed-export-history-btn"],
    ["Settings", "/settings", "db-status-card"],
  ]) {
    if(isMobile) {await page.locator(".ion-page:not(.ion-page-hidden) ion-menu-button").last().click();}
    await page.locator("ion-menu ion-item").filter({ hasText: new RegExp(`^${link}$`) }).click();
    await expect(page).toHaveURL(url => url.pathname === path);
    await expect(page.getByTestId(marker)).toBeVisible();
  }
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
