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
    .filter({ has: page.locator("ion-thumbnail img[src]:not([src*='defaultImage']):not([src^='data:'])") })
    .first();
  await expect(opportunity).toBeVisible({ timeout: 120_000 });
  const chart = current.getByRole("group", { name: /Sell-through by weeks/ });
  await expect(chart).toBeVisible();
  // A responsive viewBox can enlarge the rendered letters while computed font-size stays unchanged.
  const scales = await chart.locator("text").evaluateAll(labels => labels.map(label => {
    const matrix = (label as SVGTextElement).getScreenCTM()!;

    return [Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d)];
  }));
  expect(scales.length).toBeGreaterThan(0);
  for(const scale of scales.flat()) {expect(scale).toBeCloseTo(1, 2);}
  // Check the resolved Ionic colors against the actual card in each system theme.
  for(const colorScheme of ["dark", "light"] as const) {
    await page.emulateMedia({ colorScheme });
    const contrast = await chart.evaluate((svg) => {
      const luminance = (color: string) => {
        const [r, g, b] = color.match(/[\d.]+/g)!.map(Number).map((n) => n / 255)
          .map((n) => n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4);

        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const background = luminance(getComputedStyle(svg.closest("ion-card")!).backgroundColor);
      const ratios = (selector: string, paint: "fill" | "stroke") => Array.from(svg.querySelectorAll(selector), (el) => {
        const mark = luminance(getComputedStyle(el)[paint]);

        return (Math.max(mark, background) + 0.05) / (Math.min(mark, background) + 0.05);
      });

      return { labels: ratios("text", "fill"), marks: [...ratios("line, defs circle", "stroke"), ...ratios("defs path", "fill")] };
    });
    expect(Math.min(...contrast.labels), `${colorScheme} axis labels`).toBeGreaterThanOrEqual(4.5);
    expect(Math.min(...contrast.marks), `${colorScheme} grid and marks`).toBeGreaterThanOrEqual(3);
  }
  const filter = current.getByRole("checkbox", { name: "Only show suggested moves" });
  await expect(filter).toBeChecked();
  const count = current.getByText(/\d+ style and store combinations/);
  const suggested = Number.parseInt(await count.innerText());
  await filter.click();
  await expect.poll(async () => Number.parseInt(await count.innerText())).toBeGreaterThan(suggested);
  await filter.click();
  const reason = current.locator(".find-filters ion-select");
  await reason.click({ timeout: 12000 });
  await page.getByRole("radio", { name: "Below reorder point", exact: true }).click();
  await expect(page.locator("ion-select-popover")).toHaveCount(0);
  await expect(reason).toHaveJSProperty("value", "model");
  const matches = await current.getByTestId("plan-opportunity").all();
  if(!matches.length) {await expect(current.getByText(/No reorder points are set|No moves match/)).toBeVisible();}
  for(const row of matches) {
    await expect(row).toContainText("SKUs below reorder point");
  }
  await reason.click({ timeout: 12000 });
  await page.getByRole("radio", { name: "All opportunities", exact: true }).click();
  await expect(page.locator("ion-select-popover")).toHaveCount(0);
  const thumbnail = opportunity.locator("img");
  await expect.poll(() => thumbnail.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  const photo = await thumbnail.getAttribute("src");
  await opportunity.click({ timeout: 12000 });
  await expect(current.locator("ion-card-header img")).toHaveAttribute("src", photo!);
  await expect(current.getByText("Stock across stores", { exact: true })).toBeVisible();
  await current.getByRole("button", { name: "Stock across stores" }).click();
  await expect(current.getByText("Available stock by size", { exact: true })).toBeVisible();
  const width = await current.locator("ion-content").evaluate(async (el) => {
    const scroller = await (el as HTMLElement & { getScrollElement(): Promise<HTMLElement> }).getScrollElement();

    return scroller.scrollWidth - scroller.clientWidth;
  });
  expect(width).toBeLessThanOrEqual(1);
  await expect(current.getByRole("region", { name: "Store transfer map" })).toHaveCount(0);
  await expect(current.getByText(/local (sales during|unit sold during)/i).first()).toBeVisible();
  await expect(current.getByText(/^Confirmed inbound:/).first()).toBeVisible();
  await expect(current.getByText("Open transfers on this route", { exact: true }).first()).toBeVisible();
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

test("inspect a chart point and filter the opportunities to its style and store", async ({ page, isMobile }) => {
  test.setTimeout(150_000);
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/transfers/plan");
  const chart = page.getByRole("group", { name: /Sell-through by weeks/ });
  await expect(chart).toBeVisible({ timeout: 120_000 });
  const rows = page.getByTestId("plan-opportunity");
  const count = page.locator("ion-list-header > ion-label").filter({ hasText: /style and store combination/ });
  const originalCount = await count.innerText();
  const period = await page.locator("ion-card-header").filter({ hasText: "Replenishment opportunities" }).locator("ion-card-subtitle").innerText();
  const marks = chart.getByRole("button");
  const shared = chart.locator("[role=\"button\"][aria-description]");
  const hasShared = await shared.count() > 0;
  const mark = hasShared ? shared.first() : marks.first();
  const brief = page.getByTestId("plan-transfers-point-brief-card");
  const chosenLabel = await mark.getAttribute("aria-label");
  await chart.scrollIntoViewIfNeeded();
  const box = (await mark.boundingBox())!;
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  if(isMobile) {
    await page.touchscreen.tap(x, y);
  } else {
    await page.mouse.move(x, y);
    await expect(brief).toBeVisible();
    await expect(count).toHaveText(originalCount);
    await page.mouse.click(x, y);
  }
  await expect(brief).toContainText(/Style ID: .+/);
  await expect(brief).toContainText(/Units sold locally: [0-9]+/);
  await expect(brief).toContainText(period);
  await expect(brief).toContainText(/weeks, [0-9]+% sell-through/);
  await expect(rows).toHaveCount(1);
  const assertMatch = async () => {
    await expect(rows.locator("h2")).toHaveText(await brief.locator("ion-card-title").innerText());
    await expect.poll(async () => (await brief.locator("img").getAttribute("src")) === (await rows.locator("img").getAttribute("src"))).toBe(true);
    await expect(rows.locator("p").first()).toHaveText(await brief.locator("ion-card-subtitle").innerText());
  };
  await assertMatch();
  await expect(mark).toHaveAttribute("aria-pressed", "true");
  await expect(mark).toHaveAttribute("aria-label", chosenLabel!);
  await chart.locator("xpath=ancestor::ion-card[1]").screenshot({ path: test.info().outputPath("selected-chart-point.png") });
  if(hasShared) {
    await page.getByTestId("plan-transfers-shared-point-select").click();
    const choice = page.getByRole("radio", { checked: false }).first();
    await choice.click();
    await expect(page.locator("ion-select-popover")).toHaveCount(0);
    await expect(mark).not.toHaveAttribute("aria-label", chosenLabel!);
    await assertMatch();
  }
  const selectedStyle = await rows.locator("h2").innerText();
  await rows.click();
  await expect(page).toHaveURL(/\/transfers\/plan\/opportunities\//);
  await page.goBack();
  await expect(rows).toHaveCount(1);
  await expect(rows.locator("h2")).toHaveText(selectedStyle);
  await page.getByRole("button", { name: "Clear selection" }).click();
  await expect(count).toHaveText(originalCount);
  await expect(brief).toHaveCount(0);
  await marks.first().focus();
  await page.keyboard.press("ArrowRight");
  await expect(marks.nth(1)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(1);
  await assertMatch();
  await page.keyboard.press("Escape");
  await expect(count).toHaveText(originalCount);
});

test("opportunity links survive refresh and Back restores the filtered list and scroll", async ({ page, context }) => {
  test.setTimeout(210_000);
  await page.goto("/transfers/plan");
  const rows = page.getByTestId("plan-opportunity");
  await expect(rows.first()).toBeVisible({ timeout: 120_000 });
  const search = page.getByRole("searchbox");
  await search.fill("Black");
  await expect(rows.first()).toContainText(/black/i);
  await expect.poll(async () => (await rows.allTextContents()).every(text => /black/i.test(text))).toBe(true);
  const row = rows.nth(Math.min(12, await rows.count() - 1));
  await row.evaluate(el => el.scrollIntoView({ block: "center" }));
  const top = () => rows.first().evaluate(async el => (await (el.closest("ion-content") as HTMLElement & { getScrollElement(): Promise<HTMLElement> }).getScrollElement()).scrollTop);
  const y = await top();
  expect(y).toBeGreaterThan(0);
  const style = await row.locator("h2").innerText(), store = await row.locator("p").first().innerText();
  const href = await row.locator("a").getAttribute("href");
  expect(href).toContain("/transfers/plan/opportunities/");
  const title = page.locator("ion-card-title").filter({ hasText: style }).first();
  const checkList = async () => {
    await expect(page).toHaveURL(/\/transfers\/plan$/);
    await expect(title).toBeHidden();
    await expect(row).toBeVisible();
    await expect(search).toHaveValue("Black");
    await expect(row.locator("h2")).toHaveText(style, { timeout: 120_000 });
    await expect.poll(async () => Math.abs(await top() - y)).toBeLessThanOrEqual(2);
  };
  await row.click();
  await expect(page).toHaveURL(url => url.pathname === href);
  // Ionic updates the URL before its animated transition finishes hiding the list.
  await expect(row).toBeHidden();
  await expect(page.getByRole("heading", { name: style, exact: true })).toBeVisible();
  await page.goBack();
  await checkList();
  await row.click();
  await expect(page).toHaveURL(url => url.pathname === href);
  await expect(row).toBeHidden();
  await page.reload();
  await expect(title).toBeVisible({ timeout: 120_000 });
  await expect(page.locator("ion-card-subtitle").first()).toHaveText(store);
  await page.locator("ion-back-button").last().click();
  await checkList();
  const direct = await context.newPage();
  await direct.goto(href!);
  await expect(direct.locator("ion-card-title").first()).toHaveText(style, { timeout: 120_000 });
  await expect(direct.locator("ion-card-subtitle").first()).toHaveText(store);
  await direct.locator("ion-back-button").last().click();
  await expect(direct).toHaveURL(/\/transfers\/plan$/);
  await direct.close();
});

test("review and append a move to a matching open transfer", async ({ page }) => {
  const path = process.env.INVENTORY_E2E_OPEN_TRANSFER_OPPORTUNITY;
  test.skip(!path, "Requires a live opportunity with a Created transfer on its route");
  test.setTimeout(150_000);
  await page.goto(path!);
  const add = page.getByTestId(/^plan-append-/).first();
  await expect(add).toBeEnabled({ timeout: 120_000 });
  const card = add.locator("xpath=ancestor::ion-card[1]");
  const orderId = (await add.innerText()).replace(/^add to /i, "").trim();
  const detailLink = card.locator("ion-item").filter({ hasText: orderId }).getByRole("link").first();
  await expect(detailLink).toHaveAttribute("href", `/transfers/orders/${encodeURIComponent(orderId)}`);
  const title = await card.locator("ion-card-title").innerText();
  const quantity = Number(title.match(/Send (\d+) unit/i)?.[1]);
  const [, productId, , group] = (await add.getAttribute("data-testid"))!.match(/^plan-append-(.+)-([^-]+)-([^-]+)-btn$/)!;
  let writes = 0;
  await page.route("**/oms/transferOrders/orderItem", async route => {
    if(route.request().method() !== "POST") {return route.continue();}
    writes++;
    await route.abort();
  });
  await add.click();
  await expect(page.getByRole("alertdialog")).toContainText(orderId);
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(page.getByRole("alertdialog")).toHaveCount(0);
  await expect(add).toBeEnabled();
  expect(writes).toBe(0);
  await page.screenshot({ path: test.info().outputPath("transfer-recommendation.png") });
  await add.click();
  const posted = page.waitForRequest(r => r.method() === "POST" && r.url().endsWith("/oms/transferOrders/orderItem"));
  await page.getByRole("button", { name: "Add to transfer", exact: true }).click();
  expect((await posted).postDataJSON()).toMatchObject({ orderId, productId, shipGroupSeqId: group, quantity, unitPrice: expect.anything() });
  await expect.poll(() => writes).toBe(1);
});

test("review shipping direction, distance and parcel cost before creating a transfer", async ({ page }) => {
  test.setTimeout(150_000);
  const path = process.env.INVENTORY_E2E_DOMESTIC_OPPORTUNITY;
  test.skip(!path, "Requires a live opportunity with two geocoded stores in the contiguous US");
  await page.goto(path!);
  const card = page.locator("ion-card").filter({ has: page.getByText("Recommended transfer", { exact: true }) }).first();
  await expect(card).toBeVisible({ timeout: 120_000 });
  const from = card.getByRole("heading", { name: /^Ship from / });
  const to = card.getByRole("heading", { name: /^Receive at / });
  await expect(from).toBeVisible();
  await expect(to).toBeVisible();
  expect(await from.locator("xpath=ancestor::ion-item[1]").innerText()).toContain("after dispatch");
  expect(await to.locator("xpath=ancestor::ion-item[1]").innerText()).toContain("after receipt");
  const directions = card.getByRole("link", { name: "Driving directions" });
  await expect(directions).toHaveAttribute("href", /^https:\/\/www\.google\.com\/maps\/dir\//);
  const { searchParams } = new URL((await directions.getAttribute("href"))!);
  expect(searchParams.get("origin")).not.toBe(searchParams.get("destination"));
  await expect(card.getByText(/miles straight line/)).toBeVisible();
  const request = page.waitForRequest(r => r.url().endsWith("/poorti/shippingRate/transferEstimate") && r.method() === "POST");
  await card.getByRole("button", { name: "Check FedEx rate" }).click();
  const data = (await request).postDataJSON();
  expect(data.originFacilityId).not.toEqual(data.destinationFacilityId);
  expect(data.quantity).toBeGreaterThan(0);
  await expect(card.getByText(/per unit|live FedEx quote is unavailable|No FedEx account quote|FedEx account rating is not configured|needed to get a rate|weight limit|US postal address/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("shipping-details.png"), fullPage: true });
});
