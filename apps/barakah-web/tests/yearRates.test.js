import { describe, expect, it } from "vitest";
import { ratesMark, withTodaysRates } from "../lib/yearRates.js";
import { currentCalendarYearId } from "../src/fx.js";
import { resolveZakatSheet } from "../src/zakat.js";

const NOW = currentCalendarYearId(), LAST = String(NOW - 1), BEFORE = String(NOW - 2);
const books = (more = {}) => ({ homes: ["US", "IN", "AE"], years: {
  [LAST]: { id: LAST, summary: { fxRate: 86 }, rates: { AED: 3.6 } }, [NOW]: { id: NOW, summary: { fxRate: 88 }, ...more },
} });

describe("this year follows today's rate", () => {
  it("until it is frozen, and a finished year never moves", () => {
    const { ledger, moved } = withTodaysRates(books(), { INR: 91.23456, AED: 3.6725, EUR: 0.9 });
    expect(moved).toBe(true);
    expect(ledger.years[NOW].summary.fxRate).toBe(91.2346);
    expect(ledger.years[NOW].rates).toEqual({ AED: 3.6725 });
    expect(ledger.years[LAST]).toEqual(books().years[LAST]);
    expect(withTodaysRates(ledger, { INR: 91.23456, AED: 3.6725 }).moved).toBe(false);
    const frozen = books({ fxFrozen: true });
    expect(withTodaysRates(frozen, { INR: 91 })).toEqual({ ledger: frozen, moved: false });
  });
  it("keeps what there is when there is no answer or a rate that is not real", () => {
    for (const rates of [null, {}, { INR: 0 }, { INR: NaN }, { INR: -4 }]) expect(withTodaysRates(books(), rates).moved).toBe(false);
    expect(withTodaysRates({}, { INR: 90 }).moved).toBe(false);
  });
  it("tells a device when only the rates moved", () => {
    const next = withTodaysRates(books(), { INR: 91 }).ledger;
    expect(ratesMark(next)).not.toBe(ratesMark(books()));
    expect(ratesMark(books({ fxFrozen: true }))).toBe("");
  });
});

describe("Zakat in rupees", () => {
  const year = (id, fxRate, more = {}) => ({ id, label: id, items: [], income: [{ id: `${id}n`, label: "Pay", amount: 100000, category: "income" }], usaItems: [], usaIncome: [], indiaInvestItems: [{ id: `${id}v`, label: "Fund", amount: 40000, category: "mutual-funds" }], usaInvestItems: [], summary: { fxRate }, ...more });
  const a = year(BEFORE, 80), b = year(LAST, 86), now = year(NOW, 91);
  const cashOf = (s) => s.rows.find((r) => r.category === "cash").amount;

  it("shows each earlier year at its own rate, the same rupees as in Family", () => {
    const sheet = resolveZakatSheet({ year: now, priorYears: [a, b], previousYear: b, displayCurrency: "INR" });
    expect(cashOf(sheet)).toBeCloseTo(120000, 2);
    expect(sheet.rows.find((r) => r.category === "mutual-funds").amount).toBeCloseTo(80000, 2);
    expect(sheet.total).toBeCloseTo(200000, 2);
    expect(sheet.due).toBeCloseTo(5000, 2);
  });
  it("does not move when this year's rate moves, and dollars are as before", () => {
    const at = (fxRate, displayCurrency) => resolveZakatSheet({ year: { ...now, summary: { fxRate } }, priorYears: [a, b], previousYear: b, displayCurrency });
    expect(at(91, "INR").total).toBe(at(99, "INR").total);
    expect(at(91, "USD").total).toBeCloseTo(100000 / 80 + 100000 / 86, 1);
  });
  it("values what is typed for a year at that year's rate", () => {
    const typed = (y) => resolveZakatSheet({ year: { ...y, zakatAssets: [{ id: "z", manual: true, category: "cash", amount: 1000, currency: "USD" }] }, priorYears: [], displayCurrency: "INR" }).total;
    expect([typed(b), typed(now)]).toEqual([86000, 91000]);
  });
});
