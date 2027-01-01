import { afterEach, describe, expect, it } from "vitest";
import { bringYears, readData } from "../src/barakahData.js";
import { yearMetrics } from "../src/calc.js";
import { buildCsvExport, buildExcelSheets, buildExportTables, buildSheetPreviewHtml, buildWholeSheets } from "../src/exportFormats.js";
import { setListFor } from "../src/homes.js";
import { insightNarrative } from "../src/insights.js";
import { normalizeState } from "../src/model.js";
import { buildPdfHtml } from "../src/pdfReport.js";
import { buildShareText, drawShareCard } from "../src/report.js";
import { resolveZakatSheet } from "../src/zakat.js";

/** Made-up households. A report speaks only of the countries a household has. */
const line = (label, amount, category = "other") => ({ id: label, label, amount, category });
function household(homes, { empty = [] } = {}) {
  const years = {};
  for (const [n, id] of ["2025", "2026"].entries()) {
    const year = { id, label: id, summary: { fxRate: 91 + n }, rates: { AED: 3.67, GBP: 0.8 } };
    for (const home of homes) {
      if (empty.includes(home + id)) continue;
      setListFor(year, home, "expense", [line("Rent", 1200 + n, "rent"), line("Zakat", 100, "zakat"), line("Food", 333.33, "food")]);
      setListFor(year, home, "income", [line("Pay", 9000)]);
      setListFor(year, home, "invest", [line("Fund", 500)]);
      setListFor(year, home, "fixed", [line("Club", 60)]);
    }
    years[id] = year;
  }
  return normalizeState({ homes, years, activeYear: "2026" });
}
const pdf = (state, more = {}) => buildPdfHtml(state, { scope: "compare", yearA: "2025", yearB: "2026", currency: "USD", ...more }).replace(/<style>[\s\S]*?<\/style>/g, "");

const realDocument = globalThis.document;
afterEach(() => { globalThis.document = realDocument; });
/** The words drawn on a photo card. */
function photo(state, mode, currency = "USD") {
  const said = [];
  const canvas = () => ({
    getContext: () => new Proxy({}, {
      get: (kept, name) => (name === "fillText" ? (text) => said.push(String(text)) : name === "measureText" ? (text) => ({ width: String(text).length * 9 }) : name === "createLinearGradient" ? () => ({ addColorStop() {} }) : kept[name] ?? (() => {})),
      set: (kept, name, value) => { kept[name] = value; return true; },
    }),
  });
  globalThis.document = { createElement: canvas };
  drawShareCard(canvas(), state, "2026", mode, currency);
  return said.join("\n");
}
const pages = (sheets) => JSON.stringify(sheets.filter(([name]) => name !== "Barakah data"));
const everything = (state) => ({
  text: buildShareText(state, "2026"),
  csv: buildCsvExport(state, "2026"),
  excel: pages(buildExcelSheets(state, "2026")),
  whole: pages(buildWholeSheets(state)),
  csvPreview: buildSheetPreviewHtml(state, "2026", "csv"),
  excelPreview: buildSheetPreviewHtml(state, "2026", "excel"),
  pdf: pdf(state),
  photo: photo(state, "summary"),
  fullPhoto: photo(state, "full"),
  words: insightNarrative(state, "2026"),
});

describe("reports and exports speak only of the household's own countries", () => {
  it.each([[["US"]], [["AE"]], [["US", "AE"]], [["GB", "AE"]]])("no India and no rupees for %j", (homes) => {
    for (const [what, words] of Object.entries(everything(household(homes)))) expect(words, what).not.toMatch(/₹|India|rupee/i);
  });
  it.each([[["IN"]], [["AE"]], [["IN", "AE"]]])("no USA for %j", (homes) => {
    for (const [what, words] of Object.entries(everything(household(homes)))) expect(words, what).not.toContain("USA");
  });
  it("is the same before anything is typed", () => {
    for (const homes of [["US"], ["AE"]]) {
      const state = normalizeState({ homes, years: { 2026: {} }, activeYear: "2026" });
      for (const [what, words] of Object.entries(everything(state))) {
        expect(words, what).not.toMatch(/₹|India|undefined|NaN/);
        if (homes[0] === "AE") expect(words, what).not.toContain("USA");
      }
    }
  });
  it("shows a country with money in it even when nobody chose it", () => {
    const state = household(["US", "IN"]);
    state.homes = ["US"];
    expect(buildShareText(state, "2026")).toContain("India expenses");
    expect(buildCsvExport(state, "2026")).toContain("₹ per $1");
  });

  it("gives each of the household's own rates, and none when it only uses dollars", () => {
    const rated = household(["GB", "AE", "IN"]);
    expect(buildShareText(rated, "2026")).toContain("Exchange rate £0.8 for $1, AED\u00a03.67 for $1, ₹92 for $1 · shown in USD");
    expect(pdf(rated, { scope: "latest", yearId: "2026" })).toContain("Exchange rate £0.8 for $1, AED\u00a03.67 for $1, ₹92 for $1<");
    expect(photo(rated, "summary")).toContain("Rate £0.8 for $1, AED\u00a03.67 for $1, ₹92 for $1  ·  Confidential");
    const dollars = household(["US"]);
    for (const words of [buildShareText(dollars, "2026"), pdf(dollars), photo(dollars, "full")]) {
      expect(words).not.toMatch(/exchange rate|for \$1/i);
      expect(words).toContain("Confidential");
    }
  });
  it("gives the year's own rate for a country with nothing in that year", () => {
    const state = household(["US", "AE"], { empty: ["AE2026"] });
    expect(buildCsvExport(state, "2026")).toMatch(/per \$1,3\.67/);
    expect(pdf(state, { scope: "latest", yearId: "2026" })).toContain("At 3.67 to $1");
  });

  it("never says 1 per $1 for a country with nothing in the year, also beside the USA and India", () => {
    for (const homes of [["US", "IN", "AE"], ["US", "AE"], ["AE", "GB"]]) {
      const state = household(homes, { empty: ["AE2026"] });
      const seen = () => [buildCsvExport(state, "2026"), pages(buildExcelSheets(state, "2026")), pdf(state, { scope: "latest", yearId: "2026" })];
      const [csv, excel, report] = seen();
      expect(csv).toMatch(/AED per \$1,3\.67\n/);
      expect(excel).toContain('"AED per $1",3.67]');
      expect(report).toContain("At 3.67 to $1");
      // Nobody set a rate and nothing was typed there: no rate is made up.
      state.years[2026].rates = { GBP: 0.8 };
      for (const words of seen()) {
        expect(words).not.toMatch(/AED per \$1|At 1 to|AED\u00a0[\d.]+ for/);
        expect(words).toContain("UAE expenses");
      }
      expect(buildShareText(state, "2026")).not.toMatch(/AED\u00a0[\d.]+ for/);
    }
  });

  it("still lists the money of the countries it has", () => {
    const state = household(["US"]);
    expect(buildShareText(state, "2026")).toMatch(/— Category mix \(USA\) —\nRent[^\n]*\$1,201/);
    expect(photo(state, "full")).toContain("TOP USA ITEMS");
    expect(pdf(state)).toContain("USA by category");
    expect(buildExportTables(state, "2026").expenses[0]).toEqual(["Type", "Country", "Label", "Category", "Amount ($)"]);
    expect(buildExportTables(state, "2026").expenses[1]).toEqual(["Expense", "USA", "Rent", "Rent", 1201]);
    expect(buildSheetPreviewHtml(state, "2026", "excel")).toContain("Categories");
    expect(buildExportTables(household(["AE"]), "2026").expenses[0]).toEqual(["Type", "Country", "Label", "Category", "Amount ($)", "Currency", "Amount in it"]);
  });

  it("keeps every line for a household with both, in the same words", () => {
    const state = household(["US", "IN"]);
    const { text, csv, pdf: report, photo: card } = everything(state);
    expect(text).toContain("Exchange rate ₹92 for $1 · shown in USD");
    expect(text).toContain("Year | USA expenses | India expenses | Zakat");
    expect(csv).toContain("Exchange rate,₹ per $1,92");
    expect(csv).toContain("Type,Country,Label,Category,Amount (₹),Amount ($)\n");
    expect(report).toContain("every rupee and dollar kept clear");
    expect(card).toContain("Annual snapshot · India + USA · USD");
  });

  it("brings a file back with the same totals, whichever countries it has", () => {
    for (const homes of [["US"], ["AE"], ["IN"], ["US", "IN"], ["US", "IN", "AE"]]) {
      const state = household(homes);
      for (const [sheets, chosen] of [[buildExcelSheets(state, "2026"), ["2026"]], [buildWholeSheets(state), ["2025", "2026"]]]) {
        const back = bringYears(normalizeState({ homes, years: { 2026: {} } }), readData(sheets), { years: chosen, replace: true }).state;
        for (const id of chosen) expect(yearMetrics(back.years[id])).toEqual(yearMetrics(state.years[id]));
      }
    }
  });
});

describe("Zakat filled in from Family", () => {
  const from = (state) => JSON.stringify(resolveZakatSheet({ year: state.years[2026], priorYears: [state.years[2025]], previousYear: state.years[2025], homes: state.homes }).rows);
  it("names the household's own countries", () => {
    expect(from(household(["US"]))).toMatch(/investments in USA/);
    expect(from(household(["US"]))).not.toMatch(/India/);
    expect(from(household(["AE"]))).not.toMatch(/India|USA/);
    expect(from(household(["US", "IN"]))).toMatch(/investments in USA and India/);
  });
});
