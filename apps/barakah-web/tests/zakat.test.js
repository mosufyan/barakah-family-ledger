import { describe, expect, it } from "vitest";
import { yearMetrics } from "../src/calc.js";
import {
  ZAKAT_RATE,
  amountToUsd,
  defaultZakatCategories,
  lastNPriorYearIds,
  lastToLastPriorYearIds,
  mapInvestCategoryToZakat,
  previousYearId,
  priorYearsNetExInvestUsd,
  resolveZakatPriorYearIds,
  resolveZakatSheet,
  usdToDisplay,
  zakatDue,
} from "../src/zakat.js";

function yearStub({
  id = "2025",
  fx = 83.5,
  indiaIncomeInr = 0,
  indiaExpenseInr = 0,
  usaIncome = 0,
  usaExpense = 0,
  indiaInvestItems = [],
  usaInvestItems = [],
  zakatAssets = [],
} = {}) {
  return {
    id,
    label: id,
    items: indiaExpenseInr ? [{ amount: indiaExpenseInr, category: "other" }] : [],
    income: indiaIncomeInr ? [{ amount: indiaIncomeInr, category: "salary" }] : [],
    usaItems: usaExpense ? [{ amount: usaExpense, category: "other" }] : [],
    usaIncome: usaIncome ? [{ amount: usaIncome, category: "salary" }] : [],
    indiaInvestItems,
    usaInvestItems,
    zakatAssets,
    summary: { fxRate: fx },
  };
}

describe("zakat helpers", () => {
  it("uses 2.5% rate", () => {
    expect(ZAKAT_RATE).toBe(0.025);
    expect(zakatDue(31240.4)).toBe(781.01);
  });

  it("lists default zakatable categories", () => {
    expect(defaultZakatCategories().slice(0, 9).map((c) => c.id)).toEqual([
      "gold",
      "silver",
      "cash",
      "stocks",
      "mutual-funds",
      "bonds",
      "nps",
      "ppf",
      "pf",
    ]);
  });

  it("maps invest categories onto zakat buckets (gold/silver stay manual)", () => {
    expect(mapInvestCategoryToZakat("etf")).toBe("mutual-funds");
    expect(mapInvestCategoryToZakat("stocks")).toBe("stocks");
    expect(mapInvestCategoryToZakat("gold")).toBe(null);
    expect(mapInvestCategoryToZakat("silver")).toBe(null);
    expect(mapInvestCategoryToZakat("other")).toBe(null);
  });

  it("resolves previous calendar year id", () => {
    expect(previousYearId("2026")).toBe("2025");
  });

  it("sums net ex-invest across all years before the active year", () => {
    const y2024 = yearStub({
      id: "2024",
      fx: 80,
      usaIncome: 10000,
      usaExpense: 2000,
    });
    const y2025 = yearStub({
      id: "2025",
      fx: 80,
      usaIncome: 5000,
      usaExpense: 1000,
    });
    const y2026 = yearStub({ id: "2026", fx: 80 });
    // 2024 net 8000 + 2025 net 4000 = 12000; 2026 excluded
    expect(yearMetrics(y2024).net).toBe(8000);
    expect(yearMetrics(y2025).net).toBe(4000);
    expect(
      priorYearsNetExInvestUsd(
        { 2024: y2024, 2025: y2025, 2026: y2026 },
        "2026"
      )
    ).toBe(12000);
  });

  it("resolves saved prior-year picks (null=all, []=none, last N, last-to-last)", () => {
    const available = ["2023", "2024", "2025"];
    expect(resolveZakatPriorYearIds(null, available)).toEqual(available);
    expect(resolveZakatPriorYearIds(undefined, available)).toEqual(available);
    expect(resolveZakatPriorYearIds([], available)).toEqual([]);
    expect(resolveZakatPriorYearIds(["2024", "2099"], available)).toEqual(["2024"]);
    expect(lastNPriorYearIds(available, 2)).toEqual(["2024", "2025"]);
    expect(lastNPriorYearIds(available, 1)).toEqual(["2025"]);
    // Active 2026 with priors 2023–2025 → exclude 2025 → 2023, 2024
    expect(lastToLastPriorYearIds(available)).toEqual(["2023", "2024"]);
    // Active 2027 with priors 2024–2026 → exclude 2026 → 2024, 2025
    expect(lastToLastPriorYearIds(["2024", "2025", "2026"])).toEqual([
      "2024",
      "2025",
    ]);
    // Active 2026 with only 2024–2025 → exclude 2025 → 2024
    expect(lastToLastPriorYearIds(["2024", "2025"])).toEqual(["2024"]);
    expect(lastToLastPriorYearIds(["2025"])).toEqual([]);
  });

  it("converts amounts with FX", () => {
    expect(amountToUsd(8350, "INR", 83.5)).toBe(100);
    expect(amountToUsd(100, "USD", 83.5)).toBe(100);
    expect(usdToDisplay(100, "INR", 83.5)).toBe(8350);
    expect(usdToDisplay(100, "USD", 83.5)).toBe(100);
  });
});

describe("resolveZakatSheet (household)", () => {
  it("fills cash and investments from ALL prior years; gold/silver are not auto-filled from invest", () => {
    const y2024 = yearStub({
      id: "2024",
      fx: 80,
      usaIncome: 10000,
      usaExpense: 2000,
      usaInvestItems: [{ amount: 800, category: "stocks" }],
    });
    const prev = yearStub({
      id: "2025",
      fx: 80,
      indiaIncomeInr: 800000, // $10,000
      indiaExpenseInr: 160000, // $2,000
      usaIncome: 50000,
      usaExpense: 20000,
      indiaInvestItems: [
        { amount: 80000, category: "gold" }, // $1,000 — skipped (manual metal only)
        { amount: 40000, category: "stocks" }, // $500
        { amount: 16000, category: "other" }, // $200 → residual / Other investments
      ],
      usaInvestItems: [
        { amount: 1500, category: "stocks" },
        { amount: 500, category: "silver" }, // skipped
      ],
    });
    const m = yearMetrics(prev);
    // 2025: savings 38000; invest 3700; net=34300
    expect(m.net).toBe(34300);
    // 2024: income-expense 8000, invest 800 → net 7200
    expect(yearMetrics(y2024).net).toBe(7200);

    const sheet = resolveZakatSheet({
      year: yearStub({ id: "2026", fx: 83.5 }),
      previousYear: prev,
      priorYears: [y2024, prev],
      displayCurrency: "USD",
    });

    const cash = sheet.rows.find((r) => r.category === "cash");
    // 7200 + 34300
    expect(cash.amountUsd).toBe(41500);
    expect(cash.notes).toMatch(/earlier years/i);

    expect(sheet.rows.find((r) => r.category === "gold").amountUsd).toBe(0);
    expect(sheet.rows.find((r) => r.category === "silver").amountUsd).toBe(0);
    // stocks: 800 (2024) + 500 + 1500 (2025) = 2800
    expect(sheet.rows.find((r) => r.category === "stocks").amountUsd).toBe(2800);
    expect(sheet.rows.find((r) => r.category === "stocks").notes).toMatch(/across 2 earlier years/i);
    // only true "other" residual — gold/silver excluded
    expect(sheet.rows.find((r) => r.category === "investments").amountUsd).toBe(200);
    expect(sheet.prevNetExInvestUsd).toBe(41500);
    expect(sheet.investTotalUsd).toBe(3000); // 2800 mapped + 200 residual (no gold/silver)
  });

  it("lumps India+USA invest totals when there is no category breakdown", () => {
    const prev = yearStub({
      id: "2025",
      fx: 80,
      indiaIncomeInr: 80000,
      indiaExpenseInr: 0,
      indiaInvestItems: [{ amount: 160000, category: "other" }], // $2,000
      usaInvestItems: [{ amount: 3000, category: "other" }],
    });
    const sheet = resolveZakatSheet({
      year: yearStub({ id: "2026", fx: 80 }),
      previousYear: prev,
      priorYears: [prev],
    });
    const lump = sheet.rows.find((r) => r.category === "investments");
    expect(lump.amountUsd).toBe(5000);
    expect(lump.notes).toMatch(/USA and India/i);
    expect(sheet.investTotalUsd).toBe(5000);
  });

  it("displays amounts in INR when requested", () => {
    const prev = yearStub({
      id: "2025",
      fx: 80,
      usaIncome: 1000,
      usaExpense: 0,
    });
    const sheet = resolveZakatSheet({
      year: yearStub({ id: "2026", fx: 80 }),
      previousYear: prev,
      priorYears: [prev],
      displayCurrency: "INR",
    });
    // net = 1000 USD → ₹80,000 at fx 80
    const cash = sheet.rows.find((r) => r.category === "cash");
    expect(cash.amountUsd).toBe(1000);
    expect(cash.amount).toBe(80000);
    expect(sheet.due).toBe(zakatDue(1000) * 80);
  });

  it("includes manual assets with country/currency and converts to USD for totals", () => {
    const sheet = resolveZakatSheet({
      year: yearStub({
        id: "2026",
        fx: 80,
        zakatAssets: [
          {
            category: "gold",
            amount: 8000,
            currency: "INR",
            country: "IN",
            notes: "Tanishq",
            manual: true,
          },
          {
            category: "stocks",
            amount: 200,
            currency: "USD",
            country: "US",
            notes: "Brokerage",
            manual: true,
          },
        ],
      }),
      previousYear: null,
      displayCurrency: "USD",
    });
    expect(sheet.rows.find((r) => r.category === "gold")).toMatchObject({
      amountUsd: 100,
      manual: true,
      country: "IN",
      currency: "INR",
    });
    expect(sheet.rows.find((r) => r.category === "stocks").amountUsd).toBe(200);
    // cash auto 0 + gold 100 + stocks 200
    expect(sheet.totalUsd).toBe(300);
  });

  it("includes ALL manual rows of the same category (India + USA gold both count)", () => {
    const sheet = resolveZakatSheet({
      year: yearStub({
        id: "2026",
        fx: 80,
        zakatAssets: [
          {
            id: "gold-in",
            category: "gold",
            amount: 8000,
            currency: "INR",
            country: "IN",
            notes: "India jewelry",
            manual: true,
          },
          {
            id: "gold-us",
            category: "gold",
            amount: 500,
            currency: "USD",
            country: "US",
            notes: "USA coins",
            manual: true,
          },
        ],
      }),
      previousYear: null,
      displayCurrency: "USD",
    });
    const goldRows = sheet.rows.filter((r) => r.category === "gold" && r.manual);
    expect(goldRows).toHaveLength(2);
    expect(goldRows.map((r) => r.amountUsd).sort((a, b) => a - b)).toEqual([100, 500]);
    // cash auto 0 + gold IN 100 + gold US 500
    expect(sheet.totalUsd).toBe(600);
  });

  it("floors zakat due at 0 when the zakatable base is negative", () => {
    expect(zakatDue(-1000)).toBe(0);
    expect(zakatDue(0)).toBe(0);
    const sheet = resolveZakatSheet({
      year: yearStub({
        id: "2026",
        fx: 80,
        zakatAssets: [
          {
            id: "cash-neg",
            category: "cash",
            amount: -4000,
            currency: "USD",
            country: "US",
            manual: true,
          },
        ],
      }),
      previousYear: null,
    });
    expect(sheet.totalUsd).toBe(-4000);
    expect(sheet.dueUsd).toBe(0);
  });

  it("includes custom zakat categories", () => {
    const sheet = resolveZakatSheet({
      year: yearStub({ id: "2026" }),
      previousYear: null,
      customCategories: [{ id: "custom-crypto", label: "Crypto", color: "#8a5a44" }],
    });
    expect(sheet.rows.some((r) => r.category === "custom-crypto")).toBe(true);
  });

  it("handles missing previous year with zeros", () => {
    const sheet = resolveZakatSheet({
      year: yearStub({ id: "2024" }),
      previousYear: null,
    });
    expect(sheet.prevNetExInvestUsd).toBe(0);
    expect(sheet.totalUsd).toBe(0);
    expect(sheet.dueUsd).toBe(0);
  });

  it("treats a manual zero override as deleted (cash stays 0, does not restore auto)", () => {
    const prev = yearStub({
      id: "2025",
      fx: 80,
      usaIncome: 5000,
      usaExpense: 0,
    });
    const sheet = resolveZakatSheet({
      year: yearStub({
        id: "2026",
        fx: 80,
        zakatAssets: [
          {
            id: "z1",
            category: "cash",
            amount: 0,
            currency: "USD",
            country: "US",
            notes: "Cleared",
            manual: true,
          },
        ],
      }),
      previousYear: prev,
      priorYears: [prev],
    });
    const cash = sheet.rows.find((r) => r.category === "cash");
    expect(cash.amountUsd).toBe(0);
    expect(cash.manual).toBe(true);
  });

  it("uses only the selected prior years for cash and invest auto-fill", () => {
    const y2024 = yearStub({
      id: "2024",
      fx: 80,
      usaIncome: 10000,
      usaExpense: 2000,
      usaInvestItems: [{ amount: 800, category: "stocks" }],
    });
    const y2025 = yearStub({
      id: "2025",
      fx: 80,
      usaIncome: 5000,
      usaExpense: 1000,
      usaInvestItems: [{ amount: 300, category: "stocks" }],
    });
    // Only 2025 selected → cash = net ex-invest (5000−1000−300 = 3700), stocks 300
    // (2024 is available but not passed in priorYears)
    const sheet = resolveZakatSheet({
      year: yearStub({ id: "2026", fx: 80 }),
      previousYear: y2025,
      priorYears: [y2025],
    });
    expect(yearMetrics(y2025).net).toBe(3700);
    expect(sheet.prevNetExInvestUsd).toBe(3700);
    expect(sheet.rows.find((r) => r.category === "cash").amountUsd).toBe(3700);
    expect(sheet.rows.find((r) => r.category === "stocks").amountUsd).toBe(300);
    // Sanity: 2024 alone would have been 7200 net / 800 stocks — not included
    expect(yearMetrics(y2024).net).toBe(7200);
  });
});
