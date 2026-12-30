import { currenciesOf } from "../src/homes.js";
import { canFetchLiveFx } from "../src/fx.js";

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

/** The rates that follow today's, as one short text: a device sees when only they changed. */
export const ratesMark = (ledger) => Object.entries(ledger?.years ?? {}).filter(([id, year]) => follows(id, year))
  .map(([id, year]) => `${id} ${JSON.stringify([year.summary?.fxRate ?? 0, Object.entries(year.rates ?? {}).sort()])}`).join(" ");
