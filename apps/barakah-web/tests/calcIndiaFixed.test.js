import { describe, expect, it } from "vitest";
import { indiaFixedMonthly } from "../src/calc.js";

describe("indiaFixedMonthly", () => {
  const state = {
    years: {
      2025: {
        indiaFixed: [
          { id: "rent", amount: 1000 },
          { id: "wifi", amount: 500 },
        ],
      },
      2026: {
        indiaFixed: [
          { id: "rent", amount: 1000 },
          { id: "wifi", amount: 200 },
        ],
      },
    },
  };

  it("sums India fixed lines for the requested year only", () => {
    expect(indiaFixedMonthly(state, 2025)).toBe(1500);
    expect(indiaFixedMonthly(state, 2026)).toBe(1200);
  });
});
