/**
 * The countries a household keeps its yearly books in, and where their lists live.
 * The USA and India came first and keep their own fields, so nothing that was saved
 * moves. Every other country is in `year.more`, and its rate in `year.rates`.
 */
import { COUNTRIES, MONEY, countryName, currencyOf } from "./countries.js";
import { LIMITS } from "./limits.js";

/** Every list a year keeps. "fixed" left the screens: what was saved stays, and goes through every save unchanged. */
export const LIST_TYPES = ["expense", "income", "invest", "fixed"];
/** The lists people see and change. */
export const SHOWN_TYPES = ["expense", "income", "invest"];
const FIRST = {
  US: { name: "USA", target: "monthlyInvestUsd", expense: ["usa-expense", "usaItems"], income: ["usa-income", "usaIncome"], invest: ["usa-invest", "usaInvestItems"], fixed: ["usa-fixed", "usaFixed"] },
  IN: { name: "India", target: "monthlyInvestInr", expense: ["expense", "items"], income: ["income", "income"], invest: ["india-invest", "indiaInvestItems"], fixed: ["india-fixed", "indiaFixed"] },
};
const KINDS = new Map(Object.entries(FIRST).flatMap(([country, lists]) => LIST_TYPES.map((type) => [lists[type][0], { country, type }])));

/** What a household has when it never chose. */
export const HOMES = Object.keys(FIRST);
/** A household cannot add more than this. What is saved already is never left out because of it. */
export const MOST_HOMES = LIMITS.countries;
export const isFirst = (country) => Object.hasOwn(FIRST, country);
export const isHome = (country) => COUNTRIES.has(country);

export const homeName = (country) => (isFirst(country) ? FIRST[country].name : countryName(country));
/** "the USA", as it reads in a sentence. */
export const inHome = (country) => (/^(US|GB|AE|NL|PH|MV|BS|GM|KM|SC|SB|MH|CF|DO|CZ)$/.test(country) ? `the ${homeName(country)}` : homeName(country));

/** The name of one list, such as "usa-income" or "ae-income". */
export function kindFor(country, type) {
  if (!LIST_TYPES.includes(type) || !isHome(country)) return undefined;
  return isFirst(country) ? FIRST[country][type][0] : `${country.toLowerCase()}-${type}`;
}
/** @returns {{ country: string, type: string } | null} */
export function kindParts(kind) {
  if (KINDS.has(kind)) return KINDS.get(kind);
  const [, letters, type] = /^([a-z]{2})-(expense|income|invest|fixed)$/.exec(String(kind)) || [];
  const country = letters?.toUpperCase();
  return country && isHome(country) && !isFirst(country) ? { country, type } : null;
}

/** The entries themselves. */
export function listFor(year, country, type) {
  if (!kindFor(country, type)) return [];
  return (isFirst(country) ? year[FIRST[country][type][1]] : year.more?.[country]?.[type]) || [];
}
export function setListFor(year, country, type, list) {
  if (!kindFor(country, type)) return;
  if (isFirst(country)) year[FIRST[country][type][1]] = list;
  else openHome(year, country)[type] = list;
}
/** The saved list of one kind, made when it is not there yet, so an entry can be added to it. */
export function listOfKind(year, kind) {
  const parts = kindParts(kind);
  if (!parts) return null;
  const list = listFor(year, parts.country, parts.type);
  setListFor(year, parts.country, parts.type, list);
  return list;
}

export const emptyHome = () => ({ expense: [], income: [], invest: [], fixed: [], monthlyInvest: 0 });
/** A country's own place in a year. */
export function openHome(year, country) {
  year.more ||= {};
  return (year.more[country] ||= emptyHome());
}

export const targetFor = (year, country) => Number(isFirst(country) ? year[FIRST[country].target] : year.more?.[country]?.monthlyInvest) || 0;
export function setTargetFor(year, country, amount) {
  if (isFirst(country)) year[FIRST[country].target] = amount;
  else openHome(year, country).monthlyInvest = amount;
}

/** How much of a currency one US dollar buys in this year. */
export function rateIn(year, currency) {
  if (currency === "USD") return 1;
  if (currency === "INR") return Number(year?.summary?.fxRate) || 1;
  return Number(year?.rates?.[currency]) || MONEY.get(currency)?.about || 1;
}
export const rateFor = (year, country) => rateIn(year, currencyOf(country));
/** "₹88.68 INR": how much of a currency one dollar buys, in words. */
export const rateSaid = (code, rate) => `${MONEY.get(code)?.symbol.trim() ?? ""}${rate.toLocaleString("en-US", { maximumFractionDigits: rate < 10 ? 4 : 2 })} ${code}`;

/**
 * Each year's own rates, as { "2025": { INR: 88.7 } }, so Daily adds a year up as Family does.
 * This year's is today's until it is frozen. A year still to come, and a currency nobody set a rate for, are left out.
 */
export function fixedRates(state, thisYear) {
  const mine = new Set(currenciesOf(state));
  const out = {};
  for (const [id, year] of Object.entries(state?.years || {})) {
    if (!/^\d{4}$/.test(id) || Number(id) > thisYear) continue;
    const given = Object.entries({ ...year?.rates, INR: year?.summary?.fxRate })
      .map(([code, rate]) => [code, Number(rate)])
      .filter(([code, rate]) => code !== "USD" && mine.has(code) && Number.isFinite(rate) && rate > 0);
    if (given.length) out[id] = Object.fromEntries(given);
  }
  return out;
}

export const moreIn = (year) => Object.keys(year?.more || {});
const used = (year, country) => LIST_TYPES.some((type) => listFor(year, country, type).length) || targetFor(year, country) > 0;
/** The years in which a country has something saved. */
export const yearsWith = (state, country) => Object.keys(state?.years || {}).filter((id) => used(state.years[id], country));

/**
 * The household's countries, in their order. One with something saved is always there,
 * so no money can drop out of sight.
 */
export function homesOf(state) {
  const chosen = Array.isArray(state?.homes) ? state.homes.filter(isHome) : [];
  const found = [...HOMES, ...Object.values(state?.years || {}).flatMap(moreIn)].filter((code) => yearsWith(state, code).length);
  return [...new Set([...(chosen.length ? chosen : HOMES), ...found])];
}

/**
 * The countries a report or an export speaks of. The USA and India have lines of their own, each only when the
 * household has that country; `more` is every other one.
 */
export function placesOf(state) {
  const all = homesOf(state);
  const [usa, india] = [all.includes("US"), all.includes("IN")];
  return { usa, india, both: usa && india, more: all.filter((x) => !isFirst(x)) };
}
/** The rate to print for a country other than the USA and India, or null when the year has none: nobody set one, and it has no lists there. */
export const knownRate = (year, country) =>
  (currencyOf(country) === "USD" || Number(year?.rates?.[currencyOf(country)]) > 0 || moreIn(year).includes(country) ? rateFor(year, country) : null);
const fourDecimals = (rate) => String(Number(rate.toFixed(4)));
/** "₹92.42 for $1", one for each currency the household's countries use. Reports with both the USA and India give the rupees alone, as they always have. */
export const ratesSaid = (state, year, words = fourDecimals) =>
  (placesOf(state).both ? ["INR"] : currenciesOf(state).filter((code) => code === "INR" || homesOf(state).some((x) => code !== "USD" && currencyOf(x) === code && knownRate(year, x))))
    .map((code) => `${MONEY.get(code).symbol}${words(rateIn(year, code))} for $1`);

/** The money the household's countries use, with dollars always among them. */
export const currenciesOf = (state) => {
  const all = [...new Set(homesOf(state).map(currencyOf))];
  return all.includes("USD") ? all : [...all, "USD"];
};
