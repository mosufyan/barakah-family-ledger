import { describe, expect, it } from "vitest";
import { axisNumbers, xyChart } from "../lib/assistant/yearChart.js";

const range = (kind, values) => {
  const chart = xyChart({ title: "t", years: values.map((_, i) => 2024 + i), yLabel: "USD", series: [{ kind, values }] });
  return chart.match(/"USD" ([\d.]+) --> ([\d.]+)/).slice(1).map(Number);
};

describe("chart axis", () => {
  it("holds every value, starts bars at zero and never crowds the numbers", () => {
    for (let n = 0.5; n < 5_000_000; n *= 1.13) {
      const bar = range("bar", [n * 0.6, n]);
      expect(bar[0]).toBe(0);
      for (const [lo, hi] of [bar, range("line", [n * 0.6, n]), range("line", [n * 0.98, n]), range("line", [n, n])]) {
        expect(hi).toBeGreaterThanOrEqual(Math.round(n * 100) / 100);
        expect(axisNumbers(lo, hi), `${lo} to ${hi}`).toBeLessThanOrEqual(11);
      }
    }
    expect(range("line", [0, 0])[1]).toBeGreaterThan(0);
  });
});
