import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { resolvePdfYears } from "../src/pdfReport.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const main = readFileSync(join(root, "src/main.js"), "utf8");

const sampleState = {
  activeYear: "2025",
  years: {
    2024: { label: "2024", summary: { fxRate: 83 } },
    2025: { label: "2025", summary: { fxRate: 84 } },
    2026: { label: "2026", summary: { fxRate: 85 } },
  },
};

describe("PDF one-year picker", () => {
  it("labels the single-year scope as One year (not Latest)", () => {
    expect(main).toMatch(/\["latest",\s*["']One year["']/);
    expect(main).not.toMatch(/\["latest",\s*`Latest/);
  });

  it("shows a year dropdown when the One year scope is selected", () => {
    expect(main).toMatch(/data-scope-panel=["']latest["']/);
    expect(main).toMatch(/data-pdf-year/);
    expect(main).toMatch(
      /pickedYear\s*=\s*sheet\.querySelector\(\s*["']\[data-pdf-year\]["']\s*\)\?\.value/
    );
    expect(main).toMatch(/yearId:\s*pickedYear\s*\|\|\s*latest/);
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
