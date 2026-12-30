import { describe, expect, it } from "vitest";
import {
  buildPdfHtml,
  normalizePdfExportOpts,
  pdfDocumentCsp,
  safeCssColor,
} from "../src/pdfReport.js";
import { buildCsvExport } from "../src/exportFormats.js";

const sampleState = {
  activeYear: "2025",
  years: {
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
      items: [{ id: "1", label: "=CMD|evil", amount: 2000, category: "food" }],
      income: [],
    },
  },
  indiaFixed: [],
  usaFixed: [],
};

describe("PDF export security (portfolio-aligned)", () => {
  it("embeds a no-script CSP and referrer policy in printable HTML", () => {
    const html = buildPdfHtml(sampleState, { sections: { cover: true } });
    expect(html).toContain('http-equiv="Content-Security-Policy"');
    expect(html).toContain(pdfDocumentCsp());
    expect(pdfDocumentCsp()).toContain("script-src 'none'");
    expect(pdfDocumentCsp()).toContain("object-src 'none'");
    expect(html).toContain('name="referrer" content="no-referrer"');
  });

  it("allowlists theme/density/accent/scope and rejects junk", () => {
    const opts = normalizePdfExportOpts({
      theme: "neon",
      density: "huge",
      accent: "hacked",
      scope: "everything",
      currency: "XX1",
      sections: { cover: true, snapshot: false },
    });
    expect(opts.theme).toBe("light");
    expect(opts.density).toBe("executive");
    expect(opts.accent).toBe("teal");
    expect(opts.scope).toBe("latest");
    expect(opts.currency).toBe("USD");
    expect(opts.sections.snapshot).toBe(false);
  });

  it("sanitizes unsafe CSS colors", () => {
    expect(safeCssColor("#c45c48")).toBe("#c45c48");
    expect(safeCssColor("expression(alert(1))")).toBe("#6B7FA8");
    expect(safeCssColor("url(https://evil.test)")).toBe("#6B7FA8");
  });
});

describe("CSV export security", () => {
  it("neutralizes formula-injection prefixes in cells", () => {
    const csv = buildCsvExport(sampleState, "2025");
    expect(csv).toContain('"\'=CMD|evil"');
    expect(csv).not.toMatch(/(^|,)=CMD/m);
  });
});
