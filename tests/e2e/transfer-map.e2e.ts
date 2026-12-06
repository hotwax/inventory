import { type Locator, expect } from "@playwright/test";
import { test } from "./fixtures";

// Compare the displayed scale in pixels per mile, even when the scale bar changes units.
const scale = (map: Locator) => map.locator(".leaflet-control-scale-line").evaluate((bar) => {
  const [amount, unit] = bar.textContent!.split(" ");

  return bar.getBoundingClientRect().width / Number(amount) * (unit === "ft" ? 5280 : 1);
});
const panOffset = (map: Locator) => map.locator(".leaflet-map-pane").evaluate((pane) =>
  new DOMMatrix(getComputedStyle(pane).transform).m41);

test("pan and zoom the live store network and fit all stores again", async ({ page, hasTouch }) => {
  test.setTimeout(150_000);
  await page.goto("/transfers/plan");
  const tab = page.locator("ion-segment-button").filter({ hasText: "Store map" });
  await expect(tab).toBeVisible({ timeout: 120_000 });
  await tab.click();
  const map = page.getByRole("region", { name: "Store transfer map" });
  await expect(map.locator(".leaflet-interactive").first()).toBeAttached();
  await map.scrollIntoViewIfNeeded();
  const box = (await map.boundingBox())!;
  const x = Math.round(box.x + box.width / 2), y = Math.round(box.y + box.height / 2);
  const startScale = await scale(map);
  const offset = await panOffset(map);
  if(hasTouch) {
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", touchPoints: { x: number; y: number; id: number }[]) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints });
    await touch("touchStart", [{ x, y, id: 1 }]);
    for(let dx = 10; dx <= 70; dx += 10) {
      await touch("touchMove", [{ x: x + dx, y, id: 1 }]);
    }
    await touch("touchEnd", []);
    await expect.poll(() => panOffset(map)).toBeGreaterThan(offset + 30);
    await touch("touchStart", [{ x: x - 25, y, id: 1 }, { x: x + 25, y, id: 2 }]);
    for(let dx = 30; dx <= 65; dx += 5) {
      await touch("touchMove", [{ x: x - dx, y, id: 1 }, { x: x + dx, y, id: 2 }]);
    }
    await touch("touchEnd", []);
    await cdp.detach();
  } else {
    await page.mouse.move(x, y);
    await page.mouse.wheel(-85, 0);
    await expect.poll(() => panOffset(map)).toBeGreaterThan(offset + 50);
    expect(await scale(map)).toBeCloseTo(startScale, 2);
    const beforeDrag = await panOffset(map);
    await page.mouse.down();
    await page.mouse.move(x + 80, y, { steps: 8 });
    await page.mouse.up();
    await expect.poll(() => panOffset(map)).toBeGreaterThan(beforeDrag + 30);
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -200);
    await page.keyboard.up("Control");
  }
  await expect.poll(() => scale(map)).toBeGreaterThan(startScale * 1.5);
  const viewport = page.viewportSize()!;
  await page.setViewportSize({ width: viewport.width, height: viewport.height - 80 });
  await expect.poll(async () => (await map.boundingBox())!.height).toBeLessThan(box.height);
  await expect.poll(() => scale(map)).toBeGreaterThan(startScale * 1.5);
  await page.getByRole("button", { name: "Fit all stores" }).click();
  await expect.poll(() => scale(map)).toBeLessThan(startScale * 1.2);
  const overviewScale = await scale(map);
  const card = page.locator("ion-card").filter({ has: map });
  await card.locator("ion-select").click();
  await page.getByRole("radio").nth(1).click();
  await expect(card.getByText(/^Connected stores \d/)).toBeVisible();
  expect(await scale(map)).toBeCloseTo(overviewScale, 2);
});
