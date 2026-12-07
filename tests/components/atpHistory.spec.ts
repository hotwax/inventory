import { createDxpI18n } from "@common/core/i18n";
import { mount } from "@vue/test-utils";
import { describe, expect, it } from "vitest";
import AtpHistory from "@/components/analytics/AtpHistory.vue";
import en from "@/locales/en.json";

createDxpI18n({ "en-US": en });
const start = new Date(2026, 10, 27, 10).getTime();
const chart = (values: [number, number][]) => mount(AtpHistory, {
  props: { points: values.map(([minutes, atp]) => ({ timestamp: start + minutes * 60000, atp })), reorderPoint: 0, maximumStock: 0 }
});

describe("ATP history presentation", () => {
  it("plots one dated point without a trend line when the ledger repeats the same observation", () => {
    const view = chart([[0, 44], [0, 44]]);
    expect(view.get("figure").attributes("aria-label")).toBe("ATP on Nov 27: 44");
    expect(view.get("circle").attributes()).toMatchObject({ cx: "50%", cy: "0%" });
    expect(view.find("polyline").exists()).toBe(false);
    expect(view.get(".date-axis").text()).toBe("Nov 27");
  });

  it("keeps intraday changes, negative balances and equal limits legible", () => {
    const view = chart([[0, 4], [60, -2]]);
    expect(view.get("polyline").attributes("points")).toBe("0,0 100,100");
    expect(view.get(".date-axis").text()).toBe("Nov 27");
    expect(view.get(".guide-key").text()).toBe("Reorder point and maximum stock: 0");
    expect(view.find("svg text").exists()).toBe(false);
  });
});
