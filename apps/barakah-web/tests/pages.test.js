import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { dashboardFigures, totalFigures } from "../src/figures.js";
import { activityList } from "../src/activity.js";
import { activityHtml, dashboardHtml, pageTop, statRow, yearRatesHtml } from "../src/pages.js";

const css = readFileSync(new URL("../src/pages.css", import.meta.url), "utf8");
const number = (text) => Number(text.replace(/[^0-9.-]/g, ""));
const add = (rows) => rows.reduce((total, r) => total + r.amount, 0);
const top = { years: ["2025", "2026"], year: "2026" };

/** The same figures every run, so a failure can be repeated. */
function dice(seed) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function randomYear(roll, id) {
  const categories = ["groceries", "travel", "zakat", "sadaqah", "mosque", "education", "nonsense"];
  const lines = (most) => Array.from({ length: Math.floor(roll() * 9) }, (_, i) => ({
    id: `${id}-${i}`, label: `Line ${i}`, category: categories[Math.floor(roll() * categories.length)], amount: Math.round(roll() * most * 100) / 100,
  }));
  return {
    id, label: id, summary: { fxRate: Math.round((60 + roll() * 40) * 100) / 100 },
    items: lines(500000), income: lines(900000), usaItems: lines(9000), usaIncome: lines(20000),
    indiaInvestItems: lines(90000), usaInvestItems: lines(4000), indiaFixedItems: [], usaFixedItems: [],
  };
}
const randomState = (roll) => ({ activeYear: "2026", audit: [], customCategories: {}, years: { 2025: randomYear(roll, "2025"), 2026: randomYear(roll, "2026") } });

describe("figures on the Dashboard and Total", () => {
  it("match an independent sum in 1,000 random ledgers", () => {
    const roll = dice(20261221);
    for (let round = 0; round < 1000; round += 1) {
      const state = randomState(roll);
      const y = state.years["2026"];
      const fx = y.summary.fxRate;
      const f = dashboardFigures(state, "2026", "USD");
      const total = totalFigures(state, "2026");
      const income = add(y.usaIncome) + add(y.income) / fx;
      const spent = add(y.usaItems) + add(y.items) / fx;
      const invested = add(y.usaInvestItems) + add(y.indiaInvestItems) / fx;
      const at = (id) => number(f.totals.find((s) => s.id === id).value);
      // Family shows whole dollars, so each figure is within half a dollar of the exact sum.
      const near = (got, want, what) => expect(Math.abs(got - want), `round ${round}, ${what}: ${got} and ${want}`).toBeLessThanOrEqual(0.531);
      near(at("income"), income, "income");
      near(at("expenses"), spent, "expenses");
      near(at("savings"), income - spent, "savings");
      near(at("investments"), invested, "investments");
      near(at("net"), income - spent - invested, "left");
      near(number(total.net), income - spent - invested, "left on Total");
      expect(number(total.net), `round ${round}`).toBe(at("net"));
      expect(number(total.homes.find((h) => h.id === "US").expenses) - add(y.usaItems)).toSatisfy((d) => Math.abs(d) <= 0.5);
      expect(number(total.homes.find((h) => h.id === "IN").income) - add(y.income)).toSatisfy((d) => Math.abs(d) <= 0.5);
    }
  });

  it("add up to the same in rupees", () => {
    const roll = dice(7);
    for (let round = 0; round < 200; round += 1) {
      const state = randomState(roll);
      const f = dashboardFigures(state, "2026", "INR");
      const [net, income, expenses, savings, investments] = f.totals.map((s) => number(s.value));
      expect(Math.abs(income - expenses - savings), `round ${round}`).toBeLessThan(4);
      expect(Math.abs(savings - investments - net), `round ${round}`).toBeLessThan(4);
    }
  });
});

describe("pages in the iPhone's look", () => {
  const roll = dice(3);
  const state = randomState(roll);
  const dashboard = (home) => dashboardHtml({
    top, home, unit: "$", years: "<section>years</section>", figures: { ...dashboardFigures(state, "2026", "USD"), biggestBy: { IN: [{ name: "<b>Rent</b>", symbol: "x", color: "#123456", lines: [{ name: "<b>May</b>", value: "$5" }, { name: "<b>June</b>", value: "$4" }] }] } },
    giving: [{ id: "donations", label: "Donations", value: "$10", change: null, upIsGood: true }],
    listed: "IN",
    has: { alloc: true, wealth: true, spend: true },
  });

  it("shows both homes, or one of them", () => {
    const both = dashboard("both");
    for (const words of ["This year", "Out of everything earned", "Giving rate", "Donations", "Savings over the years", "years"]) expect(both).toContain(words);
    const usa = dashboard("US");
    expect(usa).toMatch(/Kept in the USA|Spent beyond income in the USA/);
    expect(usa).not.toContain("Most spent in India");
    expect(dashboard("IN")).not.toContain("Most spent in the USA");
  });

  it("never lets a name become part of the page", () => {
    expect(dashboard("both")).toContain("&lt;b&gt;Rent");
    expect(dashboard("both")).not.toContain("<b>");
    const events = [{ at: "2026-12-21T10:00:00Z", message: "Added <img src=x>" }];
    expect(activityHtml({ top, all: activityList({ audit: events, role: "owner" }) })).not.toContain("<img");
    expect(pageTop({ years: ['"><script>'], year: "", title: "T" })).not.toContain("<script>");
  });

  it("colours a rise in spending as poor and a rise in income as good", () => {
    expect(statRow({ id: "expenses", label: "Expenses", value: "$1", change: 18, upIsGood: false })).toContain("is-poor");
    expect(statRow({ id: "income", label: "Income", value: "$1", change: 18, upIsGood: true })).toContain("is-good");
    expect(statRow({ id: "income", label: "Income", value: "$1", change: 0.4, upIsGood: true })).toContain("Same as last year");
  });

  it("opens the matching list from income, expenses and investments", () => {
    expect(statRow({ id: "usa-expenses", label: "Expenses", value: "$1", change: null }, "US", true)).toMatch(/data-type="expense" data-home="US"/);
    expect(statRow({ id: "zakat", label: "Zakat", value: "$1", change: null }, "both", true)).not.toContain("<button");
  });

  it("locks the year's rate for a viewer, on the Year page", () => {
    const html = yearRatesHtml({ year: "2026", rates: totalFigures(state, "2026").rates, note: "", buttons: "", locked: true });
    expect(html).toContain("Rates for 2026");
    expect(html).toMatch(/data-summary="fxRate"[^>]* disabled/);
    const page = pageTop({ ...top, locked: true, look: "plain", title: "Year" });
    for (const action of ["add-year", "delete-year", "reset"]) expect(page).toMatch(new RegExp(`data-action="${action}" disabled`));
  });

  it("lists changes by day, newest first, with broken dates left out", () => {
    const now = new Date(2026, 11, 21, 12);
    const html = activityHtml({ top, now, all: activityList({ role: "owner", audit: [
      { at: new Date(2026, 11, 20, 9).toISOString(), message: "Deleted usa-expense" },
      { at: new Date(2026, 11, 21, 9).toISOString(), message: "Added a line" },
      { at: "not a date", message: "Lost" },
    ] }) });
    expect(html.indexOf("Today")).toBeLessThan(html.indexOf("Yesterday"));
    expect(html).toContain("Deleted USA expense");
    expect(html).not.toContain("Lost");
  });

  it("keeps the menu at the bottom on phones and grows on very large screens", () => {
    expect(css).toMatch(/max-width: 860px[\s\S]*\.tabs \{ position: fixed/);
    expect(css).toMatch(/min-width: 3400px\) \{ html \{ font-size: 187\.5%/);
  });
});
