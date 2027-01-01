/**
 * What a usual month is, for every answer that says one: the average of the last six finished months, without a one-time
 * purchase, and then without one month that is still far from all the others. Growth of gold, funds or a business is not in it,
 * which is worth something but is not money to spend. Months somebody names are all counted: only a one-time purchase is left out.
 */
import { NEEDED } from "./insights.js";

const sum = (list, by = (x) => x) => list.reduce((n, x) => n + by(x), 0);
const back = (month, n) => { const [y, m] = month.split("-").map(Number), at = y * 12 + m - 1 - n; return `${Math.floor(at / 12)}-${String((at % 12) + 1).padStart(2, "0")}`; };

/**
 * What a usual month is: the mean, without one month that is far from all the others. Costs that come and go each few
 * months are not odd, so a month is only left out when the rest agree among themselves.
 */
export function typical(list) {
  const all = list.length ? list.reduce((n, x) => n + x, 0) / list.length : 0;
  if (list.length < 4) return { mean: all, odd: -1, all };
  const sorted = [...list].sort((a, b) => a - b), half = sorted.length / 2, middle = sorted.length % 2 ? sorted[Math.floor(half)] : (sorted[half - 1] + sorted[half]) / 2, off = list.map((x) => Math.abs(x - middle)), most = Math.max(...off), odd = off.indexOf(most), next = Math.max(...off.filter((_, i) => i !== odd));
  if (Math.abs(middle) < 0.005 || most <= Math.abs(middle) * 0.5 || most <= next * 3) return { mean: all, odd: -1, all };
  return { mean: (all * list.length - list[odd]) / (list.length - 1), odd, all };
}

/** Rows of one category that hold most of its money in a single purchase: a sofa is not a habit. */
export function oneTimers(rows, single, all = rows) {
  if (!single) return new Set();
  const whole = sum(rows, (x) => x.amount);
  const months = new Set(rows.map((x) => x.month)).size || 1;
  // About half of a usual month in one go, however many months are looked at.
  const large = Math.min(whole * 0.08, (whole / months) * 0.48);
  const known = new Set(all.map((x) => x.month)).size;
  const by = rows.reduce((m, x) => m.set(x.name, [...(m.get(x.name) || []), x]), new Map());
  const out = new Set();
  for (const [name, list] of by) {
    const big = list.reduce((a, b) => (b.amount > a.amount ? b : a));
    if (list.length < 2 && known < 3) continue;
    const others = sum(list, (x) => x.amount) - big.amount;
    // The same category most months, at about this price, is a habit.
    const habit = (sum(all.filter((x) => x.name === name), (x) => x.amount) - big.amount) / known;
    if (big.amount >= large && big.amount >= habit * 4 && (big.amount >= (others + big.amount) * 0.6 || big.amount >= (others / months) * 4) && !NEEDED.test(`${name} ${big.group || ""}`)) out.add(big);
  }
  return out;
}

/**
 * The usual amount of one kind of row over these months. `single` says rows are single purchases, not month totals, so one can be
 * told apart; `every` is all there is of that kind, to know a habit by. `rows` are those counted, over `count` months.
 */
export function usualOf(rows, months, { single = false, named = false, every = rows } = {}) {
  const inside = rows.filter((x) => months.includes(x.month)), once = oneTimers(inside, single, every), left = inside.filter((x) => !once.has(x));
  const sums = months.map((m) => sum(left.filter((x) => x.month === m), (x) => x.amount)), { mean, odd, all } = named ? { ...typical(sums), odd: -1 } : typical(sums);
  const kept = odd >= 0 ? months.filter((_, i) => i !== odd) : months;
  return { month: odd >= 0 ? mean : all, all, once, odd: odd >= 0 ? months[odd] : "", oddSum: odd >= 0 ? sums[odd] : 0, months: kept, count: kept.length || 1, rows: odd >= 0 ? left.filter((x) => x.month !== months[odd]) : left };
}

/** @param {{ spent: { month: string, amount: number }[], earned: { month: string, amount: number }[], today: string, single?: boolean }} rows `earned` without growth */
export function usualMonth({ spent, earned, today, single = false }) {
  const first = [...spent, ...earned].reduce((a, x) => (x.month && (!a || x.month < a) ? x.month : a), "");
  // On its last day a month is finished, as formTime.js counts it.
  const [y, m, d] = today.split("-").map(Number), done = d === new Date(Date.UTC(y, m, 0)).getUTCDate() ? 0 : 1;
  const months = [5, 4, 3, 2, 1, 0].map((n) => back(today.slice(0, 7), n + done)).filter((m) => first && m >= first);
  const [came, out] = [usualOf(earned, months), usualOf(spent, months, { single })];
  return { came: came.month, out: out.month, left: came.month - out.month, months, odd: Boolean(came.odd || out.odd), once: out.once, earned: came, spent: out };
}
