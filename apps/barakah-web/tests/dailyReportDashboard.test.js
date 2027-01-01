import { describe, expect, it } from "vitest";
import { expenseRate, givingRate, investRate, savingsRate } from "../src/insights.js";
import { homeMetrics, yearMetrics } from "../src/calc.js";
import { barakahAsks, dailySums, freshBook } from "../src/daily/book.js";
import { applyDailySend } from "../src/daily/send.js";
import { reportFigures, reportPage, reportPicture, reportSheets } from "../src/daily/report.js";
import { buildExcelSheets } from "../src/exportFormats.js";
import { dashboardFigures } from "../src/figures.js";
import { normalizeState } from "../src/model.js";
import { buildPdfHtml, normalizePdfSections, PDF_PRESETS, PDF_SECTION_KEYS } from "../src/pdfReport.js";

/** A made-up person with money in three countries, and the household it is sent to. */
const TODAY = "2026-12-31", YEAR = { start: "2026-01-01", end: "2026-12-31" };
const RATES = { USD: 1, INR: 90, AED: 3.6725 };
const wallet = (id, name, kind, currency, country) => ({ id, name, kind, currency, country, icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false });
function person() {
  const book = freshBook();
  book.settings.currency = "USD";
  book.wallets = [wallet("us", "Checking", "spending", "USD", "US"), wallet("fund", "Index fund", "investing", "USD", "US"), wallet("in", "Hyderabad", "spending", "INR", "IN"), wallet("gold", "Gold", "investing", "INR", "IN"), wallet("ae", "Dubai", "spending", "AED", "AE")];
  let n = 0;
  const add = (type, amount, from, category, date, more = {}) => book.entries.push({ id: `e${n++}`, type, amount, wallet: from, category, date, note: "", ...more });
  for (const y of [2025, 2026]) for (const m of ["02", "06", "11"]) {
    add("income", 5000 + y - 2020, "us", "salary", `${y}-${m}-01`);
    add("income", 45000, "in", "income", `${y}-${m}-02`);
    add("expense", 1500, "us", "rent", `${y}-${m}-03`);
    add("expense", 321.45, "us", "groceries", `${y}-${m}-04`);
    add("expense", 9000, "in", "sadaqah", `${y}-${m}-05`);
    add("expense", 12000, "in", "qurbani", `${y}-${m}-06`);
    add("expense", 110.25, "ae", "restaurant", `${y}-${m}-07`);
    add("expense", 75, "us", "mosque", `${y}-${m}-08`);
    add("expense", 250, "us", "zakat", `${y}-${m}-09`);
    add("transfer", 400, "us", "transfer", `${y}-${m}-10`, { to: "fund" });
    add("transfer", 5000, "in", "transfer", `${y}-${m}-10`, { to: "gold" });
    // From one investment to another invests nothing new.
    add("transfer", 50, "fund", "transfer", `${y}-${m}-11`, { to: "gold", toAmount: 4500 });
  }
  return book;
}
const figures = (country = "", only = []) => reportFigures(person(), RATES, TODAY, YEAR, country, { only });
function family() {
  const years = Object.fromEntries(["2025", "2026"].map((id) => [id, { id, label: id, summary: { fxRate: 90 }, rates: { AED: 3.6725 } }]));
  const state = normalizeState({ homes: ["US", "IN", "AE"], years, activeYear: "2026" });
  const book = person();
  applyDailySend(state, { auto: true, asks: barakahAsks(book, dailySums(book, RATES, TODAY)).map((x) => ({ ...x, member: "ab12cd34ef56", owner: true })) });
  return state;
}

describe("Daily's report beside Family's Dashboard", () => {
  it("has the same totals, rates, giving and countries as Family, once Daily is sent there", () => {
    const [f, state] = [figures(), family()];
    const year = state.years["2026"], m = yearMetrics(year);
    expect(m.incomePool).toBeGreaterThan(15000);
    for (const [mine, theirs] of [[f.view.income, m.incomePool], [f.view.expenses, m.spendPool], [f.view.saved, m.savings], [f.view.invested, m.investPool], [f.view.left, m.net], [f.view.given, m.givingUsd]]) expect(mine).toBeCloseTo(theirs, 1);
    for (const [id, rate] of [["savings", savingsRate], ["expense", expenseRate], ["invest", investRate], ["giving", givingRate]]) expect(f.view.rates[id], id).toBeCloseTo(rate(year), 2);
    for (const id of ["zakat", "sadaqah", "mosque", "fitrah", "donations"]) expect(f.view.giving[id], id).toBeCloseTo(m[`${id}Usd`], 1);
    for (const home of f.view.homes) {
      const theirs = homeMetrics(m, home.country);
      for (const [mine, other] of [[home.income, theirs.incomeUsd], [home.expenses, theirs.expenseUsd], [home.invested, theirs.investUsd]]) expect(mine, home.country).toBeCloseTo(other, 1);
    }
    const history = dashboardFigures(state, "2026", "USD").history;
    expect(f.years.map((y) => y.year)).toEqual(history.map((y) => Number(y.year)));
    f.years.forEach((y, i) => { expect(y.saved).toBeCloseTo(history[i].saved, 1); expect(y.invested).toBeCloseTo(history[i].invested, 1); });
  });

  it("shows every card of the Dashboard, for each country, and no longer says what was moved to savings", () => {
    const f = figures();
    const all = [reportPicture(f, { mode: "full", wallets: true }).svg, reportPage(f, { wallets: true })];
    for (const text of all) {
      for (const words of ["Out of everything earned", "Savings rate", "Expense rate", "Investment rate", "Giving rate", "Giving", "Mosque", "Where money goes", "Spending by country", "Wealth mix", "Year by year", "Savings over the years",
        ...["the USA", "India", "the UAE"].flatMap((x) => [`Most spent in ${x}`, `Biggest in ${x}, by category`])]) expect(text, words).toContain(words);
      expect(text).not.toMatch(/Moved to savings/i);
    }
    expect(JSON.stringify(reportSheets(f, { wallets: true }))).not.toMatch(/Moved to savings/i);
    const one = reportPicture(figures("IN"), { mode: "full" }).svg;
    expect(one).toContain("Savings rate");
    expect(one).not.toMatch(/Spending by country|the USA/);
  });

  it("leaves out each part that is turned off, and nothing else", () => {
    const f = figures();
    const words = { rates: "Giving rate", countries: "Spending by country", wallets: "Hyderabad", worth: "Net worth", list: "<th>Date</th>" };
    const on = { rates: true, countries: true, budget: true, wallets: true, worth: true, list: true };
    for (const [part, said] of Object.entries(words)) {
      expect(reportPage(f, on), part).toContain(said);
      const without = reportPage(f, { ...on, [part]: false });
      expect(without, part).not.toContain(said);
      for (const [other, text] of Object.entries(words)) if (other !== part) expect(without, `${other} without ${part}`).toContain(text);
    }
    const names = (show) => reportSheets(f, show).map(([name]) => name);
    expect(names(on)).toEqual(expect.arrayContaining(["Countries", "Most spent", "Years", "Wallets", "Transactions"]));
    expect(names({ ...on, countries: false, wallets: false, list: false })).not.toEqual(expect.arrayContaining(["Countries"]));
    expect(JSON.stringify(reportSheets(f, { ...on, wallets: false, worth: false }))).not.toMatch(/Hyderabad|Net worth/);
  });

  it("lists only the kinds chosen, and counts only the wallets chosen", () => {
    const rows = (show) => reportSheets(figures(), show).find(([name]) => name === "Transactions")[1].slice(1);
    expect(new Set(rows({ kinds: ["expense"] }).map((x) => x[1]))).toEqual(new Set(["Expense"]));
    expect(rows({}).length).toBe(36);
    const f = figures("", ["in"]);
    expect(f.now.income).toBeCloseTo(1500);
    expect(f.entries.every((x) => x.wallet === "in" || x.to === "in")).toBe(true);
    expect(f.budget).toBeFalsy();
    expect(reportPage(f, { wallets: true, list: false })).not.toMatch(/Checking|Dubai/);
    // Only Hyderabad's own balance: 1,000 + 6 x (45,000 - 9,000 - 12,000 - 5,000) rupees.
    expect(f.worth).toBeCloseTo((1000 + 6 * 19000) / 90, 2);
    // A wallet that is not there, such as one since removed, leaves the whole picture.
    expect(figures("", ["gone"]).now.income).toBeCloseTo(figures().now.income);
  });

  it("draws an empty time, one with no income, and a loss without a broken figure", () => {
    const only = (change) => { const book = person(); change(book); return reportFigures(book, RATES, TODAY, YEAR); };
    for (const f of [only((b) => { b.entries = []; }), only((b) => { b.entries = b.entries.filter((x) => x.type !== "income"); }), only((b) => { b.entries.forEach((x) => { if (x.type === "income") x.amount = 1; }); }), only((b) => { b.entries = b.entries.map((x) => (x.to === "fund" ? { ...x, wallet: "fund", to: "us" } : x)); })]) {
      for (const text of [reportPicture(f, { mode: "full", wallets: true }).svg, reportPage(f, { wallets: true }), JSON.stringify(reportSheets(f, { wallets: true }))]) expect(text).not.toMatch(/NaN|undefined|Infinity|="-\d+(\.\d+)?" (height|width)=|height="-/);
    }
  });
});

describe("Family's exports beside its Dashboard", () => {
  const html = (sections) => buildPdfHtml(family(), { scope: "latest", year: "2026", currency: "USD", sections }).replace(/<style>[\s\S]*?<\/style>/g, "");
  it("has the rates, every kind of giving, and each country's spending, in the Dashboard's own words", () => {
    const [text, dash] = [html(PDF_PRESETS.executive.sections), dashboardFigures(family(), "2026", "USD")];
    for (const x of [...dash.rates, ...dash.giving]) { expect(text).toContain(x.label); expect(text).toContain(x.value); }
    for (const home of dash.homes) { expect(text).toContain(`Most spent in ${home.inName}`); expect(text).toContain(`Biggest in ${home.inName}, by category`); }
    expect(text).not.toMatch(/NaN|undefined/);
  });
  it("leaves the new parts out when they are turned off", () => {
    const off = Object.fromEntries(PDF_SECTION_KEYS.map(([id]) => [id, id === "cover"]));
    expect(html(off)).not.toMatch(/Out of everything earned|Most spent in/);
    expect(html({ ...off, rates: true })).toMatch(/Out of everything earned/);
    expect(html({ ...off, rates: true })).not.toMatch(/Most spent in/);
    for (const [id] of PDF_SECTION_KEYS) expect(Object.keys(normalizePdfSections({}))).toContain(id);
  });
  it("has the four rates in Excel", () => {
    expect(JSON.stringify(buildExcelSheets(family(), "2026"))).toMatch(/Savings rate \(%\).*Expense rate \(%\).*Investment rate \(%\).*Giving rate \(%\)/);
  });
});
