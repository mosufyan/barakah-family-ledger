import { describe, expect, it } from "vitest";
import { CATEGORIES, guessCategory } from "../src/categories.js";
import { yearMetrics } from "../src/calc.js";


describe("donations giving card", () => {
  it("exposes Donations as a built-in expense category", () => {
    expect(CATEGORIES.some((c) => c.id === "donations")).toBe(true);
    expect(guessCategory("Annual donation")).toBe("donations");
    expect(guessCategory("Sadaqah milap")).toBe("sadaqah");
  });

  it("includes donationsUsd inside givingUsd", () => {
    const m = yearMetrics({
      summary: { fxRate: 100 },
      items: [{ amount: 1000, category: "donations" }],
      income: [],
      usaItems: [],
      usaIncome: [],
    });
    expect(m.donationsUsd).toBe(10);
    expect(m.givingUsd).toBe(10);
  });
});
