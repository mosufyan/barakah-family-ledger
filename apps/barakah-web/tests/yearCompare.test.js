import { describe, expect, it } from "vitest";
import { compareWords, looseWords, yearCompare } from "../src/yearList.js";

// Made-up lines only.
const line = (label, amount, period) => ({ id: period ? `daily-${label}-${period}` : `typed-${label}`, label, amount, ...(period ? { period } : {}) });
const say = (x) => `$${x}`;
const at = (year, thisMonth = 12) => ({ year, thisYear: 2026, thisMonth });

describe("a year of Family beside the one before", () => {
  const now = [line("Food", 100, "2026-01"), line("Food", 50, "2026-06"), line("Fuel", 25, "2026-06")];
  const then = [line("Food", 80, "2025-01"), line("Food", 40, "2025-09")];

  it("puts each month's lines in that month, for both years", () => {
    const c = yearCompare(now, then, at(2026));
    expect([c.monthly, c.months[0], c.months[5], c.before[0], c.before[8]]).toEqual([true, 100, 75, 80, 40]);
    expect([c.total, c.totalBefore, c.gap]).toEqual([175, 120, 55]);
    expect(compareWords(c, 2026, say)).toBe("$55 more than in 2025");
  });

  it("part way through this year compares only the same months", () => {
    const c = yearCompare(now, then, at(2026, 6));
    expect([c.gap, c.unfinished]).toEqual([95, 5]);
    expect(compareWords(c, 2026, say)).toBe("$95 more than from January to June 2025");
    // A year that is over is always compared whole.
    expect(yearCompare(then, [], at(2025, 6))).toMatchObject({ upTo: 12, unfinished: -1 });
  });

  it("says what has no month instead of guessing one", () => {
    const c = yearCompare(now, [line("Everything", 900, "2025")], at(2026, 6));
    expect(c.before.every((x) => x === 0)).toBe(true);
    expect(looseWords(c, 2026, say)).toBe("Not in the bars, as it has no month: $900 in 2025.");
    expect(compareWords(c, 2026, say)).toBe("$725 less than in 2025");
    expect(looseWords(yearCompare(now, then, at(2026)), 2026, say)).toBe("");
  });

  it("compares fixed costs line by line, and keeps one that stopped", () => {
    const c = yearCompare([line("Rent", 2350), line("Internet", 70)], [line("rent", 2200), line("Gym", 40)], at(2026));
    expect(c.monthly).toBe(false);
    expect(c.parts).toEqual([{ name: "Rent", now: 2350, before: 2200 }, { name: "Internet", now: 70, before: 0 }, { name: "Gym", now: 0, before: 40 }]);
  });

  it("adds the smallest fixed costs together, losing nothing", () => {
    const c = yearCompare(Array.from({ length: 10 }, (_, i) => line(`Cost ${i}`, 100 - i)), [], at(2026));
    expect([c.parts.length, c.parts.at(-1).name]).toEqual([7, "4 more"]);
    expect(c.parts.reduce((sum, p) => sum + p.now, 0)).toBe(c.total);
  });

  it("works with nothing in either year", () => {
    expect(compareWords(yearCompare(now, [], at(2026)), 2026, say)).toBe("Nothing to compare in 2025");
    expect(yearCompare([], then, at(2026)).monthly).toBe(true);
    expect(yearCompare([], [], at(2026))).toMatchObject({ total: 0, totalBefore: 0, parts: [] });
  });
});
