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
  const chart = current.getByRole("img", { name: /Sell-through by weeks/ });
  await expect(chart).toBeVisible();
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
