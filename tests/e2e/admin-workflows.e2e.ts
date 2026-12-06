import { type Page, expect } from "@playwright/test";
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
  await page.goto("/inventory");
  await page.getByTestId("inventory-product-primary-id").first().click();
  await expect(page).toHaveURL(/\/inventory\/[^/?]+/);
  const productId = decodeURIComponent(new URL(page.url()).pathname.split("/").pop()!);
  await page.goto("/create-cycle-count");
  await expect(page.getByTestId("create-count-name-input")).toHaveClass(/input-fill-outline/);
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

test("variances can be found by physical inventory ID", async ({ page }) => {
  await page.goto("/variances");
  const references = page.getByTestId("variance-list").locator(".list-item > ion-label:first-child p");
  await expect(references.first()).toBeVisible({ timeout: 40_000 });
  const reference = (await references.first().innerText()).trim();
  expect(reference).toBeTruthy();
  const search = page.getByPlaceholder("Search by physical inventory ID");
  await search.fill("NO-SUCH-QA-VARIANCE");
  await search.press("Enter");
  await expect(page.getByTestId("variance-empty")).toBeVisible();
  await search.fill(reference);
  await search.press("Enter");
  await expect(references.first()).toHaveText(reference);
  expect(await references.allTextContents()).toEqual(Array(await references.count()).fill(reference));
});

test("variance rows open the selected line and its recorded comments", async ({ page }) => {
  const report = page.waitForResponse(response => response.ok() && response.url().endsWith("/oms/dataDocumentView") &&
    response.request().postDataJSON()?.dataDocumentId === "InvReportRecordedVariances");
  await page.goto("/variances");
  const records: { physicalInventoryId: string; inventoryItemId: string; comments?: string }[] = (await (await report).json()).entityValueList;
  expect(records.length).toBeGreaterThan(0);
  const rows = page.getByTestId("variance-list").getByRole("button");
  const examples = [records.findIndex(row => row.comments?.trim()), records.findIndex(row => !row.comments?.trim())].filter(i => i >= 0);
  for(const index of examples) {
    const row = rows.nth(index);
    await row.focus();
    await row.press("Enter");
    const modal = page.locator("ion-modal.show-modal");
    await expect(page.getByRole("dialog", { name: "Variance details" })).toBeVisible();
    await expect(modal.getByTestId("variance-details")).toContainText(records[index].physicalInventoryId);
    await expect(modal.getByTestId("variance-details")).toContainText(records[index].inventoryItemId);
    await expect(modal.getByTestId("variance-comments")).toHaveText(records[index].comments?.trim() || "No comments recorded");
    await modal.getByTestId("variance-detail-close").click();
    await expect(modal).toBeHidden();
  }
});

test("variances filter by a login chosen in the Company user search", async ({ page }) => {
  await page.goto("/variances");
  const rows = page.getByTestId("variance-list").locator("button.list-item");
  const actors = rows.locator(".metadata p");
  const known = actors.filter({ hasNotText: /^(Party ID |User not recorded$)/ }).first();
  await expect(known).toBeVisible();
  const login = (await known.innerText()).trim();
  const lineId = await known.locator("xpath=ancestor::button").locator("ion-label").first().locator("p").innerText();
  const filter = page.getByTestId("variance-user-login");
  const modal = page.locator("ion-modal.show-modal");
  await filter.click();
  await expect(modal.getByRole("radio", { name: "All users" })).toBeVisible();
  const input = modal.getByPlaceholder("Search users");
  const partial = login.slice(0, Math.max(1, login.length - 2));
  const search = page.waitForResponse(response => response.ok() && response.url().endsWith("/admin/search/query") &&
    response.request().postDataJSON()?.filter?.includes("docType:EMPLOYEE") && response.request().postDataJSON()?.query?.includes(partial));
  await input.fill(partial);
  const query = (await search).request().postDataJSON();
  expect(query.params.qf).toContain("username^50 firstName^30 lastName^30");
  const request = page.waitForResponse(response => response.ok() && response.url().endsWith("/oms/dataDocumentView") &&
    response.request().postDataJSON()?.customParametersMap?.changeByUserLoginId === login);
  const option = modal.getByRole("radio").filter({ hasText: login });
  await option.click();
  await expect(option).toBeChecked();
  await modal.getByRole("button", { name: "Apply" }).click();
  await request;
  await expect(filter).toContainText(login);
  await expect(rows.filter({ hasText: lineId }).first()).toBeVisible();
  await expect.poll(async () => [...new Set(await actors.allTextContents())]).toEqual([login]);

  await filter.click();
  await input.fill(`no-such-login-${Date.now()}`);
  await expect(modal.getByText("No users found")).toBeVisible();
  await modal.getByRole("button", { name: "Close" }).click();
  await expect(filter).toContainText(login);
  await filter.click();
  await modal.getByRole("radio", { name: "All users" }).click();
  await modal.getByRole("button", { name: "Apply" }).click();
  await expect(filter).toContainText("All users");
  await expect(rows.first()).toBeVisible();
});

test("variances sort the filtered results across pages", async ({ page }) => {
  const responseFor = (index: number) => page.waitForResponse(response => {
    if(!response.ok() || !response.url().endsWith("/oms/dataDocumentView")) {return false;}
    const body = response.request().postDataJSON();

    return body.dataDocumentId === "InvReportRecordedVariances" && body.pageIndex === index;
  });
  const initial = responseFor(0);
  await page.goto("/variances");
  await initial;
  const filter = page.getByTestId("variance-from").locator("input");
  const filtered = responseFor(0);
  await filter.fill("2000-01-01");
  await filter.blur();
  await filtered;
  const sort = page.getByTestId("variance-sort");
  const rows = page.getByTestId("variance-list").locator(".list-item");
  for(const [label, field, direction] of [
    ["Largest decrease first", "quantityOnHandVar", 1],
    ["Largest increase first", "quantityOnHandVar", -1],
    ["Oldest first", "createdStamp", 1],
    ["Newest first", "createdStamp", -1],
  ] as const) {
    await sort.click();
    const next = responseFor(0);
    await page.getByRole("radio", { name: label, exact: true }).click();
    const response = await next;
    const params = response.request().postDataJSON().customParametersMap;
    expect(params.createdStamp_from).toBe("2000-01-01");
    expect(params.orderByField.split(",")[0]).toBe((direction < 0 ? "-" : "") + field);
    const records = (await response.json()).entityValueList;
    expect(records.length).toBeGreaterThan(1);
    await expect(rows).toHaveCount(records.length);
    if(label === "Largest decrease first") {
      const more = responseFor(1);
      await rows.last().scrollIntoViewIfNeeded();
      const following = await more;
      expect(following.request().postDataJSON().customParametersMap).toEqual(params);
      const secondPage = (await following.json()).entityValueList;
      expect(secondPage.length).toBeGreaterThan(0);
      records.push(...secondPage);
    }
    const values = records.map((record: Record<string, number>) => record[field]);
    expect(values).toEqual([...values].sort((a, b) => direction * (a - b)));
    await expect(rows.locator("ion-label:first-child p")).toHaveText(records.map((row: { physicalInventoryId: string }) => row.physicalInventoryId));
  }
});

test("variance find and adjustment show only the cached, configured reasons", async ({ page, context }) => {
  const report = page.waitForResponse(response => response.ok() && response.url().endsWith("/oms/dataDocumentView") &&
    response.request().postDataJSON()?.dataDocumentId === "InvReportRecordedVariances");
  await page.goto("/variances");
  const records = (await (await report).json()).entityValueList;
  const item = records.find((row: Record<string, string>) => row.productId && row.facilityId);
  expect(item, "A posted variance supplies the real product and facility").toBeTruthy();
  const reason = page.getByTestId("variance-reason");
  await expect(reason.locator("ion-select-option").nth(1).or(page.getByTestId("variance-reasons-status")).first()).toBeAttached();
  const catalog = await varianceCatalog(page);
  const expected = catalog.business.length ? catalog.business : catalog.legacy;
  const optionIds = (scope: typeof reason) => scope.locator("ion-select-option")
    .evaluateAll(options => options.map(option => "value" in option ? String(option.value) : "").sort());
  await expect.poll(() => optionIds(reason)).toEqual(["", ...expected]);
  if(!expected.length) {await expect(page.getByTestId("variance-reasons-status")).toContainText("No inventory variance reasons");}

  // Empty the list and reload a fresh view without access to the enum endpoint.
  await context.route("**/admin/enums*", route => route.abort("internetdisconnected"));
  await page.reload();
  const search = page.getByPlaceholder("Search by physical inventory ID");
  await search.fill(`NO-SUCH-VARIANCE-${Date.now()}`);
  await search.press("Enter");
  await expect(page.getByTestId("variance-empty")).toBeVisible();
  await expect.poll(() => optionIds(reason)).toEqual(["", ...expected]);

  await page.goto(`/inventory/${encodeURIComponent(item.productId)}?facilityId=${encodeURIComponent(item.facilityId)}`);
  await page.getByRole("button", { name: "Adjust", exact: true }).click();
  const modal = page.locator("ion-modal.show-modal");
  await expect(modal).toBeVisible();
  await expect.poll(() => optionIds(modal)).toEqual(expected);
  await expect(modal.locator("ion-input")).toHaveClass(/input-fill-outline/);
  await expect(modal.locator("ion-textarea")).toHaveClass(/textarea-fill-outline/);
  await expect(modal.getByRole("textbox", { name: "Comment (optional)" })).toHaveValue("");
  await expect(modal.getByText("Applies to every selected product.")).toHaveCount(0);
  if(!expected.length) {await expect(modal.getByRole("status")).toContainText("No inventory variance reasons");}
  const save = modal.getByRole("button", { name: "Save" });
  await expect(save).toBeDisabled();
  if(expected.length) {
    const label = (await modal.locator("ion-select-option").first().textContent())!.trim();
    await modal.locator("ion-select").click();
    await page.getByRole("radio", { name: label, exact: true }).first().click();
    await modal.getByRole("spinbutton").fill("1");
    await expect(save).toBeEnabled();
  }
  await modal.getByRole("button", { name: "Close" }).click();
});

test("bulk adjustments preview each balance and send the signed change and optional comment", async ({ page, isMobile }) => {
  // Inspect what the form submits without changing the connected OMS's inventory.
  const endpoint = "**/inventory-cycle-count/recordVariance";
  await page.route(endpoint, route => route.abort());
  await page.goto("/inventory");
  await page.getByTestId("inventory-list-header").getByRole("button", { name: "Select", exact: true }).click();
  const rows = page.locator(".list-item").filter({ has: page.getByTestId("inventory-product-primary-id") });
  const balances = [];
  for(let index = 0; index < 4; index++) {
    const row = rows.nth(index);
    const product = row.getByTestId("inventory-product-primary-id");
    const qoh = await row.locator("div > ion-label").filter({ has: page.getByText("QOH", { exact: true }) }).innerText();
    balances.push({ label: await product.innerText(), qoh: qoh.replace("QOH", "").trim() });
    await product.click();
  }
  if(isMobile) {await page.getByRole("button", { name: "More actions" }).click();}
  await page.getByRole("button", { name: "Adjust inventory", exact: true }).click();
  const modal = page.locator("ion-modal.show-modal");
  const comment = modal.getByRole("textbox", { name: "Comment (optional)" });
  await expect(comment).toHaveValue("");
  await expect(comment).toHaveAttribute("maxlength", "255");
  await expect(modal.getByText("Applies to every selected product.")).toBeVisible();
  const preview = modal.getByRole("list", { name: "Quantity on hand" });
  await expect(preview.locator("ion-item-group")).toHaveCount(3);
  await modal.getByRole("button", { name: "Show all 4 products" }).click();
  await expect(preview.locator("ion-item-group")).toHaveCount(4);
  await expect(modal.getByRole("radio", { name: "Add", exact: true })).toBeChecked();
  await modal.locator("ion-select").click();
  await page.locator("ion-popover").getByRole("radio").first().click();
  await modal.getByRole("spinbutton").fill("1");
  const format = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 6 });
  for(const [index, note] of ["", "Shelf recount\nConfirmed by receiving", "   "].entries()) {
    const delta = index === 1 ? -1 : 1;
    await modal.getByRole("radio", { name: delta < 0 ? "Remove" : "Add", exact: true }).click();
    for(const [i, { label, qoh }] of balances.entries()) {
      const line = preview.locator("ion-item-group").nth(i);
      await expect(line.locator("ion-item-divider")).toContainText(label);
      const [current, projected] = qoh === "-" ? ["Not available", "Not available"] : [format(Number(qoh)), format(Number(qoh) + delta)];
      await expect(line.locator("ion-item ion-label")).toHaveText([`${current} Current on hand`, `${projected} Projected on hand`]);
    }
    await comment.fill(note);
    const submission = page.waitForRequest(endpoint);
    await modal.getByRole("button", { name: "Save", exact: true }).click();
    const { varianceList } = (await submission).postDataJSON();
    expect(varianceList).toHaveLength(balances.length);
    expect(new Set(varianceList.map((row: { productId: string }) => row.productId)).size).toBe(balances.length);
    for(const row of varianceList) {
      expect(row.comments).toBe(note.trim() || undefined);
      expect(row.quantity).toBe(delta);
    }
  }
});

test("variances combine the selected SKU, facility, reason and date range", async ({ page }) => {
  const firstPage = page.waitForResponse(response => response.ok() && response.url().endsWith("/oms/dataDocumentView") &&
    response.request().postDataJSON()?.dataDocumentId === "InvReportRecordedVariances");
  await page.goto("/variances");
  const payload = await (await firstPage).json();
  const record = payload.entityValueList.find((line: Record<string, string>) =>
    line.sku && line.productId && line.facilityId && line.reasonEnumId);
  expect(record, "The OMS has a posted variance with a current reason").toBeTruthy();

  const search = page.getByPlaceholder("Search by physical inventory ID");
  await search.fill(record.physicalInventoryId);
  await search.press("Enter");
  await page.getByTestId("variance-product").click();
  const modal = page.locator("ion-modal").last();
  await modal.getByPlaceholder("Product name, SKU, or product ID").fill(record.productId);
  await modal.getByRole("radio").filter({ hasText: record.sku }).first().click();
  await modal.getByRole("button", { name: "Apply" }).click();
  await page.getByTestId("variance-facility").click();
  await modal.getByPlaceholder("Search facilities").fill(record.facilityId);
  await modal.getByTestId(`facility-filter-radio-${ record.facilityId}`).click();
  await modal.getByRole("button", { name: "Apply", exact: true }).click();
  const reason = page.getByTestId("variance-reason");
  const reasonName = (await reason.locator("ion-select-option").evaluateAll((options, id) =>
    options.find(option => "value" in option && option.value === id)?.textContent, record.reasonEnumId))?.trim();
  // A historical reason is display-only on an OMS without the new enumeration configured.
  if(reasonName) {
    await reason.click();
    await page.getByRole("radio", { name: reasonName, exact: true }).click();
  }

  const from = page.getByTestId("variance-from").locator("input");
  const through = page.getByTestId("variance-through").locator("input");
  await from.fill("2000-01-01");
  await through.fill("2099-12-31");
  await through.blur();
  const match = page.getByTestId("variance-list").locator(".list-item").filter({ hasText: record.sku });
  await expect(match.first().locator("ion-label > p").first()).toHaveText(record.physicalInventoryId);
  if(reasonName) {await expect(match.first()).toContainText(reasonName);}
  await from.fill("2099-12-30");
  await from.blur();
  await expect(page.getByTestId("variance-empty")).toBeVisible();
});

test("inventory transfer product search scrolls to more SKUs, selects one and clears it", async ({ page }) => {
  await page.goto("/transfers/inventory");
  const picker = page.getByTestId("inventory-transfers-product-search-btn");
  await expect(picker).toHaveJSProperty("tagName", "ION-ITEM");
  await expect(picker.locator("ion-label > p")).toHaveText("All products");
  await picker.click();
  const modal = page.locator("ion-modal").last();
  const rows = modal.locator("ion-list ion-item");
  await expect(rows.first()).toBeVisible();
  const firstPage = await rows.allTextContents();
  await rows.last().scrollIntoViewIfNeeded();
  const nextProduct = rows.nth(firstPage.length);
  await expect(nextProduct).toBeAttached();
  const loaded = await rows.allTextContents();
  expect(loaded.slice(0, firstPage.length)).toEqual(firstPage);
  expect(new Set(loaded).size).toBe(loaded.length);
  await nextProduct.getByRole("radio").click();
  await modal.getByRole("button", { name: "Apply" }).click();
  await expect(modal).toHaveCount(0);
  await expect(picker).not.toContainText("All products");
  await page.getByRole("button", { name: "Clear product filter" }).click();
  await expect(picker.locator("ion-label > p")).toHaveText("All products");
  await expect(modal).toHaveCount(0);
  await page.getByRole("button", { name: "Create inventory transfer" }).click();
  const form = page.locator("ion-modal").last();
  await expect(form.locator("ion-fab-button")).toHaveJSProperty("disabled", true);
  await form.getByRole("button", { name: "Close" }).click();
});

test("the order picker filters inventory transfers using the selected sales order", async ({ page }) => {
  await page.goto("/transfers/inventory");
  const picker = page.getByRole("button", { name: /Sales order.*All orders/i });
  await picker.click();
  const dialog = page.locator("ion-modal").filter({ has: page.getByPlaceholder("Search sales orders") });
  const search = dialog.getByPlaceholder("Search sales orders");
  await search.fill("1");
  await search.press("Enter");
  const order = dialog.locator("ion-list ion-item").first();
  const id = (await order.locator("p").innerText()).trim();
  await order.getByRole("radio").click();
  await dialog.getByRole("button", { name: "Apply" }).click();
  await expect(page.getByRole("button", { name: new RegExp(`Sales order.*${id}`) })).toBeVisible();
  await page.getByRole("button", { name: "Clear order filter" }).click();
  await expect(picker).toBeVisible();
});

test("a missing transfer order identifies the order and returns to the transfer list", async ({ page }) => {
  await page.goto("/transfers/orders/INVENTORY-QA-NONEXISTENT");
  await expect(page.getByTestId("transfer-order-not-found")).toContainText("INVENTORY-QA-NONEXISTENT");
  await expect(page.getByTestId("order-footer-cancel")).toHaveCount(0);
  await page.getByTestId("transfer-order-back-to-list").click();
  await expect(page).toHaveURL(/\/transfers\/orders$/);
});

test("closed count date filters show the applied date on the picker row", async ({ page }) => {
  await page.goto("/closed");
  const picker = page.getByTestId("closed-more-filters-btn");
  await expect(picker).toHaveJSProperty("tagName", "ION-ITEM");
  await expect(picker).toContainText("All dates");
  await picker.click();
  const modal = page.getByTestId("closed-filters-modal");
  await modal.getByTestId("closed-filter-created-from-input").locator("input").fill("2020-01-01");
  await modal.getByTestId("closed-filters-apply-btn").click();
  await expect(picker).toContainText("Created after 2020-01-01");
  await page.getByRole("button", { name: "Clear filters" }).click();
  await expect(picker).toContainText("All dates");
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

test("variance reason management shows only business reasons and explains a missing upgrade", async ({ page }) => {
  await page.goto("/variances");
  await page.getByRole("link", { name: "Manage variance reasons" }).click();
  await expect(page).toHaveURL(/\/variances\/reasons$/);
  const status = page.getByText("This OMS needs the variance reason upgrade before you can manage reasons. Legacy inventory reasons remain available.");
  const add = page.getByRole("button", { name: "New variance reason" });
  await expect(status.or(add)).toBeVisible();
  const data = await varianceCatalog(page);
  const ids = page.getByRole("list", { name: "Variance reasons", exact: true }).locator("ion-label p");
  expect((await ids.allTextContents()).sort()).toEqual(data.business);
  if(data.installed) {
    await add.click();
    await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
    await page.getByRole("button", { name: "Close", exact: true }).click();
  } else {
    await expect(status).toBeVisible();
    await expect(add).toHaveCount(0);
  }
  await page.locator("ion-back-button:visible").click();
  await expect(page).toHaveURL(/\/variances$/);
});


function varianceCatalog(page: Page) {
  return page.evaluate(async () => {
    const name = (await indexedDB.databases()).find(db => db.name?.endsWith("-InventoryDB"))?.name;
    if(!name) {throw new Error("Inventory IndexedDB not found");}

    return new Promise<{ installed: boolean; business: string[]; legacy: string[] }>((resolve, reject) => {
      const open = indexedDB.open(name);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction(["enumTypes", "enums"]);
        const type = tx.objectStore("enumTypes").get("INV_VARIANCE_REASON");
        const enums = tx.objectStore("enums").getAll();
        tx.oncomplete = () => {
          db.close();
          const ids = (type: string) => enums.result.filter(row => row.enumTypeId === type).map(row => String(row.enumId)).sort();
          resolve({ installed: !!type.result, business: ids("INV_VARIANCE_REASON"), legacy: ids("IID_REASON") });
        };
        tx.onerror = () => reject(tx.error);
      };
    });
  });
}
