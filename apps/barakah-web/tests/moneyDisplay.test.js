import { describe, expect, it } from "vitest";
import { inr, usd } from "../src/calc.js";

describe("money display", () => {
  it("puts the minus sign before the currency symbol", () => {
    expect(usd(-5177.87)).toBe("-$5,177.87");
    expect(inr(-123456)).toBe("-₹1,23,456");
  });

  it("keeps zero and tiny rounding leftovers unsigned", () => {
    expect(usd(0)).toBe("$0");
    // Less than a cent is nothing: no minus sign, and no ".00" that a true zero would not have.
    expect(usd(-0.001)).toBe("$0");
    expect(usd(-0.004)).toBe("$0");
    expect(usd(-0.006)).toBe("-$0.01");
    expect(usd(1234.5)).toBe("$1,234.50");
  });
});
