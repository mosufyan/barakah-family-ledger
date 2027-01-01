import { describe, expect, it } from "vitest";
import { inr, moneyIn, usd } from "../src/calc.js";
import { buildCsvExport, buildExcelSheets } from "../src/exportFormats.js";
import { buildPdfHtml } from "../src/pdfReport.js";
import { readWorkbook, unzip, utf8 } from "../src/readWorkbook.js";
import { makeWorkbook } from "../src/workbook.js";

const row = (id, label, amount, category = "other") => ({ id, label, amount, category });
/** Three countries, more spent than earned, and labels a spreadsheet would run if it could. */
const RISKY = ['=HYPERLINK("http://x","y")', "+cmd", "@SUM(1)", "-2+3", "\t=1+1"];
const state = {
  homes: ["US", "IN", "AE"],
  years: {
    2026: {
      id: "2026", label: "2026", summary: { fxRate: 92.42 }, rates: { AED: 3.6725 },
      items: [row("i1", "Flights", 412345.5, "travel"), row("i2", "Zakat paid", 95000, "zakat"), row("i3", RISKY[0], 100)],
      income: [row("n1", "Rent received", 318400, "income")],
      usaItems: [row("u1", "House deposit", 250000, "housing"), row("u2", RISKY[1], 20)],
      usaIncome: [row("s1", "Salary", 104250, "income")],
      indiaInvestItems: [row("v1", RISKY[2], 652800)],
      usaInvestItems: [row("w1", "401k", 14653)],
      indiaFixed: [row("f1", "House maintenance", 2850, "fixed")],
      usaFixed: [row("g1", "Club dues", 70, "fixed")],
      more: { AE: { expense: [row("a1", "Dubai rent", 48000.55), row("a2", RISKY[3], 120.1)], income: [row("a3", "Pay", 20000, "income")], invest: [row("a4", "Sukuk", 5000)], fixed: [row("a5", RISKY[4], 10, "fixed")], monthlyInvest: 0 } },
    },
  },
};

/** A small reader for the CSV the way a spreadsheet reads it. */
function parseCsv(text) {
  const rows = [[""]];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') [rows.at(-1)[rows.at(-1).length - 1], i] = [rows.at(-1).at(-1) + '"', i + 1];
      else if (c === '"') quoted = false;
      else rows.at(-1)[rows.at(-1).length - 1] += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") rows.at(-1).push("");
    else if (c === "\n") rows.push([""]);
    else rows.at(-1)[rows.at(-1).length - 1] += c;
  }
  return rows;
}

describe("the yearly CSV file", () => {
  const csv = buildCsvExport(state, "2026");
  const rows = parseCsv(csv.replace(/^\uFEFF/, ""));
  const value = (field) => rows.find((r) => r[1] === field)?.[2];

  it("writes a negative figure as a number, not as text", () => {
    expect(value("USA net ($)")).toBe("-145770");
    expect(Number(value("Total savings ($)"))).toBeLessThan(0);
    expect(csv).not.toMatch(/"'-\d+(\.\d+)?"/);
    // Every figure in the summary reads as a number with at most two decimals (rates have four).
    for (const [section, field, figure] of rows.slice(4, rows.findIndex((r) => r[0] === "# Transactions") - 1)) {
      expect(figure, field).toMatch(section === "Exchange rate" ? /^\d+(\.\d{1,4})?$/ : /^-?\d+(\.\d{1,2})?$/);
    }
  });

  it("keeps typed words that look like a formula from running", () => {
    const labels = rows.map((r) => r[2]).filter((label) => RISKY.some((risky) => String(label).includes(risky.trim())));
    expect(labels.length).toBeGreaterThanOrEqual(RISKY.length);
    for (const label of labels) expect(label.startsWith("'"), label).toBe(true);
    // No cell of the file starts with a sign a spreadsheet runs, unless it is a plain number.
    for (const cell of rows.flat()) if (/^[=+\-@\t\r]/.test(cell)) expect(cell).toMatch(/^-\d+(\.\d+)?$/);
  });

  it("starts with the mark that tells Excel the rupee sign is UTF-8", () => {
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain("Amount (₹)");
  });

  it("adds the third country into the totals", () => {
    const n = (field) => Number(value(field));
    expect(n("UAE expenses ($)")).toBeCloseTo((48000.55 + 120.1) / 3.6725, 2);
    expect(n("Total savings ($)")).toBeCloseTo(n("USA net ($)") + n("India net ($)") + n("UAE net ($)"), 1);
    expect(n("Investments total ($)")).toBeCloseTo(n("USA invest ($)") + n("India invest ($)") + n("UAE invest ($)"), 1);
    expect(n("Net cash ($)")).toBeCloseTo(n("Total savings ($)") - n("Investments total ($)"), 1);
    expect(csv).not.toMatch(/undefined|NaN|null|Infinity|\d\.\d{5,}/);
  });
});

describe("the yearly Excel file", () => {
  const file = makeWorkbook(buildExcelSheets(state, "2026"));
  const pages = new Map(readWorkbook(file));

  it("keeps typed words as words: no cell holds a formula", () => {
    const files = unzip(file);
    for (const [name, open] of files) {
      if (!name.startsWith("xl/worksheets/")) continue;
      const xml = utf8(open());
      expect(xml).not.toMatch(/<f[\s>]/);
      // Only numbers are bare; every word is an inline string, which a spreadsheet never runs.
      for (const [, attrs, inner] of xml.matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/g)) {
        if (/t="inlineStr"/.test(attrs)) continue;
        expect(inner).toMatch(/^<v>-?\d+(\.\d+)?(e[+-]?\d+)?<\/v>$/);
      }
    }
    const labels = pages.get("Transactions").map((r) => r[2]);
    for (const risky of RISKY) expect(labels).toContain(risky.replace(/\t/g, "\t"));
  });

  it("holds negative figures as numbers and the same figures as the CSV", () => {
    const summary = pages.get("Summary");
    const figure = (field) => summary.find((r) => r[1] === field)[2];
    expect(figure("USA net ($)")).toBe(-145770);
    expect(typeof figure("Total savings ($)")).toBe("number");
    const csv = parseCsv(buildCsvExport(state, "2026").replace(/^\uFEFF/, ""));
    for (const [, field, shown] of summary.slice(3)) expect(String(shown), field).toBe(csv.find((r) => r[1] === field)[2]);
  });
});

describe("amounts in words", () => {
  it("never show .00 for a whole amount that picked up a crumb in the sums", () => {
    expect(inr((95000 / 92.42) * 92.42 + 1e-9)).toBe("₹95,000");
    expect(inr(4397107.0000004)).toBe("₹43,97,107");
    expect(usd(-5177.999999999)).toBe("-$5,178");
    expect(moneyIn("AED")(120.1)).toMatch(/120\.10$/);
    expect(inr(431295.47)).toBe("₹4,31,295.47");
    expect(usd(-0.001)).toBe("$0");
  });
});

describe("the yearly PDF report", () => {
  const words = (html) => html.replace(/<style>[\s\S]*?<\/style>/g, "").replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, "\n").replace(/&amp;/g, "&").replace(/&quot;/g, '"').split(/\n\s*/).filter(Boolean);
  const html = buildPdfHtml(state, { scope: "latest", yearId: "2026", currency: "INR" });
  const lines = words(html);
  const after = (label, n = 1) => lines[lines.indexOf(label) + n];

  it("shows the USA's fixed costs by the year, as the Fixed page and the Excel file do", () => {
    expect(lines).toContain("USA fixed yearly (1)");
    expect(lines).not.toContain("USA fixed monthly");
    // $70 a year at ₹92.42: never twelve times that.
    expect([after("Club dues"), after("Club dues", 2)]).toEqual(["₹539.12", "₹6,469.40"]);
    expect(html).not.toContain("₹77,632.80");
  });

  it("lists the USA's expenses and income under every transaction", () => {
    expect(lines).toContain("USA expenses (2)");
    expect(lines).toContain("USA income (1)");
    expect(after("House deposit", 2)).toBe("₹2,31,05,000");
    expect(after("Salary")).toBe("₹96,34,785");
  });

  it("lists every country's investments under every transaction too", () => {
    expect(lines).toContain("India investments (1)");
    expect(lines).toContain("USA investments (1)");
    expect(lines).toContain("UAE investments (1)");
    expect(after("401k")).toBe("₹13,54,230.26");
    expect(after("Sukuk")).toBe("₹1,25,827.09");
    expect(after(RISKY[2])).toBe("₹6,52,800");
  });

  it("groups rupees the Indian way, with the sign before the rupee mark, and no stray decimals", () => {
    // The list of every transaction has it to the paisa; the Dashboard cards before it are whole.
    expect(lines[lines.lastIndexOf("Flights") + 2]).toBe("₹4,12,345.50");
    expect(after("Total zakat").trim()).toBe("₹95,000");
    expect(after("Total savings").trim()).toMatch(/^-₹[\d,]+(\.\d\d)?$/);
    const text = lines.join("\n");
    expect(text).not.toMatch(/undefined|NaN|null|Infinity|\d\.\d{5,}|₹-|\$-/);
    // Every rupee amount is grouped 3 then 2s, and has no decimals or exactly two.
    for (const amount of text.match(/₹[\d,.]*\d/g)) expect(amount).toMatch(/^₹(\d{1,2},)*(\d{1,3})(\.\d\d)?$|^₹\d+\.\d+$/);
  });

  it("shows an exchange rate to four decimals at most, as the CSV and Excel files do", () => {
    const long = structuredClone(state);
    long.years[2026].summary.fxRate = 92.921234567;
    long.years[2026].rates.AED = 3.672512345678;
    const text = words(buildPdfHtml(long, { scope: "latest", yearId: "2026", currency: "USD" })).join("\n");
    expect(text).not.toMatch(/\d\.\d{5,}/);
    expect(text).toContain("Exchange rate ₹92.9212 for $1");
    expect(text).toContain("₹92.9212 for $1");
    expect(text).toContain("At 3.6725 to $1");
    // A round rate is not padded out.
    expect(lines.join("\n")).toContain("Exchange rate ₹92.42 for $1");
  });

  it("shows each country's money with its own sign", () => {
    const usdLines = words(buildPdfHtml(state, { scope: "latest", yearId: "2026", currency: "USD" }));
    expect(usdLines[usdLines.indexOf("House deposit") + 2]).toBe("$250,000");
    const aed = words(buildPdfHtml(state, { scope: "latest", yearId: "2026", currency: "AED" })).join("\n");
    expect(aed).toMatch(/Dubai rent\nOther\nAED\s48,000\.55/);
  });
});
