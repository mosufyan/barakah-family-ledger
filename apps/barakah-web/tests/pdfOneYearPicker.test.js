import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resolvePdfYears } from "../src/pdfReport.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const page = readFileSync(join(root, "src/reports/page.js"), "utf8");

const sampleState = {
  activeYear: "2025",
  years: {
    2024: { label: "2024", summary: { fxRate: 83 } },
    2025: { label: "2025", summary: { fxRate: 84 } },
    2026: { label: "2026", summary: { fxRate: 85 } },
  },
};

describe("PDF one-year picker", () => {
  it("offers One year, with its own year to choose", () => {
    expect(page).toMatch(/"One year"/);
    expect(page).toMatch(/pick\("year", "Year"/);
  });

  it("resolves a specific yearId for the latest/one-year scope", () => {
    expect(resolvePdfYears(sampleState, { scope: "latest", yearId: "2024" })).toEqual([
      "2024",
    ]);
    expect(resolvePdfYears(sampleState, { scope: "latest", yearId: "2026" })).toEqual([
      "2026",
    ]);
  });
});
