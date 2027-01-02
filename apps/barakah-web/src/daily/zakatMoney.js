/**
 * What one person's Daily adds to the household's Zakat from 2027 on: what they have, less the new money of this Zakat
 * year (everything that came in, less everything spent, less what went to accounts that are not counted).
 *
 * Only sums for each country leave their Daily, and only after they said yes (`settings.zakat`): never a wallet, a name or
 * a transaction. `zakatDetail` has the accounts and categories behind the sums, and is only ever sent to that same person.
 * Shared with the iPhone through the core.
 */
import { currencyOf, flagOf } from "../countries.js";
import { homeName, isHome } from "../homes.js";
import { nextZakatDue, normalizeZakatDue } from "../zakat.js";
import { categoryOf, coins, countryOf, INVESTING, moneyText, putInBy } from "./book.js";

/** 1 Ramadan, for a household that has not chosen a day. */
export const USUAL_DUE = { calendar: "islamic", month: 9, day: 1 };
/** The first year that counts this way. Earlier years are never worked out like this. */
export const ZAKAT_BY_SAVINGS = 2027;
/** Accounts that do not count unless their person includes them. */
export const NOT_COUNTED = { retirement: "Retirement", children: "Children’s accounts", insurance: "Insurance", gift: "Gift cards", other: "Other accounts" };
const MONTHLY_MOST = 1e10;
const before = (day, days) => new Date(Date.parse(`${day}T12:00:00Z`) - days * 86_400_000).toISOString().slice(0, 10);
const sum = (list, pick) => list.reduce((all, x) => all + pick(x), 0);

/**
 * The Zakat year that ends before the Zakat day in `year`: { from, to, day }, with `to` the last day before it
 * (1 Ramadan to the last day of Shaban). Null where the device has no such calendar.
 */
export function zakatSpan(due, year) {
  const rule = normalizeZakatDue(due) ?? USUAL_DUE;
  const day = nextZakatDue(rule, `${year}-01-01`)?.on;
  // An Islamic year has 354 or 355 days and a calendar year 365 or 366.
  const from = day && nextZakatDue(rule, before(day, rule.calendar === "islamic" ? 360 : 370))?.on;
  return from && from < day ? { from, to: before(day, 1), day } : null;
}

const INSURED = /insur|\blic\b|life|sanchay|policy/i, GIFT = /gift/i;
const LOAN = /loan|mortgage|\bemi\b|financ|lease/i;

/** Which accounts a wallet belongs with: "counted", "debt", "sent" (money that left), or a key of NOT_COUNTED. */
function groupOf(w) {
  if (w.kind === "debt" || w.kind === "other") return w.kind === "debt" ? "debt" : "sent";
  if (w.kind === "retirement" || w.kind === "children") return w.kind;
  if (w.inNetWorth) return "counted";
  return INSURED.test(w.name) ? "insurance" : GIFT.test(w.name) ? "gift" : "other";
}

/** The country a wallet such as "Sent to India" says its money went to: one of the person's own, never its own. */
function sentTo(w, countries) {
  const own = countryOf(w);
  return countries.find((code) => code !== own && new RegExp(`\\b${homeName(code).replace(/[^\p{L}\p{N} ]/gu, ".")}\\b`, "iu").test(w.name)) ?? "";
}

/** Each wallet's figures, in the money of its country, and which side of the sum it is on. Private wallets are not here. */
function walletsFor(book, sums, { year, due = null, hidden = new Set() }) {
  const span = zakatSpan(due, year);
  if (!span) return null;
  const choices = book.settings?.zakat ?? {};
  const include = new Set(choices.include ?? []);
  const arrived = new Map((choices.sent ?? []).map((x) => [x.wallet, x.arrived]));
  const monthly = new Map((choices.debts ?? []).map((x) => [x.wallet, x]));
  const countries = [...new Set(book.wallets.map(countryOf))];
  const [balances, { each }] = [sums.balances(), sums.investing(book.wallets)];
  const all = new Map(book.wallets.filter((w) => !hidden.has(w.id)).map((w) => {
    const group = groupOf(w), to = group === "sent" ? sentTo(w, countries) : "";
    return [w.id, { w, group, to, country: countryOf(w), counts: group === "counted" || (Object.hasOwn(NOT_COUNTED, group) && include.has(w.id)),
      reached: group === "sent" && (arrived.get(w.id) ?? Boolean(to)), net: 0, added: 0, later: 0, laterPut: 0, cross: 0, income: new Map(), expense: new Map() }];
  }));
  const plus = (map, key, amount) => map.set(key, (map.get(key) ?? 0) + amount);
  const move = (id, entry, amount, other) => {
    const at = all.get(id);
    if (!at) return;
    const put = putInBy(book, entry, id, sums.arrived);
    if (entry.date > span.to) { at.later += amount; at.laterPut += put; return; }
    at.net += amount;
    at.added += put;
    if (entry.type === "transfer" && all.has(other) && all.get(other).country !== at.country) at.cross += amount;
    if (entry.type !== "transfer") plus(at[entry.type], entry.category, entry.amount);
  };
  for (const entry of book.entries) {
    if (entry.date < span.from || !sums.hasCounted(entry)) continue;
    move(entry.wallet, entry, entry.type === "income" ? entry.amount : -entry.amount, entry.to);
    if (entry.type === "transfer" && entry.to !== entry.wallet) move(entry.to, entry, sums.arrived(entry), entry.wallet);
  }
  const list = [...all.values()].map((at) => {
    const { w } = at, money = currencyOf(at.country), home = (x) => sums.convert(x, w.currency, money);
    const now = home((balances.get(w.id) || 0) - at.later), given = each.get(w.id)?.putIn ?? null;
    const invests = ["investing", "retirement", "children"].includes(w.kind);
    const worth = invests || at.group !== "counted" ? Math.max(0, now) : now;
    const maps = Object.fromEntries(["income", "expense"].map((type) => [type, [...at[type]].map(([id, x]) => [id, home(x)])]));
    const owed = at.group === "debt" ? Math.max(0, -now) : 0, said = monthly.get(w.id);
    const loan = (said?.type ?? (LOAN.test(w.name) ? "loan" : "card")) === "loan";
    return {
      ...at, ...maps, money, invests, now, worth, put: invests && given !== null ? Math.max(0, home(given - at.laterPut)) : worth,
      unsure: invests && given === null && worth > 0, net: home(at.net), added: home(at.added), cross: home(at.cross),
      kind: w.kind === "investing" ? (INVESTING.has(sums.investKind(w)) ? sums.investKind(w) : "other") : "",
      owed, loan, monthly: said?.monthly ?? null, all: said?.all === true,
      // A card comes off in full. Of a loan only the next 12 months, which its person has to say once.
      off: !loan || said?.all ? owed : Math.min(owed, 12 * (said?.monthly ?? 0)), ask: loan && !said?.all && said?.monthly == null && owed > 0,
    };
  });
  return { span, list, part: book.wallets.some((w) => hidden.has(w.id) && groupOf(w) !== "sent") };
}

/** One country's sums. `fresh` is its new money still with the person, before money sent without an arrival is moved over. */
function countrySums(here, money) {
  const round = (x) => coins(money, x);
  const counted = here.filter((x) => x.counts);
  const both = (list) => ({ worth: round(sum(list, (x) => x.worth)), put: round(sum(list, (x) => x.put)) });
  const by = (key, list) => Map.groupBy ? [...Map.groupBy(list, key)] : [...list.reduce((m, x) => m.set(key(x), [...(m.get(key(x)) ?? []), x]), new Map())];
  const invest = Object.fromEntries(by((x) => x.kind, counted.filter((x) => x.group === "counted" && x.w.kind === "investing"))
    .map(([kind, list]) => [kind, { ...both(list), added: round(Math.max(0, sum(list, (x) => x.added))), ...(list.some((x) => x.unsure) ? { unsure: true } : {}) }]).filter(([, x]) => x.worth || x.put));
  const more = Object.fromEntries(by((x) => x.group, counted.filter((x) => x.group !== "counted")).map(([group, list]) => [group, both(list)]).filter(([, x]) => x.worth || x.put));
  const debts = Object.fromEntries([["cards", false], ["loans", true]].map(([name, loan]) => {
    const list = here.filter((x) => x.group === "debt" && x.loan === loan);
    return [name, { owed: round(sum(list, (x) => x.owed)), off: round(sum(list, (x) => x.off)), ...(list.some((x) => x.ask) ? { ask: true } : {}) }];
  }).filter(([, x]) => x.owed));
  const all = (type) => sum(here, (x) => sum(x[type], ([, amount]) => amount));
  const [came, out] = [all("income"), all("expense")];
  // Spending on a card is spending, so a debt's own moves belong here; paying one back is not.
  const fresh = sum(here.filter((x) => x.counts || x.group === "debt" || x.reached), (x) => x.net);
  const cross = sum(here, (x) => x.cross);
  const sent = Object.fromEntries(by((x) => x.to, here.filter((x) => x.reached && x.to && x.net > 0)).map(([to, list]) => [to, round(sum(list, (x) => x.net))]));
  return {
    cash: round(sum(counted.filter((x) => x.group === "counted" && x.w.kind !== "investing"), (x) => x.now)), invest, more, debts,
    flow: { in: round(came), out: round(out), away: round(came - out + cross - fresh), cross: round(cross), fresh: round(fresh) }, sent,
  };
}

const filled = (x) => Object.fromEntries(Object.entries(x).filter(([, v]) => v !== 0 && !(v && typeof v === "object" && !Object.keys(v).length)));

/**
 * The sums a person shares for one year.
 * @param {object} book their Daily
 * @param {object} sums dailySums of the same book
 * @param {{ year: number, due?: object | null, hidden?: Set<string> }} given hidden: wallets they keep private, which never count here
 */
export function zakatMoneyOf(book, sums, given) {
  const found = walletsFor(book, sums, given);
  if (!found) return null;
  const homes = {};
  for (const country of [...new Set(found.list.map((x) => x.country))]) {
    const all = countrySums(found.list.filter((x) => x.country === country), currencyOf(country));
    const { flow, ...rest } = all;
    const kept = filled({ ...rest, ...(Object.values(flow).some(Boolean) ? { flow } : {}) });
    if (Object.keys(kept).length) homes[country] = kept;
  }
  return { year: given.year, ...found.span, on: sums.today < found.span.day ? sums.today : found.span.day, homes, ...(found.part ? { part: true } : {}) };
}

/**
 * The accounts and categories behind a person's own sums, as text for both apps, and what they can choose. Only for
 * the person whose Daily it is. Ids are their own wallets', to send a choice back with.
 */
export function zakatDetail(book, sums, { year, due = null, hidden = new Set(), shown = "USD" }) {
  const found = year >= ZAKAT_BY_SAVINGS ? walletsFor(book, sums, { year, due, hidden }) : null;
  const base = { share: book.settings?.zakat?.share === true, can: Boolean(found), part: found?.part === true };
  if (!found) return { ...base, cash: [], invest: [], fresh: null, notCounted: [], debts: [], sent: [] };
  const { list } = found;
  const countries = [...new Set(list.map((x) => x.country))];
  const say = (money, x) => moneyText(money, x, false);
  // The same amount in the money the page is shown in.
  const beside = (money, x) => (money === shown ? "" : say(shown, sums.convert(x, money, shown)));
  const land = (country, total) => ({ country, name: homeName(country), flag: flagOf(country), total: say(currencyOf(country), total), other: beside(currencyOf(country), total) });
  const account = (x) => ({ id: x.w.id, name: x.w.name, icon: x.w.icon ?? "", color: x.w.color ?? "", put: say(x.money, x.put), worth: say(x.money, x.worth), invests: x.invests, unsure: x.unsure, on: x.counts });
  const places = (wanted, amount, row) => countries.map((country) => {
    const here = list.filter((x) => x.country === country && wanted(x));
    return { ...land(country, sum(here, amount)), rows: here.sort((a, b) => Math.abs(amount(b)) - Math.abs(amount(a))).map(row), any: here.length > 0 };
  }).filter((x) => x.any).map(({ any: _any, ...x }) => x);
  const used = (x) => x.now || x.put || x.worth;
  const isCash = (x) => x.group === "counted" && x.w.kind !== "investing" && used(x);
  const isInvest = (x) => x.group === "counted" && x.w.kind === "investing" && used(x);
  const both = (wanted) => places(wanted, (x) => x.put, account).map((x) => {
    const here = list.filter((y) => y.country === x.country && wanted(y)), worth = sum(here, (y) => y.worth);
    return { ...x, worth: say(currencyOf(x.country), worth), worthOther: beside(currencyOf(x.country), worth) };
  });
  const categories = (here, type) => {
    const all = new Map();
    for (const x of here) for (const [id, amount] of x[type]) all.set(id, (all.get(id) ?? 0) + amount);
    return [...all].filter(([, amount]) => Math.abs(amount) >= 0.5).sort((a, b) => b[1] - a[1]).map(([id, amount]) => {
      const category = categoryOf(book, id);
      return { name: category?.name ?? "Other", icon: category?.icon ?? "tag.fill", color: book.groups.find((g) => g.id === category?.group)?.color ?? "", text: say(here[0].money, amount) };
    });
  };
  const flows = countries.map((country) => {
    const here = list.filter((x) => x.country === country), money = currencyOf(country), { flow, invest, more } = countrySums(here, money);
    const kept = sum(Object.values(invest), (x) => x.added), away = here.filter((x) => !x.counts && x.group !== "debt" && !x.reached && Math.abs(x.net) >= 0.5);
    return {
      country, in: { ...land(country, flow.in), rows: categories(here, "income") }, out: { ...land(country, flow.out), rows: categories(here, "expense") },
      away: { ...land(country, flow.away), rows: away.map((x) => ({ name: x.w.name, icon: x.w.icon ?? "", color: x.w.color ?? "", text: say(money, x.net) })) },
      fresh: land(country, flow.fresh), hasAway: away.length > 0 || Math.abs(flow.away) >= 0.5, hasFlow: Boolean(flow.in || flow.out || flow.fresh), invest: say(money, kept), more: Object.keys(more).length > 0,
    };
  }).filter((x) => x.hasFlow || x.hasAway);
  const pair = (x, y) => `${homeName(x)} to ${homeName(y)}`;
  return {
    ...base, cash: places(isCash, (x) => x.now, (x) => ({ ...account(x), text: say(x.money, x.now) })), invest: both(isInvest),
    fresh: { in: flows.filter((x) => x.in.rows.length).map((x) => x.in), out: flows.filter((x) => x.out.rows.length).map((x) => x.out), away: flows.filter((x) => x.hasAway).map((x) => x.away), left: flows.map((x) => x.fresh) },
    notCounted: Object.entries(NOT_COUNTED).map(([id, name]) => ({ id, name, countries: both((x) => x.group === id && used(x)) })).filter((x) => x.countries.length),
    debts: countries.map((country) => {
      const here = list.filter((x) => x.country === country && x.group === "debt" && x.owed > 0), money = currencyOf(country);
      const rows = here.map((x) => ({ id: x.w.id, name: x.w.name, icon: x.w.icon ?? "", color: x.w.color ?? "", type: x.loan ? "loan" : "card", owed: say(money, x.owed), off: say(money, x.off), monthly: x.monthly, all: x.all, ask: x.ask, currency: money }));
      return { ...land(country, sum(here, (x) => x.off)), rows };
    }),
    // Money in a wallet such as "Sent to India": whether it reached the person's own accounts there.
    sent: list.filter((x) => x.group === "sent" && x.net > 0.5).map((x) => ({ id: x.w.id, name: x.w.name, text: say(x.money, x.net), way: x.to ? pair(x.country, x.to) : "", arrived: x.reached })),
  };
}

/* ---------- What a person chose ---------- */

/** One change to someone's Zakat choices, on their own book. @returns {object | null} the settings to save, or null when it is not one */
export function zakatChoice(book, change) {
  if (!["share", "include", "debt", "sent"].some((key) => change?.[key] !== undefined)) return null;
  const was = book.settings?.zakat ?? {};
  const ids = new Map(book.wallets.map((w) => [w.id, groupOf(w)]));
  const fits = (id, test) => typeof id === "string" && ids.has(id) && test(ids.get(id));
  const next = { share: was.share === true, include: (was.include ?? []).filter((id) => ids.has(id)), debts: (was.debts ?? []).filter((x) => ids.has(x.wallet)), sent: (was.sent ?? []).filter((x) => ids.has(x.wallet)) };
  if (change.share !== undefined) {
    if (typeof change.share !== "boolean") return null;
    next.share = change.share;
  }
  if (change.include !== undefined) {
    const { wallets, on } = change.include ?? {};
    if (!Array.isArray(wallets) || !wallets.length || typeof on !== "boolean" || !wallets.every((id) => fits(id, (g) => Object.hasOwn(NOT_COUNTED, g)))) return null;
    next.include = on ? [...new Set([...next.include, ...wallets])] : next.include.filter((id) => !wallets.includes(id));
  }
  if (change.debt !== undefined) {
    const { wallet, type, monthly = null, all = false } = change.debt ?? {};
    if (!fits(wallet, (g) => g === "debt") || !["card", "loan"].includes(type) || typeof all !== "boolean" || (monthly !== null && !(typeof monthly === "number" && monthly >= 0 && monthly <= MONTHLY_MOST))) return null;
    next.debts = [...next.debts.filter((x) => x.wallet !== wallet), { wallet, type, ...(monthly === null ? {} : { monthly }), ...(all ? { all } : {}) }];
  }
  if (change.sent !== undefined) {
    const { wallet, arrived } = change.sent ?? {};
    if (!fits(wallet, (g) => g === "sent") || typeof arrived !== "boolean") return null;
    next.sent = [...next.sent.filter((x) => x.wallet !== wallet), { wallet, arrived }];
  }
  return { share: next.share, ...Object.fromEntries(["include", "debts", "sent"].filter((key) => next[key].length).map((key) => [key, next[key]])) };
}

/* ---------- What the server keeps ---------- */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const plain = (x) => (x && typeof x === "object" && !Array.isArray(x) ? x : {});
const signed = (x) => typeof x === "number" && Number.isFinite(x) && Math.abs(x) <= 1e13;
const amount = (x) => signed(x) && x >= 0;
const some = (pairs) => { const kept = pairs.filter(([, x]) => x !== undefined); return kept.length ? Object.fromEntries(kept) : undefined; };

/** What the server wrote, by year and person, and nothing else. A country or a year Family no longer has keeps none. */
export const cleanZakatMoney = (value, homes, years = null) => some(Object.entries(plain(value)).filter(([year]) => /^\d{4}$/.test(year) && Number(year) >= ZAKAT_BY_SAVINGS && (!years || years.includes(year)))
  .map(([year, people]) => [year, cleanZakatPeople(people, homes, Number(year))]));
export function cleanZakatPeople(value, homes, year) {
  const each = (all, known, clean) => some(Object.entries(plain(all)).filter(([key]) => known(key)).map(([key, x]) => [key, clean(x)]));
  const both = (x) => (amount(x?.worth) && amount(x?.put) ? { worth: x.worth, put: x.put } : undefined);
  const invest = (x) => (both(x) && amount(x.added) ? { ...both(x), added: x.added, ...(x.unsure === true ? { unsure: true } : {}) } : undefined);
  const debt = (x) => (amount(x?.owed) && amount(x?.off) && x.off <= x.owed ? { owed: x.owed, off: x.off, ...(x.ask === true ? { ask: true } : {}) } : undefined);
  const FLOW = ["in", "out", "away", "cross", "fresh"];
  const home = (x) => some([
    ["cash", signed(x?.cash) ? x.cash : undefined], ["invest", each(x?.invest, (k) => INVESTING.has(k), invest)], ["more", each(x?.more, (k) => Object.hasOwn(NOT_COUNTED, k), both)],
    ["debts", each(x?.debts, (k) => k === "cards" || k === "loans", debt)],
    ["sent", each(x?.sent, (k) => isHome(k) && homes.includes(k), (v) => (amount(v) ? v : undefined))],
    ["flow", FLOW.every((key) => signed(x?.flow?.[key])) ? Object.fromEntries(FLOW.map((key) => [key, x.flow[key]])) : undefined],
  ]);
  return some(Object.entries(plain(value)).filter(([id, x]) => /^[A-Za-z0-9_-]{1,64}$/.test(id) && x?.year === year && [x.from, x.to, x.day, x.on].every((d) => DAY.test(d))).map(([id, x]) => {
    const kept = some(Object.entries(plain(x.homes)).filter(([code]) => isHome(code) && homes.includes(code)).map(([code, one]) => [code, home(one)]));
    return [id, kept && { year: x.year, from: x.from, to: x.to, day: x.day, on: x.on, homes: kept, ...(x.part === true ? { part: true } : {}) }];
  }));
}
