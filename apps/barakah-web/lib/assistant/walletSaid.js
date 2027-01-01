/**
 * Which wallet somebody means: "the amex" is Amex card, "savings" is Ally savings, "cash india" is India cash.
 * Two that fit are both given back, so the person can be asked. Pure text work on their own book.
 */
import { countryOf, GROWS, openWallets } from "../../src/daily/book.js";
import { isTypo } from "./typo.js";
import { tokens } from "./writeParse.js";

/** Words that name no wallet by themselves. */
const SAYS_NOTHING = new Set(["account", "wallet", "bank", "money", "balance", "main", "usual", "own", "app"]);
const OF_KIND = {
  saving: (w) => w.kind === "savings", cash: (w) => w.kind === "cash", investment: (w) => GROWS.includes(w.kind), investing: (w) => GROWS.includes(w.kind), invest: (w) => GROWS.includes(w.kind),
  retirement: (w) => w.kind === "retirement", pension: (w) => w.kind === "retirement", debt: (w) => w.kind === "debt", loan: (w) => w.kind === "debt" && !/\bcard\b/i.test(w.name),
};
/** A loan is paid back, never paid with. A card is both. */
export const isLoan = (w) => w.kind === "debt" && /\b(?:loan|debt|mortgage|emi|finance|owed?|borrow\w*)\b/i.test(w.name);
/** What everyday spending is paid from. */
export const paysWith = (w) => ["spending", "cash"].includes(w.kind) || (w.kind === "debt" && !isLoan(w));
const same = (a, b) => a.length === b.length && a.every((t) => b.includes(t));

/** Every wallet these words fit. All of the words have to be in its name, or be the kind it is. */
export function walletsNamed(words, list) {
  const said = tokens(words);
  if (!said.length) return [];
  const exact = list.filter((w) => same(tokens(w.name), said));
  if (exact.length) return exact;
  const want = said.filter((t) => !SAYS_NOTHING.has(t));
  if (!want.length) return [];
  const part = list.filter((w) => want.every((t) => tokens(w.name).includes(t)));
  if (part.length) return part;
  const kind = list.filter((w) => want.every((t) => OF_KIND[t]?.(w) || tokens(w.name).includes(t)));
  if (kind.length) return kind;
  return list.filter((w) => want.every((t) => t.length > 3 && tokens(w.name).some((x) => x.length > 3 && isTypo(t, x))));
}

/**
 * The wallet named after one of these words, with the longest name that fits, and the text without it.
 * @param {string} leads "to|into"
 * @param {{ list?: object[], country?: string, only?: (phrase: string, after: string, lead: string) => boolean }} [more]
 * @returns {{ wallet: object | null, several: object[], phrase: string, rest: string }}
 */
export function walletAfter(text, book, leads, { list = openWallets(book), country = "", only = () => true } = {}) {
  let best = null;
  for (const m of text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}])(${leads})\\s+(?:(?:my|the|our)\\s+)?`, "giu"))) {
    const start = m.index + m[0].length;
    // A name ends at a comma or a full stop.
    const words = [...text.slice(start).split(/[,;!?]|\.(?=\s|$)/)[0].matchAll(/\S+/gu)].slice(0, 6);
    for (let k = words.length; k > 0; k -= 1) {
      if (!tokens(words[0][0]).length || !tokens(words[k - 1][0]).length) continue;
      const end = start + words[k - 1].index + words[k - 1][0].length, phrase = text.slice(start, end);
      let fits = walletsNamed(phrase, list);
      if (country && fits.some((w) => countryOf(w) === country)) fits = fits.filter((w) => countryOf(w) === country);
      if (!fits.length || !only(phrase, text.slice(end), m[1].toLowerCase())) continue;
      const size = tokens(phrase).length;
      if (!best || size > best.size) best = { size, fits, phrase, from: m.index, to: end + (text.slice(end).match(/^\s+(?:wallet|account|card)\b/i)?.[0].length || 0) };
      break;
    }
  }
  if (!best) return { wallet: null, several: [], phrase: "", rest: text };
  return { wallet: best.fits.length === 1 ? best.fits[0] : null, several: best.fits.length > 1 ? best.fits : [], phrase: best.phrase, rest: `${text.slice(0, best.from)} ${text.slice(best.to)}` };
}

/** Words of a name that many wallets share, so one of them alone in a question points at nothing. */
const SHARED = new Set([...SAYS_NOTHING, "card", "fund", "saving", "loan", "debt", "deposit", "pot", "cash", "investment", "credit"]);
/** The wallets a question is about, such as the car loan in "pay off the car": the ones whose own words are said, best first. */
export function walletsIn(text, list) {
  const said = tokens(text), of = (w) => tokens(w.name), score = (w) => (of(w).every((t) => said.includes(t)) ? 10 : 0) + of(w).filter((t) => !SHARED.has(t) && said.includes(t)).length;
  const found = list.map((w) => ({ w, n: score(w) })).filter((x) => x.n > 0);
  // "The Car loan and the Amex card" are both meant; "house deposit" is not also the one called House.
  const whole = found.filter((x) => x.n >= 10);
  return (whole.length ? [...whole, ...found.filter((x) => x.n < 10 && !of(x.w).some((t) => whole.some((y) => of(y.w).includes(t))))] : found).map((x) => x.w);
}
