import { describe, expect, it } from "vitest";
import { keepHomes, prepareLedgerForCloud } from "../lib/ledgerCloud.js";
import { describeLedgerChange } from "../lib/pushEvents.js";
import { yearMetrics } from "../src/calc.js";
import { buildCsvExport } from "../src/exportFormats.js";
import { dashboardFigures, totalFigures } from "../src/figures.js";
import { currenciesOf, homesOf, kindFor, kindParts, listFor, listOfKind, rateIn } from "../src/homes.js";
import { mergeLedger } from "../src/ledgerMerge.js";
import { fetchMetalRatePerGram } from "../src/metals.js";
import { normalizeState, yearAfter } from "../src/model.js";
import { dashboardHtml, homeSwitch, pageTop, yearRatesHtml } from "../src/pages.js";
import { buildPdfHtml } from "../src/pdfReport.js";
import { buildShareText } from "../src/report.js";
import { resolveZakatSheet } from "../src/zakat.js";

const line = (id, amount, category = "groceries") => ({ id, label: id, category, amount });
const household = () => normalizeState({
  homes: ["US", "IN", "AE", "GB"], activeYear: "2026",
  years: {
    2025: { id: "2025", label: "2025", summary: { fxRate: 80 }, rates: { AED: 4, GBP: 0.5 }, more: { AE: { invest: [line("Old shares", 400, "stocks")] } } },
    2026: {
      id: "2026", label: "2026", summary: { fxRate: 100 }, rates: { AED: 4, GBP: 0.5 },
      usaIncome: [line("Pay", 1000, "income")], usaItems: [line("Food", 100)],
      items: [line("Milk", 1000)], income: [line("Rent in", 5000, "income")],
      more: { AE: { income: [line("Dubai pay", 4000, "income")], expense: [line("Dubai rent", 800), line("Dubai zakat", 40, "zakat")], invest: [line("Fund", 400, "stocks")], fixed: [line("Phone", 20, "fixed")], monthlyInvest: 50 }, GB: { expense: [line("Train", 10)] } },
    },
  },
});

describe("a household with more countries", () => {
  it("adds every country at its own rate", () => {
    const m = yearMetrics(household().years["2026"]);
    expect(m.incomePool).toBeCloseTo(1000 + 50 + 1000);
    expect(m.spendPool).toBeCloseTo(100 + 10 + 210 + 20);
    expect(m.investPool).toBeCloseTo(100);
    expect(m.savings).toBeCloseTo(2050 - 340);
    expect(m.net).toBeCloseTo(2050 - 340 - 100);
    expect(m.zakatUsd).toBeCloseTo(10);
  });

  it("shows the same money in every currency", () => {
    const state = household();
    expect(currenciesOf(state)).toEqual(["USD", "INR", "AED", "GBP"]);
    const number = (text) => Number(text.replace(/[^0-9.-]/g, ""));
    for (const code of currenciesOf(state)) {
      const { totals, homes } = dashboardFigures(state, "2026", code);
      const rate = rateIn(state.years["2026"], code);
      expect(number(totals.find((t) => t.id === "income").value)).toBeCloseTo(2050 * rate, 0);
      expect(homes.map((h) => h.id)).toEqual(["US", "IN", "AE", "GB"]);
    }
    const uae = totalFigures(state, "2026").homes.find((h) => h.id === "AE");
    expect(number(uae.income)).toBe(4000);
    expect(number(uae.resultUsd)).toBe(790);
  });

  it("is in the pages, the report, the PDF and the CSV", () => {
    const state = household();
    const top = { years: ["2025", "2026"], year: "2026" };
    const page = (home) => dashboardHtml({ top, home, unit: "$", years: "", figures: dashboardFigures(state, "2026", "USD"), giving: [], listed: "AE", has: {} });
    expect(page("both")).toContain("Most spent in the UAE");
    expect(page("AE")).toContain("Kept in the UAE");
    expect(page("AE")).not.toContain("Most spent in India");
    const rates = yearRatesHtml({ year: "2026", rates: totalFigures(state, "2026").rates, note: "", buttons: "", locked: false });
    expect(rates).toContain('data-rate="AED"');
    expect(page("both")).toContain("UAE");
    for (const text of [buildShareText(state, "2026", "AED"), buildPdfHtml(state, { yearId: "2026", currency: "AED", scope: "all" }), buildCsvExport(state, "2026")]) expect(text).toContain("UAE");
    expect(buildCsvExport(state, "2026")).toContain("Dubai rent");
  });

  it("counts what was invested there toward zakat", () => {
    const { years } = household();
    const sheet = resolveZakatSheet({ year: years["2026"], previousYear: years["2025"], priorYears: [years["2025"]], displayCurrency: "AED" });
    expect(sheet.investTotal).toBeCloseTo(400);
  });

  it("has no switch with one country, pills with a few, and a menu with many", () => {
    expect(homeSwitch("dash-home", ["AE"], "both", "Both homes")).toBe("");
    expect(homeSwitch("dash-home", ["US", "IN"], "US", "Both homes")).toContain("d-segments");
    expect(homeSwitch("dash-home", ["US", "IN", "AE", "GB"], "GB", "All countries")).toMatch(/<select[\s\S]*value="GB" selected/);
    expect(pageTop({ years: [], year: "", title: "T", money: { action: "dash-currency", now: "GBP", all: ["USD", "INR", "GBP"] } })).toContain('data-value="USD"');
  });
});

describe("saving other countries", () => {
  it("keeps them, and drops what is not a country or a rate", () => {
    const state = normalizeState({ homes: ["AE", "ZZ", "AE"], years: { 2026: { id: "2026", rates: { AED: "3.7", USD: 5, XXX: 2, GBP: -1 }, more: { AE: { expense: [line("a", 5)] }, ZZ: { expense: [line("b", 5)] }, US: { expense: [line("c", 5)] } } } } });
    expect(state.homes).toEqual(["AE"]);
    expect(Object.keys(state.years["2026"].more)).toEqual(["AE"]);
    expect(state.years["2026"].rates).toEqual({ AED: 3.7 });
    expect(prepareLedgerForCloud(state).homes).toEqual(["AE"]);
    expect(normalizeState(state)).toEqual(state);
  });

  it("never hides a country that has money in it", () => {
    const state = household();
    state.homes = ["GB"];
    expect(homesOf(state)).toEqual(["GB", "US", "IN", "AE"]);
    expect(homesOf({ years: state.years })).toEqual(["US", "IN", "AE", "GB"]);
    expect(homesOf(null)).toEqual(["US", "IN"]);
  });

  it("survives a save from an app that does not know them", () => {
    const before = prepareLedgerForCloud(household());
    const { homes, ...old } = structuredClone(before);
    for (const year of Object.values(old.years)) { delete year.more; delete year.rates; }
    old.years["2026"].usaItems.push(line("New", 7));
    const after = normalizeState(keepHomes(before, old));
    expect(after.homes).toEqual(homes);
    expect(after.years["2026"].more).toEqual(before.years["2026"].more);
    expect(after.years["2026"].usaItems).toHaveLength(2);
    // A new app that empties a country means it.
    const emptied = structuredClone(before);
    delete emptied.years["2026"].more;
    expect(keepHomes(before, emptied).years["2026"].more).toBeUndefined();
  });

  it("joins changes made to different countries at the same time", () => {
    const [base, mine, theirs] = [household(), household(), household()];
    listOfKind(mine.years["2026"], "ae-expense").push(line("Mine", 1));
    listOfKind(theirs.years["2026"], "gb-expense").push(line("Theirs", 2));
    const both = mergeLedger(base, mine, theirs).years["2026"];
    expect(listFor(both, "AE", "expense").map((x) => x.id)).toContain("Mine");
    expect(listFor(both, "GB", "expense").map((x) => x.id)).toContain("Theirs");
  });

  it("names the entry in an alert, without its amount", () => {
    const [before, after] = [household(), household()];
    listOfKind(after.years["2026"], "ae-expense").push(line("Taxi", 77));
    expect(describeLedgerChange(before, after)).toBe("Added Taxi in 2026");
  });

  it("starts a new year with the fixed costs and rates of the last", () => {
    const year = yearAfter("2027", household().years["2026"]);
    expect(year.rates).toEqual({ AED: 4, GBP: 0.5 });
    expect(listFor(year, "AE", "fixed")).toMatchObject([{ label: "Phone", amount: 20 }]);
    expect(listFor(year, "AE", "expense")).toEqual([]);
  });

  it("knows every list by its name, and no other", () => {
    for (const country of ["US", "IN", "AE", "GB"]) for (const type of ["expense", "income", "invest", "fixed"]) expect(kindParts(kindFor(country, type))).toEqual({ country, type });
    for (const kind of ["zz-expense", "us-expense", "in-income", "ae-other", "__proto__", ""]) expect(kindParts(kind)).toBeNull();
  });

  it("prices gold in any currency from dollars", async () => {
    const fetchImpl = async () => ({ ok: true, json: async () => ({ xau: { price: 100 } }) });
    expect((await fetchMetalRatePerGram({ metal: "gold", currency: "AED", perDollar: 4, fetchImpl })).ratePerGram).toBe(400);
    await expect(fetchMetalRatePerGram({ metal: "gold", currency: "AED", fetchImpl })).rejects.toThrow("exchange rate");
  });
});
