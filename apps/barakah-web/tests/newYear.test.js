import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseCustomCategoryForm } from "../src/categories.js";
import { moneyIn } from "../src/calc.js";
import { MONEY } from "../src/countries.js";
import { applyDailySend } from "../src/daily/send.js";
import { defaultFxForYear, finishedYearRate } from "../src/fx.js";
import { copyTxnLines, normalizeState, normalizeYear, yearAfter } from "../src/model.js";
import { emptyYear } from "../src/seed.js";
import { ZAKAT_CATEGORIES } from "../src/zakat.js";

beforeEach(() => vi.useFakeTimers({ now: new Date("2026-12-30T12:00:00Z") }));
afterEach(() => vi.useRealTimers());

const rules = { nisab: "silver", standard: "rounded", pricePerGram: 1.1, pricedOn: "2026-03-01", longTerm: 25, solar: true, due: { calendar: "islamic", month: 9, day: 1 } };

describe("a new year keeps the household's zakat rules", () => {
  it("carries every choice, and asks for the price again", () => {
    const next = normalizeYear(yearAfter("2027", { ...emptyYear(2026, 95.9), zakatRules: rules }), "2027");
    expect(next.zakatRules).toEqual({ ...rules, pricePerGram: 0, pricedOn: "" });
  });
  it("does not share the choices with the earlier year", () => {
    const prev = { ...emptyYear(2026, 95.9), zakatRules: structuredClone(rules) };
    yearAfter("2027", prev).zakatRules.due.month = 1;
    expect(prev.zakatRules).toEqual(rules);
  });
  it("adds none when none were made", () => {
    expect(yearAfter("2027", emptyYear(2026)).zakatRules).toBeUndefined();
    expect(yearAfter("2027", null).zakatRules).toBeUndefined();
  });
});

describe("the rate of a newly added year", () => {
  it("is that year's own when the year is finished", () => {
    const latest = emptyYear(2026, 95.9);
    expect(yearAfter("2025", latest).summary.fxRate).toBe(88.68);
    expect(yearAfter("2025", emptyYear(2024)).summary.fxRate).toBe(88.68);
    expect(yearAfter("2025", null).summary.fxRate).toBe(88.68);
    expect(yearAfter("2023", latest).summary.fxRate).toBe(83.08);
    expect(yearAfter("2000", latest).summary.fxRate).toBe(46.83);
  });
  it("starts from the latest one when the year is still open", () => {
    expect(yearAfter("2027", emptyYear(2026, 95.9)).summary.fxRate).toBe(95.9);
    expect(yearAfter("2026", emptyYear(2025)).summary.fxRate).toBe(88.68);
  });
  it("is right when Daily makes the year", () => {
    const state = normalizeState({ activeYear: "2026", years: { 2026: emptyYear(2026, 95.9) } });
    const ask = { member: "m1", owner: true, replaceTyped: true, country: "IN", type: "income", period: "2025-03", lines: [{ category: "salary", name: "Salary", amount: 8868 }] };
    expect(applyDailySend(state, { asks: [ask] })).toMatchObject({ ok: true });
    expect(state.years["2025"].summary.fxRate).toBe(88.68);
  });
  it("knows every finished year from 2000, and no open one", () => {
    for (let y = 2000; y < 2026; y++) expect(finishedYearRate(y)).toBeGreaterThan(35);
    expect(finishedYearRate(2026)).toBeNull();
    vi.setSystemTime(new Date("2027-01-02T12:00:00Z"));
    expect(finishedYearRate(2026)).toBe(94.25);
    expect(finishedYearRate(2027)).toBeNull();
  });
  it("never changes a year that is already there", () => {
    const state = normalizeState({ activeYear: "2023", years: { 2023: emptyYear(2023, 95.5), 2022: { ...emptyYear(2022), summary: {} } } });
    expect(state.years["2023"].summary.fxRate).toBe(95.5);
    expect(state.years["2022"].summary.fxRate).toBe(90);
    expect(defaultFxForYear(2023)).toBe(90);
  });
});

describe("lines copied into another year", () => {
  const from = { id: "d1", label: "Groceries, December 2026", amount: 300, category: "groceries", period: "2026-12", source: { entry: "e1", amount: 300, date: "2026-12-04" } };
  it("leave the month they came from behind", () => {
    const [line] = copyTxnLines([from], { includeAmounts: true });
    expect(line.label).toBe("Groceries, December");
    expect(line.period).toBeUndefined();
    expect(line.source).toBeUndefined();
    expect(line.amount).toBe(300);
  });
  it("keep a name that only looks like a month", () => {
    expect(copyTxnLines([{ ...from, period: undefined, label: "School fees, June 2026" }])[0].label).toBe("School fees, June 2026");
  });
});

describe("a new household", () => {
  it("starts on the current year", () => {
    vi.setSystemTime(new Date("2027-06-01T12:00:00Z"));
    const state = normalizeState({});
    expect(Object.keys(state.years)).toEqual(["2025", "2026", "2027"]);
    expect(state.activeYear).toBe("2027");
    expect(state.years["2026"].summary.fxRate).toBe(94.25);
  });
  it("leaves the years of a household that has some", () => {
    vi.setSystemTime(new Date("2027-06-01T12:00:00Z"));
    const state = normalizeState({ activeYear: "2025", years: { 2025: emptyYear(2025) } });
    expect(Object.keys(state.years)).toEqual(["2025"]);
    expect(state.activeYear).toBe("2025");
  });
});

describe("a household's own zakat category", () => {
  it("cannot repeat one that is there", () => {
    for (const label of [...ZAKAT_CATEGORIES.map((c) => c.label), "Investments", "credit cards", "CRYPTO"])
      expect(parseCustomCategoryForm({ type: "zakat", label }), label).toMatchObject({ ok: false, error: "That category already exists" });
  });
  it("can be anything else", () => expect(parseCustomCategoryForm({ type: "zakat", label: "Camels" }).ok).toBe(true));
});

describe("money in Family", () => {
  it("shows the decimals each currency has", () => {
    expect(moneyIn("KWD")(12.345)).toMatch(/12\.345$/);
    expect(moneyIn("JPY")(1234.56)).toMatch(/1,235$/);
    expect(moneyIn("USD")(12.345)).toBe("$12.35");
    expect(moneyIn("USD")(95000.00000001)).toBe("$95,000");
    expect(moneyIn("INR")(-1234567.5)).toBe("-₹12,34,567.50");
    expect(moneyIn("JPY")(-0.2)).not.toContain("-");
  });
  it("puts a space after every money name", () => {
    expect(moneyIn("XOF")(5000)).toBe("F\u00a0CFA\u00a05,000");
    for (const { symbol } of MONEY.values()) expect(symbol).not.toContain("_");
  });
});
