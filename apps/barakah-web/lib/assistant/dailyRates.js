/** The exchange rates a person's own Daily is read with: one place, so every answer about it uses the same ones. */
import { fixedRates } from "../../src/homes.js";
import { normalizeState } from "../../src/model.js";
import { liveRates, monthRates, needsRates } from "../rates.js";

/** Rupees for one dollar in Family's year of that day. */
export function rateOf(ledger, day) {
  const { years = {}, activeYear } = normalizeState(ledger);
  const rate = Number((years[String(day).slice(0, 4)] || years[activeYear])?.summary?.fxRate);
  return rate > 0 ? rate : 85;
}

/** The same rates the app shows: today's, rupees included, and each ended month's and year's own for its totals. */
export async function ratesFor(book, ledger, day, other = false) {
  const [live, months] = other || needsRates(book) ? await Promise.all([liveRates(), monthRates()]) : [null, {}];
  const years = fixedRates(normalizeState(ledger), Number(day.slice(0, 4)));
  return Object.defineProperties({ INR: rateOf(ledger, day), ...live }, { months: { value: months ?? {}, enumerable: false }, years: { value: years, enumerable: false } });
}
