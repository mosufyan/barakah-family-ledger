/**
 * What one person's Daily adds to the household's Zakat from 2027 on: what they have, less what they saved since the
 * last Zakat day. Only a sum for each country, and for each kind of investment, leaves their Daily, and only after they
 * said yes (`settings.zakat`). Never a wallet, a name or a transaction. Shared with the iPhone through the core.
 */
import { currencyOf } from "../countries.js";
import { isHome } from "../homes.js";
import { nextZakatDue, normalizeZakatDue } from "../zakat.js";
import { coins, countryOf, INVESTING, putInBy } from "./book.js";

/** 1 Ramadan, for a household that has not chosen a day. */
export const USUAL_DUE = { calendar: "islamic", month: 9, day: 1 };
/** The first year that counts this way. */
export const ZAKAT_BY_SAVINGS = 2027;
const CASH = ["spending", "savings", "cash"];
const before = (day, days) => new Date(Date.parse(`${day}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);

/** From the last Zakat day to the one in `year`, as { from, to }, or null where the device has no such calendar. */
export function zakatSpan(due, year) {
  const rule = normalizeZakatDue(due) ?? USUAL_DUE;
  const to = nextZakatDue(rule, `${year}-01-01`)?.on;
  // An Islamic year has 354 or 355 days and a calendar year 365 or 366.
  const from = to && nextZakatDue(rule, before(to, rule.calendar === "islamic" ? 360 : 370))?.on;
  return from && from < to ? { from, to } : null;
}

/**
 * @param {object} book their Daily
 * @param {object} sums dailySums of the same book
 * @param {{ year: number, due?: object | null, hidden?: Set<string> }} given hidden: wallets they keep private, which never count here
 */
export function zakatMoneyOf(book, sums, { year, due = null, hidden = new Set() }) {
  const span = zakatSpan(due, year);
  if (!span) return null;
  const counts = (w) => w.inNetWorth && (CASH.includes(w.kind) || w.kind === "investing");
  const wallets = book.wallets.filter((w) => counts(w) && !hidden.has(w.id));
  const mine = new Map(wallets.map((w) => [w.id, { w, saved: 0, later: 0, added: 0, laterPut: 0 }]));
  // What each wallet gained inside the span, and after it, so a day that is over keeps its figures.
  const move = (id, entry, amount) => {
    const at = mine.get(id);
    if (!at) return;
    const put = putInBy(book, entry, id, sums.arrived);
    if (entry.date > span.to) { at.later += amount; at.laterPut += put; } else { at.saved += amount; at.added += put; }
  };
  for (const entry of book.entries) {
    if (entry.date < span.from || !sums.hasCounted(entry)) continue;
    move(entry.wallet, entry, entry.type === "income" ? entry.amount : -entry.amount);
    if (entry.type === "transfer" && entry.to !== entry.wallet) move(entry.to, entry, sums.arrived(entry));
  }
  const [balances, { each }] = [sums.balances(), sums.investing(book.wallets)];
  const homes = {};
  for (const country of [...new Set(wallets.map(countryOf))]) {
    const money = currencyOf(country);
    const here = [...mine.values()].filter(({ w }) => countryOf(w) === country);
    const home = (w, amount) => sums.convert(amount, w.currency, money);
    const cash = { now: 0, saved: 0 };
    const invest = {};
    for (const { w, saved, later, added, laterPut } of here) {
      const now = (balances.get(w.id) || 0) - later;
      if (w.kind !== "investing") {
        cash.now += home(w, now);
        cash.saved += home(w, saved);
        continue;
      }
      const kind = INVESTING.has(sums.investKind(w)) ? sums.investKind(w) : "other";
      const given = each.get(w.id)?.putIn ?? null;
      const at = (invest[kind] ??= { worth: 0, put: 0, added: 0 });
      const worth = Math.max(0, home(w, now));
      at.worth += worth;
      at.put += given === null ? worth : Math.max(0, home(w, given - laterPut));
      at.added += Math.max(0, home(w, added));
      if (given === null && worth) at.unsure = true;
    }
    // Savings keep their sign: what one country lost comes off what another gained, once they are added up.
    const [now, saved] = [coins(money, cash.now), coins(money, cash.saved)];
    const kinds = Object.entries(invest).map(([kind, x]) => [kind, { ...x, worth: coins(money, x.worth), put: coins(money, x.put), added: coins(money, x.added) }]).filter(([, x]) => x.worth || x.put);
    if (now || saved || kinds.length) homes[country] = { ...(now || saved ? { cash: { now, saved } } : {}), ...(kinds.length ? { invest: Object.fromEntries(kinds) } : {}) };
  }
  return { year, ...span, on: sums.today < span.to ? sums.today : span.to, homes, ...(book.wallets.some((w) => counts(w) && hidden.has(w.id)) ? { part: true } : {}) };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const plain = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
const amount = (x) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1e13;
const signed = (x) => typeof x === "number" && amount(Math.abs(x));
const some = (pairs) => { const kept = pairs.filter(([, x]) => x !== undefined); return kept.length ? Object.fromEntries(kept) : undefined; };

/** What the server wrote, by year and person, and nothing else. A country Family no longer has keeps none. */
export const cleanZakatMoney = (value, homes) => some(Object.entries(plain(value)).filter(([year]) => /^\d{4}$/.test(year) && Number(year) >= ZAKAT_BY_SAVINGS)
  .map(([year, people]) => [year, cleanPeople(people, homes, Number(year))]));
function cleanPeople(value, homes, year) {
  const cash = (x) => (signed(x?.now) && signed(x.saved) ? { now: x.now, saved: x.saved } : undefined);
  const invest = (all) => some(Object.entries(plain(all)).filter(([kind, x]) => INVESTING.has(kind) && amount(x?.worth) && amount(x?.put) && amount(x?.added))
    .map(([kind, x]) => [kind, { worth: x.worth, put: x.put, added: x.added, ...(x.unsure === true ? { unsure: true } : {}) }]));
  const home = (x) => some([["cash", cash(x?.cash)], ["invest", invest(x?.invest)]]);
  return some(Object.entries(plain(value)).filter(([id, x]) => /^[A-Za-z0-9_-]{1,64}$/.test(id) && x?.year === year && [x.from, x.to, x.on].every((d) => DAY.test(d))).map(([id, x]) => {
    const kept = some(Object.entries(plain(x.homes)).filter(([code]) => isHome(code) && homes.includes(code)).map(([code, one]) => [code, home(one)]));
    return [id, kept && { year: x.year, from: x.from, to: x.to, on: x.on, homes: kept, ...(x.part === true ? { part: true } : {}) }];
  }));
}
