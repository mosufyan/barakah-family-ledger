import { describe, expect, it } from "vitest";
import { investRate, yearOverYear } from "../src/insights.js";


describe("dashboard invest rate + country glances", () => {
  it("computes invest rate as investments / income", () => {
    const year = {
      summary: { fxRate: 100 },
      items: [],
      income: [{ amount: 10000 }],
      usaItems: [],
      usaIncome: [{ amount: 90 }],
      indiaInvestItems: [{ amount: 5000 }],
      usaInvestItems: [{ amount: 50 }],
    };
    // investPool = 50 + 50 = 100 USD; income = 100 + 90 = 190 → ~52.63%
    expect(investRate(year)).toBeCloseTo((100 / 190) * 100, 5);
    expect(investRate({ summary: { fxRate: 1 }, items: [], income: [], usaItems: [], usaIncome: [], indiaInvestItems: [], usaInvestItems: [] })).toBeNull();
  });

  it("exposes investRatePct on year-over-year", () => {
    const state = {
      years: {
        2025: {
          summary: { fxRate: 100 },
          items: [],
          income: [{ amount: 10000 }],
          usaItems: [],
          usaIncome: [{ amount: 100 }],
          indiaInvestItems: [],
          usaInvestItems: [{ amount: 10 }],
        },
        2026: {
          summary: { fxRate: 100 },
          items: [],
          income: [{ amount: 10000 }],
          usaItems: [],
          usaIncome: [{ amount: 100 }],
          indiaInvestItems: [],
          usaInvestItems: [{ amount: 20 }],
        },
      },
    };
    const yoy = yearOverYear(state, "2026");
    expect(yoy.investRatePct).toBeTypeOf("number");
    expect(yoy.investRatePct).toBeGreaterThan(0);
  });
});
