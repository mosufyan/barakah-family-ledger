/** Every country's lines of one kind as one list, in one money. Used by the website and, through the shared core, the iPhone app. */
import { homesOf, homeName, kindFor, listFor, rateFor, rateIn } from "./homes.js";

export const EVERY = "both";

/**
 * Each line keeps its id and kind, so it is still changed in its own country. Its amount is converted at the
 * rate of the year it is in. Fixed costs are kept by the month everywhere but the USA, so here they all become a year's.
 * @returns {Array<Record<string, unknown> & { kind: string, home: string, ownAmount: number, amount: number }>}
 */
export function linesTogether(state, yearId, type, currency) {
  const year = state.years?.[yearId];
  if (!year) return [];
  return homesOf(state).flatMap((home) => {
    const kind = kindFor(home, type);
    const times = type === "fixed" && home !== "US" ? 12 : 1;
    const rate = rateIn(year, currency) / rateFor(year, home);
    return (listFor(year, home, type) || []).map((item) => {
      const ownAmount = Number(item.amount) || 0;
      return { ...item, kind, home, ownAmount, amount: Number((ownAmount * times * rate).toFixed(2)) };
    });
  });
}

/** Where a line is from, and what it is there: "India, ₹40,000". */
export const fromWhere = (line, say) => `${homeName(line.home)}${say ? `, ${say}` : ""}`;
