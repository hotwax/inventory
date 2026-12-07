import { type Locator, expect } from "@playwright/test";
import { test } from "./fixtures";

const pages = [
  { name: "Receiving discrepancies", path: "/transfers/dashboard", fields: 6, selector: "section .receiving-line" },
  { name: "Transfer orders", path: "/transfers/orders", fields: 3 },
  { name: "Inventory transfers", path: "/transfers/inventory", fields: 6 },
  { name: "Assigned counts", path: "/assigned", fields: 5 },
  { name: "Pending review counts", path: "/pending-review", fields: 4 },
  { name: "Closed counts", path: "/closed", fields: 4 },
  { name: "Variances", path: "/variances", fields: 5 },
];

function desktopMisalignments(rows: Locator, requiredFields: number) {
  return rows.evaluateAll((items, minFields) => {
    if(!items.length) {return ["No result rows"];}
    const errors: string[] = [];
    const columnEdges = new Map<string, number>();
    function checkEdge(column: string, position: number, rowNumber: number) {
      const reference = columnEdges.get(column);
      if(reference === undefined) {columnEdges.set(column, position);} else if(Math.abs(position - reference) > 2) {errors.push(`Row ${rowNumber}: ${column} shifted by ${(position - reference).toFixed(1)} px`);}
    }

    for(const [index, row] of items.entries()) {
      const cells = Array.from(row.children);
      const centerYs = cells.map((cell, column) => {
        const rect = cell.getBoundingClientRect();
        // The final date, status and optional actions align to their trailing edge.
        checkEdge(`field ${column + 1}`, column < minFields - 1 ? rect.left : rect.right, index + 1);

        return rect.top + rect.height / 2;
      });
      for(const chip of row.querySelectorAll(".order-route > ion-chip")) {
        const column = chip.classList.contains("destination") ? "destination" : "origin";
        checkEdge(column, chip.getBoundingClientRect().left, index + 1);
      }
      if(cells.length < minFields || cells.some(cell => !cell.getClientRects().length)) {
        errors.push(`Row ${index + 1}: missing desktop fields`);
      }
      const offset = Math.max(...centerYs) - Math.min(...centerYs);
      if(offset > 2) {errors.push(`Row ${index + 1}: field centers differ by ${offset.toFixed(1)} px`);}
    }

    return errors;
  }, requiredFields);
}

function mobileOverflows(rows: Locator, viewportWidth: number) {
  return rows.evaluateAll(async (items, width) => {
    if(!items.length) {return ["No result rows"];}
    const content = items[0].closest("ion-content")!;
    const scroller = await content.getScrollElement();
    const errors: string[] = [];
    for(const element of [document.documentElement, scroller, ...content.querySelectorAll(".find-filters"), ...items]) {
      if(element.scrollWidth > element.clientWidth + 1) {
        errors.push(`${element.tagName}.${element.className}: scroll width ${element.scrollWidth} exceeds ${element.clientWidth}`);
      }
    }
    for(const element of content.querySelectorAll(".find-filters > *, .list-item, .list-item > *, .order-route > *, .list-item ion-button")) {
      const rect = element.getBoundingClientRect();
      if(rect.width && (rect.left < -1 || rect.right > width + 1)) {
        errors.push(`${element.tagName}.${element.className}: [${rect.left.toFixed(1)}, ${rect.right.toFixed(1)}] outside 0–${width}`);
      }
    }

    return errors;
  }, viewportWidth);
}

for(const { name, path, fields, selector } of pages) {
  test(name, async ({ page, isMobile, viewport }) => {
    await page.goto(path);
    await expect(page).toHaveURL(url => url.pathname === path);
    const rows = page.locator(selector || "ion-content ion-list > .list-item");
    await expect(rows.first(), `The test OMS needs a populated ${name} list`).toBeVisible();
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    if(isMobile) {
      await expect.poll(() => mobileOverflows(rows, viewport!.width), { message: "Phone rows and filters must fit the viewport" }).toEqual([]);
    } else {
      await expect.poll(() => desktopMisalignments(rows, fields), { message: "Desktop fields must share a row centerline" }).toEqual([]);
    }
  });
}
