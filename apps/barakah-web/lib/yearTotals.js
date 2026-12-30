/** A household's year totals: no single entries, notes, people or Dailies. */
import { yearMetrics } from "../src/calc.js";

const round = (n) => Number((Number(n) || 0).toFixed(2));

export function yearTotals(ledger) {
  const years = ledger?.years && typeof ledger.years === "object" ? ledger.years : {};
  return Object.keys(years).sort().flatMap((year) => {
    try {
      const m = yearMetrics(years[year]);
      return [{ year, income: round(m.incomePool), expenses: round(m.spendPool), investments: round(m.investPool), left: round(m.net) }];
    } catch {
      return [];
    }
  });
}
