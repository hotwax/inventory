import { expect } from "@playwright/test";
import { test } from "./fixtures";

test("a cached review and its queue work without an OMS connection", async ({ page, context }) => {
  await page.goto("/pending-review");
  const queue = page.locator(".ion-page:not(.ion-page-hidden)").filter({ has: page.getByTestId("pending-review-list") }).last();
  const row = queue.locator(".list-item").first();
  const id = (await row.getByTestId("pending-review-item-id").innerText()).trim();
  await row.click();
  const review = page.locator(".ion-page:not(.ion-page-hidden) .count-item-rollup").first();
  await expect(review).toBeVisible();
  const reviewPath = new URL(page.url()).pathname;
  await review.click();
  const session = page.locator(".ion-page:not(.ion-page-hidden) [data-testid^='pending-review-detail-session-item-']").first();
  await expect(session).toBeVisible();

  // A new tab has no Vue state. Deny the count API while allowing it to load the app bundle.
  await context.route("**/inventory-cycle-count/**", route => route.abort("internetdisconnected"));
  const fresh = await context.newPage();
  try {
    await fresh.goto(reviewPath);
    const cachedReview = fresh.locator(".count-item-rollup").first();
    await expect(cachedReview).toBeVisible();
    await cachedReview.click();
    await expect(fresh.locator("[data-testid^='pending-review-detail-session-item-']").first()).toBeVisible();
  } finally {
    await fresh.close();
  }

  await context.setOffline(true);
  await page.getByTestId("pending-review-detail-back-btn").click();
  const input = queue.locator("ion-searchbar input");
  await input.fill(id);
  await input.press("Enter");
  await expect(queue.locator(".list-item")).toHaveCount(1);
  await queue.locator(".list-item").click();
  await expect(page).toHaveURL(url => url.pathname === reviewPath);
  await expect(review).toBeVisible();
});
