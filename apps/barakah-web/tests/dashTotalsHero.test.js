import { describe, expect, it } from "vitest";
import { givingRate, yearOverYear } from "../src/insights.js";


describe("dashboard totals hero row", () => {
  it("exposes country invest YoY percents and giving rate", () => {
    const state = {
      years: {
        2025: {
          summary: { fxRate: 100 },
          items: [{ amount: 1000, category: "zakat" }],
          income: [{ amount: 10000 }],
          usaItems: [],
          usaIncome: [{ amount: 100 }],
          indiaInvestItems: [{ amount: 1000 }],
          usaInvestItems: [{ amount: 10 }],
        },
        2026: {
          summary: { fxRate: 100 },
          items: [{ amount: 2000, category: "zakat" }],
          income: [{ amount: 10000 }],
          usaItems: [],
          usaIncome: [{ amount: 100 }],
          indiaInvestItems: [{ amount: 2000 }],
          usaInvestItems: [{ amount: 20 }],
        },
      },
    };
    const yoy = yearOverYear(state, "2026");
    expect(yoy.indiaInvestPct).toBe(100);
    expect(yoy.usaInvestPct).toBe(100);
    expect(yoy.givingRatePct).toBeTypeOf("number");
    expect(yoy.givingRatePct).toBeGreaterThan(0);
    // 2026: giving $20 / income $200 = 10%
    expect(givingRate(state.years["2026"])).toBeCloseTo(10, 5);
  });
});
