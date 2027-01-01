/** Fixed costs left Family: nothing saved is lost, no figure moves, and nobody is shown the old list. */
import { describe, expect, it } from "vitest";
import { buildCsvExport, buildExcelSheets, buildWholeSheets } from "../src/exportFormats.js";
import { buildPdfHtml } from "../src/pdfReport.js";
import { dashboardFigures, totalFigures } from "../src/figures.js";
import { yearMetrics } from "../src/calc.js";
import { resolveZakatSheet } from "../src/zakat.js";
import { fixedRates, LIST_TYPES, listFor, SHOWN_TYPES, setListFor } from "../src/homes.js";
import { emptyCustomCategories, OFFERED_BUCKETS } from "../src/categories.js";
import { normalizeState, yearAfter } from "../src/model.js";
import { prepareLedgerForCloud } from "../lib/ledgerCloud.js";
import { mergeLedger } from "../src/ledgerMerge.js";
import { emptyYear } from "../src/seed.js";
import { findGuides, guidesFor } from "../src/guides.js";
import { firstGuide } from "../src/guide/first.js";
import { ROLES, ROLE_CHART } from "../src/roles.js";
import { readData } from "../src/barakahData.js";

const row = (id, label, amount, category = "other") => ({ id, label, amount, category });
const books = (fixed = true) => normalizeState({
  activeYear: "2026", homes: ["US", "IN", "AE"],
  customCategories: { ...emptyCustomCategories(), fixed: [{ id: "custom-club", label: "Club", icon: "✨", color: "#165456" }] },
  years: Object.fromEntries(["2025", "2026"].map((id, n) => [id, {
    ...emptyYear(id), rates: { AED: 3.67 }, zakatRules: { nisab: "silver", pricePerGram: 1, pricedOn: "2026-01-01" },
    items: [row("i1", "School", 90000 + n, "education")], income: [row("i2", "Salary", 900000, "income")], indiaInvestItems: [row("i3", "Fund", 50000, "stocks")],
    usaItems: [row("u1", "Food", 9000 + n, "groceries")], usaIncome: [row("u2", "Pay", 80000, "income")], usaInvestItems: [row("u3", "401k", 5000, "401k")],
    more: { AE: { expense: [row("a1", "Dubai rent", 4000, "rent")], income: [row("a2", "Dubai pay", 9000, "income")], invest: [], fixed: fixed ? [row("a9", "Zzwifi", 310, "fixed")] : [], monthlyInvest: 0 } },
    indiaFixed: fixed ? [row("f1", "Zzmaintenance", 2850, "fixed")] : [], usaFixed: fixed ? [row("f2", "Zzdues", 70, "fixed")] : [],
  }])),
});
const fixedOf = (state) => Object.entries(state.years).flatMap(([id, y]) => ["US", "IN", "AE"].map((x) => [id, x, listFor(y, x, "fixed").map(({ id: one, label, amount }) => [one, label, amount])]));

describe("nothing is lost", () => {
  it("stays through every save, and through a save that also changes something else", () => {
    const state = books();
    const saved = prepareLedgerForCloud(JSON.parse(JSON.stringify(state)));
    expect(fixedOf(saved)).toEqual(fixedOf(state));
    expect(saved.customCategories.fixed.map((c) => c.id)).toEqual(["custom-club"]);
    const mine = structuredClone(state), theirs = structuredClone(state);
    mine.years["2026"].zakatAssets = [{ id: "z", category: "cash", amount: 5, currency: "USD" }];
    theirs.years["2026"].usaInvestItems.push(row("new", "IRA", 10, "ira"));
    const both = mergeLedger(state, mine, theirs);
    expect(fixedOf(both)).toEqual(fixedOf(state));
  });
  it("is still in the page Barakah brings back from Excel", () => {
    const data = readData(buildWholeSheets(books()));
    expect(JSON.stringify(data)).toMatch(/Zzmaintenance/);
    expect(JSON.stringify(data)).toMatch(/Zzdues/);
  });
  it("opens a year that holds only old fixed lines", () => {
    const state = normalizeState({ activeYear: "2024", years: { 2024: { ...emptyYear(2024), indiaFixed: [row("f", "Rent", 5)] } } });
    expect(listFor(state.years["2024"], "IN", "fixed")).toHaveLength(1);
    expect(() => dashboardFigures(state, "2024", "USD")).not.toThrow();
  });
  it("keeps the list in the saved shape", () => expect(LIST_TYPES).toContain("fixed"));
});

describe("no figure moves", () => {
  const [withThem, without] = [books(true), books(false)];
  it.each(["2025", "2026"])("in %s", (id) => {
    for (const money of ["USD", "INR", "AED"]) expect(dashboardFigures(withThem, id, money)).toEqual(dashboardFigures(without, id, money));
    expect(totalFigures(withThem, id)).toEqual(totalFigures(without, id));
    expect(yearMetrics(withThem.years[id])).toEqual(yearMetrics(without.years[id]));
    const sheet = (state) => { const s = resolveZakatSheet({ year: state.years[id], previousYear: state.years["2025"], priorYears: id === "2026" ? [state.years["2025"]] : [], displayCurrency: "USD", homes: ["US", "IN", "AE"] }); return [s.total, s.due, s.own, s.paid, s.left]; };
    expect(sheet(withThem)).toEqual(sheet(without));
    expect(fixedRates(withThem, 2026)).toEqual(fixedRates(without, 2026));
  });
});

describe("nobody is shown the old list", () => {
  it("is three kinds", () => expect(SHOWN_TYPES).toEqual(["expense", "income", "invest"]));
  it("does not start a new year with it, and keeps the rates and zakat rules", () => {
    const year = yearAfter("2027", books().years["2026"]);
    for (const x of ["US", "IN", "AE"]) expect(listFor(year, x, "fixed")).toEqual([]);
    expect(year.zakatRules).toMatchObject({ nisab: "silver" });
    expect(listFor(books().years["2026"], "IN", "fixed")).toHaveLength(1);
  });
  it("is in no CSV, Excel page people read, or PDF", () => {
    const state = books();
    expect(buildCsvExport(state, "2026")).not.toMatch(/Zz|\bfixed\b/i);
    const seen = buildExcelSheets(state, "2026").filter(([, rows]) => !JSON.stringify(rows).includes("barakah-data") && !readData([["x", rows]]));
    for (const [name, rows] of seen) if (!/data/i.test(name)) expect(`${name} ${JSON.stringify(rows)}`).not.toMatch(/Zz|\bfixed\b/i);
    const pdf = buildPdfHtml(state, { yearId: "2026", currency: "USD", sections: { snapshot: true, rates: true, countries: true, charts: true, ledger: true } });
    expect(pdf.replace(/<style[\s\S]*?<\/style>/g, "")).not.toMatch(/Zz|\bfixed\b/i);
  });
  it("is no list of its own in category settings, and a saved one stays stored", () => {
    expect(OFFERED_BUCKETS).toEqual(["expense", "income", "invest", "zakat"]);
    expect(books().customCategories.fixed).toHaveLength(1);
  });
  it("is in no guide, and no role's words", () => {
    for (const app of ["web", "ios"]) for (const role of Object.keys(ROLES)) {
      const all = guidesFor(app, role);
      expect(all.map((g) => g.id)).not.toContain("add-entry");
      expect(all.map((g) => g.id)).not.toContain("bring-year");
      expect(JSON.stringify(all)).not.toMatch(/\bfixed costs?\b|"Fixed"/i);
      expect(all.some((g) => g.id === firstGuide("transactions", role === "owner" || role === "editor"))).toBe(true);
    }
    expect(JSON.stringify([ROLES, ROLE_CHART])).not.toMatch(/fixed/i);
    expect(findGuides).toBeTypeOf("function");
  });
  it("says truly what an Editor does", () => {
    expect(ROLES.editor.about).toBe("Keeps their own Daily, which counts in Family, and can change Zakat, categories and the investments added by hand.");
    expect(ROLE_CHART.find((x) => x.id === "change").title).toBe("Change Zakat, categories and investments");
  });
});

it("still writes an old list when an older app saves one", () => {
  const state = books();
  setListFor(state.years["2026"], "US", "fixed", [row("n", "New", 1)]);
  expect(prepareLedgerForCloud(state).years["2026"].usaFixed).toMatchObject([{ label: "New" }]);
});
