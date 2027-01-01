import { describe, expect, it } from "vitest";
import { dailySums, freshBook } from "../src/daily/book.js";
import { ratesWords } from "../src/daily/views.js";
import { dashboardFigures } from "../src/figures.js";
import { fixedRates } from "../src/homes.js";
import { topByCategory } from "../src/insights.js";
import { normalizeState } from "../src/model.js";

const withRates = (now, months, years) => Object.defineProperties({ ...now }, { months: { value: months, enumerable: false }, years: { value: years, enumerable: false } });
const wallet = (id, currency, opening = 0, kind = "spending") => ({ id, name: id, kind, icon: "creditcard.fill", color: "#3D7A9A", currency, opening, inNetWorth: true, archived: false });
const ledger = (more = {}) => normalizeState({ activeYear: "2026", homes: ["US", "IN"], years: {
  2024: { id: "2024", label: "2024", summary: { fxRate: 84 } },
  2025: { id: "2025", label: "2025", summary: { fxRate: 80 } },
  2026: { id: "2026", label: "2026", summary: { fxRate: 90 }, ...more },
} });

describe("the rate set for a year in Family, in Daily", () => {
  it("takes every year up to this one, never a year still to come", () => {
    expect(fixedRates(ledger(), 2026)).toEqual({ 2024: { INR: 84 }, 2025: { INR: 80 }, 2026: { INR: 90 } });
    expect(fixedRates(ledger({ fxFrozen: true }), 2026)[2026]).toEqual({ INR: 90 });
    expect(fixedRates(ledger({ fxFrozen: true }), 2025)[2026]).toBeUndefined();
  });
  it("leaves out currencies the household does not use, and rates that are not real", () => {
    expect(fixedRates({ homes: ["US"], years: { 2025: { summary: { fxRate: 88 }, rates: { AED: 3.67 } } } }, 2026)).toEqual({});
    expect(fixedRates({ homes: ["US", "AE"], years: { 2025: { summary: {}, rates: { AED: 3.67 } }, 2024: { rates: { AED: 0 } } } }, 2026)).toEqual({ 2025: { AED: 3.67 } });
    expect(fixedRates(null, 2026)).toEqual({});
  });

  const book = freshBook();
  book.wallets.push(wallet("us", "USD"), wallet("in", "INR", 24000));
  for (const [id, date] of [["a", "2025-03-10"], ["b", "2024-05-10"], ["c", "2026-03-10"], ["d", "2026-12-05"]]) {
    book.entries.push({ id, type: "expense", amount: 8000, wallet: "in", category: book.settings.expenseCategory, note: "", date });
  }
  const months = { "2025-03": { INR: 100 }, "2024-05": { INR: 100 }, "2026-03": { INR: 100 } };
  const rates = withRates({ INR: 50 }, months, { 2025: { INR: 80 }, 2024: { INR: 84 } });
  const spent = (sums, start, end) => sums.totals(sums.entriesIn({ start, end })).expenses;

  it("adds up a year at its own rate, other ended months at their average and today at today's", () => {
    const sums = dailySums(book, rates, "2026-12-21");
    expect(spent(sums, "2025-01-01", "2025-12-31")).toBeCloseTo(100, 6);
    expect(spent(sums, "2024-01-01", "2024-12-31")).toBeCloseTo(8000 / 84, 6);
    expect(spent(sums, "2026-03-01", "2026-03-31")).toBeCloseTo(80, 6);
    expect(spent(sums, "2026-12-01", "2026-12-31")).toBeCloseTo(160, 6);
  });
  it("never moves a balance, net worth or one country's own money", () => {
    const moved = structuredClone(book);
    moved.entries.push({ id: "t", type: "transfer", amount: 10, wallet: "us", to: "in", category: "", note: "", date: "2025-03-12" });
    const [on, off] = [rates, withRates({ INR: 50 }, months, {})].map((r) => dailySums(moved, r, "2026-12-21"));
    expect([...on.balances()]).toEqual([...off.balances()]);
    expect(on.netWorth()).toBe(off.netWorth());
    const home = dailySums(book, rates, "2026-12-21", "IN");
    expect(spent(home, "2025-01-01", "2025-12-31")).toBe(8000);
  });
  it("says only the rate of the year on the screen", () => {
    expect(ratesWords(rates, ["INR"], ["2025"], 2026)).toBe("1 USD = ₹80 INR in 2025, as set in Currencies and rates.");
    expect(ratesWords(rates, ["INR"], ["2024"], 2026)).toBe("1 USD = ₹84 INR in 2024, as set in Currencies and rates.");
    expect(ratesWords(rates, ["INR"], ["2026"], 2026)).toBe("1 USD = ₹50 INR today. A month that has ended uses its own average.");
    expect(ratesWords(rates, ["INR"], ["2026"], 2026, true)).toBe("1 USD = ₹50 INR today.");
  });
  it("says today's for a year that follows it, and a year's own once it is over", () => {
    const same = withRates({ INR: 50 }, {}, { 2026: { INR: 50 } });
    expect(ratesWords(same, ["INR"], [2026], 2026)).toBe("1 USD = ₹50 INR today.");
    expect(ratesWords(same, ["INR"], [2026], 2027)).toBe("1 USD = ₹50 INR in 2026, as set in Currencies and rates.");
  });
  it("says both years for a month that runs across them, and a currency nobody set", () => {
    expect(ratesWords(rates, ["INR"], ["2024", "2025"], 2026)).toBe("1 USD = ₹80 INR in 2025, as set in Currencies and rates. 1 USD = ₹84 INR in 2024, as set in Currencies and rates.");
    expect(ratesWords(withRates({ INR: 50, EUR: 0.9 }, {}, { 2025: { INR: 80 } }), ["INR", "EUR"], ["2025"], 2026)).toBe("1 USD = ₹80 INR in 2025, as set in Currencies and rates. 1 USD = €0.9 EUR today. A month that has ended uses its own average.");
  });
});

describe("the biggest of each category", () => {
  const line = (cat, month, amount) => ({ id: `daily-us-expense-${cat}-2026-${month}-m1`, period: `2026-${month}`, label: cat, group: cat === "Rent" ? "Housing" : "Life", tint: "#E0664C", category: "other", amount });
  const state = ledger({ usaItems: [line("Rent", "01", 2000), line("Food", "01", 300), line("Food", "02", 500), line("Food", "03", 400), line("Food", "04", 100), line("Fuel", "05", 450), line("Empty", "05", 0)] });
  it("puts the category with the biggest line first, three lines each, without rent", () => {
    const list = topByCategory(state.years[2026], "US");
    expect(list.map((c) => c.name)).toEqual(["Food", "Fuel"]);
    expect(list[0].lines.map((x) => x.amount)).toEqual([500, 400, 300]);
    expect(list[0].lines[0].name).toBe("February 2026");
  });
  it("reaches both apps in the chosen money", () => {
    const f = dashboardFigures(state, "2026", "USD");
    expect(f.biggestBy.US[0]).toMatchObject({ name: "Food", lines: [{ name: "February 2026", value: "$500" }, { value: "$400" }, { value: "$300" }] });
    expect(f.biggestBy.IN).toEqual([]);
  });
});
