/**
 * How one person's investments reach Family: for each kind of investment, and for a wallet that differs, how much of it
 * counts and whether the others see what was invested or what it is worth today.
 *
 * The choices are kept in the person's own Daily (`settings.invest`) and leave it only as what they ask for: a total for
 * each kind. The server and the before-and-after both use `feedFamily`, so what someone says yes to is what is saved.
 * Without any choice everything stays as it always was: a country "From Daily" counts all, one "Chosen by you" is picked.
 */
import { currencyOf } from "../countries.js";
import { homesOf, homeName, listFor, setListFor } from "../homes.js";
import { investChosen, investKindOf } from "../yearInvest.js";
import { pushAudit, totalsFollowLines } from "../model.js";
import { barakahAsks, cashSplit, cents, coins, countryOf, dailySums, gainWord, INVESTING, investingGuess, moneyText } from "./book.js";
import { ZAKAT_BY_SAVINGS, zakatMoneyOf } from "./zakatMoney.js";
import { applyDailySend, fromDaily, short, staleAsks } from "./send.js";

export const COUNTS = { all: "Everything I moved in", invested: "Only what’s invested", pick: "Pick transactions myself", none: "Don’t count" };
export const SHOWS = { invested: "What I invested", worth: "Today’s worth" };

const clean = (member) => String(member || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);

/**
 * What a person chose, for any country, year and wallet. `state` is Family, which says what a country did before anyone chose.
 * Picking by hand changes Family's own lines, so from someone who may not (`edits` false) it counts as not chosen, however it got there.
 */
export function choicesOf(state, book, edits = true) {
  const list = (book?.settings?.invest ?? []).map((x) => (x.count === "pick" && !edits ? { ...x, count: undefined } : x));
  const latest = (year, fits) => list.filter((x) => x.from <= year && fits(x)).sort((a, b) => b.from - a.from)[0];
  const group = (country, year, kind) => latest(Number(year), (x) => x.country === country && x.kind === kind && !x.wallet);
  const own = (country, year, id) => latest(Number(year), (x) => x.country === country && x.wallet === id)?.count;
  const usual = (country) => (investChosen(state, country) ? "pick" : "all");
  const count = (country, year, kind, id) => (id && own(country, year, id)) || group(country, year, kind)?.count || usual(country);
  return {
    list, own, usual, count,
    group: (country, year, kind) => ({ count: group(country, year, kind)?.count, show: group(country, year, kind)?.show ?? "invested" }),
    /** Whether anything was chosen for a country by this year. Until then its lists are left exactly as they were. */
    made: (country, year) => list.some((x) => x.country === country && x.from <= Number(year) && x.count),
  };
}

/** One country's wallets that hold investments, with the kind of each. */
const investing = (book, sums, country) => book.wallets.filter((w) => countryOf(w) === country && sums.investKind(w)).map((w) => ({ w, kind: knownKind(sums.investKind(w)) }));
const knownKind = (kind) => (INVESTING.has(kind) ? kind : "other");

/** Whether a wallet held nothing as a year began: it had no starting balance, and no entry, value or cash from before. Its cash was 0 then, which nobody has to type. */
const newIn = (book, w, year) => !w.opening && !w.start && !(w.valuedOn < `${year}-01-01`) && !w.yearCash?.some((x) => x.year < year) && !book.entries.some((e) => (e.wallet === w.id || e.to === w.id) && e.date < `${year}-01-01`);

/** What this person picks by hand, and what they said is not, for the others' lists to follow. */
function recordOf(state, book, sums, choices, country, year, edits) {
  const mine = investing(book, sums, country);
  const pick = new Set(mine.filter(({ w, kind }) => (choices.own(country, year, w.id) ?? choices.group(country, year, kind).count) === "pick").map((x) => x.kind));
  for (const x of choices.list) if (x.country === country && x.kind && choices.group(country, year, x.kind).count === "pick") pick.add(x.kind);
  const off = investChosen(state, country) && edits
    ? [...INVESTING.keys()].filter((kind) => !pick.has(kind) && (choices.group(country, year, kind).count ?? "pick") !== "pick") : [];
  return { ...(pick.size ? { pick: [...pick].sort() } : {}), ...(off.length ? { off: off.sort() } : {}) };
}

/**
 * Puts typed and picked lines where the choices say: in the list beside Daily's, or aside, out of every total.
 * Nothing is thrown away. A line picked from this person's Daily follows its own wallet. One typed follows its kind.
 * A kind nobody chose about is left as it is until Daily brings investments there, as it always was.
 * @param {{ edits: boolean, sends: boolean }} more edits: may change Family's own lines. sends: this Daily brings investments to this list
 * @returns {boolean} whether any line moved
 */
function settleLines(state, book, sums, choices, country, id, { edits, sends }) {
  const year = state.years[id];
  const key = `${country}:invest`;
  const entries = new Map(book.entries.map((e) => [String(e.id), e]));
  const wallets = new Map(book.wallets.map((w) => [w.id, w]));
  const records = Object.values(state.investKinds?.[`${country}:${id}`] ?? {});
  const [picked, off] = [new Set(records.flatMap((r) => r.pick ?? [])), new Set(records.flatMap((r) => r.off ?? []))];
  const [legacy, chose] = [investChosen(state, country), choices.made(country, id)];
  /** true stays or comes back, false steps aside, null is left where it is. */
  const belongs = (line) => {
    const entry = line.source?.entry && entries.get(line.source.entry);
    const wallet = entry && wallets.get(entry.to);
    const kind = wallet && sums.investKind(wallet);
    // Two people can hold the same book, such as one brought in from a copy: whoever chose nothing leaves it alone.
    if (kind && (chose || !picked.size)) return choices.count(country, id, knownKind(kind), wallet.id) === "pick";
    if (line.source) return legacy || picked.size ? null : false;
    const type = investKindOf(line);
    if (legacy || picked.has(type)) return picked.has(type) || !off.has(type);
    return fed || (edits && choices.group(country, id, type).count) ? false : null;
  };
  const list = listFor(year, country, "invest");
  const fed = sends || list.some(fromDaily);
  const aside = year.typedBefore?.[key] ?? [];
  const leaving = list.filter((x) => !fromDaily(x) && belongs(x) === false);
  const have = new Set(list.map((x) => x.id));
  const back = aside.filter((x) => belongs(x) === true && !have.has(x.id));
  if (!leaving.length && !back.length) return false;
  const [gone, returned] = [new Set(leaving.map((x) => x.id)), new Set(back.map((x) => x.id))];
  setListFor(year, country, "invest", [...list.filter((x) => !gone.has(x.id)), ...back]);
  const left = [...aside.filter((x) => !returned.has(x.id) && !gone.has(x.id)), ...leaving];
  const { [key]: _was, ...others } = year.typedBefore ?? {};
  if (left.length) year.typedBefore = { ...others, [key]: left };
  else if (Object.keys(others).length) year.typedBefore = others;
  else delete year.typedBefore;
  totalsFollowLines(year);
  return true;
}

/** One kind's worth today: without private wallets, ones that do not count, and cash that waits when only what is invested counts. */
function worthOf(book, sums, choices, country, year, kind, hidden) {
  const home = currencyOf(country);
  const all = investing(book, sums, country).filter((x) => x.kind === kind).map((x) => x.w);
  const wallets = all.filter((w) => !hidden.has(w.id) && choices.count(country, year, kind, w.id) !== "none");
  if (!wallets.length) return null;
  const [balances, { each }] = [sums.balances(), sums.investing(book.wallets)];
  let [worth, gain] = [0, 0];
  for (const w of wallets) {
    const balance = coins(w.currency, balances.get(w.id) || 0);
    const waiting = choices.count(country, year, kind, w.id) === "invested" ? cashSplit(w, balance)?.cash ?? 0 : 0;
    worth += sums.convert(balance - waiting, w.currency, home);
    const one = each.get(w.id)?.gain ?? null;
    gain = one === null || gain === null ? null : gain + sums.convert(one, w.currency, home);
  }
  return { worth: coins(home, worth), gain: gain === null ? null : coins(home, gain), part: all.some((w) => leavesOut(book, sums, choices, country, year, kind, w, hidden)) };
}

/** Whether a worth leaves out money of this wallet that an earlier year's list counts, so it must not take that list's place in Zakat. */
function leavesOut(book, sums, choices, country, year, kind, w, hidden) {
  const now = choices.count(country, year, kind, w.id);
  if (!hidden.has(w.id) && now !== "none" && now !== "invested") return false;
  const years = new Set(book.entries.filter((e) => e.type === "transfer" && (e.to === w.id || e.wallet === w.id)).map((e) => Number(e.date.slice(0, 4))).filter((y) => y < year));
  return [...years].some((y) => {
    const then = choices.count(country, y, kind, w.id);
    if (then === "none") return false;
    if (hidden.has(w.id) || now === "none" || then !== "invested") return true;
    return sums.investMoves(country, y, undefined, null, (x) => choices.count(country, y, knownKind(sums.investKind(x)), x.id)).unknown.has(w.id);
  });
}

/** What Family counts of one kind from this person in a year: Daily's line, and the transfers they picked. */
function investedOf(state, book, sums, member, country, year, kind) {
  const entries = new Map(book.entries.map((e) => [String(e.id), e]));
  const wallets = new Map(book.wallets.map((w) => [w.id, w]));
  const id = `daily-${clean(member)}-${country}invest-${year}-Y${short(`invest-${kind}`)}`;
  const mine = (x) => {
    if (x.id === id) return true;
    const wallet = x.source?.entry && wallets.get(entries.get(x.source.entry)?.to);
    return Boolean(wallet) && knownKind(sums.investKind(wallet)) === kind;
  };
  return cents(listFor(state.years[year] ?? {}, country, "invest").filter(mine).reduce((sum, x) => sum + (Number(x.amount) || 0), 0));
}

const sameText = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
/** Puts `value` at map[key], or takes the key away, and drops the map itself when it is empty. */
function put(state, field, key, member, value) {
  const all = { ...state[field] };
  const { [member]: _was, ...others } = all[key] ?? {};
  const next = value === undefined ? others : { ...others, [member]: value };
  if (Object.keys(next).length) all[key] = next;
  else delete all[key];
  if (Object.keys(all).length) state[field] = all;
  else delete state[field];
}

/**
 * Brings Family in line with one person's Daily, on `state` itself: every list, then their choices for investments.
 * @param {object} state Family
 * @param {{ book: object, sums: object, member: string, role: string, hidden?: Set<string>, room?: Set<string>, again?: string, forget?: boolean }} given
 *   forget: drops the worth kept of the year before, when what is private has changed. hidden: wallets they keep private. room: the countries Family has room for. again: a country they have just chosen for, which may show a worth again after it was turned off
 * @returns {boolean} whether anything changed
 */
export function feedFamily(state, { book, sums, member, role, hidden = new Set(), room, again = "", forget = false }) {
  const edits = role === "owner" || role === "editor";
  const choices = choicesOf(state, book, edits);
  const asks = barakahAsks(book, sums, (country, year, w) => choices.count(country, year, knownKind(sums.investKind(w)), w.id)).filter((ask) => !room || room.has(ask.country));
  const kept = () => [state.investKinds, state.investWorth, state.zakatMoney].map((x) => JSON.stringify(x ?? null));
  const before = kept();

  // 1. What is picked by hand, for each year, so nobody else's Daily puts those lines aside.
  const settle = new Set(Object.keys(state.investKinds ?? {}));
  const countries = [...new Set([...choices.list.map((x) => x.country), ...Object.keys(state.investKinds ?? {}).map((key) => key.slice(0, 2))])];
  for (const country of countries) for (const year of Object.keys(state.years)) {
    const record = choices.made(country, year) ? recordOf(state, book, sums, choices, country, year, edits) : {};
    const key = `${country}:${year}`;
    if (Object.keys(record).length || state.investKinds?.[key]?.[member]) put(state, "investKinds", key, member, Object.keys(record).length ? record : undefined);
    if (choices.made(country, year)) settle.add(key);
  }
  let moved = false;
  for (const key of settle) {
    const [country, year] = key.split(":");
    if (state.years[year]) moved = settleLines(state, book, sums, choices, country, year, { edits, sends: asks.some((x) => x.type === "invest" && x.country === country && x.period.startsWith(year)) }) || moved;
  }

  // 2. Every total, as always. Where someone chose, the typed lines have been settled already.
  const beside = (ask) => ask.type === "invest" && settle.has(`${ask.country}:${ask.period.slice(0, 4)}`)
    && (!investChosen(state, ask.country) || choices.made(ask.country, ask.period.slice(0, 4)));
  const sent = applyDailySend(state, { auto: true, asks: [...asks, ...staleAsks(state, book, member, asks)].map((ask) => ({ ...ask, member, owner: role === "owner", ...(beside(ask) ? { beside: true } : {}) })) });
  // Nothing is kept for a country Family does not have, or every visit would look like a change.
  for (const key of Object.keys(state.investKinds ?? {})) if (!homesOf(state).includes(key.slice(0, 2))) put(state, "investKinds", key, member, undefined);
  if (moved && !sent.ok) pushAudit(state, "Daily brought investments up to date");

  // 3. What a group is worth today, only where its person asked to show it.
  const year = Number(sums.today.slice(0, 4));
  for (const country of new Set([...Object.keys(state.investWorth ?? {}), ...choices.list.map((x) => x.country)])) {
    // Turned off in Family: nothing is shown again until its person chooses again.
    if (state.investWorth?.[country]?.[member] === false && again !== country) continue;
    const shown = {};
    if (homesOf(state).includes(country)) for (const kind of INVESTING.keys()) {
      const { show, count } = choices.group(country, year, kind);
      const now = show === "worth" && count !== "none" ? worthOf(book, sums, choices, country, year, kind, hidden) : null;
      if (!now) continue;
      // The year that just ended keeps its last worth, so its Zakat does not change by itself on 1 January.
      const kept = state.investWorth?.[country]?.[member]?.[kind];
      const last = forget || !kept ? undefined : kept.year === year - 1 ? { year: kept.year, worth: kept.worth, ...(kept.part ? { part: true } : {}) } : kept.last;
      shown[kind] = { year, worth: now.worth, invested: investedOf(state, book, sums, member, country, year, kind), ...(now.gain === null ? {} : { gain: now.gain }), ...(now.part ? { part: true } : {}), ...(last ? { last } : {}) };
    }
    const value = Object.keys(shown).length ? shown : undefined;
    if (!sameText(state.investWorth?.[country]?.[member], value)) put(state, "investWorth", country, member, value);
  }

  // 4. What counts for Zakat, only from someone who said yes. Saying no takes every year of theirs out again, and a year
  // that is over keeps its last figures. A frozen year has its own copy, so nothing here can move it.
  const yes = book.settings?.zakat?.share === true;
  if (!yes) for (const key of Object.keys(state.zakatMoney ?? {})) put(state, "zakatMoney", key, member, undefined);
  else {
    // When what is private has changed, the years before are worked out again too, or a private wallet would stay in them.
    const earlier = forget ? Object.keys(state.zakatMoney ?? {}).map(Number).filter((y) => y < year && state.zakatMoney[y][member]) : [];
    for (const one of [...earlier, year]) if (one >= ZAKAT_BY_SAVINGS && state.years[one]) {
      const mine = zakatMoneyOf(book, sums, { year: one, due: state.years[one].zakatRules?.due ?? null, hidden });
      const homes = Object.fromEntries(Object.entries(mine?.homes ?? {}).filter(([code]) => homesOf(state).includes(code)));
      const value = Object.keys(homes).length ? { ...mine, homes } : undefined;
      if (!sameText(state.zakatMoney?.[one]?.[member], value)) put(state, "zakatMoney", String(one), member, value);
    }
  }
  return sent.ok || moved || !sameText(before, kept());
}

/* ---------- Choosing ---------- */

/** Changes one choice for a year, and for every later one when it is this year. A year that is over changes alone. */
function choose(book, { country, year, thisYear, ...who }, change) {
  const list = book.settings.invest ?? [];
  const same = (x) => x.country === country && (who.kind ? x.kind === who.kind : x.wallet === who.wallet);
  const at = (y) => list.filter((x) => same(x) && x.from <= y).sort((a, b) => b.from - a.from)[0];
  const rest = list.filter((x) => !(same(x) && x.from === year));
  const fields = ({ count, show } = {}) => ({ ...(count ? { count } : {}), ...(show === "worth" ? { show } : {}) });
  const next = fields({ ...fields(at(year)), ...change });
  // What the year after had goes on as it was.
  if (year < thisYear && !rest.some((x) => same(x) && x.from === year + 1)) rest.push({ country, from: year + 1, ...who, ...fields(at(year + 1)) });
  const earlier = rest.some((x) => same(x) && x.from < year);
  book.settings.invest = [...rest, ...(Object.keys(next).length || earlier ? [{ country, from: year, ...who, ...next }] : [])];
  if (!book.settings.invest.length) delete book.settings.invest;
}

const isCount = (x) => Object.hasOwn(COUNTS, String(x));
const isAmount = (x) => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1e12;
const list = (x) => x === undefined || (Array.isArray(x) && x.length <= 200 && x.every((y) => y && typeof y === "object" && !Array.isArray(y)));
const UNCLEAR = "Something went wrong sending that. Try again.";

/**
 * The book with someone's choices in it. The book given is not touched.
 * @returns {{ book: object } | { problem: string }}
 */
export function withChoices(given, sums, { country, year, change }, thisYear, edits) {
  const book = structuredClone(given);
  const { groups = [], wallets = [], cash = [], ...other } = change;
  if (!list(change.groups) || !list(change.wallets) || !list(change.cash) || Object.keys(other).length) return { problem: UNCLEAR };
  const mine = new Map(investing(book, sums, country).map((x) => [x.w.id, x]));
  const where = { country, year, thisYear };
  /** Leaving out waiting cash needs what was there as the year began. For a wallet that was new, that is known. */
  const begins = ({ w }) => { if (!w.yearCash?.some((x) => x.year === year) && newIn(book, w, year)) w.yearCash = [...(w.yearCash ?? []), { year, cash: 0 }].sort((a, b) => a.year - b.year); };
  for (const { kind, count, show } of groups) {
    if (!INVESTING.has(kind) || (count === undefined && show === undefined) || (count !== undefined && !isCount(count)) || (show !== undefined && !Object.hasOwn(SHOWS, String(show)))) return { problem: UNCLEAR };
    if (count === "pick" && !edits) return { problem: "Only the household owner or an Editor can pick transactions for Family." };
    if (show === "worth" && year !== thisYear) return { problem: "Today’s worth shows only in this year." };
    choose(book, { ...where, kind }, { ...(count ? { count } : {}), ...(show ? { show } : {}) });
    // The whole group now, so its wallets go along.
    if (count) for (const { w, kind: its } of mine.values()) if (its === kind && (book.settings.invest ?? []).some((x) => x.wallet === w.id)) choose(book, { ...where, wallet: w.id }, { count: undefined });
    if (count === "invested") for (const one of mine.values()) if (one.kind === kind) begins(one);
  }
  for (const { id, count } of wallets) {
    if (!mine.has(id) || (count !== null && !isCount(count))) return { problem: UNCLEAR };
    if (count === "pick" && !edits) return { problem: "Only the household owner or an Editor can pick transactions for Family." };
    choose(book, { ...where, wallet: id }, { count: count ?? undefined });
    if (count === "invested") begins(mine.get(id));
  }
  for (const { id, year: on, amount } of cash) {
    if (!mine.has(id) || !Number.isInteger(on) || on < 1990 || on > thisYear || (amount !== null && !isAmount(amount))) return { problem: UNCLEAR };
    const { w } = mine.get(id);
    const rest = (w.yearCash ?? []).filter((x) => x.year !== on);
    const all = amount === null ? rest : [...rest, { year: on, cash: coins(w.currency, amount) }].sort((a, b) => a.year - b.year);
    if (all.length) w.yearCash = all;
    else delete w.yearCash;
  }
  if ((book.settings.invest?.length ?? 0) > MOST_CHOICES) return { problem: "That is more choices than Daily can keep." };
  return { book };
}
export const MOST_CHOICES = 1000;

const totalIn = (state, country, year) => cents(listFor(state.years[year] ?? {}, country, "invest").reduce((sum, x) => sum + (Number(x.amount) || 0), 0));
const byKind = (state, country, year) => {
  const sums = new Map();
  for (const x of listFor(state.years[year] ?? {}, country, "invest")) sums.set(investKindOf(x), cents((sums.get(investKindOf(x)) ?? 0) + (Number(x.amount) || 0)));
  return JSON.stringify([...sums].sort());
};

/** What a choice does to Family, in words. Both are Family with this person's Daily in it: as it is, and with the choice. */
export function changeOf(was, will, country, year) {
  const money = (amount) => moneyText(currencyOf(country), amount, cents(amount) % 1 !== 0);
  const aside = (state) => state.years[year]?.typedBefore?.[`${country}:invest`]?.length ?? 0;
  const [before, after, moved] = [totalIn(was, country, year), totalIn(will, country, year), aside(will) - aside(was)];
  const years = Object.keys(will.years).filter((id) => Number(id) !== year && totalIn(was, country, id) !== totalIn(will, country, id))
    .map((id) => ({ year: Number(id), beforeText: money(totalIn(was, country, id)), afterText: money(totalIn(will, country, id)) }));
  const lines = (n) => (n === 1 ? "1 line you typed or picked" : `${n} lines you typed or picked`);
  return {
    asks: before !== after || years.length > 0 || moved !== 0 || byKind(was, country, year) !== byKind(will, country, year),
    before, after, beforeText: money(before), afterText: money(after), years,
    notes: moved > 0 ? [`${lines(moved)} ${moved === 1 ? "steps" : "step"} aside. Choose “${COUNTS.pick}” again to bring ${moved === 1 ? "it" : "them"} back.`]
      : moved < 0 ? [`${lines(-moved)} before ${moved === -1 ? "comes" : "come"} back.`] : [],
  };
}

/** The list a person chooses from: their own wallets by kind, with what each counts. Only ever sent to them. */
export function investView(state, { book, sums, member, role, hidden = new Set() }, country, year) {
  const thisYear = Number(sums.today.slice(0, 4));
  const edits = role === "owner" || role === "editor";
  const choices = choicesOf(state, book, edits);
  const home = currencyOf(country);
  const money = (amount, currency = home) => moneyText(currency, amount, cents(amount) % 1 !== 0);
  const countOf = (w) => choices.count(country, year, knownKind(sums.investKind(w)), w.id);
  const moves = sums.investMoves(country, year, undefined, null, countOf);
  const raw = new Map();
  for (const [kind, { amount }] of moves.kinds) raw.set(knownKind(kind), (raw.get(knownKind(kind)) ?? 0) + amount);
  // A wallet that was put away is listed only where it still counts: in a year it was used, or while money is left in it.
  const left = year === thisYear ? sums.balances() : new Map();
  const seen = ({ w }) => !w.archived || Math.abs(left.get(w.id) || 0) > 0.004 || book.entries.some((e) => (e.wallet === w.id || e.to === w.id) && e.date.startsWith(`${year}-`) && e.date <= sums.today);
  const all = investing(book, sums, country).filter(seen);
  const order = [...INVESTING.keys()].filter((kind) => all.some((x) => x.kind === kind) || choices.group(country, year, kind).count === "pick");
  const off = state.investWorth?.[country]?.[member] === false;
  const groups = order.map((kind) => {
    const mine = all.filter((x) => x.kind === kind).map((x) => x.w);
    const chosen = choices.group(country, year, kind);
    const count = chosen.count ?? choices.usual(country);
    const show = year === thisYear && count !== "none" && chosen.show === "worth" && !off ? "worth" : "invested";
    // Until the cash is known, the figure is all that was moved in, so it is not called invested.
    const unsure = mine.some((w) => moves.unknown.has(w.id));
    const invested = { label: unsure ? "Still includes cash" : SHOWS.invested, amount: investedOf(state, book, sums, member, country, String(year), kind) };
    const now = year === thisYear ? worthOf(book, sums, choices, country, year, kind, show === "worth" ? hidden : new Set()) : null;
    const worth = now && { label: SHOWS.worth, amount: now.worth };
    // Cash in these wallets today. It is savings until something is bought with it, whatever they count as.
    const waits = year === thisYear ? coins(home, mine.reduce((sum, w) => sum + (countOf(w) === "none" ? 0 : sums.convert(cashSplit(w, coins(w.currency, left.get(w.id) || 0))?.cash ?? 0, w.currency, home)), 0)) : 0;
    const waiting = waits > 0.004 ? { label: "Cash waiting to be invested", amount: waits } : null;
    const said = (x) => x && { ...x, text: money(x.amount) };
    const wallets = mine.map((w) => {
      const its = countOf(w);
      const notes = [];
      const cash = [];
      if (its === "invested") {
        const on = (y) => ({ year: y, label: `Cash in it on 1 Jan ${y}`, amount: w.yearCash?.find((x) => x.year === y)?.cash ?? null });
        const was = on(year);
        if (was.amount === null && newIn(book, w, year)) Object.assign(was, { suggest: 0, suggestText: `Use ${money(0, w.currency)}` });
        cash.push(was, ...(year < thisYear ? [on(year + 1)] : []));
        if (moves.unknown.has(w.id)) {
          const missing = cash.filter((x) => x.amount === null);
          notes.push(year === thisYear && w.cash === undefined ? `This still counts everything moved in. Say how much cash is in this wallet to leave it out.`
            : was.suggest === 0 && missing.length === 1 ? `This still counts everything moved in. The wallet was new in ${year}, so it held no cash on 1 Jan: use ${money(0, w.currency)}.`
              : `This still counts everything moved in. Type the cash it held on ${missing.map((x) => `1 Jan ${x.year}`).join(" and ")} to leave it out.`);
        }
      }
      const amount = coins(home, Math.max(0, moves.wallets.get(w.id) ?? 0));
      return { id: w.id, name: w.archived ? `${w.name} (archived)` : w.name, currency: w.currency, count: its, countText: COUNTS[its], own: Boolean(choices.own(country, year, w.id)), private: hidden.has(w.id), amount, text: money(amount), unsure: moves.unknown.has(w.id), label: moves.unknown.has(w.id) ? "Moved in, cash included" : its === "invested" ? "Invested" : "", ...(cash.length ? { cash } : {}), notes };
    });
    const notes = [];
    if (waiting && count === "all") notes.push(`Money moved in is counted here, cash included. Choose “${COUNTS.invested}” to leave cash out.`);
    if ((raw.get(kind) ?? 0) < -0.004) notes.push(mine.some((w) => countOf(w) === "invested" && !moves.unknown.has(w.id))
      ? `More is waiting as cash, or was taken out, than you moved in during ${year}. Nothing new was invested, so this counts as ${money(0)}.`
      : `More came out than went in during ${year}, so this counts as ${money(0)}.`);
    if (show === "worth") {
      const left = mine.filter((w) => hidden.has(w.id)).length;
      if (left) notes.push(`${left === 1 ? "1 private wallet is" : `${left} private wallets are`} left out of today’s worth.`);
    } else if (worth) notes.push("Only you see today’s worth.");
    return {
      kind, name: INVESTING.get(kind), count, countText: COUNTS[count], mixed: wallets.some((w) => w.count !== count), show,
      canShow: year === thisYear && count !== "none", choices: Object.keys(COUNTS).filter((x) => x !== "pick" || edits || count === "pick"),
      big: said(show === "worth" && worth ? worth : invested), under: said(show === "worth" && worth ? invested : worth), ...(waiting ? { waiting: said(waiting), suggest: "invested" } : {}),
      gain: now && now.gain !== null ? { word: gainWord(now.gain), amount: now.gain, text: money(Math.abs(now.gain)) } : null,
      notes, wallets,
    };
  });
  const total = totalIn(state, country, year);
  return { country, name: homeName(country), year, current: year === thisYear, currency: home, canPick: edits, total, totalText: money(total), groups,
    // Kinds with no wallet here, which can still be typed by hand.
    more: edits && !investChosen(state, country) ? [...INVESTING].filter(([kind]) => !order.includes(kind)).map(([kind, name]) => ({ kind, name })) : [] };
}

/** Everything a request needs: the list, and before and after when something was chosen. Nothing given is changed. */
export function planInvest(state, { book, rates, today, member, role, hidden, room }, { country, year, change }) {
  const thisYear = Number(today.slice(0, 4));
  const feed = (its, again) => {
    const [next, sums] = [structuredClone(state), dailySums(its, rates, today)];
    feedFamily(next, { book: its, sums, member, role, hidden, room, again });
    return { state: next, sums };
  };
  const was = feed(book, "");
  const show = (made, its) => investView(made.state, { book: its, sums: made.sums, member, role, hidden }, country, year);
  if (!change) return { book, invest: show(was, book), change: null };
  const next = withChoices(book, was.sums, { country, year, change }, thisYear, role === "owner" || role === "editor");
  if (next.problem) return next;
  const will = feed(next.book, country);
  return { book: next.book, invest: show(will, next.book), change: changeOf(was.state, will.state, country, year) };
}

/** Whether a wallet's transfers are picked by hand, for the list to tick from. */
export function pickedWallets(state, book, country, year) {
  const choices = choicesOf(state, book);
  return (w) => choices.count(country, year, knownKind(w.invest ?? investingGuess(w.name)), w.id) === "pick";
}

/** What everyone in the household sees of shared worth in a country, added up by kind. Nobody is named. */
export function sharedWorth(state, country, year) {
  const kinds = new Map();
  for (const one of Object.values(state.investWorth?.[country] ?? {})) for (const [kind, x] of Object.entries(one || {})) {
    if (x.year !== Number(year)) continue;
    const at = kinds.get(kind) ?? { worth: 0, invested: 0, gain: 0 };
    kinds.set(kind, { worth: at.worth + x.worth, invested: at.invested + x.invested, gain: at.gain === null || x.gain === undefined ? null : at.gain + x.gain });
  }
  const money = (amount) => moneyText(currencyOf(country), amount, cents(amount) % 1 !== 0);
  return [...INVESTING].filter(([kind]) => kinds.has(kind)).map(([kind, name]) => {
    const x = kinds.get(kind);
    const gain = x.gain === null ? null : cents(x.gain);
    return { kind, name, worth: cents(x.worth), worthText: money(x.worth), investedText: `Invested ${money(x.invested)}`, gain: gain === null ? null : { word: gainWord(gain), amount: gain, text: money(Math.abs(gain)) } };
  });
}

