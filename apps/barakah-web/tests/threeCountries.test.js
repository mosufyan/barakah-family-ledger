import { describe, expect, it } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { barakahAsks, dailySums, freshBook } from "../src/daily/book.js";
import { applyDailySend } from "../src/daily/send.js";
import { dashboardFigures, ratesOf, totalFigures } from "../src/figures.js";
import { currenciesOf, homesOf, listFor } from "../src/homes.js";
import { topByCategory, topDrivers } from "../src/insights.js";
import { normalizeState } from "../src/model.js";
import { dashboardHtml, yearRatesHtml } from "../src/pages.js";
import { lineSymbol, lineTitle, monthSections } from "../src/yearList.js";

// A household with three countries: dollars, rupees and dirhams. Made-up numbers only.
const YEAR = "2026";
const wallet = (id, currency) => ({ id, name: id, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency, opening: 0, inNetWorth: true, archived: false });
const entry = (id, type, amount, wallet, category, date) => ({ id, type, amount, wallet, category, note: "", date });

function household() {
  const state = normalizeState(structuredClone(LEDGER));
  const base = state.years[YEAR];
  state.homes = ["US", "IN", "AE"];
  state.years = { [YEAR]: { ...base, items: [], income: [], usaItems: [], usaIncome: [], usaInvestItems: [], indiaInvestItems: [], rates: { AED: 3.67 } } };
  state.activeYear = YEAR;
  const book = freshBook();
  book.wallets = [wallet("chase", "USD"), wallet("hdfc", "INR"), wallet("emirates", "AED")];
  const rent = book.categories.find((c) => /rent/i.test(c.name))?.id ?? book.categories[0].id;
  const food = book.categories.find((c) => /grocer/i.test(c.name))?.id ?? book.categories[1].id;
  const salary = book.categories.find((c) => /salary/i.test(c.name))?.id ?? book.categories[2].id;
  book.entries = [
    entry("u1", "income", 9000, "chase", salary, `${YEAR}-03-01`), entry("u2", "expense", 2500, "chase", rent, `${YEAR}-03-02`), entry("u3", "expense", 300, "chase", food, `${YEAR}-03-05`),
    entry("i1", "expense", 20000, "hdfc", food, `${YEAR}-04-10`),
    entry("a1", "income", 15000, "emirates", salary, `${YEAR}-03-01`), entry("a2", "expense", 6000, "emirates", rent, `${YEAR}-03-03`), entry("a3", "expense", 450, "emirates", food, `${YEAR}-04-12`),
  ];
  const asks = barakahAsks(book, dailySums(book, { INR: 92, AED: 3.67 }, `${YEAR}-12-31`)).map((ask) => ({ ...ask, member: "m1", owner: true }));
  applyDailySend(state, { asks, auto: true });
  return state;
}

describe("a household with three countries", () => {
  const state = household();
  const year = state.years[YEAR];

  it("knows every country and every currency", () => {
    expect(homesOf(state)).toEqual(["US", "IN", "AE"]);
    expect(currenciesOf(state)).toEqual(["USD", "INR", "AED"]);
  });

  it("brings each country's Daily into its own Year lists, in its own money", () => {
    expect(listFor(year, "AE", "expense").reduce((s, x) => s + x.amount, 0)).toBe(6450);
    expect(listFor(year, "AE", "income").reduce((s, x) => s + x.amount, 0)).toBe(15000);
    expect(listFor(year, "IN", "expense").reduce((s, x) => s + x.amount, 0)).toBe(20000);
    expect(listFor(year, "US", "expense").reduce((s, x) => s + x.amount, 0)).toBe(2800);
  });

  it("lists each country by month, with Daily's icons and no month in the name", () => {
    const sections = monthSections(listFor(year, "AE", "expense"));
    expect(sections.map((s) => s.name)).toEqual([`April ${YEAR}`, `March ${YEAR}`]);
    for (const line of listFor(year, "AE", "expense")) {
      expect(lineTitle(line)).not.toMatch(/\d{4}/);
      expect(lineSymbol(line, line.category)).toMatch(/^[a-z.]+$/);
    }
  });

  it("shows a rate for every currency on the dashboard, and a figure for every home", () => {
    const rates = ratesOf(state, year);
    expect(rates.map((r) => r.currency)).toEqual(["INR", "AED"]);
    expect(rates.find((r) => r.currency === "AED").rate).toBe(3.67);
    const html = yearRatesHtml({ year: YEAR, rates, note: "", locked: false, buttons: "" });
    expect(html).toContain('id="fx-rate"');
    expect(html).toContain('id="rate-AED"');
    expect(totalFigures(state, YEAR).homes.map((h) => h.id)).toEqual(["US", "IN", "AE"]);
    const figures = dashboardFigures(state, YEAR, "USD");
    expect(Object.keys(figures.biggestBy)).toEqual(["US", "IN", "AE"]);
    expect(figures.history.at(-1).homes).toHaveProperty("AE");
    expect(dashboardHtml({ top: { years: [YEAR], year: YEAR }, home: "both", unit: "$", years: "", figures, giving: [], listed: "AE", has: {} })).toContain("UAE");
  });

  it("leaves rent out of the biggest entries, in every country", () => {
    for (const country of ["US", "AE"]) {
      const shown = topByCategory(year, country);
      expect(shown.length).toBeGreaterThan(0);
      expect(shown.every((d) => !/rent/i.test(d.name))).toBe(true);
      expect(topDrivers(year, 5, country)[0].label).toMatch(/rent/i);
    }
  });
});
