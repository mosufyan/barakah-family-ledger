/**
 * One year's Zakat as the household has it: which sheet to show, freezing it, what moved since, and copying last year.
 * The website, the iPhone (scripts/ios-core.entry.js), the assistant and the server all use this.
 */
import { categoryMeta } from "./categories.js";
import { cleanZakatPeople, NOT_COUNTED, ZAKAT_BY_SAVINGS } from "./daily/zakatMoney.js";
import { moneyIn, resolveGivingCategory } from "./calc.js";
import { MONEY, currencyOf, flagOf } from "./countries.js";
import { currenciesOf, homeName, homesOf, inHome, isHome, kindFor, listFor, rateFor, rateIn } from "./homes.js";
import { adjustedRateFromPercent, metalExtras, metalFinalAmount, rateForKarat, zakatMetal } from "./metals.js";
import { zakatNotes } from "./zakatNotes.js";
import { frozenZakatSheet, normalizeZakatRules, previousYearId, resolveZakatPriorYearIds, resolveZakatSheet, usualZakatPriorYearIds, zakatAlwaysListed, zakatCategory, zakatSavings } from "./zakat.js";

const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
const cents = (v) => Number(num(v).toFixed(2));
const text = (v, most) => (typeof v === "string" ? v.trim().slice(0, most) : "");
const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] || "");
export const newFreezeId = () => `z${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;

export const ZAKAT_FROZEN = (yearId) => `Zakat for ${yearId} is frozen, so it can’t change. Only the household owner can unfreeze it.`;

// ——— Which sheet ———

/** The earlier years there are, and the ones that count. A frozen year keeps the ones it was frozen with. */
export function zakatYearsOf(state, yearId) {
  const year = state.years?.[yearId];
  const before = Object.keys(state.years || {}).filter((id) => id < String(yearId)).sort();
  if (year?.zakatFrozen) return { available: [...new Set([...before, ...year.zakatFrozen.years])].sort(), selected: year.zakatFrozen.years };
  return { available: before, selected: resolveZakatPriorYearIds(year?.zakatPriorYearIds, before, yearId) };
}

/** What to save for the years ticked: nothing when they are the usual ones, so the year keeps following them. */
export function zakatYearsToSave(yearId, ids, available) {
  const chosen = available.filter((id) => ids.includes(id));
  const usual = usualZakatPriorYearIds(available, yearId);
  return chosen.length === usual.length && chosen.every((id) => usual.includes(id)) ? null : chosen;
}

/** "Counts 2024 and 2025. 2026 is skipped: it has not been a full year." */
export function zakatYearsNote(state, yearId) {
  const { available, selected } = zakatYearsOf(state, yearId);
  // Counted from what people have, not from earlier years.
  if (!available.length || zakatSavings({ ...state.years?.[yearId], id: yearId }, state.zakatMoney?.[yearId])) return "";
  const last = previousYearId(yearId);
  const skipped = usualZakatPriorYearIds(available, yearId).length < available.length && !selected.includes(last) && available.includes(last);
  return `${selected.length ? `Counts ${listed(selected)}.` : "Counts no earlier year."}${skipped ? ` ${last} is skipped: it has not been a full year.` : ""}`;
}

/**
 * Gold and silver of the latest earlier year that has them typed, for a kind this year has nothing typed for, so a weight is
 * typed once. Gold takes this year's price when it was looked up for the nisab; the rest keeps its price until it is updated.
 * Only from 2027 on: earlier years are as their household left them.
 */
export function carriedMetals(state, yearId) {
  const year = state.years?.[yearId];
  // Only where people's money is counted: a year that counts earlier years offers to copy last year's rows instead.
  if (!year || Number(yearId) < ZAKAT_BY_SAVINGS || !Object.keys(state.zakatMoney?.[yearId] ?? {}).length) return [];
  const typed = (id, kind) => (state.years[id]?.zakatAssets || []).filter((a) => a.manual && a.category === kind);
  const earlier = Object.keys(state.years).filter((id) => id < String(yearId)).sort().reverse();
  return ["gold", "silver", "gold-jewelry", "silver-jewelry"].flatMap((kind) => {
    if (typed(yearId, kind).length) return [];
    const from = earlier.find((id) => typed(id, kind).length);
    return (from ? typed(from, kind) : []).filter((a) => num(a.amount) > 0 || num(a.grams) > 0).map((a) => {
      const metal = zakatMetal(kind), rules = year.zakatRules;
      // Bought in an earlier year, so all of it has been there for a full year.
      const row = { ...a, id: `k${from.slice(2)}-${a.id}`.slice(0, 60), newGrams: 0, from };
      if (!(num(a.grams) > 0)) return row;
      const pure = metal === rules?.nisab && !a.ownPrice ? num(rules.pricePerGram) * rateIn(year, a.currency) : 0;
      const live = pure ? (metal === "gold" ? rateForKarat(pure, a.karat) : Number(pure.toFixed(4))) : num(a.liveRatePerGram);
      const share = shareOfPrice(a), adjusted = share === null ? null : adjustedRateFromPercent(live, share);
      return { ...row, liveRatePerGram: live, adjustedRatePerGram: adjusted, adjustPercent: share, amount: metalFinalAmount({ grams: a.grams, liveRatePerGram: live, adjustedRatePerGram: adjusted }) };
    });
  });
}
/** Makes what was carried over of one kind this year's own, before one of them is changed, added to or deleted. The ids stay. */
export function settleCarried(state, yearId, category) {
  const year = state.years?.[yearId];
  if (!year || year.zakatFrozen) return;
  const mine = carriedMetals(state, yearId).filter((a) => a.category === category).map(({ from: _from, ...a }) => ({ ...a, manual: true }));
  if (mine.length) year.zakatAssets = [...(year.zakatAssets || []), ...mine];
}
/** Deletes one weight. The last of its kind stays as nothing, or last year's would come back. */
export function dropMetal(state, yearId, id) {
  const year = state.years?.[yearId], row = (year?.zakatAssets || []).find((a) => a.id === id);
  if (!row || year.zakatFrozen || !zakatMetal(row.category)) return false;
  const rest = year.zakatAssets.filter((a) => a.id !== id);
  year.zakatAssets = rest;
  if (carriedMetals(state, yearId).some((a) => a.category === row.category)) year.zakatAssets = [...rest, { ...row, amount: 0, grams: 0, newGrams: 0, liveRatePerGram: 0, adjustedRatePerGram: null, adjustPercent: null, notes: "" }];
  return true;
}
/** No adjusted rate means the whole price. One typed by hand without a share is kept as the share it was. */
const shareOfPrice = (row) => (row.adjustedRatePerGram == null ? null : row.adjustPercent ?? (num(row.liveRatePerGram) > 0 ? (row.adjustedRatePerGram / row.liveRatePerGram) * 100 : null));

/** One year's sheet. `live` works a frozen year out from the records again. */
export function zakatSheetOf(state, yearId, displayCurrency = "USD", { live = false } = {}) {
  const year = state.years?.[yearId];
  const { available, selected } = zakatYearsOf(live && year?.zakatFrozen ? { ...state, years: { ...state.years, [yearId]: { ...year, zakatFrozen: null } } } : state, yearId);
  const priorYears = selected.map((id) => state.years[id]).filter(Boolean);
  return resolveZakatSheet({
    year, priorYears, previousYear: priorYears.at(-1) || state.years[available.at(-1)] || null,
    customCategories: state.customCategories?.zakat || [], displayCurrency, homes: homesOf(state), investWorth: state.investWorth ?? null, zakatMoney: state.zakatMoney?.[yearId] ?? null, carried: carriedMetals(state, yearId), live,
  });
}

export const zakatCurrencies = (state, yearId) => {
  const copy = state.years?.[yearId]?.zakatFrozen;
  return copy ? Object.keys(copy.money) : currenciesOf(state);
};

const shortDay = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/**
 * What a year that counts what people have says, as text for both apps: each line of the sum, by country, each in its own
 * money with the household's beside it, and what Zakat would be by either way of counting investments.
 * Null for a year that counts earlier years.
 */
export function zakatSavingsSaid(state, yearId, sheet) {
  const x = sheet.savings;
  if (!x) return null;
  const year = state.years?.[yearId], copy = year?.zakatFrozen;
  const shown = sheet.displayCurrency, money = moneyIn(shown);
  const rateOf = (code) => (code === "USD" ? 1 : copy ? copy.rates[code] || 1 : rateIn(year, code));
  const inShown = (amount, code) => (code === shown ? amount : (amount / rateOf(code)) * (shown === "USD" ? 1 : sheet.fx));
  const text = (amount, code) => ({ value: moneyIn(code)(amount), other: code === shown ? "" : money(inShown(amount, code)) });
  const land = (h) => ({ country: h.country, name: homeName(h.country), flag: flagOf(h.country) });
  const across = (list, pick) => list.reduce((s, h) => s + inShown(pick(h), h.currency), 0);
  const { homes } = x, flow = (h, key) => num(h.flow[key]);
  const block = (list, pick, extra = () => ({})) => ({ total: money(across(list, pick)), countries: list.map((h) => ({ ...land(h), ...text(pick(h), h.currency), ...extra(h) })) });
  const kinds = (h) => Object.entries(h.invest).map(([kind, k]) => ({ name: categoryMeta(kindFor(h.country, "invest"), kind, "other", state.customCategories)?.label || "Other", put: moneyIn(h.currency)(k.put), worth: moneyIn(h.currency)(k.worth), unsure: k.unsure === true }));
  const investOf = (h) => Object.values(h.invest).reduce((s, k) => s + k[x.by], 0);
  const added = (h) => Object.values(h.invest).reduce((s, k) => s + num(k.added), 0);
  // New money where it is now: what was sent without an arrival is in the other country's accounts.
  const fresh = (h) => flow(h, "fresh") - h.sentOut + h.sentIn;
  const moved = (h) => flow(h, "cross") - h.sentOut + h.sentIn;
  const saved = new Map((year?.zakatAssets || []).map((a) => [a.id, a]));
  // A weight that is all new counts nothing yet, but is there to see and change.
  const metal = sheet.rows.filter((r) => zakatMetal(r.category) && (r.carried || r.amountUsd > 0 || num(saved.get(r.id)?.grams) > 0));
  const debtOf = (h) => Object.values(h.debts).reduce((s, d) => s + d.off, 0);
  const other = (rule) => money(zakatSheetOf({ ...state, years: { ...state.years, [yearId]: { ...year, zakatRules: { ...year.zakatRules, ...rule } } } }, yearId, shown).due);
  const counting = sheet.rules?.newMoney === "count";
  const invests = homes.filter((h) => Object.keys(h.invest).length);
  const typed = sheet.rows.filter((r) => r.manual && !r.owed && !r.rate && !zakatMetal(r.category));
  const metalSum = metal.reduce((s, r) => s + r.counted, 0), typedSum = typed.reduce((s, r) => s + r.counted, 0);
  // What was filled in, each as much as counts, so the lines always add up to the sheet.
  const filledIn = (test) => sheet.rows.filter((r) => !r.manual && !r.owed && !r.rate && !zakatMetal(r.category) && test(r.category)).reduce((s, r) => s + r.counted, 0);
  const included = (category) => category.startsWith("included-");
  const has = { cash: filledIn((c) => c === "cash"), invest: filledIn((c) => c !== "cash" && !included(c)), included: filledIn(included) };
  const usd = { ...has, metals: metalSum, more: typedSum, fresh: x.off, debts: sheet.debts, in: across(homes, (h) => flow(h, "in")), out: across(homes, (h) => flow(h, "out")), away: Math.max(0, across(homes, (h) => flow(h, "away"))), left: x.fresh };
  const said = {
    from: shortDay(x.from), to: shortDay(x.to), day: shortDay(x.day), asOf: shortDay(x.on), by: x.by === "put" ? "invested" : "worth", people: x.people,
    cash: block(homes, (h) => h.cash),
    invest: { ...block(invests, investOf, (h) => ({ kinds: kinds(h), put: moneyIn(h.currency)(Object.values(h.invest).reduce((s, k) => s + k.put, 0)), worth: moneyIn(h.currency)(Object.values(h.invest).reduce((s, k) => s + k.worth, 0)) })),
      // Where only a part of shares kept for years counts, that part: the line shows it, so the lines add up to the total.
      counts: across(invests, investOf) - has.invest >= 0.005 ? money(has.invest) : "",
      put: money(across(invests, (h) => Object.values(h.invest).reduce((s, k) => s + k.put, 0))), worth: money(across(invests, (h) => Object.values(h.invest).reduce((s, k) => s + k.worth, 0))) },
    more: Object.entries(NOT_COUNTED).map(([id, name]) => ({ id, name, here: homes.filter((h) => h.more[id]) })).filter((m) => m.here.length).map(({ here, ...m }) => ({ ...m, ...block(here, (h) => h.more[m.id][x.by]) })),
    fresh: {
      total: money(x.fresh), off: money(x.off), in: block(homes, (h) => flow(h, "in")), out: block(homes, (h) => flow(h, "out")), away: block(homes, (h) => flow(h, "away")),
      saved: money(across(homes, (h) => flow(h, "in") - flow(h, "out"))),
      moved: homes.filter((h) => Math.abs(moved(h)) >= 1).map((h) => ({ ...land(h), ...text(moved(h), h.currency) })),
      left: block(homes, fresh, (h) => { const put = Math.min(added(h), Math.max(0, fresh(h))); return { cash: moneyIn(h.currency)(fresh(h) - put), invest: moneyIn(h.currency)(put) }; }),
    },
    debts: block(homes, debtOf, (h) => ({ rows: [["cards", "Credit cards"], ["loans", "Loans"]].map(([id, name]) => ({ id, name, owed: moneyIn(h.currency)(num(h.debts[id]?.owed)), off: moneyIn(h.currency)(num(h.debts[id]?.off)), ask: h.debts[id]?.ask === true })) })),
    metals: {
      total: money(metal.reduce((s, r) => s + r.counted, 0)),
      rows: metal.map((r) => {
        const a = r.carried || saved.get(r.id) || {}, own = moneyIn(r.currency), grams = num(a.grams) - (counting ? 0 : num(a.newGrams));
        return { ...(r.country ? land(r) : { country: "", name: "", flag: "" }), id: r.id || "", category: r.category, label: r.label, currency: r.currency, metal: zakatMetal(r.category), from: a.from || "", ownPrice: a.ownPrice === true,
          grams: num(a.grams), newGrams: num(a.newGrams), karat: zakatMetal(r.category) === "gold" ? `${a.karat || "24"} karat` : "", price: num(a.grams) > 0 ? own(num(a.liveRatePerGram)) : "", full: num(a.grams) > 0 ? own(cents(grams * num(a.liveRatePerGram))) : "",
          percent: Number((shareOfPrice(a) ?? 100).toFixed(2)), counts: money(r.counted), zakat: money(cents(r.counted * sheet.rate)) };
      }),
    },
    ways: invests.length && !sheet.frozen ? { worth: other({ investBy: "worth" }), invested: other({ investBy: "invested" }) } : null,
    // This year's new money: left out, or counted like the rest, and what Zakat would be either way.
    newMoney: counting ? "count" : "out",
    newWays: sheet.frozen ? null : { out: other({ newMoney: "out" }), count: other({ newMoney: "count" }) },
    notes: [
      ...(x.part ? ["Wallets someone keeps private are not in this."] : []),
      ...(x.by === "put" && x.invest.some((k) => k.unsure) ? ["What was put into one investment is not known, so what it is worth counts."] : []),
      ...(homes.some((h) => h.debts.loans?.ask) ? ["A loan needs its monthly payment before any of it comes off."] : []),
    ],
  };
  return { ...said, about: zakatNotes({ said, sheet, usd, money }) };
}

/** Quiet lines under "Investments count as". */
export function zakatInvestNotes(state, sheet) {
  if (sheet.savings || sheet.rules?.investBy !== "worth" || sheet.frozen) return [];
  const names = sheet.investMissing.map(({ country, kind }) => `${categoryMeta(kindFor(country, "invest"), kind, "other", state.customCategories)?.label || "Other"} in ${inHome(country)}`);
  return [
    "Today’s worth is the whole wallet, with money added since those years.",
    ...(names.length ? [`Today’s worth of ${listed([...new Set(names)])} is not shown in full, so what was invested counts there. Its owner can show it in Family.`] : []),
  ];
}

/** A typed investment beside what was filled in as "Other investments" may be the same money. */
export const zakatTwiceNote = (sheet) =>
  (sheet.rows.some((r) => r.category === "investments" && !r.manual && r.amountUsd > 0) && sheet.rows.some((r) => r.manual && r.amountUsd > 0 && (r.group === "invest" || r.group === "retire"))
    ? "Check this is not the same money twice." : "");

// ——— Freezing ———

/** What was given as Zakat this year, for each country: in its own money, the rate used and what that makes in dollars. */
export function zakatPayments(state, yearId) {
  const year = state.years?.[yearId];
  return homesOf(state).flatMap((country) => {
    const amount = cents(listFor(year, country, "expense").filter((x) => resolveGivingCategory(x) === "zakat").reduce((all, x) => all + num(x.amount), 0));
    const rate = rateFor(year, country);
    return amount ? [{ country, currency: currencyOf(country), amount, rate, usd: cents(amount / rate) }] : [];
  });
}
/** Only payments in other money than the one on screen: those are where a small difference comes from. */
export const zakatPaymentLines = (payments, shown = "USD", fx = 1) => payments.filter((p) => p.currency !== shown).map((p) => {
  const at = [[p.currency, p.rate], [shown, fx]].filter(([code]) => code !== "USD").map(([code, rate]) => `${MONEY.get(code)?.symbol ?? ""}${Number(num(rate).toFixed(4))}`);
  return `${moneyIn(p.currency)(p.amount)} given in ${inHome(p.country)} counts as ${moneyIn(shown)(shown === "USD" ? p.usd : (p.amount / (p.rate || 1)) * fx)}, at ${at.join(" and ")} for $1.`;
});

const hasFigures = (sheet) => sheet.rows.some((r) => r.amountUsd > 0) || sheet.paidUsd > 0;
export const canFreezeZakat = (state, yearId) => Boolean(state.years?.[yearId]) && !state.years[yearId].zakatFrozen && hasFigures(zakatSheetOf(state, yearId));

const MONEY_KEYS = ["fx", "own", "debts", "nisab", "total", "due", "paid", "left", "over", "prevNetExInvest", "prevSavings", "investTotal"];
const SUM_KEYS = ["rate", "ownUsd", "debtsUsd", "landDueUsd", "nisabUsd", "totalUsd", "dueUsd", "paidUsd", "leftUsd", "overUsd", "prevNetExInvestUsd", "prevSavingsUsd", "investTotalUsd"];
const only = (from, keys) => Object.fromEntries(keys.map((key) => [key, num(from[key])]));

/**
 * The complete copy of a year's Zakat, in every currency the household can choose. It has no name on it: the server
 * writes who froze it and when.
 */
export function makeZakatCopy(state, yearId, { id = newFreezeId(), on, settled = false } = {}) {
  const sheet = zakatSheetOf(state, yearId, "USD", { live: true });
  const others = currenciesOf(state).filter((code) => code !== "USD").map((code) => [code, zakatSheetOf(state, yearId, code, { live: true })]);
  const year = state.years[yearId];
  const typed = new Map((year.zakatAssets || []).map((a) => [a.id, a]));
  const rows = sheet.rows.map((row, i) => ({ ...row, in: Object.fromEntries(others.map(([code, s]) => [code, [s.rows[i].amount, s.rows[i].counted]])), ...(row.manual ? { typed: num(typed.get(row.id)?.amount) } : {}) }))
    .filter((r) => r.manual || r.amountUsd || zakatAlwaysListed(r.category));
  return normalizeZakatFrozen({
    id, on, settled: settled === true, years: zakatYearsOf({ ...state, years: { ...state.years, [yearId]: { ...year, zakatFrozen: null } } }, yearId).selected,
    rules: sheet.rules, rates: Object.fromEntries(currenciesOf(state).filter((code) => code !== "USD").map((code) => [code, rateIn(year, code)])),
    sums: { ...only(sheet, SUM_KEYS), belowNisab: sheet.belowNisab },
    money: Object.fromEntries([["USD", sheet], ...others].map(([code, s]) => [code, only(s, MONEY_KEYS)])),
    rows, payments: zakatPayments(state, yearId), ...(sheet.savings ? { forYear: String(yearId), people: Object.fromEntries(Object.values(state.zakatMoney[yearId]).map((x, i) => [`p${i + 1}`, x])), offUsd: sheet.savings.offUsd, freshUsd: sheet.savings.freshUsd } : {}),
  });
}

/** As many rows and currencies as a year can have: 60 typed, every kind there is, and the household's own. */
const MOST = { rows: 200, money: 60, payments: 60, years: 40 };
const tooFar = (v) => !Number.isFinite(v) || Math.abs(v) > 1e15;

/** What people had shared, in the frozen copy of a year from 2027 on. It stays when someone leaves, so it does not say whose it is. */
function frozenPeople({ forYear, people, offUsd, freshUsd = offUsd }) {
  const kept = /^\d{4}$/.test(forYear) && Number(forYear) >= ZAKAT_BY_SAVINGS && !tooFar(Number(offUsd)) && !tooFar(Number(freshUsd)) ? cleanZakatPeople(people, [...new Set(Object.values(people ?? {}).flatMap((x) => Object.keys(x?.homes ?? {})))].filter(isHome), Number(forYear)) : undefined;
  return kept ? { forYear, people: kept, offUsd: cents(offUsd), freshUsd: cents(freshUsd) } : {};
}

/** A copy as it may be stored, or null when it is not one. Every field is checked and bounded, and nothing else is kept. */
export function normalizeZakatFrozen(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const { sums, money } = raw;
  const id = typeof raw.id === "string" && /^[\w-]{4,64}$/.test(raw.id) ? raw.id : "";
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(raw.on) || !sums || typeof sums !== "object" || !money?.USD || !Array.isArray(raw.rows) || raw.rows.length > MOST.rows) return null;
  if (Object.keys(money).length > MOST.money || SUM_KEYS.some((key) => tooFar(Number(sums[key] ?? 0)))) return null;
  const moneys = Object.entries(money).filter(([code, x]) => MONEY.has(code) && x && typeof x === "object");
  if (moneys.some(([, x]) => MONEY_KEYS.some((key) => tooFar(Number(x[key] ?? 0))))) return null;
  const codes = moneys.map(([code]) => code);
  const rows = raw.rows.filter((r) => r && typeof r === "object" && typeof r.category === "string" && r.category).map((r) => ({
    id: text(r.id, 64) || null, category: r.category.slice(0, 48), label: text(r.label, 80) || r.category.slice(0, 48),
    color: /^#[0-9a-f]{3,8}$/i.test(r.color) ? r.color : "#4F7CA8", icon: text(r.icon, 16), group: text(r.group, 16) || zakatCategory(r.category)?.group || "invest",
    owed: r.owed === true, rate: Math.min(1, Math.max(0, num(r.rate))), manual: r.manual === true, auto: r.auto === true,
    country: isHome(r.country) ? r.country : "", currency: MONEY.has(r.currency) ? r.currency : "USD", notes: text(r.notes, 240),
    counts: Math.min(100, Math.max(0, num(r.counts ?? 100))), ownCounts: r.ownCounts == null ? null : Math.min(100, Math.max(0, num(r.ownCounts))),
    ...(r.taxPct == null ? {} : { taxPct: num(r.taxPct) }), ...(r.penaltyPct == null ? {} : { penaltyPct: num(r.penaltyPct) }), ...(r.typed == null ? {} : { typed: num(r.typed) }),
    amountUsd: cents(r.amountUsd), countedUsd: cents(r.countedUsd),
    in: Object.fromEntries(Object.entries(r.in && typeof r.in === "object" ? r.in : {}).filter(([code, pair]) => codes.includes(code) && Array.isArray(pair)).map(([code, pair]) => [code, [cents(pair[0]), cents(pair[1])]])),
  }));
  const at = Date.parse(raw.at);
  return {
    id, on: raw.on, ...(Number.isFinite(at) ? { at: new Date(at).toISOString() } : {}), ...(text(raw.by, 60) ? { by: text(raw.by, 60) } : {}), ...(raw.settled === true ? { settled: true } : {}),
    years: (Array.isArray(raw.years) ? raw.years : []).map(String).filter((x) => /^\d{4}$/.test(x)).slice(0, MOST.years),
    rules: normalizeZakatRules(raw.rules),
    rates: Object.fromEntries(Object.entries(raw.rates && typeof raw.rates === "object" ? raw.rates : {}).filter(([code, rate]) => MONEY.has(code) && num(rate) > 0).slice(0, MOST.money).map(([code, rate]) => [code, num(rate)])),
    sums: { ...only(sums, SUM_KEYS), belowNisab: sums.belowNisab === true },
    money: Object.fromEntries(moneys.map(([code, x]) => [code, only(x, MONEY_KEYS)])),
    rows,
    payments: (Array.isArray(raw.payments) ? raw.payments : []).slice(0, MOST.payments).filter((p) => isHome(p?.country)).map((p) => ({ country: p.country, currency: currencyOf(p.country), amount: cents(p.amount), rate: num(p.rate), usd: cents(p.usd) })),
    ...frozenPeople(raw),
  };
}

const sameFigures = (a, b) => ["dueUsd", "paidUsd", "totalUsd"].every((key) => Math.abs(num(a.sums?.[key]) - num(b.sums?.[key])) < 0.005);

const ZAKAT_KEYS = ["zakatAssets", "zakatRules", "zakatPriorYearIds"];
const sameText = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const withKeys = (year, from) => {
  const next = { ...year };
  for (const key of [...ZAKAT_KEYS, "zakatFrozen"]) {
    if (from[key] === undefined || from[key] === null) delete next[key];
    else next[key] = from[key];
  }
  return next;
};

/**
 * An app from before own prices and new grams sends a weight without them, and with the same figures. An app that knows
 * them changes a figure when it takes one of them away.
 */
function keepExtras(row, before) {
  const was = (Array.isArray(before) ? before : []).find((a) => a?.id === row?.id);
  if (!was || (!was.ownPrice && !was.newGrams) || row.ownPrice || row.newGrams || !zakatMetal(row.category)) return row;
  const same = was.category === row.category && ["amount", "grams", "liveRatePerGram", "adjustedRatePerGram"].every((key) => num(was[key]) === num(row[key]));
  return same ? { ...row, ...metalExtras(was) } : row;
}

/**
 * What the server does with the Zakat part of every save, whoever sends it and by whichever way. A frozen year keeps its
 * Zakat exactly, and a save from an app that does not know about freezing keeps the copy. Only the household owner
 * freezes and unfreezes (`null`), and the copy is made here again from the same records: figures that are not the ones
 * the owner said yes to are not frozen. A copy with a name on it comes from the owner's own backup.
 * @param {{ name?: string, role?: string } | null} who null for the Barakah admin and the server itself
 * @returns {{ ledger: object, kept: string[] }} `kept`: the years whose Zakat was not taken from this save
 */
export function keepZakat(before, ledger, who, now = new Date()) {
  if (!ledger?.years || typeof ledger.years !== "object") return { ledger, kept: [] };
  const owner = who?.role === "owner";
  const kept = [];
  const years = Object.fromEntries(Object.entries(ledger.years).map(([id, year]) => {
    if (!year || typeof year !== "object") return [id, year];
    const old = before?.years?.[id];
    const sent = year.zakatFrozen;
    const was = old?.zakatFrozen;
    if (was) {
      const other = sent && sent.id !== was.id;
      if (!owner || sent === undefined || (sent && !other)) {
        if (sent === null || other || ZAKAT_KEYS.some((key) => key in year && !sameText(year[key], old[key]))) kept.push(id);
        return [id, withKeys(year, old)];
      }
    }
    const { zakatFrozen: _sent, ...open } = year;
    // An app from before this choice leaves it out of the rules it sends.
    if (open.zakatRules && !open.zakatRules.investBy && old?.zakatRules?.investBy) open.zakatRules = { ...open.zakatRules, investBy: old.zakatRules.investBy };
    if (open.zakatRules && !open.zakatRules.newMoney && old?.zakatRules?.newMoney) open.zakatRules = { ...open.zakatRules, newMoney: old.zakatRules.newMoney };
    if (Array.isArray(open.zakatAssets)) open.zakatAssets = open.zakatAssets.map((row) => keepExtras(row, old?.zakatAssets));
    if (!sent) return [id, open];
    const asked = owner ? normalizeZakatFrozen(sent) : null;
    if (asked?.by) return [id, { ...open, zakatFrozen: asked }];
    const state = { ...ledger, investWorth: ledger.investWorth ?? before?.investWorth, zakatMoney: before?.zakatMoney, years: { ...ledger.years, [id]: open } };
    const made = asked && canFreezeZakat(state, id) ? makeZakatCopy(state, id, asked) : null;
    if (!made || !sameFigures(made, asked)) {
      kept.push(id);
      return [id, open];
    }
    return [id, { ...open, zakatFrozen: { ...made, at: now.toISOString(), by: text(who.name, 60) || "The owner" } }];
  }));
  return { ledger: { ...ledger, years }, kept };
}

/** For a backup brought back, or starting over: a frozen year that has no copy there says so, or the server keeps its own. */
export function letFrozenGo(next, before) {
  for (const [id, year] of Object.entries(next?.years || {})) {
    if (before?.years?.[id]?.zakatFrozen && year && !year.zakatFrozen) year.zakatFrozen = null;
    if (before?.years?.[id]?.zakatRules?.investBy && year?.zakatRules && !year.zakatRules.investBy) year.zakatRules.investBy = "invested";
    if (before?.years?.[id]?.zakatRules?.newMoney && year?.zakatRules && !year.zakatRules.newMoney) year.zakatRules.newMoney = "out";
  }
  return next;
}

/** Freezes one year on this device's copy. @returns {string} "" or why not */
export function freezeZakat(state, yearId, { settled = false, today }) {
  if (state.years?.[yearId]?.zakatFrozen) return ZAKAT_FROZEN(yearId);
  if (!canFreezeZakat(state, yearId)) return `There is no Zakat to freeze in ${yearId} yet.`;
  const copy = makeZakatCopy(state, yearId, { on: today, settled });
  if (!copy) return "That could not be frozen. Try again.";
  state.years[yearId].zakatFrozen = copy;
  return "";
}

const frozenDay = (day) => new Date(`${day}T12:00:00Z`).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

/** What the sheet before freezing shows, or null. */
export function freezeAsk(state, yearId, currency, thisYear) {
  if (!canFreezeZakat(state, yearId)) return null;
  const sheet = zakatSheetOf(state, yearId, currency);
  const money = moneyIn(sheet.displayCurrency);
  const gap = sheet.leftUsd > 0 ? sheet.left : sheet.overUsd > 0 ? sheet.over : 0;
  return {
    due: money(sheet.due), given: money(sheet.paid), gap: money(gap), gapWord: sheet.leftUsd > 0 ? "Left" : sheet.overUsd > 0 ? "Over" : "", equal: !(sheet.leftUsd > 0 || sheet.overUsd > 0),
    payments: zakatPaymentLines(zakatPayments(state, yearId), sheet.displayCurrency, sheet.fx),
    warning: Number(yearId) >= Number(thisYear) ? `${yearId} is not over yet. Zakat you give or add later will not change the frozen figures.` : "",
  };
}

/** What a frozen year says about itself, or null: who froze it, whether it is settled, and what the records say now. */
export function frozenSaid(state, yearId, currency) {
  const copy = state.years?.[yearId]?.zakatFrozen;
  if (!copy) return null;
  const then = frozenZakatSheet(copy, currency);
  const now = zakatSheetOf(state, yearId, then.displayCurrency, { live: true });
  const money = moneyIn(then.displayCurrency);
  const changes = zakatChanges(then, now).map((x) => ({ label: x.label, was: money(x.was), now: money(x.now) }));
  return {
    line: `Frozen on ${frozenDay(copy.on)}${copy.by ? ` by ${copy.by}` : ""}`, on: copy.on, by: copy.by || "", settled: copy.settled === true,
    settledLine: copy.settled && then.frozen.apartUsd > 0 ? `Settled, ${money(then.frozen.apart)} apart` : copy.settled ? "Settled" : "",
    changed: changes.length > 0, changes, payments: zakatPaymentLines(copy.payments, then.displayCurrency, then.fx),
  };
}

/** Each thing whose figure differs between the copy and the records, and then the totals. */
export function zakatChanges(then, now) {
  const add = (sheet) => {
    const all = new Map();
    for (const r of sheet.rows) {
      const key = `${r.category} ${r.manual ? r.country : ""}`;
      const at = all.get(key) ?? { label: r.manual && r.country ? `${r.label}, ${homeName(r.country)}` : r.label, amount: 0, usd: 0 };
      all.set(key, { label: at.label, amount: at.amount + r.counted, usd: at.usd + r.countedUsd });
    }
    return all;
  };
  const [was, is] = [add(then), add(now)];
  const none = { amount: 0, usd: 0 };
  const rows = [...new Set([...was.keys(), ...is.keys()])].map((key) => ({ label: (was.get(key) ?? is.get(key)).label, a: was.get(key) ?? none, b: is.get(key) ?? none }));
  const totals = [["Least amount (nisab)", "nisab"], ["All that counts", "total"], ["Due", "due"], ["Given", "paid"]].map(([label, key]) => ({ label, a: { amount: then[key], usd: then[`${key}Usd`] }, b: { amount: now[key], usd: now[`${key}Usd`] } }));
  return [...rows, ...totals].filter(({ a, b }) => Math.abs(a.amount - b.amount) > 0.005 || Math.abs(a.usd - b.usd) > 0.005)
    .map(({ label, a, b }) => ({ label, was: cents(a.amount), now: cents(b.amount) }));
}

// ——— Copy from last year ———

/** Last year's typed rows, for a year that has none of its own. Null when there is nothing to offer. */
export function copyOffer(state, yearId) {
  const year = state.years?.[yearId];
  // Where wallets are counted, gold and silver carry over by themselves and the rest would count twice.
  if (!year || year.zakatFrozen || state.zakatMoney?.[yearId] || (year.zakatAssets || []).some((a) => a.manual)) return null;
  const from = previousYearId(yearId);
  const own = new Map([...(state.customCategories?.zakat || [])].map((c) => [c.id, c.label]));
  const rows = (state.years[from]?.zakatAssets || []).filter((a) => a.manual && num(a.amount) > 0).map((a) => {
    const metal = num(a.grams) > 0 ? zakatMetal(a.category) : "";
    const name = a.category === "investments" ? "Investments" : zakatCategory(a.category)?.label || own.get(a.category) || a.label || a.category;
    return {
      id: a.id, category: a.category, label: `${name}${a.country ? `, ${homeName(a.country)}` : ""}`, metal, country: a.country || "", currency: a.currency,
      detail: metal ? `${num(a.grams)} g${metal === "gold" ? `, ${a.karat || "24"} karat` : ""}` : "", value: moneyIn(a.currency)(a.amount),
    };
  });
  return rows.length ? { from, rows } : null;
}

/**
 * Copies the ticked rows. Gold and silver with a weight are priced again: `prices` are dollars for a gram of the pure metal.
 * @returns {{ ok: boolean, message: string, count?: number }}
 */
export function copyFromLastYear(state, yearId, { ids = [], prices = {} } = {}) {
  if (state.years?.[yearId]?.zakatFrozen) return { ok: false, message: ZAKAT_FROZEN(yearId) };
  const offer = copyOffer(state, yearId);
  const want = new Set((Array.isArray(ids) ? ids : []).map(String));
  const ticked = (offer?.rows || []).filter((r) => want.has(r.id));
  if (!offer) return { ok: false, message: "This year already has something typed, so nothing was copied." };
  if (!ticked.length) return { ok: false, message: "Tick at least one." };
  if (ticked.some((r) => r.metal && !(num(prices?.[r.metal]) > 0))) return { ok: false, message: "Today’s price must be looked up first." };
  const year = state.years[yearId];
  const before = new Map(state.years[offer.from].zakatAssets.map((a) => [a.id, a]));
  year.zakatAssets = ticked.map((r, i) => {
    const row = { ...before.get(r.id), id: `c${Date.now().toString(36)}${i.toString(36)}${Math.random().toString(36).slice(2, 8)}`, manual: true };
    if (!r.metal) return row;
    const pure = num(prices[r.metal]) * rateIn(year, row.currency);
    const live = r.metal === "gold" ? rateForKarat(pure, row.karat) : Number(pure.toFixed(4));
    const share = shareOfPrice(row);
    const adjusted = share === null ? null : adjustedRateFromPercent(live, share);
    return { ...row, liveRatePerGram: live, adjustedRatePerGram: adjusted, adjustPercent: share, amount: metalFinalAmount({ grams: row.grams, liveRatePerGram: live, adjustedRatePerGram: adjusted }) };
  });
  return { ok: true, count: ticked.length, message: `Copied ${ticked.length} from ${offer.from}` };
}

/**
 * Today's price for every weight of gold and silver in a year, what was carried over from an earlier one with it. A price
 * typed by hand stays. `prices` are dollars for a gram of the pure metal.
 * @returns {{ ok: boolean, message: string }}
 */
export function priceMetals(state, yearId, prices = {}) {
  const year = state.years?.[yearId];
  if (!year) return { ok: false, message: "Year not found" };
  if (year.zakatFrozen) return { ok: false, message: ZAKAT_FROZEN(yearId) };
  const weighed = (a) => num(a.grams) > 0 && zakatMetal(a.category);
  const carried = carriedMetals(state, yearId).map(({ from: _from, ...a }) => ({ ...a, manual: true }));
  const all = [...(year.zakatAssets || []), ...carried];
  const due = all.filter((a) => weighed(a) && !a.ownPrice);
  if (!due.length) return { ok: false, message: "No gold or silver here follows the live price." };
  if (due.some((a) => !(num(prices?.[zakatMetal(a.category)]) > 0))) return { ok: false, message: "Today’s price could not be looked up. Try again." };
  year.zakatAssets = all.map((a) => {
    if (!due.includes(a)) return a;
    const pure = num(prices[zakatMetal(a.category)]) * rateIn(year, a.currency);
    const live = zakatMetal(a.category) === "gold" ? rateForKarat(pure, a.karat) : Number(pure.toFixed(4));
    const share = shareOfPrice(a), adjusted = share === null ? null : adjustedRateFromPercent(live, share);
    return { ...a, liveRatePerGram: live, adjustedRatePerGram: adjusted, adjustPercent: share, amount: metalFinalAmount({ grams: Math.max(0, num(a.grams) - num(a.newGrams)), liveRatePerGram: live, adjustedRatePerGram: adjusted }) };
  });
  return { ok: true, message: "Gold and silver are at today’s price" };
}
