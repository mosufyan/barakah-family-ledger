import { describe, expect, it } from "vitest";
import {
  deriveSavings,
  inr,
  pct,
  resolveGivingCategory,
  sum,
  txnBalance,
  usd,
  yearMetrics,
} from "../src/calc.js";

describe("sum", () => {
  it("sums item amounts and ignores invalid values", () => {
    expect(sum([{ amount: 10 }, { amount: "5" }, { amount: null }, {}])).toBe(15);
  });
});

describe("money formatters", () => {
  it("formats INR and USD", () => {
    expect(inr(1000)).toContain("₹");
    expect(usd(12.5)).toBe("$12.50");
  });

  it("formats percentages", () => {
    expect(pct(25, 100)).toBe("25.0%");
    expect(pct(1, 0)).toBe("0%");
  });
});

describe("txnBalance", () => {
  it("labels expense vs income nets", () => {
    expect(txnBalance(100, 40)).toMatchObject({ kind: "expense", amount: 60 });
    expect(txnBalance(40, 100)).toMatchObject({ kind: "income", amount: 60 });
    expect(txnBalance(50, 50).kind).toBe("balanced");
  });
});

describe("deriveSavings / yearMetrics", () => {
  it("derives total and net savings from income − expenses", () => {
    const { totalSavings, netSavingsExInvest } = deriveSavings({
      indiaIncomeUsd: 200,
      indiaExpensesUsd: 50,
      usaIncomeUsd: 100,
      usaExpensesUsd: 30,
      indiaInvestUsd: 20,
      usaInvest: 10,
    });
    // (200-50) + (100-30) = 220; net 220-20-10 = 190
    expect(totalSavings).toBe(220);
    expect(netSavingsExInvest).toBe(190);
  });

  it("computes year metrics from items and summary", () => {
    const m = yearMetrics({
      items: [
        { amount: 9300, category: "shopping" },
        { amount: 930, category: "zakat" },
      ],
      income: [{ amount: 1000 }],
      usaItems: [{ amount: 40, category: "other" }],
      usaIncome: [{ amount: 80 }],
      summary: {
        fxRate: 93,
        usaSavingsWithoutIndiaZakat: 0,
        indiaSavings: 0,
      },
    });
    expect(m.fx).toBe(93);
    expect(m.indiaInr).toBe(10230);
    expect(m.indiaUsd).toBeCloseTo(110, 5);
    expect(m.usa).toBe(40);
    expect(m.zakatInr).toBe(930);
    expect(m.zakatUsd).toBeCloseTo(10, 5);
    // India income USD rounded in metrics: 1000/93 → ~10.75; expenses 110; USA 80−40
    expect(m.savings).toBeCloseTo(Number((1000 / 93).toFixed(2)) - 110 + 80 - 40, 5);
  });

  it("rolls USA zakat and sadaqah into giving totals", () => {
    const m = yearMetrics({
      items: [{ amount: 930, category: "zakat" }],
      usaItems: [
        { amount: 25, category: "zakat" },
        { amount: 15, category: "sadaqah" },
      ],
      summary: { fxRate: 93 },
    });
    expect(m.zakatUsd).toBeCloseTo(10 + 25, 5);
    expect(m.sadaqahUsd).toBe(15);
    expect(m.givingUsd).toBeCloseTo(50, 5);
  });

  it("includes mosque and fitrah in giving total", () => {
    const m = yearMetrics({
      items: [
        { amount: 930, category: "mosque" },
        { amount: 465, category: "fitrah" },
      ],
      usaItems: [{ amount: 20, category: "mosque" }],
      summary: { fxRate: 93 },
    });
    expect(m.mosqueUsd).toBeCloseTo(10 + 20, 5);
    expect(m.fitrahUsd).toBeCloseTo(5, 5);
    expect(m.givingUsd).toBeCloseTo(35, 5);
  });

  it("includes donations in giving total", () => {
    const m = yearMetrics({
      items: [{ amount: 1860, category: "donations", label: "School fund" }],
      usaItems: [
        { amount: 40, category: "donation", label: "Red Cross" },
        { amount: 10, category: "other", label: "Charity drive" },
      ],
      summary: { fxRate: 93 },
    });
    expect(m.donationsUsd).toBeCloseTo(20 + 40 + 10, 5);
    expect(m.givingUsd).toBeCloseTo(70, 5);
  });

  it("picks up mask/fitra aliases and India expense labels", () => {
    expect(resolveGivingCategory({ category: "mask", label: "Friday" })).toBe("mosque");
    expect(resolveGivingCategory({ category: "maask", label: "x" })).toBe("mosque");
    expect(resolveGivingCategory({ category: "fitra", label: "x" })).toBe("fitrah");
    expect(resolveGivingCategory({ category: "donations", label: "x" })).toBe("donations");
    expect(resolveGivingCategory({ category: "other", label: "Mosque donation" })).toBe(
      "mosque"
    );
    expect(resolveGivingCategory({ category: "other", label: "Fitra 2026" })).toBe("fitrah");
    expect(resolveGivingCategory({ category: "other", label: "Annual donation" })).toBe(
      "donations"
    );

    const m = yearMetrics({
      items: [
        { amount: 1860, category: "mask", label: "Mask" },
        { amount: 930, category: "other", label: "Fitrah" },
        { amount: 465, category: "sadaqah", label: "Sadaqah" },
        { amount: 930, category: "zakat", label: "Zakat" },
      ],
      summary: { fxRate: 93 },
    });
    expect(m.mosqueUsd).toBeCloseTo(20, 5);
    expect(m.fitrahUsd).toBeCloseTo(10, 5);
    expect(m.sadaqahUsd).toBeCloseTo(5, 5);
    expect(m.zakatUsd).toBeCloseTo(10, 5);
    expect(m.givingUsd).toBeCloseTo(45, 5);
  });

});

