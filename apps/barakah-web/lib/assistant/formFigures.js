/**
 * The figures a form is worked out from: a person's own Daily, or the household's Family. Both come out as the same
 * plain rows, in one currency, so every sum is done one way. Names are matched to this household's own lists here.
 */
import { countryOf, dailySums, GROWS, openWallets, titleOf } from "../../src/daily/book.js";
import { currencyOf } from "../../src/countries.js";
import { categoryMeta } from "../../src/categories.js";
import { homesOf, inHome, kindFor, listFor, rateFor, rateIn } from "../../src/homes.js";
import { normalizeState, txnLineDate } from "../../src/model.js";
import { lineTitle, linePeriod } from "../../src/yearList.js";
import { isTypo } from "./typo.js";
import { walletsNamed } from "./walletSaid.js";
import { tokens } from "./writeParse.js";

const num = (n) => Number(n) || 0;
export const sumOf = (rows) => rows.reduce((n, r) => n + r.amount, 0);

/** @typedef {{ type: string, date: string, month: string, amount: number, name: string, names: string[], ids: string[], group: string, note: string, country: string, wallet: string, to: string, entry?: object }} Row */

/** A person's own Daily as rows. `unit` is the money every amount is in. */
export function ownFigures(book, rates, today) {
  const sums = dailySums(book, rates, today), wallets = new Map(book.wallets.map((w) => [w.id, w])), categories = new Map(book.categories.map((c) => [c.id, c])), groups = new Map(book.groups.map((g) => [g.id, g]));
  const counted = book.entries.filter((e) => sums.hasCounted(e)), grows = (id) => { const w = wallets.get(id); return Boolean(w && (w.invest || GROWS.includes(w.kind))); };
  const into = (unit) => (entry) => {
    const money = sums.moneyOf(entry.wallet);
    return money === unit ? entry.amount : unit === sums.currency ? sums.worth(entry) : sums.convert(sums.worth(entry), sums.currency, unit);
  };
  /** One kind of row. Moving money between two investments invests nothing. */
  const rows = (type, unit) => {
    const value = into(unit);
    return counted.flatMap((e) => {
      const invests = e.type === "transfer" && grows(e.to) !== grows(e.wallet), kind = type === "invest" ? "transfer" : type;
      if (e.type !== kind || (type === "invest" && !invests)) return [];
      const home = wallets.get(type === "invest" && grows(e.to) ? e.to : e.wallet), c = categories.get(e.category), group = groups.get(c?.group)?.name ?? "";
      const reached = type === "invest" && grows(e.to) && sums.moneyOf(e.to) === unit;
      return [{
        type, date: e.date, month: e.date.slice(0, 7), amount: (type === "invest" && !grows(e.to) ? -1 : 1) * (reached ? sums.arrived(e) : value(e)),
        name: type === "invest" ? home?.name ?? "Other" : c?.name ?? "Other", names: [c?.name ?? "Other"], ids: [e.category], group, note: e.note || "", title: titleOf(book, e),
        country: home ? countryOf(home) : "", wallet: e.wallet, to: e.to || "", entry: e,
      }];
    });
  };
  /** What every wallet held at the end of a day. */
  const balancesOn = (day) => {
    if (day >= today) return sums.balances();
    const all = new Map(book.wallets.map((w) => [w.id, num(w.opening)])), add = (id, n) => all.has(id) && all.set(id, all.get(id) + n);
    for (const e of counted) if (e.date <= day) { add(e.wallet, e.type === "income" ? e.amount : -e.amount); if (e.type === "transfer" && e.to) add(e.to, sums.arrived(e)); }
    return all;
  };
  return {
    mine: true, book, sums, rows, balancesOn, today, unit: sums.currency, homes: sums.countries, wallets: openWallets(book), everyWallet: book.wallets, countryOf,
    convert: sums.convert, first: counted.reduce((a, e) => (!a || e.date < a ? e.date : a), ""),
    names: { categories: book.categories.filter((c) => !c.removed), groups: book.groups }, native: (e) => ({ amount: e.amount, currency: sums.moneyOf(e.wallet) }),
  };
}

/** Family as rows: a total a month for each category, from everybody whose Daily fills it, and lines typed there. */
export function familyFigures(raw, today, own = "") {
  const ledger = normalizeState(raw), homes = homesOf(ledger), years = Object.keys(ledger.years || {}).filter((y) => /^\d{4}$/.test(y)).sort();
  const latest = ledger.years[years.filter((y) => y <= today.slice(0, 4)).at(-1)] || ledger.years[years[0]];
  const monies = homes.map(currencyOf), unit = monies.includes(own) ? own : monies[0] || "USD";
  const convertIn = (year, n, from, to) => (from === to ? n : (n / rateIn(year, from)) * rateIn(year, to));
  const rows = (type, wanted) => years.flatMap((y) => homes.flatMap((home) => listFor(ledger.years[y], home, type).map((item) => {
    const period = linePeriod(item), meta = categoryMeta(kindFor(home, type), item.category, "other", ledger.customCategories), at = String(item.date || "").slice(0, 10) || String(txnLineDate(item) || "").slice(0, 10);
    const month = period.length === 7 ? period : period ? "" : at.slice(0, 4) === y ? at.slice(0, 7) : "", label = period ? lineTitle(item).replace(/, (?:[A-Z][a-z]+ )?20\d\d$/, "") : String(item.label || "Entry"), known = meta?.id === item.category ? meta.label : String(item.category || "Other");
    return {
      type, date: month ? `${month}-01` : `${y}-01-01`, month, year: y, amount: convertIn(ledger.years[y], num(item.amount), currencyOf(home), wanted), native: num(item.amount),
      name: period ? label : known, names: [label, known], ids: [String(item.category || "other")], group: String(item.group || ""), note: period ? "" : label, title: label, country: home, wallet: "", to: "",
    };
  }))).filter((r) => r.amount);
  const all = ["expense", "income", "invest"].flatMap((t) => rows(t, unit));
  const named = [...new Set(all.filter((r) => r.type !== "invest").map((r) => r.name))].map((name) => ({ id: "", name })), groups = [...new Set(all.map((r) => r.group).filter(Boolean))].map((name) => ({ id: "", name }));
  return {
    mine: false, ledger, year: latest, rows, unit, homes, today, first: all.reduce((a, r) => (!a || r.date < a ? r.date : a), ""), wallets: [], everyWallet: [], names: { categories: named, groups },
    convert: (n, from, to) => convertIn(latest, n, from, to), rate: (home) => rateFor(latest, home),
  };
}

/** Rows inside a period. Family's lines for a whole year only count when all of that year is asked for. */
export function inside(rows, period) {
  const left = new Set();
  const found = rows.filter((r) => {
    if (r.entry) return r.date >= period.start && r.date <= period.end;
    if (r.month) return r.month >= period.start.slice(0, 7) && r.month <= period.end.slice(0, 7);
    if (r.year < period.start.slice(0, 4) || r.year > period.end.slice(0, 4)) return false;
    if (period.start <= `${r.year}-01-01` && period.full >= `${r.year}-12-31`) return true;
    left.add(r.year);
    return false;
  });
  return { rows: found, wholeYear: [...left] };
}

/* ---------- What a thing is, in this household's own lists ---------- */

/** Everyday words for a category or a group, whatever the household calls it: ids from a new Daily, and names. */
const MEANT = [
  ["groceries", /^(?:grocer(?:y|ies)|supermarkets?|food shop(?:ping)?|vegetables?|kitchen shopping)$/], ["restaurant", /^(?:eating out|eat out|dining(?: out)?|restaurants?|take ?(?:away|out)s?|meals out|outside food|food outside|dinners? out)$/],
  ["coffee", /^(?:coffees?|caf[eé]s?)$/], ["snacks", /^snacks?$/], ["fuel", /^(?:fuel|petrol|gas|gasoline|diesel)$/], ["electricity", /^(?:electric(?:ity)?(?: bills?)?|power(?: bill)?|light bill)$/], ["water", /^water(?: bill)?$/],
  ["internet", /^(?:internet|wi-?fi|broadband)(?: bill)?$/], ["phone", /^(?:phones?|mobile|cell ?phone)(?: bills?)?$/], ["health", /^(?:health(?: ?care)?|medical(?: costs| bills)?|doctors?|medicines?|hospital|medical expenses)$/],
  ["clothes", /^(?:cloth(?:e|es|ing)|garments?)$/], ["education", /^(?:education|school(?: fees?| costs)?|tuition(?: fees)?|schooling)$/], ["subscriptions", /^(?:subscriptions?|streaming)$/], ["insurance", /^insurance$/], ["rent", /^(?:rent|house rent|home rent)$/],
  ["taxi", /^(?:taxis?|cabs?|rides?)$/], ["flight", /^(?:flights?|air ?fares?|airfare|(?:plane|air|flight) tickets?)$/], ["travel", /^(?:travel(?:l?ing)?|holidays?|vacations?|trips?)$/], ["gifts", /^(?:gifts?|presents?)$/], ["haircut", /^(?:haircuts?|barber|salon)$/],
  ["zakat", /^zaka(?:t|h)$/], ["sadaqah", /^sadaqah?$/], ["fitrah", /^(?:fit[rt]ah?|fitrana|zakat[ -]?(?:al|ul)?[ -]?fitr(?:ah)?)$/], ["qurbani", /^(?:qurbani|udhiyah?|eid sacrifice)$/], ["mosque", /^(?:mosque|masjid)$/], ["shopping", /^shopping$/], ["salary", /^(?:salar(?:y|ies)|wages?|pay ?checks?|pay)$/], ["bonus", /^bonus(?:es)?$/], ["interest", /^interest$/], ["dividends", /^dividends?$/], ["refund", /^refunds?$/], ["sports", /^(?:gym|sports?)$/],
  ["@giving", /^(?:charity|giving|donations?|charities|alms)$/], ["@transport", /^(?:transport(?:ation)?|getting around)$/], ["@food", /^(?:food(?: and drinks?)?|eating|all food)$/], ["@home", /^(?:housing|home|house|house costs|household costs)$/], ["@fun", /^(?:fun|entertainment|leisure)$/],
];
const GROUPS = { "@giving": /^(?:giving|charity|donations?)/i, "@transport": /^transport/i, "@food": /^food/i, "@home": /^hous|^home/i, "@fun": /^fun|^entertainment|^leisure/i };
const FALLBACK = { groceries: /^grocer/i, restaurant: /^(?:restaurants?|eating out|dining)/i, fuel: /^(?:fuel|petrol|gas)\b/i, health: /^(?:health|medical)/i, education: /^(?:education|school)/i, clothes: /^cloth/i, travel: /^(?:holidays?|travel|vacation)/i, salary: /^salary/i, phone: /^(?:phone|mobile)/i, gifts: /^gifts?/i, sadaqah: /^sadaqa/i, haircut: /^hair/i, flight: /^flight/i, taxi: /^taxi/i };
const lower = (t) => String(t || "").toLowerCase().normalize("NFKC").replace(/[’‘]/g, "'").replace(/^(?:the|my|our|on|for)\s+/, "").replace(/\s+/g, " ").trim();
const holdsAll = (words, name) => { const has = tokens(name); return words.length > 0 && words.every((w) => has.includes(w)); };
const NOTHING = /^(?:everything|all|anything|things?|stuff|money|spending|spend|expenses?|costs?|income|earnings?|savings?|total|budgets?|transactions?|purchases?|payments?|bills?|(?:our |my )?life|months?|categor(?:y|ies)|wallets?|accounts?|investments?|debts?|loans?|goals?|net worth|cash|person|people|shops?|countr(?:y|ies))$/;
export const saysNothing = (thing) => NOTHING.test(lower(thing.english || thing.said)) || NOTHING.test(lower(thing.said));

/** A kind of wallet, said by its everyday name. */
const KIND_SAID = [
  [/^(?:banks?|(?:bank|current|checking|chequing) accounts?|debit cards?)$/, (w) => w.kind === "spending", "bank accounts"], [/^(?:cash(?: in hand| at home)?|notes and coins)$/, (w) => w.kind === "cash", "cash"],
  [/^(?:credit )?cards?$/, (w) => w.kind === "debt" && /card|credit|visa|master|amex/i.test(w.name), "credit cards"],
];

/**
 * What one thing of the form is here.
 * @returns {{ kind: "category" | "group" | "note" | "wallet", label: string, fits: (row: Row) => boolean, wallets?: object[] } | null}
 */
export function match(thing, figures, { types = ["expense", "income"], said = thing.said } = {}) {
  const phrases = [...new Set([said, thing.english].map(lower).filter(Boolean))], { categories, groups } = figures.names;
  const byName = (list, label, kind, pick) => list.length && { kind, label: label || [...new Set(list.map((x) => x.name))].join(" and "), fits: (row) => list.some((x) => pick(row, x)) };
  const isCategory = (row, c) => (c.id ? row.ids.includes(c.id) : row.names.includes(c.name)), isGroup = (row, g) => row.group === g.name;
  const wallet = () => {
    // "The bank" is every bank account, not the one wallet that has "Bank" in its name.
    for (const p of phrases) for (const [re, fits, label] of KIND_SAID) if (re.test(p)) { const found = figures.wallets.filter(fits); if (found.length) return { kind: "wallet", generic: true, label: found.length === 1 ? found[0].name : `${label} (${found.map((w) => w.name).join(", ")})`, wallets: found, fits: (row) => found.some((w) => w.id === row.wallet || w.id === row.to) }; }
    for (const p of phrases) { const found = walletsNamed(p.replace(/\b(?:account|wallet|card|goal|fund)\b/g, "").trim() || p, figures.wallets); if (found.length) return { kind: "wallet", generic: !found.every((w) => tokens(p).some((t) => tokens(w.name).includes(t))), label: found.map((w) => w.name).join(" and "), wallets: found, fits: (row) => found.some((w) => w.id === row.wallet || w.id === row.to) }; }
    // One long word of a wallet's name, such as "uni" for "Zoya's university", is enough when only one wallet has it.
    for (const p of phrases) { const words = tokens(p).filter((w) => w.length > 2), found = figures.wallets.filter((w) => words.length && words.some((x) => tokens(w.name).some((n) => n === x || (x.length > 2 && n.startsWith(x)) || (n.length > 3 && x.startsWith(n))))); if (found.length === 1) return { kind: "wallet", label: found[0].name, wallets: found, fits: (row) => found[0].id === row.wallet || found[0].id === row.to }; }
    return null;
  };
  const named = () => {
    for (const p of phrases) {
      const same = byName(categories.filter((c) => lower(c.name) === p), "", "category", isCategory) || byName(groups.filter((g) => lower(g.name) === p), "", "group", isGroup);
      if (same) return same;
      const [id] = MEANT.find(([, re]) => re.test(p)) || [];
      if (id?.startsWith("@")) { const found = byName(groups.filter((g) => GROUPS[id].test(g.name)), "", "group", isGroup); if (found) return found; }
      else if (id) { const found = byName(categories.filter((c) => c.id === id || (!c.id && (FALLBACK[id]?.test(c.name) || lower(c.name) === id))), "", "category", isCategory); if (found) return found; }
    }
    return null;
  };
  const part = () => { for (const p of phrases) { const words = tokens(p), found = byName(categories.filter((c) => holdsAll(words, c.name)), "", "category", isCategory) || byName(groups.filter((g) => holdsAll(words, g.name)), "", "group", isGroup); if (found) return found; } return null; };
  const written = () => {
    const rows = types.flatMap((t) => figures.rows(t, figures.unit)).filter((r) => r.note);
    for (const p of phrases) {
      const words = tokens(p).filter((w) => !["bill", "shop", "store", "from"].includes(w));
      if (!words.length) continue;
      const notes = (fits) => { const found = new Set(rows.filter((r) => fits(tokens(r.note))).map((r) => r.note)); return found.size ? { kind: "note", label: `“${said}”`, fits: (row) => found.has(row.note) } : null; };
      const hit = notes((n) => words.every((w) => n.includes(w))) || notes((n) => words.every((w) => w.length > 4 && n.some((x) => isTypo(w, x))));
      if (hit) return hit;
    }
    return null;
  };
  if (["wallet", "from", "to", "goal", "debt", "investment"].includes(thing.as)) return wallet() || (thing.as === "goal" ? null : written() || named() || part());
  if (["shop", "person"].includes(thing.as)) return written() || wallet() || named() || part();
  return named() || written() || part() || wallet();
}
export const place = (code) => inHome(code).replace(/^the /, "");
