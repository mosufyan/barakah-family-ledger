/**
 * A home can choose its own investments in Year instead of having Daily work them out.
 * Money moved into a brokerage may only sit there as cash, so for such a home the family types
 * what they invested, or picks the transfers from Daily that really were investments.
 * Shared with the iPhone through the core.
 */
import { countsBy, countryOf, GROWS, investingGuess } from "./daily/book.js";
import { investCategoryMap } from "./categories.js";
import { currencyOf } from "./countries.js";
import { isHome } from "./homes.js";
import { totalsFollowLines } from "./model.js";

/** Homes whose investments are chosen in Year, not sent by Daily. */
export const investChosen = (state, country) => Array.isArray(state?.investChosen) && state.investChosen.includes(country);

/** Keeps only real home codes, each once. */
export const cleanInvestChosen = (value) => (Array.isArray(value) ? [...new Set(value.filter((code) => typeof code === "string" && isHome(code)))] : []);

/** The kind of investment a line in Family is, as Daily's groups name them. */
export const investKindOf = (line) => (investCategoryMap[line?.category] ? line.category : "other");
/** The kinds someone picks by hand in a country and year: "every" one where the household chooses them all in Family. */
export function investPicks(state, country, year) {
  if (investChosen(state, country)) return "every";
  return [...new Set(Object.values(state?.investKinds?.[`${country}:${year}`] ?? {}).flatMap((x) => x.pick ?? []))];
}
/** Whether investments can be typed or picked there. */
export const canPickInvest = (state, country, year) => investPicks(state, country, year).length > 0;

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const plain = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
const amount = (x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1e13;
const filled = (pairs) => { const kept = pairs.filter(([, x]) => x !== undefined); return kept.length ? Object.fromEntries(kept) : undefined; };
/**
 * What the server wrote about shared worth, and nothing else: see src/daily/familyInvest.js. A country Family no longer has
 * keeps none. `false` stays: it says the country was turned off, so nothing is shown until its person chooses again.
 */
export const cleanInvestWorth = (value, homes) => filled(Object.entries(plain(value)).filter(([code]) => isHome(code)).map(([code, people]) => [code, filled(Object.entries(plain(people)).filter(([id]) => ID.test(id)).map(([id, kinds]) => [id,
  kinds === false ? false : homes.includes(code) ? filled(Object.entries(plain(kinds)).filter(([kind, x]) => investCategoryMap[kind] && amount(x?.worth) && amount(x?.invested) && Number.isInteger(x?.year))
    .map(([kind, x]) => [kind, { year: x.year, worth: x.worth, invested: x.invested, ...(amount(x.gain) ? { gain: x.gain } : {}), ...(x.part === true ? { part: true } : {}),
      ...(Number.isInteger(x.last?.year) && amount(x.last.worth) ? { last: { year: x.last.year, worth: x.last.worth, ...(x.last.part === true ? { part: true } : {}) } } : {}) }])) : undefined]))]));
/** Which kinds each person picks by hand, by country and year. */
export const cleanInvestKinds = (value, homes) => filled(Object.entries(plain(value)).filter(([key]) => /^[A-Z]{2}:\d{4}$/.test(key) && homes.includes(key.slice(0, 2))).map(([key, people]) => [key, filled(Object.entries(plain(people)).filter(([id]) => ID.test(id)).map(([id, x]) => {
  const list = (name) => (Array.isArray(x?.[name]) ? [...new Set(x[name].filter((kind) => investCategoryMap[kind]))] : []);
  return [id, filled(["pick", "off"].map((name) => [name, list(name).length ? list(name) : undefined]))];
}))]));

/** The id of a line picked from a Daily transfer, so the same transfer is never added twice. */
export const pickedId = (entryId) => `pick-${String(entryId).replace(/[^A-Za-z0-9_-]/g, "").slice(0, 59)}`;

const isInvesting = (wallet) => Boolean(wallet) && (Boolean(wallet.invest) || GROWS.includes(wallet.kind));

/**
 * Transfers in one year into a home's investment, retirement or children wallets, from a wallet that
 * is not one, newest first. Only transfers that arrive in the home's own money are offered.
 * `picked` says which wallets are picked by hand; Daily counts the others, so they offer nothing.
 * @returns {{ id: string, entryId: string, date: string, period: string, from: string, to: string, amount: number, type: string, added: boolean }[]}
 */
export function investCandidates(book, country, yearId, today, lines = [], picked = () => true) {
  if (!book?.entries || !book?.wallets) return [];
  const wallets = new Map(book.wallets.map((w) => [w.id, w]));
  const money = currencyOf(country);
  const have = new Set(lines.map((x) => x.id));
  return book.entries
    .filter((e) => e.type === "transfer" && String(e.date).startsWith(`${yearId}-`) && countsBy(e, today))
    .flatMap((e) => {
      const [from, to] = [wallets.get(e.wallet), wallets.get(e.to)];
      // Money moved between two wallets of the same kind (brokerage to brokerage, an IRA rollover) is not new
      // money invested; from any other kind it is, a brokerage's cash into a Roth IRA too.
      const sameKind = isInvesting(from) && picked(from) && from.kind === to?.kind;
      if (!to || !isInvesting(to) || !picked(to) || sameKind || countryOf(to) !== country || to.currency !== money) return [];
      const amount = Number(e.toAmount ?? (from?.currency === to.currency ? e.amount : NaN));
      if (!Number.isFinite(amount) || amount <= 0) return [];
      const id = pickedId(e.id);
      return [{
        id, entryId: String(e.id), date: e.date, period: e.date.slice(0, 7), from: from?.name || "A wallet", to: to.name,
        amount: Math.round(amount * 100) / 100, type: to.invest || investingGuess(to.name), added: have.has(id),
      }];
    })
    .sort((a, b) => (b.date > a.date ? 1 : b.date < a.date ? -1 : 0));
}

/**
 * A picked line whose transfer was changed or deleted in Daily since: the line keeps its own amount
 * until someone changes it, and only says so. Returns "" when it still matches, or the words to show.
 */
export function pickedNote(line, book) {
  if (!line?.source?.entry || !book?.entries) return "";
  const entry = book.entries.find((e) => String(e.id) === line.source.entry);
  if (!entry) return "Deleted in Daily";
  const amount = Number(entry.toAmount ?? entry.amount);
  return Math.abs(amount - Number(line.source.amount)) > 0.004 || entry.date !== line.source.date ? "Changed in Daily" : "";
}

/** Lines for one investment, every month from `month` to `last`, in one year. */
export function monthlyLines({ yearId, month, last, make }) {
  const out = [];
  for (let m = month; m <= last; m += 1) out.push(make(`${yearId}-${String(m).padStart(2, "0")}`));
  return out;
}

/* ---------- Changes, the same on the website and the iPhone ---------- */

/**
 * Turns choosing investments on or off for a home. Turning it on takes away the lines Daily worked out, in every
 * year, and brings back the ones typed or picked before Daily took over.
 */
export function setInvestSource(state, country, chosen, { listFor, setListFor, fromDaily }) {
  const now = new Set(cleanInvestChosen(state.investChosen));
  let removed = 0;
  if (chosen) {
    now.add(country);
    for (const year of Object.values(state.years)) {
      const list = listFor(year, country, "invest");
      const kept = list.filter((x) => !fromDaily(x));
      removed += list.length - kept.length;
      const have = new Set(kept.map((x) => x.id));
      const { [`${country}:invest`]: aside = [], ...others } = year.typedBefore ?? {};
      setListFor(year, country, "invest", [...kept, ...aside.filter((x) => !have.has(x.id))]);
      if (Object.keys(others).length) year.typedBefore = others;
      else delete year.typedBefore;
      // Or the next reading makes a line up from the old total.
      totalsFollowLines(year);
    }
  } else now.delete(country);
  state.investChosen = [...now];
  return removed;
}

/** Adds the ticked transfers from Daily as investment lines, each once. Returns how many were added. */
export function addPickedInvestments(list, offer, ticked, { allowed, stamp }) {
  const want = new Set(ticked);
  let added = 0;
  for (const c of offer) {
    if (!want.has(c.id) || c.added || list.some((x) => x.id === c.id)) continue;
    list.push({ id: c.id, label: c.to, amount: c.amount, category: allowed.has(c.type) ? c.type : "other", period: c.period,
      source: { entry: c.entryId, amount: c.amount, date: c.date }, createdAt: stamp, updatedAt: stamp });
    added += 1;
  }
  return added;
}

/** The months an investment typed in Year goes into: its month, or every month from it to the last one allowed. */
export function investMonths(yearId, today, month, repeat) {
  const [thisYear, thisMonth] = String(today).split("-").map(Number);
  const yearNo = Number(yearId);
  const last = yearNo === thisYear ? thisMonth : yearNo < thisYear ? 12 : 1;
  const from = Math.min(Math.max(1, Math.round(Number(month)) || 1), 12);
  if (!repeat || from > last) return [from];
  return Array.from({ length: last - from + 1 }, (_, i) => from + i);
}
