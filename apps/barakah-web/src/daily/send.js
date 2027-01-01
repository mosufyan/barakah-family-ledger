/**
 * Puts one member's Daily totals into the shared ledger, one entry for each
 * category. The website and the iPhone app both use this file.
 *
 * Every entry keeps an id made from who sent it, the list, the period and the
 * category. Sending the same period again finds those entries and updates them,
 * so nothing is counted twice.
 */
import { categoriesForKind, categoryMeta, emptyCustomCategories, parseCustomCategoryForm } from "../categories.js";
import { investChosen } from "../yearInvest.js";
import { countryName, currencyOf } from "../countries.js";
import { resolveGivingCategory } from "../calc.js";
import { HOMES, homesOf, kindFor, LIST_TYPES, listFor, setListFor } from "../homes.js";
import { normalizeItem, nowTimestamp, pushAudit, totalsFollowLines, yearAfter } from "../model.js";
import { countryOf, moneyText } from "./book.js";

const TYPES = { income: "income", expense: "expenses", invest: "investments" };

/** Where the ledger already had its own name. Every other Daily category has the same id in both. */
const SAME = {
  expense: { restaurant: "restaurants", health: "health", travel: "holidays", charity: "donations", qurbani: "donations", fees: "bank-fees" },
  income: { profit: "stocks-profit", received: "gifts" },
  invest: {},
};
const NEW = "new:";

const PERIOD = /^(\d{4})(?:-(0[1-9]|1[0-2]))?$/;
const MONTHS = [
  "January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December",
];
const cents = (amount) => Math.round(Number(amount) * 100) / 100;

/** "2026-12" as "December 2026". */
export function periodName(period) {
  const [, year, month] = PERIOD.exec(period) || [];
  return month ? `${MONTHS[Number(month) - 1]} ${year}` : String(year || "");
}

/** Short enough for an id whatever a category was called. */
export function short(id) {
  const text = String(id);
  if (/^[A-Za-z0-9]{1,24}$/.test(text)) return text;
  let hash = 2166136261;
  for (const letter of text) hash = Math.imul(hash ^ letter.codePointAt(0), 16777619) >>> 0;
  return `${text.replace(/[^A-Za-z0-9]/g, "").slice(0, 14)}${hash.toString(36)}`;
}

/** The ledger's category for a line. "new:Bowling" is one that an owner's send will add. */
export function ledgerCategory(type, line, choices, canAdd) {
  const name = String(line.name).trim();
  const wanted = SAME[type][line.category] || line.category;
  const found = choices.find((c) => c.label.toLowerCase() === name.toLowerCase()) || choices.find((c) => c.id === wanted) ||
    choices.find((c) => c.id === name.toLowerCase());
  if (found) return found.id;
  return canAdd && name ? `${NEW}${name.slice(0, 60)}` : type === "income" ? "income" : "other";
}

/**
 * @typedef {{ category: string, name: string, group?: string, amount: number }} DailyLine
 * @typedef {{
 *   member: string, country: string, type: "income" | "expense" | "invest", period: string, lines: DailyLine[],
 *   beside?: boolean, skip?: string[], to?: Record<string, string>, replace?: string[], owner?: boolean,
 * }} DailySend owner may add categories to the ledger; skip and to are by Daily category; replace holds ids of entries typed in this list of the ledger. Fixed expenses are only a list to look at and are in no total, so they are left alone
 */

/**
 * What sending would do, for the person to confirm. Changes nothing.
 * @param {object} state the whole ledger
 * @param {DailySend} ask
 */
export function planDailySend(state, ask) {
  const [, yearId] = PERIOD.exec(String(ask?.period)) || [];
  const kind = Object.hasOwn(TYPES, String(ask?.type)) ? kindFor(String(ask?.country), ask.type) : undefined;
  const member = String(ask?.member || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
  if (!yearId || !kind || !member || !Array.isArray(ask.lines)) return { ok: false, problem: "That could not be read. Try again." };
  const year = Object.hasOwn(state.years || {}, yearId) ? state.years[yearId] : null;
  if (!year && ask.replaceTyped !== true) return { ok: false, problem: `Family has no ${yearId} yet. Add the year first, then send it.` };

  const money = (amount) => moneyText(currencyOf(ask.country), amount, cents(amount) % 1 !== 0);
  const known = categoriesForKind(kind, state.customCategories);
  const room = ask.owner === true ? 50 - (state.customCategories?.[ask.type] || []).length : 0;
  const added = new Map();
  for (const line of ask.lines) {
    const to = ledgerCategory(ask.type, line, known, added.size < room);
    const key = to.toLowerCase();
    if (to.startsWith(NEW) && !added.has(key)) added.set(key, { id: to, label: `${to.slice(NEW.length)} (new)`, icon: "✨" });
  }
  const choices = [...added.values(), ...known];
  const named = (to) => added.get(to.toLowerCase()) || categoryMeta(kind, to, "other", state.customCategories);
  /** Lines that differ only in capitals share one new category. */
  const home = (line) => {
    const to = ledgerCategory(ask.type, line, known, true);
    return to.startsWith(NEW) ? added.get(to.toLowerCase())?.id || ledgerCategory(ask.type, line, known, false) : to;
  };
  const list = year ? listFor(year, ask.country, ask.type) : [];
  const mine = `daily-${member}-${ask.country}${ask.type}-`;
  const here = `${mine}${ask.period}-`;
  const wholeYear = ask.period === yearId;
  // "2026-" also starts "2026-12-", so a month's entry is told apart by its two digits.
  const isMonth = (id) => id.startsWith(`${mine}${yearId}-`) && /^\d{2}-/.test(id.slice(mine.length + 5));
  const isYear = (id) => id.startsWith(`${mine}${yearId}-Y`);
  if (!wholeYear && list.some((x) => isYear(x.id))) {
    return { ok: false, problem: `You already sent all of ${yearId}. Send the whole year again to bring it up to date.` };
  }

  const skip = new Set(ask.skip || []);
  const lines = ask.lines
    .map((line) => ({ ...line, amount: cents(line.amount) }))
    .filter((line) => line.amount > 0)
    .sort((a, b) => b.amount - a.amount || String(a.name).localeCompare(String(b.name)))
    .map((line) => {
      const id = `${here}${wholeYear ? "Y" : ""}${short(line.category)}`;
      const before = list.find((x) => x.id === id);
      const chosen = ask.to?.[line.category];
      const usual = home(line);
      const group = String(line.groupName || "").trim().slice(0, 60);
      // An earlier version filed "Face mask" under Mosque because of a word in its name. That guess is not kept.
      const guessed = before && usual !== before.category && resolveGivingCategory({ category: usual, label: before.label }) === before.category
        && resolveGivingCategory({ category: usual, label: before.label, group }) !== before.category;
      const kept = before && !guessed && choices.some((c) => c.id === before.category) ? before.category : null;
      const to = choices.some((c) => c.id === chosen) ? chosen : kept || usual;
      const meta = named(to);
      const label = `${String(line.name).trim() || "Other"}, ${periodName(ask.period)}`.slice(0, 200);
      // Family may file a category under a built-in one when it saves (a household's own "Mosque" under giving).
      // Compare with what it will hold after saving, or the same line looks changed on every load.
      const tint = /^#[0-9a-f]{6}$/i.test(line.groupColor || "") ? line.groupColor : "";
      const stored = normalizeItem({ id, label, amount: 1, category: to, symbol: String(line.icon || ""), group, tint });
      return {
        id, category: line.category, label,
        amount: line.amount, value: money(line.amount), to, toLabel: meta.label, icon: meta.icon || "", symbol: String(line.icon || ""),
        group, tint,
        was: before ? money(before.amount) : "",
        same: Boolean(before) && cents(before.amount) === line.amount && (before.category === to || before.category === stored.category) && before.period === ask.period
          // Its name, icon, group and colour in Daily too, so a renamed category is renamed in every month.
          && (before.label === label || before.label === stored.label)
          && ["symbol", "group", "tint"].every((field) => (before[field] || "") === (stored[field] || "")),
        on: !skip.has(line.category),
      };
    });
  const sending = lines.filter((line) => line.on);
  const listed = new Set(lines.map((line) => line.id));
  // Sent before, and since deleted in Daily. Or months that the whole year now covers.
  const gone = list.filter((x) => !listed.has(x.id) && (wholeYear ? isYear(x.id) || isMonth(x.id) : x.id.startsWith(here)));
  // `beside`: src/daily/familyInvest.js has settled which typed lines stay, so none gives way here.
  const typed = ask.beside ? [] : list.filter((x) => !x.id.startsWith("daily-"));
  // Keeping Barakah up to date replaces every line typed in the list: Daily holds the year now.
  const replace = new Set(ask.replaceTyped === true ? typed.map((x) => x.id) : ask.replace || []);
  const replaced = typed.filter((x) => replace.has(x.id));
  const total = (rows) => rows.reduce((sum, x) => sum + (Number(x.amount) || 0), 0);
  const before = total(list);
  const after = before - total(gone) - total(replaced) +
    sending.reduce((sum, line) => sum + line.amount - (Number(list.find((x) => x.id === line.id)?.amount) || 0), 0);
  const used = new Set(sending.map((line) => line.to));
  const names = new Set(sending.flatMap((line) => [line.toLabel, line.label.replace(/, [^,]*$/, "")]).map((x) => x.toLowerCase()));
  const first = !list.some((x) => isMonth(x.id) || isYear(x.id));
  const changes = sending.some((line) => !line.same) || gone.length > 0 || replaced.length > 0;
  return {
    ok: true, problem: "", kind, type: ask.type, title: { income: "Income", expense: "Expenses", invest: "Investments" }[ask.type], first, year: yearId, name: periodName(ask.period), lines,
    gone: gone.map((x) => ({ id: x.id, label: x.label, value: money(x.amount) })),
    // Entries someone typed in the same categories, which may be the same money.
    // The first time, everything typed is offered, because the same money can have any name.
    typed: typed.map((x) => ({
      id: x.id, label: x.label, value: money(x.amount), on: replace.has(x.id),
      likely: replace.has(x.id) || used.has(categoryMeta(kind, x.category, "other", state.customCategories).id) || names.has(String(x.label).trim().toLowerCase()),
    })).filter((x) => x.likely || (first && sending.length > 0)).sort((a, b) => Number(b.likely) - Number(a.likely)),
    categories: choices.map((c) => ({ id: c.id, label: c.label, icon: c.icon || "" })),
    sum: money(cents(total(sending))), before: money(cents(before)), after: money(cents(after)), changes,
  };
}

/** Several lists checked together, such as a whole year's income, expenses and investments. */
export function planDailySends(state, asks) {
  const plans = asks.map((ask) => planDailySend(state, ask));
  const wrong = plans.find((plan) => !plan.ok);
  return wrong ? { ok: false, problem: wrong.problem, plans: [], changes: false }
    : { ok: true, problem: "", name: plans[0]?.name ?? "", plans, changes: plans.some((plan) => plan.changes) };
}
/** Money that may be in the ledger already, so a person has to look before it is added. */
const unsure = (plan) => plan.ok && plan.first && plan.lines.some((x) => x.on) && plan.typed.some((x) => !x.on);
/** The years and lists that "Keep Family up to date" is waiting for someone to check. */
export const waitingSends = (state, asks) => asks.filter((ask) => !(ask?.type === "invest" && investChosen(state, ask.country)) && unsure(planDailySend(state, ask)));

/**
 * What this member's Daily sent before and no longer has: a year whose last entry was moved or deleted, or a
 * country whose last wallet went. Asked for with no lines, so sending takes the old totals away.
 * Only this member's own lines from Daily are ever named. A period Daily still has any entry for is left
 * alone, and so is everything when an entry's wallet cannot be found.
 * @param {object} state the whole ledger
 * @param {{ wallets: object[], entries: object[] }} book the member's own book, as it was read
 * @param {string} member
 * @param {DailySend[]} asks what Daily sends now
 */
export function staleAsks(state, book, member, asks) {
  if (!Array.isArray(book?.wallets) || !Array.isArray(book?.entries)) return [];
  const who = String(member || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);
  if (!who) return [];
  const wallets = new Map(book.wallets.map((w) => [w.id, countryOf(w)]));
  const has = (country, period) => book.entries.some((e) => String(e.date).startsWith(period)
    && [e.wallet, ...(e.to ? [e.to] : [])].some((id) => !wallets.has(id) || wallets.get(id) === country));
  const sent = new Set(asks.map((ask) => `${ask.country}|${ask.type}|${ask.period}`));
  const out = new Map();
  for (const [yearId, year] of Object.entries(state.years || {})) {
    for (const country of new Set([...HOMES, ...homesOf(state), ...Object.keys(year.more || {})])) {
      for (const type of LIST_TYPES.filter((x) => Object.hasOwn(TYPES, x))) {
        const start = `daily-${who}-${country}${type}-${yearId}-`;
        for (const { id } of listFor(year, country, type)) {
          if (!String(id).startsWith(start)) continue;
          const month = /^(0[1-9]|1[0-2])-/.exec(id.slice(start.length))?.[1];
          const period = month ? `${yearId}-${month}` : yearId;
          const key = `${country}|${type}|${period}`;
          if (!sent.has(key) && !out.has(key) && !has(country, period)) out.set(key, { country, type, period, lines: [] });
        }
      }
    }
  }
  return [...out.values()];
}

/** Makes one plan's change on `state` itself, and says what it was. */
function applyOne(state, ask, auto) {
  const plan = planDailySend(state, ask);
  if (!plan.ok) return { ok: false, message: plan.problem };
  if (!plan.changes) return { ok: false, same: true, message: "Family already has these totals." };
  if (auto && unsure(plan)) return { ok: false, message: "Check these first." };
  // A year Daily has and Barakah does not yet: made like any new year, from the one before it.
  if (!state.years[plan.year]) {
    const before = Object.keys(state.years).filter((id) => id < plan.year).sort().pop();
    state.years[plan.year] = yearAfter(plan.year, before ? state.years[before] : null);
  }
  const year = state.years[plan.year];
  const stamp = nowTimestamp();
  const out = new Set([...plan.gone.map((x) => x.id), ...plan.typed.filter((x) => x.on).map((x) => x.id)]);
  // Lines typed by hand step aside for Daily's; they are kept out of sight, not thrown away.
  const stepping = listFor(year, ask.country, ask.type).filter((x) => !fromDaily(x) && out.has(x.id));
  if (ask.replaceTyped === true && stepping.length) {
    const key = `${ask.country}:${ask.type}`;
    year.typedBefore = { ...year.typedBefore, [key]: [...(year.typedBefore?.[key] ?? []), ...stepping] };
  }
  const list = listFor(year, ask.country, ask.type).filter((x) => !out.has(x.id));
  const made = new Map();
  for (const line of plan.lines.filter((x) => x.on && x.to.startsWith(NEW))) {
    if (!made.has(line.to)) {
      const parsed = parseCustomCategoryForm({ type: ask.type, label: line.to.slice(NEW.length), customCategories: state.customCategories });
      // A name Barakah cannot add goes under Other, so the month's money still arrives.
      if (!parsed.ok) {
        made.set(line.to, ask.type === "income" ? "income" : "other");
        line.to = made.get(line.to);
        continue;
      }
      state.customCategories = { ...emptyCustomCategories(), ...state.customCategories };
      state.customCategories[ask.type] = [...(state.customCategories[ask.type] || []), parsed.category];
      made.set(line.to, parsed.category.id);
    }
    line.to = made.get(line.to);
  }
  for (const line of plan.lines.filter((x) => x.on && !x.same)) {
    const place = list.findIndex((x) => x.id === line.id);
    const item = {
      id: line.id, label: line.label, amount: line.amount, category: line.to, period: ask.period,
      ...(line.symbol ? { symbol: line.symbol } : {}),
      ...(line.group ? { group: line.group } : {}),
      ...(line.tint ? { tint: line.tint } : {}),
      createdAt: list[place]?.createdAt || stamp, updatedAt: stamp,
    };
    if (place < 0) list.push(item);
    else list[place] = item;
  }
  setListFor(year, ask.country, ask.type, list);
  // The year's stored totals follow its lines, so an emptied list is not filled again from an old total.
  totalsFollowLines(year);
  return { ok: true, plan };
}

/**
 * Makes the changes the plans describe, on `state` itself.
 * @param {object} state
 * @param {DailySend | { asks: DailySend[], auto?: boolean }} given several at once are recorded as one change; `auto` is Daily keeping its totals up to date
 */
export function applyDailySend(state, given) {
  // A home that chooses its own investments in Year never has them sent by Daily, unless a person said how theirs count.
  const asks = (Array.isArray(given?.asks) ? given.asks : [given]).filter((ask) => !(ask?.type === "invest" && !ask.beside && investChosen(state, ask.country)));
  if (!asks.length) return { ok: false, same: true, message: "Family already has these totals." };
  const done = [];
  for (const ask of asks) {
    const made = applyOne(state, ask, given.auto === true);
    if (made.ok) done.push([ask, made.plan]);
    else if (!made.same && !given.auto) return made;
  }
  if (!done.length) return { ok: false, message: "Family already has these totals." };
  const [ask, plan] = done[0];
  const where = countryName(ask.country);
  const parts = done.map(([x, p]) => `${TYPES[x.type]} ${p.sum}`);
  const message = given.auto ? `Daily brought ${[...new Set(done.map(([x, p]) => `${countryName(x.country)} ${p.year}`))].join(" and ")} up to date`
    : done.length === 1 ? `Sent ${plan.name} ${TYPES[ask.type]} from Daily to ${where}: ${plan.sum}`
      : `Sent ${plan.name} from Daily to ${where}: ${parts.join(", ")}`;
  // One line for a busy day, not one for every coffee.
  const last = state.audit?.[0];
  if (given.auto && last?.message === message && (!last.member || last.member === ask.member)) state.audit = state.audit.slice(1);
  pushAudit(state, message);
  return { ok: true, message };
}

/** An entry that came from someone's Daily. */
export const fromDaily = (item) => String(item?.id ?? "").startsWith("daily-");
