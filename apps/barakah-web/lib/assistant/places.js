/**
 * The household's countries and their money, as people say them. The USA and India have
 * their own rules where they are used. Every other country is only heard when the household
 * keeps it, so a turkey sandwich or a pound of rice stays what it is for everyone else.
 */
import { COUNTRIES, MONEY, countryName, currencyOf } from "../../src/countries.js";
import { homeName } from "../../src/homes.js";

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const OTHER_NAMES = {
  US: ["us", "u\\.s\\.(?:a\\.)?", "america", "the states"], GB: ["uk", "britain", "england"], AE: ["uae", "emirates", "dubai"], SA: ["saudi", "ksa"], TR: ["turkey"],
};
/** Ways to say one country, for a pattern. */
export const countryWords = (code) =>
  [...new Set([COUNTRIES.get(code)?.name, countryName(code), homeName(code)].filter(Boolean))].map(escaped).concat(OTHER_NAMES[code] ?? []).join("|");

let everywhere = null;
/** A country in the text that this household has no home in, with the words that name it, or null. */
export function placeAway(text, homes) {
  everywhere ??= [...COUNTRIES.keys()].map((code) => [code, new RegExp(`(?<![\\p{L}\\p{N}])(?:${countryWords(code)})(?![\\p{L}\\p{N}])`, "iu")]);
  const found = everywhere.find(([code, re]) => code !== "US" && code !== "IN" && !homes.includes(code) && re.test(text));
  return found ? { code: found[0], words: text.match(found[1])[0] } : null;
}

/** Ways to say one currency. "Dollars" alone could be American ones, so other dollars need their country. */
export function moneyWords(code) {
  const { name, symbol } = MONEY.get(code);
  const words = [`${escaped(name)}(?:e?s)?`, code];
  const last = name.split(" ").at(-1);
  if (!/^(?:dollar|rupee)$/i.test(last)) words.push(`${escaped(last)}(?:e?s)?`);
  if (/^\p{Sc}$/u.test(symbol.trim())) words.push(escaped(symbol.trim()));
  return words.join("|");
}

const kept = new Map();
/** Patterns for the countries of one household besides the USA and India, or null when there are none. */
export function wordsFor(homes = []) {
  const others = homes.filter((x) => x !== "US" && x !== "IN" && COUNTRIES.has(x));
  if (!others.length) return null;
  const key = homes.join();
  if (!kept.has(key)) {
    if (kept.size > 200) kept.clear();
    const money = [...new Set(others.map(currencyOf))].filter((x) => x !== "USD" && x !== "INR");
    kept.set(key, {
      place: others.map(countryWords).join("|"),
      places: others.map((code) => [code, new RegExp(`(?<![\\p{L}\\p{N}])(?:${countryWords(code)})(?![\\p{L}\\p{N}])`, "iu")]),
      money: money.map(moneyWords).join("|"),
      monies: money.map((code) => [code, new RegExp(`(?<![\\p{L}])(?:${moneyWords(code)})(?![\\p{L}])`, "iu")]),
    });
  }
  return kept.get(key);
}

/** The household's other countries named in the text. */
export const placesIn = (text, homes) => (wordsFor(homes)?.places || []).filter(([, re]) => re.test(text)).map(([code]) => code);
/** The household's other money named in the text, and the text without it. */
export function moneyIn(text, homes) {
  const words = wordsFor(homes);
  const found = (words?.monies || []).filter(([, re]) => re.test(text)).map(([code]) => code);
  return { found, rest: found.length ? text.replace(new RegExp(`(?<![\\p{L}])(?:${words.money})(?![\\p{L}])`, "giu"), " ") : text };
}
/** Where money of this currency is kept: its first country in the household. */
export const homeOfMoney = (currency, homes) => homes.find((x) => currencyOf(x) === currency) || "";
/** "Dollars" or "rupees" with no country: American or Indian, unless the household only has another kind. */
export function plainMoney(word, homes) {
  const usual = word === "dollar" ? "US" : "IN";
  if (homes.includes(usual)) return usual;
  const kinds = homes.filter((x) => new RegExp(`${word}$`, "i").test(MONEY.get(currencyOf(x)).name));
  return new Set(kinds.map(currencyOf)).size === 1 ? kinds[0] : usual;
}
/** The words of a question without the household's other countries and money, so neither is taken for the name of an entry. */
export function withoutPlaces(text, homes) {
  const words = wordsFor(homes);
  if (!words) return text;
  return moneyIn(text, homes).rest.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${words.place})(?![\\p{L}\\p{N}])`, "giu"), " ");
}
