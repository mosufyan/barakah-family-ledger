import { describe, expect, it } from "vitest";
import { buildCsvExport, buildExcelSheets, sheetsPreviewHtml } from "../src/exportFormats.js";

const state = {
  years: {
    2026: {
      label: "2026",
      summary: { fxRate: 92.921234567 },
      items: [
        { label: "Rent", amount: 40000, category: "housing" },
        { label: "Mosque", amount: 500, category: "mosque" },
      ],
      income: [{ label: "Salary", amount: 100000 }],
      usaItems: [{ label: "Groceries", amount: 200, category: "food" }],
      usaIncome: [{ label: "Pay", amount: 5000 }],
      indiaInvestItems: [],
      usaInvestItems: [],
    },
  },
};

describe("sheetsPreviewHtml", () => {
  // The last page is for Barakah to read back, and is not shown.
  const shown = buildExcelSheets(state, "2026").slice(0, -1);

  it("wraps each table in a horizontal scroll region for mobile", () => {
    const html = sheetsPreviewHtml(shown);
    expect(html).toContain('class="sheet-table-scroll"');
    expect(html).toContain("<thead>");
    expect(html).toContain("<tbody>");
    expect(html).toContain("Summary");
    expect(html).toMatch(/scroll sideways for more columns/);
    expect(html).toMatch(/data-wide="1"/);
    expect(html).toMatch(/data-cols="8"/);
  });

  it("rounds long FX values in the live preview cells", () => {
    const html = sheetsPreviewHtml(shown);
    expect(html).not.toContain("92.921234567");
    expect(html).toMatch(/92\.9212/);
  });
});

describe("spreadsheet exports", () => {
  it("list every kind of entry for both homes, with custom categories by name", () => {
    const year = {
      ...state.years[2026],
      usaInvestItems: [{ label: "401k", amount: 1000, category: "401k" }],
      indiaInvestItems: [{ label: "SIP", amount: 5000, category: "mutual-funds" }],
      usaFixed: [{ label: "Internet", amount: 70, category: "fixed" }],
      indiaFixed: [{ label: "Maintenance", amount: 900, category: "fixed" }],
      usaItems: [{ label: "Kite", amount: 12, category: "custom-toys" }],
    };
    const full = { years: { 2026: year }, customCategories: { expense: [{ id: "custom-toys", label: "Toys" }] } };
    const rows = buildExcelSheets(full, "2026").find(([name]) => name === "Transactions")[1];
    const find = (label) => rows.find((r) => r[2] === label);
    expect(find("401k").slice(0, 2)).toEqual(["Investment", "USA"]);
    expect(find("401k")[5]).toBe(1000);
    expect(find("SIP")[4]).toBe(5000);
    expect(find("Internet")).toBeUndefined();
    expect(find("Maintenance")).toBeUndefined();
    expect(find("Kite")[3]).toBe("Toys");
    expect(buildCsvExport(full, "2026")).toContain("Investment,India,SIP");
  });

  it("writes every figure as money, with no long decimals from adding", () => {
    const year = { id: "2026", label: "2026", fx: 92.95, items: [{ id: "a", label: "Milk", amount: 719.54, category: "groceries" }], usaItems: [{ id: "b", label: "Tea", amount: 0.1, category: "groceries" }, { id: "c", label: "Bread", amount: 0.2, category: "groceries" }, { id: "d", label: "Rent", amount: 3114.26, category: "housing" }] };
    const state = { years: { 2026: year } };
    const csv = buildCsvExport(state, "2026");
    expect(csv).not.toMatch(/\d\.\d{5,}/);
    for (const [, rows] of buildExcelSheets(state, "2026")) for (const row of rows) for (const cell of row) if (typeof cell === "number") expect(String(cell)).not.toMatch(/\.\d{5,}/);
  });
});
