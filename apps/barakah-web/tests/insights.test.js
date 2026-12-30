import { describe, expect, it } from "vitest";
import { yearMetrics } from "../src/calc.js";
import {
  expenseRate,
  insightNarrative,
  moneyAllocation,
  savingsRate,
  wealthMix,
  yearOverYear,
} from "../src/insights.js";

describe("yearOverYear glance metrics", () => {
  it("includes spent, savings-rate, expense-rate, and snapshot deltas", () => {
    const state = {
      years: {
        2025: {
          items: [{ amount: 9000, category: "shopping" }],
          income: [{ amount: 10000 }],
          usaItems: [{ amount: 1000, category: "other" }],
          usaIncome: [{ amount: 5000 }],
          summary: { fxRate: 100 },
        },
        2026: {
          items: [{ amount: 18000, category: "shopping" }],
          income: [{ amount: 12000 }],
          usaItems: [{ amount: 2000, category: "other" }],
          usaIncome: [{ amount: 8000 }],
          summary: { fxRate: 100 },
        },
      },
    };
    const yoy = yearOverYear(state, "2026");
    expect(yoy.spentPct).toBeGreaterThan(0);
    expect(yoy.investPct).toBeTypeOf("number");
    expect(yoy.savingsRatePct == null || Number.isFinite(yoy.savingsRatePct)).toBe(true);
    expect(yoy.expenseRatePct).toBeTypeOf("number");
    expect(yoy.expenseRatePct).toBeGreaterThan(0);
    expect(yoy.snapshotPct).toBeTypeOf("number");
    expect(yoy.indiaIncomePct).toBeGreaterThan(0);
  });

  it("treats improved-from-more-negative savings as up, not down", () => {
    // 2025: USA income 1000, expenses 2000 → usaSavings -1000, total savings -1000
    // 2026: USA income 1000, expenses 1500 → usaSavings -500, total savings -500 (improved)
    const state = {
      years: {
        2025: {
          items: [],
          income: [],
          usaItems: [{ amount: 2000, category: "other" }],
          usaIncome: [{ amount: 1000 }],
          summary: { fxRate: 100 },
        },
        2026: {
          items: [],
          income: [],
          usaItems: [{ amount: 1500, category: "other" }],
          usaIncome: [{ amount: 1000 }],
          summary: { fxRate: 100 },
        },
      },
    };
    expect(yearMetrics(state.years["2025"]).savings).toBe(-1000);
    expect(yearMetrics(state.years["2026"]).savings).toBe(-500);
    const yoy = yearOverYear(state, "2026");
    expect(yoy.savingsPct).toBe(50);
    expect(insightNarrative(state, "2026")).toMatch(/savings is up/i);
  });

  it("does not report +100% when moving from zero savings to negative", () => {
    const state = {
      years: {
        2025: {
          items: [],
          income: [],
          usaItems: [{ amount: 1000, category: "other" }],
          usaIncome: [{ amount: 1000 }],
          summary: { fxRate: 100 },
        },
        2026: {
          items: [],
          income: [],
          usaItems: [{ amount: 1500, category: "other" }],
          usaIncome: [{ amount: 1000 }],
          summary: { fxRate: 100 },
        },
      },
    };
    expect(yearMetrics(state.years["2025"]).savings).toBe(0);
    expect(yearMetrics(state.years["2026"]).savings).toBe(-500);
    const yoy = yearOverYear(state, "2026");
    expect(yoy.savingsPct).toBeLessThan(0);
    expect(yoy.savingsPct).not.toBe(100);
  });
});

describe("moneyAllocation / wealthMix partitions", () => {
  const year = {
    items: [{ amount: 20000, category: "food" }], // $200 India spend
    income: [{ amount: 50000 }], // $500 India income
    usaItems: [{ amount: 300, category: "other" }],
    usaIncome: [{ amount: 1000 }],
    indiaInvestItems: [{ amount: 10000, category: "stocks" }], // $100
    usaInvestItems: [{ amount: 200, category: "stocks" }],
    summary: { fxRate: 100 },
  };

  it("moneyAllocation uses disjoint expenses | invest | net cash", () => {
    const m = yearMetrics(year);
    const alloc = moneyAllocation(year);
    const ids = alloc.map((x) => x.id);
    expect(ids).toEqual(["expenses", "invest", "net"]);
    expect(ids).not.toContain("savings");
    const byId = Object.fromEntries(alloc.map((x) => [x.id, x.amount]));
    expect(byId.expenses).toBeCloseTo(m.usa + m.indiaUsd, 5);
    expect(byId.invest).toBeCloseTo(m.investPool, 5);
    expect(byId.net).toBeCloseTo(Math.max(m.net, 0), 5);
    // Partition of income: expenses + invest + net ≈ income (when net ≥ 0)
    expect(byId.expenses + byId.invest + byId.net).toBeCloseTo(
      m.incomeUsd + m.usaIncomeUsd,
      5
    );
  });

  it("wealthMix does not stack country nets with a separate net-cash slice", () => {
    const m = yearMetrics(year);
    const mix = wealthMix(year);
    const ids = mix.map((x) => x.id);
    expect(ids).not.toContain("net");
    expect(ids).toEqual(
      expect.arrayContaining(["usa-save", "india-save", "india-invest", "usa-invest"])
    );
    const byId = Object.fromEntries(mix.map((x) => [x.id, x.amount]));
    expect(byId["usa-save"]).toBeCloseTo(Math.max(m.usaSavings, 0), 5);
    expect(byId["india-save"]).toBeCloseTo(Math.max(m.indiaSavings, 0), 5);
    expect(byId["india-invest"]).toBeCloseTo(m.indiaInvestUsd, 5);
    expect(byId["usa-invest"]).toBeCloseTo(m.usaInvest, 5);
  });
});

describe("expenseRate", () => {
  it("is spent / income as a percent, parallel to savingsRate", () => {
    const year = {
      items: [{ amount: 4000, category: "food" }],
      income: [{ amount: 10000 }],
      usaItems: [{ amount: 1000, category: "other" }],
      usaIncome: [{ amount: 5000 }],
      summary: { fxRate: 100 },
    };
    // India spent $40 + USA $1000 = $1040; income $100 + $5000 = $5100 → ~20.4%
    expect(expenseRate(year)).toBeCloseTo((40 + 1000) / (100 + 5000) * 100, 5);
    expect(savingsRate(year)).toBeTypeOf("number");
  });

  it("returns null when there is no income", () => {
    expect(
      expenseRate({
        items: [{ amount: 1000 }],
        income: [],
        usaItems: [],
        usaIncome: [],
        summary: { fxRate: 90 },
      })
    ).toBeNull();
  });
});

describe("insightNarrative", () => {
  it("asks for a prior year when none exists", () => {
    const state = {
      years: {
        2026: {
          items: [{ amount: 100, category: "other" }],
          summary: { fxRate: 90 },
        },
      },
    };
    expect(insightNarrative(state, "2026")).toMatch(/earlier year/i);
  });

  it("returns one short compared-with sentence", () => {
    const state = {
      years: {
        2025: {
          items: [{ amount: 9000, category: "shopping" }],
          income: [],
          usaItems: [{ amount: 1000, category: "other" }],
          usaIncome: [{ amount: 2000 }],
          summary: { fxRate: 90 },
        },
        2026: {
          items: [{ amount: 18000, category: "shopping" }],
          income: [],
          usaItems: [{ amount: 1000, category: "other" }],
          usaIncome: [{ amount: 2000 }],
          summary: { fxRate: 90 },
        },
      },
    };
    const line = insightNarrative(state, "2026");
    expect(line).toMatch(/^Compared with 2025,/);
    expect(line).toMatch(/India spend is up/);
    expect(line.split(".").filter(Boolean).length).toBeLessThanOrEqual(2);
  });
});
