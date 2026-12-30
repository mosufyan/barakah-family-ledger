import { describe, expect, it } from "vitest";
import { buildPdfHtml, yearsThroughFocus } from "../src/pdfReport.js";

const sampleState = {
  activeYear: "2027",
  years: {
    2024: {
      label: "2024",
      summary: {
        fxRate: 83,
        usaExpenses: 1000,
        zakatUsd: 50,
        usaSavingsWithoutIndiaZakat: 400,
        indiaSavings: 10000,
        indiaInvestInr: 0,
        indiaInvestUsd: 0,
        usaInvest: 100,
      },
      items: [],
      income: [],
    },
    2025: {
      label: "2025",
      summary: {
        fxRate: 84,
        usaExpenses: 1100,
        zakatUsd: 60,
        usaSavingsWithoutIndiaZakat: 450,
        indiaSavings: 12000,
        indiaInvestInr: 0,
        indiaInvestUsd: 0,
        usaInvest: 120,
      },
      items: [],
      income: [],
    },
    2026: {
      label: "2026",
      summary: {
        fxRate: 90,
        usaExpenses: 1200,
        zakatUsd: 70,
        usaSavingsWithoutIndiaZakat: 500,
        indiaSavings: 14000,
        indiaInvestInr: 0,
        indiaInvestUsd: 0,
        usaInvest: 140,
      },
      items: [],
      income: [],
    },
    2027: {
      label: "2027",
      summary: {
        fxRate: 94,
        usaExpenses: 1300,
        zakatUsd: 80,
        usaSavingsWithoutIndiaZakat: 550,
        indiaSavings: 16000,
        indiaInvestInr: 0,
        indiaInvestUsd: 0,
        usaInvest: 160,
      },
      items: [],
      income: [],
    },
  },
};

describe("PDF charts exclude future years", () => {
  it("yearsThroughFocus keeps only years up to the focus year", () => {
    expect(yearsThroughFocus(sampleState, "2025")).toEqual(["2024", "2025"]);
    expect(yearsThroughFocus(sampleState, "2027")).toEqual([
      "2024",
      "2025",
      "2026",
      "2027",
    ]);
  });

  it("one-year 2025 charts do not label future years 2026/2027", () => {
    const html = buildPdfHtml(sampleState, {
      scope: "latest",
      yearId: "2025",
      sections: { cover: true, snapshot: true, charts: true, ledger: false, comparison: true },
    });
    expect(html).toContain("2025 Annual Report");
    expect(html).toContain(">2024<");
    expect(html).toContain(">2025<");
    // Year axis labels in YoY / trajectory SVGs must not include future years.
    expect(html).not.toMatch(/text-anchor="middle"[^>]*>2026</);
    expect(html).not.toMatch(/text-anchor="middle"[^>]*>2027</);
    // Year comparison table rows also stop at the focus year.
    expect(html).not.toMatch(/<tr><td>2026<\/td>/);
    expect(html).not.toMatch(/<tr><td>2027<\/td>/);
  });
});
