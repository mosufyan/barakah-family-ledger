import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildPdfDocument } from "../src/pdfReport.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const css = readFileSync(join(root, "src/style.css"), "utf8");
const main = readFileSync(join(root, "src/main.js"), "utf8");

const sampleState = {
  activeYear: "2026",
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
      items: [],
      income: [],
      usaItems: [],
      usaIncome: [],
      indiaInvestItems: [],
      usaInvestItems: [],
    },
    2026: {
      label: "2026",
      summary: {
        fxRate: 90,
        usaExpenses: 60000,
        zakatUsd: 1500,
        usaSavingsWithoutIndiaZakat: 40000,
        indiaSavings: 0,
        indiaInvestInr: 0,
        indiaInvestUsd: 0,
        usaInvest: 0,
      },
      items: [],
      income: [],
      usaItems: [],
      usaIncome: [],
      indiaInvestItems: [],
      usaInvestItems: [],
    },
  },
};

describe("mobile overflow layout fixes", () => {
  it("truncates long member emails inside people cards", () => {
    expect(main).toMatch(/people-card-email|class="muted people-card-email"/);
    expect(css).toMatch(/\.people-card-email\s*\{[^}]*text-overflow:\s*ellipsis/);
    expect(css).toMatch(/\.people-card-email\s*\{[^}]*overflow:\s*hidden/);
    expect(css).toMatch(/\.people-card-copy\s*\{[^}]*min-width:\s*0/);
  });

  it("gives PDF screen preview horizontal scroll for wide tables on phones", () => {
    const doc = buildPdfDocument(sampleState, {
      theme: "dark",
      currency: "USD",
      scope: "all",
      sections: {
        cover: true,
        snapshot: true,
        charts: true,
        ledger: false,
        comparison: true,
      },
    });
    expect(doc.css).toMatch(
      /@media\s+screen\s+and\s+\(max-width:\s*720px\)[\s\S]*overflow-x:\s*auto/
    );
    expect(doc.css).toMatch(
      /@media\s+screen\s+and\s+\(max-width:\s*720px\)[\s\S]*\.table-scroll|table-scroll[\s\S]*overflow-x:\s*auto/
    );
    expect(doc.bodyHtml).toMatch(/class="[^"]*table-scroll/);
    expect(doc.bodyHtml).toMatch(/Year comparison/);
  });

  it("stacks PDF snapshot grids to one column under 720px for preview", () => {
    const doc = buildPdfDocument(sampleState, {
      theme: "dark",
      sections: { cover: true, snapshot: true, charts: false, ledger: false, comparison: false },
    });
    const narrow = doc.css.match(
      /@media\s+screen\s+and\s+\(max-width:\s*720px\)\s*\{([\s\S]*?)\n\s*\}/
    );
    expect(narrow?.[1] || "").toMatch(/\.grid(?:,\.grid\.three|\.three)?\{[^}]*grid-template-columns:\s*1fr/);
    expect(doc.css).toMatch(/\.yoy-chart\{[^}]*max-width:\s*100%|\.yoy-chart,[\s\S]{0,80}max-width:\s*100%/);
  });
});
