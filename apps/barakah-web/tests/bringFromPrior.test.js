import { describe, expect, it } from "vitest";
import {
  defaultBringSourceYearId,
  priorYearsWithLines,
} from "../src/bringFromPrior.js";

function listForKind(kind, year) {
  if (kind === "expense") return year.items || [];
  if (kind === "income") return year.income || [];
  return [];
}

describe("priorYearsWithLines", () => {
  it("returns empty when there is no prior year with lines", () => {
    const years = {
      2026: { id: "2026", label: "2026", items: [{ label: "A" }] },
    };
    expect(priorYearsWithLines(years, "2026", "expense", listForKind)).toEqual([]);
  });

  it("lists only priors that have lines for the kind, oldest to newest", () => {
    const years = {
      2024: { id: "2024", label: "2024", items: [{ label: "Rent" }], income: [] },
      2025: { id: "2025", label: "2025", items: [], income: [{ label: "Salary" }] },
      2026: { id: "2026", label: "2026", items: [], income: [] },
    };
    expect(priorYearsWithLines(years, "2026", "expense", listForKind)).toEqual([
      { id: "2024", label: "2024" },
    ]);
    expect(priorYearsWithLines(years, "2026", "income", listForKind)).toEqual([
      { id: "2025", label: "2025" },
    ]);
  });

  it("excludes the active year even if it has lines", () => {
    const years = {
      2025: { id: "2025", label: "2025", items: [{ label: "X" }] },
      2026: { id: "2026", label: "2026", items: [{ label: "Y" }] },
    };
    expect(priorYearsWithLines(years, "2026", "expense", listForKind)).toEqual([
      { id: "2025", label: "2025" },
    ]);
  });
});

describe("defaultBringSourceYearId", () => {
  it("returns the newest candidate id", () => {
    expect(
      defaultBringSourceYearId([
        { id: "2024", label: "2024" },
        { id: "2025", label: "2025" },
      ])
    ).toBe("2025");
  });

  it("returns null when empty", () => {
    expect(defaultBringSourceYearId([])).toBe(null);
  });
});
