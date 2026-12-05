import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { parse } from "vue/compiler-sfc";

const source = readFileSync(resolve(__dirname, "../../src/components/Menu.vue"), "utf8");
const template = parse(source).descriptor.template!.content;

describe("Inventory navigation layout", () => {
  it("groups menu links under Ionic dividers and shows the active OMS in the footer", () => {
    expect(template).toContain("<ion-item-divider");
    expect(template).not.toContain("<ion-list-header");
    expect(template).toContain("<DxpOmsInstanceFooter");
    const toggles = template.match(/<ion-menu-toggle\b[\s\S]*?<\/ion-menu-toggle>/g) || [];
    expect(toggles.length).toBeGreaterThan(0);
    for(const toggle of toggles) {
      expect(toggle).toContain("router-direction=\"root\"");
      expect(toggle).not.toMatch(/<ion-item\b[^>]*(?:color=|lines="none")/);
    }
  });
});
