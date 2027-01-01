import { brandTile } from "../src/brand.js";
import { describe, expect, it } from "vitest";
import {
  buildPdfHtml,
  normalizePdfSections,
  PDF_PRESETS,
  resolvePdfYears,
} from "../src/pdfReport.js";

const sampleState = {
  activeYear: "2025",
  years: {
    2024: {
      label: "2024",
      summary: {
        fxRate: 83,
        usaExpenses: 1000,
        zakatUsd: 100,
        usaSavingsWithoutIndiaZakat: 500,
        indiaSavings: 20000,
        indiaInvestInr: 10000,
        indiaInvestUsd: 120,
        usaInvest: 200,
      },
      items: [{ id: "1", label: "Groceries", amount: 2000, category: "food" }],
      income: [{ id: "i1", label: "Salary", amount: 100000 }],
    },
    2025: {
      label: "2025",
      summary: {
        fxRate: 84,
        usaExpenses: 1200,
        zakatUsd: 120,
        usaSavingsWithoutIndiaZakat: 600,
        indiaSavings: 25000,
        indiaInvestInr: 12000,
        indiaInvestUsd: 140,
        usaInvest: 250,
      },
      items: [],
      income: [],
    },
  },
  indiaFixed: [],
  usaFixed: [],
};

describe("what goes in a PDF", () => {
  it("normalizes sections and keeps at least cover", () => {
    expect(normalizePdfSections({ cover: false, snapshot: false, rates: false, countries: false, charts: false, ledger: false, comparison: false }).cover).toBe(
      true
    );
    expect(normalizePdfSections({ charts: false }).charts).toBe(false);
  });

  it("applies summary preset to omit ledger pages", () => {
    const html = buildPdfHtml(sampleState, {
      scope: "latest",
      currency: "USD",
      theme: "light",
      density: PDF_PRESETS.summary.density,
      sections: PDF_PRESETS.summary.sections,
    });
    expect(html).toContain("data-pdf-density=\"compact\"");
    expect(html).toContain("data-pdf-block=\"snapshot\"");
    expect(html).not.toContain("data-pdf-block=\"ledger\"");
    expect(html).not.toContain("data-pdf-block=\"charts\"");
  });

  it("supports dark theme and accent flags", () => {
    const html = buildPdfHtml(sampleState, {
      theme: "dark",
      accent: "coral",
      density: "editorial",
      sections: PDF_PRESETS.full.sections,
    });
    expect(html).toContain('data-theme="dark"');
    expect(html).toContain('data-pdf-accent="coral"');
    expect(html).toContain('data-pdf-density="editorial"');
  });

  it("updates the cover mark for the selected currency", () => {
    const usd = buildPdfHtml(sampleState, { currency: "USD", sections: { cover: true } });
    const inr = buildPdfHtml(sampleState, { currency: "INR", sections: { cover: true } });
    expect(usd).toMatch(/<div class="mark">\$<\/div>/);
    expect(usd).toContain("Shown in USD");
    expect(inr).toMatch(/<div class="mark">₹<\/div>/);
    expect(inr).toContain("Shown in INR");
  });

  it("tints cover animation colors from the selected accent", () => {
    const gold = buildPdfHtml(sampleState, {
      accent: "gold",
      currency: "USD",
      sections: { cover: true },
    });
    expect(gold).toContain("--cover-accent:#b8893d");
    // The logo is the same on every report; rings and tracks still follow the accent.
    const logo = brandTile({ className: "cover-core-logo" });
    expect(gold).toContain(logo);
    const coral = buildPdfHtml(sampleState, {
      accent: "coral",
      sections: { cover: true },
    });
    expect(coral).toContain("--cover-accent:#c45c48");
    expect(coral).toContain(logo);
  });

  it("sizes the cover to one printable A4 body", () => {
    const html = buildPdfHtml(sampleState, { sections: { cover: true }, theme: "dark" });
    expect(html).toContain("min-height:277mm");
    expect(html).toContain("height:277mm");
    expect(html).toContain("max-height:277mm");
    expect(html).not.toMatch(/@media print\{\s*\.cover\{min-height:0/);
  });

  it("stacks PDF preview grids on narrow screens", () => {
    const html = buildPdfHtml(sampleState, { sections: { cover: true, charts: true } });
    expect(html).toContain("viewport");
    expect(html).toContain("@media screen and (max-width:720px)");
    expect(html).toContain(".chart-row{grid-template-columns:1fr");
  });

  it("puts no personal names on the PDF cover and pages", () => {
    const html = buildPdfHtml(sampleState, {
      sections: { cover: true, snapshot: true, charts: true },
    });
    expect(html).not.toContain("name-plate");
    expect(html).not.toContain("pdf-love-pair");
  });

  it("ships a scriptless CSP on generated PDF HTML", () => {
    const html = buildPdfHtml(sampleState, { sections: { cover: true } });
    expect(html).toContain("Content-Security-Policy");
    expect(html).toContain("script-src 'none'");
  });

  it("resolves year scopes", () => {
    expect(resolvePdfYears(sampleState, { scope: "all" })).toEqual(["2024", "2025"]);
    expect(resolvePdfYears(sampleState, { scope: "compare", yearA: "2024", yearB: "2025" })).toEqual([
      "2024",
      "2025",
    ]);
  });
});
