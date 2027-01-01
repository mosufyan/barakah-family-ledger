import { currenciesOf } from "../src/homes.js";
import { canFetchLiveFx, defaultFxForYear, finishedYearRate } from "../src/fx.js";

const follows = (id, year) => /^\d{4}$/.test(id) && canFetchLiveFx(id) && year && typeof year === "object" && !year.fxFrozen;

/**
 * This year follows today's exchange rate until its rate is frozen, as any later year does.
 * A finished year, and a frozen one, keep the rate they have: nothing here touches them.
 * @returns {{ ledger: object, moved: boolean }} the same ledger when no rate changed
 */
export function withTodaysRates(ledger, rates) {
  if (!rates || !ledger?.years) return { ledger, moved: false };
  const mine = currenciesOf(ledger).filter((code) => code !== "USD" && Number.isFinite(rates[code]) && rates[code] > 0);
  let moved = false;
  const years = Object.fromEntries(Object.entries(ledger.years).map(([id, year]) => {
    if (!follows(id, year)) return [id, year];
    const next = { ...year };
    for (const code of mine) {
      if (code === "INR") {
        const rate = Number(rates.INR.toFixed(4));
        if (year.summary?.fxRate === rate) continue;
        next.summary = { ...year.summary, fxRate: rate, fxSource: "Open Exchange Rates" };
      } else {
        const rate = Number(rates[code].toPrecision(6));
        if (year.rates?.[code] === rate) continue;
        next.rates = { ...next.rates, [code]: rate };
      }
      moved = true;
    }
    return [id, next];
  }));
  return moved ? { ledger: { ...ledger, years }, moved } : { ledger, moved };
}

const given = (value) => Number.isFinite(Number(value)) && Number(value) > 0;

const latest = (before, id) => before?.years?.[Object.keys(before.years).filter((x) => x < id).sort().pop()];
const usualRate = (id, before) => finishedYearRate(id) ?? (given(latest(before, id)?.summary?.fxRate) ? latest(before, id).summary.fxRate : defaultFxForYear(id));
/** The other currencies of a year that still follows today start as the year before has them. */
const yearRatesOnly = (id, before) => (canFetchLiveFx(id) && latest(before, id)?.rates ? { rates: { ...latest(before, id).rates } } : {});
const withoutRates = ({ rates: _rates, rateGuess: _guess, fxFrozen: _frozen, ...year }) => year;

/**
 * Only the Owner sets, freezes or frees a year's rates. In anyone else's save, every year keeps the rates it had.
 * A currency that had none yet may get its first one, because a country can be added by an Editor.
 */
export function keepRates(before, ledger) {
  const years = Object.fromEntries(Object.entries(ledger.years ?? {}).map(([id, year]) => {
    const old = before?.years?.[id];
    if (!year || typeof year !== "object") return [id, year];
    // A year they add starts with the usual rates, not frozen: the ones typed in a save are not theirs to choose.
    if (!old) return [id, { ...yearRatesOnly(id, before), ...withoutRates(year), summary: { ...year.summary, fxRate: usualRate(id, before) } }];
    const next = { ...year, fxFrozen: Boolean(old.fxFrozen), rates: { ...year.rates, ...old.rates } };
    if (given(old.summary?.fxRate)) next.summary = { ...year.summary, fxRate: old.summary.fxRate };
    if (!Object.keys(next.rates).length) delete next.rates;
    if (old.rateGuess) next.rateGuess = old.rateGuess;
    else delete next.rateGuess;
    return [id, next];
  }));
  return { ...ledger, years };
}

/** Finished years, and frozen ones, that use a currency nobody has given them a rate for. */
export const yearsWithoutRates = (ledger) => Object.entries(ledger?.years ?? {}).flatMap(([id, year]) => {
  if (!/^\d{4}$/.test(id) || follows(id, year)) return [];
  const codes = currenciesOf(ledger).filter((code) => code !== "USD" && code !== "INR" && !given(year.rates?.[code]));
  return codes.length ? [[id, codes]] : [];
});

/**
 * Gives those years their first rates, so Daily, Family and Zakat all use the same one. Never changes a rate that is there.
 * One that is only today's, for want of that year's own, is kept in `rateGuess` too: until the Owner types another, it is shown as close, not as settled.
 * @param {(year: string) => Promise<{ rates: Record<string, number>, own: string[] } | null>} ratesOf the rates of that year; `own` are that year's own
 */
export async function firstRates(ledger, ratesOf) {
  const missing = yearsWithoutRates(ledger);
  let moved = false;
  const years = { ...ledger?.years };
  for (const [id, codes] of missing) {
    const { rates, own = [] } = (await ratesOf(id)) ?? {};
    for (const code of codes) {
      if (!given(rates?.[code])) continue;
      const rate = Number(Number(rates[code]).toPrecision(6));
      years[id] = { ...years[id], rates: { ...years[id].rates, [code]: rate }, ...(own.includes(code) ? {} : { rateGuess: { ...years[id].rateGuess, [code]: rate } }) };
      moved = true;
    }
  }
  return moved ? { ledger: { ...ledger, years }, moved } : { ledger, moved };
}

/** The rates that follow today's, as one short text: a device sees when only they changed. */
export const ratesMark = (ledger) => Object.entries(ledger?.years ?? {}).filter(([id, year]) => follows(id, year))
  .map(([id, year]) => `${id} ${JSON.stringify([year.summary?.fxRate ?? 0, Object.entries(year.rates ?? {}).sort()])}`).join(" ");
