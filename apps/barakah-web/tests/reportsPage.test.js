import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PDF_DENSITY_OPTIONS, PDF_PRESETS, PDF_SECTION_KEYS } from "../src/pdfReport.js";
import { makeYear, yearsName } from "../src/reports/files.js";
import { buildCsvExport, buildExcelSheets } from "../src/exportFormats.js";
import { makeWorkbook } from "../src/workbook.js";

const read = (path) => readFileSync(new URL(path, import.meta.url), "utf8");
const swift = read("../../barakah-ios/Barakah/SetupViews.swift");
const dailySwift = read("../../barakah-ios/Barakah/Daily/DailyExport.swift");
const page = read("../src/reports/page.js");
const daily = read("../src/daily/exports.js");
const line = (id, amount) => ({ id, label: id, amount, category: "other" });
const state = { homes: ["US"], activeYear: "2026", years: Object.fromEntries(["2025", "2026"].map((id) => [id, { id, label: id, summary: {}, items: [], income: [], usaItems: [line("Rent", 900)], usaIncome: [line("Pay", 3000)], indiaInvestItems: [], usaInvestItems: [] }])) };

describe("Reports and backup says what the iPhone says", () => {
  it("has the same formats, parts, ready-made reports and spacing", () => {
    for (const [, title, hint] of swift.matchAll(/case \.\w+: return \("([^"]+)", "([^"]+)", "[\w.]+"\)/g)) if (!/^(the|Reports)/.test(title)) expect(page).toContain(`"${title}", "${hint}"`);
    const sections = swift.match(/static let sections = \[(.*)\]/)[1];
    expect([...sections.matchAll(/\("(\w+)", "([^"]+)"\)/g)].map((m) => m.slice(1))).toEqual(PDF_SECTION_KEYS);
    const presets = [...swift.matchAll(/\("([^"]+)", \[([^\]]+)\], "(\w+)"\)/g)].map(([, label, parts, density]) => [label, [...parts.matchAll(/"(\w+)"/g)].map((m) => m[1]), density]);
    expect(presets).toHaveLength(5);
    expect(Object.values(PDF_PRESETS).map((x) => [x.label, Object.keys(x.sections).filter((id) => x.sections[id]), x.density])).toEqual(presets);
    for (const [id, label] of PDF_DENSITY_OPTIONS) expect(swift).toContain(`Text("${label}").tag("${id}")`);
  });
  it("has the same Daily formats, times, parts and notes", () => {
    const looks = [...dailySwift.matchAll(/case \.\w+: \("([^"]+)", "([^"]+)", "/g)];
    expect(looks).toHaveLength(5);
    for (const [, title, hint] of looks) expect(daily).toContain(`"${title}", "${hint}"`);
    for (const words of ["This month", "Last month", "This year", "Everything", "Choose days", "Rates and giving", "Each country", "Wallets and balances", "Net worth", "What to include", "Which transactions", "Which wallets", "All wallets", "Wallet and category details",
      "For reading only. To bring transactions back into Barakah, choose Excel or CSV.", "Nothing was added in this time. Choose another."]) {
      expect(dailySwift).toContain(words);
      expect(daily).toContain(words);
    }
  });
});

describe("the files", () => {
  const bytes = async (file) => Buffer.from(await file.arrayBuffer());
  it("are the same bytes the export code makes, for the year that was chosen", async () => {
    for (const year of ["2025", "2026"]) {
      const csv = await makeYear(state, { format: "csv", year });
      expect(csv.file.name).toBe(`barakah-${year}.csv`);
      expect((await bytes(csv.file)).equals(Buffer.from(buildCsvExport(state, year)))).toBe(true);
      const excel = await makeYear(state, { format: "excel", year });
      expect(excel.file.name).toBe(`barakah-${year}.xlsx`);
      expect((await bytes(excel.file)).equals(Buffer.from(makeWorkbook(buildExcelSheets(state, year))))).toBe(true);
      // What only Barakah reads is in the file but not in the look at it.
      expect(excel.sheets.map(([name]) => name)).not.toContain("Barakah data");
    }
  });
  it("names what a PDF covers", () => {
    const from = "2026", to = "2024";
    expect([yearsName({ year: "2025" }), yearsName({ scope: "all" }), yearsName({ scope: "range", from, to }), yearsName({ scope: "compare", from, to })]).toEqual(["2025", "All years", "2024 to 2026", "2024 and 2026"]);
  });
});
