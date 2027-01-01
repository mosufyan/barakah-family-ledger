/**
 * Daily for the cards of Family's Dashboard: each country, what was invested and given, and the rates.
 * It counts the way Family does, so a person's report and their part of Family say the same.
 */
import { resolveGivingCategory } from "../calc.js";
import { categoriesForKind, emptyCustomCategories } from "../categories.js";
import { countryName } from "../countries.js";
import { kindFor } from "../homes.js";
import { isRent, MOST_CHANGE, placeColor } from "../insights.js";
import { categoryOf, countryOf, groupOf, lively, titleOf, TYPES } from "./book.js";
import { ledgerCategory } from "./send.js";

export const GIVEN = { zakat: "Zakat", sadaqah: "Sadaqah", mosque: "Mosque", fitrah: "Fitrah", donations: "Donations" };
const nothing = () => Object.fromEntries(Object.keys(GIVEN).map((id) => [id, 0]));
const plus = (map, key, amount) => map.set(key, (map.get(key) || 0) + amount);
const big = (a, b) => b.amount - a.amount || (a.id < b.id ? -1 : 1);

/** The same rule as Family's: nothing to compare with, or ten times as much, is not shown as a percentage. */
export function changeFrom(now, before) {
  if (!Number.isFinite(now) || !Number.isFinite(before) || now === null || before === null) return null;
  if (Math.abs(before) < 0.005) return Math.abs(now) < 0.005 ? 0 : now > 0 ? 100 : -100;
  const change = ((now - before) / Math.abs(before)) * 100;
  return Math.abs(change) >= MOST_CHANGE ? null : change;
}

const share = (part, income) => (income > 0 ? (part / income) * 100 : null);
const ratesOf = (x) => ({ savings: share(x.saved, x.income), expense: share(x.expenses, x.income), invest: share(x.invested, x.income), giving: share(x.given, x.income) });

/**
 * @param {ReturnType<import("./book.js").dailySums>} sums
 * @param {object[]} entries those of one time. Ones still waiting for their day are left out here
 */
export function overviewOf(sums, entries) {
  const { book, whole, currency } = sums;
  const wallets = new Map(whole.wallets.map((w) => [w.id, w]));
  const codes = sums.country ? [sums.country] : sums.countries;
  const homes = new Map(codes.map((country) => [country, { country, income: 0, expenses: 0, giving: nothing(), spent: new Map(), most: new Map(), put: new Map() }]));
  const homeOf = (id) => homes.get(wallets.has(id) ? countryOf(wallets.get(id)) : "") ?? homes.get(codes[0]);
  const filed = new Map();
  /** Where Family files a category as giving, if it does. */
  const givenAs = (country, id) => {
    const key = `${country} ${id}`;
    if (!filed.has(key)) {
      const name = categoryOf(book, id)?.name ?? "Other";
      const category = ledgerCategory("expense", { category: id, name }, categoriesForKind(kindFor(country, "expense"), emptyCustomCategories()), false);
      filed.set(key, resolveGivingCategory({ category, label: name, group: groupOf(book, id)?.name ?? "" }));
    }
    return filed.get(key);
  };
  for (const entry of entries) {
    if (!sums.hasCounted(entry)) continue;
    if (entry.type === "transfer") {
      for (const home of homes.values()) {
        const here = (id) => { const w = wallets.get(id); return w && countryOf(w) === home.country ? w : undefined; };
        const [from, to] = [here(entry.wallet), here(entry.to)];
        const [out, into] = [sums.investKind(from), sums.investKind(to)];
        // Moving money from one investment to another invests nothing new.
        if (out && into) continue;
        if (into) plus(home.put, into, sums.convertOn(entry.date, sums.arrived(entry), to.currency, currency));
        if (out) plus(home.put, out, -sums.convertOn(entry.date, entry.amount, from.currency, currency));
      }
      continue;
    }
    const [home, amount] = [homeOf(entry.wallet), sums.worth(entry)];
    if (!home) continue;
    if (entry.type === "income") { home.income += amount; continue; }
    home.expenses += amount;
    plus(home.spent, entry.category, amount);
    const gift = givenAs(home.country, entry.category);
    if (gift) home.giving[gift] += amount;
    if (amount > (home.most.get(entry.category)?.amount ?? 0)) home.most.set(entry.category, { amount, entry });
  }
  const looks = (id) => ({ id, name: categoryOf(book, id)?.name ?? "Other", icon: categoryOf(book, id)?.icon ?? "tag.fill", color: lively(groupOf(book, id)?.color) });
  const list = [...homes.values()].map((home) => {
    // More taken out than put in is no investment, as in Family.
    const invested = [...home.put.values()].reduce((sum, x) => sum + Math.max(0, x), 0);
    const given = Object.values(home.giving).reduce((sum, x) => sum + x, 0);
    return {
      country: home.country, name: countryName(home.country), color: placeColor(codes, home.country),
      income: home.income, expenses: home.expenses, saved: home.income - home.expenses, invested, given, giving: home.giving,
      top: [...home.spent].map(([id, amount]) => ({ ...looks(id), amount })).filter((x) => x.amount > 0.004).sort(big),
      biggest: [...home.most].map(([id, { amount, entry }]) => ({ ...looks(id), amount, entry, title: titleOf(book, entry) || TYPES[entry.type] }))
        .filter((x) => x.amount > 0.004 && !isRent({ category: x.id, label: x.name })).sort(big),
    };
  }).filter((x) => x.income || x.expenses || x.invested || codes.length === 1);
  const add = (key) => list.reduce((sum, x) => sum + x[key], 0);
  const all = { income: add("income"), expenses: add("expenses"), saved: add("saved"), invested: add("invested"), given: add("given") };
  const giving = Object.fromEntries(Object.keys(GIVEN).map((id) => [id, list.reduce((sum, x) => sum + x.giving[id], 0)]));
  return { ...all, left: all.saved - all.invested, giving, rates: ratesOf(all), homes: list };
}

/** What changed since the time before, for every figure that says so. Nothing is said when that time was empty. */
export function changesIn(now, before) {
  const empty = (x) => !x.income && !x.expenses && !x.invested;
  const from = (a, b) => (empty(now) || empty(before) ? null : changeFrom(a, b));
  return {
    invested: from(now.invested, before.invested), given: from(now.given, before.given),
    rates: Object.fromEntries(Object.keys(now.rates).map((id) => [id, now.rates[id] === null || before.rates[id] === null ? null : from(now.rates[id], before.rates[id])])),
    giving: Object.fromEntries(Object.keys(GIVEN).map((id) => [id, from(now.giving[id], before.giving[id])])),
  };
}
