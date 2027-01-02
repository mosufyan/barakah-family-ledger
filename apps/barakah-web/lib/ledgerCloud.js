import { homesOf } from "../src/homes.js";
import { LIMITS } from "../src/limits.js";
import { TXN_LIST_MAX, normalizeState } from "../src/model.js";

/** Fields that must stay on-device and never sync to the shared cloud ledger. */
const LOCAL_ONLY_KEYS = ["ownerPassHash"];

/** Keys the shared household document is allowed to keep. */
const CLOUD_LEDGER_KEYS = [
  "activeYear",
  "wifiActiveFrom2026",
  "monthlyInvestInr",
  "monthlyInvestUsd",
  "indiaFixed",
  "usaFixed",
  "customCategories",
  "homes",
  "investChosen",
  "investWorth",
  "investKinds",
  "zakatMoney",
  "years",
  "audit",
  "onboardingDone",
  "lastSavedAt",
  "role",
  "fxNov15Anchored",
];

/** Soft cap so one save cannot fill the database (JSON text bytes). */
export const LEDGER_MAX_BYTES = LIMITS.familyBytes;

/**
 * Deep-ish clone of the ledger object with local-only secrets removed.
 * Years/payload are copied shallowly enough for JSON storage.
 */
export function sanitizeLedgerForCloud(ledger) {
  if (!ledger || typeof ledger !== "object" || Array.isArray(ledger)) return {};
  let raw;
  try {
    raw = JSON.parse(JSON.stringify(ledger));
  } catch {
    return {};
  }
  for (const key of LOCAL_ONLY_KEYS) {
    delete raw[key];
  }
  return raw;
}

/**
 * Normalize a client or import payload before it is stored for the household.
 * Drops unknown top-level keys so a save cannot persist an unbounded shape.
 */
export function prepareLedgerForCloud(ledger) {
  const normalized = normalizeState(sanitizeLedgerForCloud(ledger));
  /** @type {Record<string, unknown>} */
  const clean = {};
  for (const key of CLOUD_LEDGER_KEYS) {
    if (Object.prototype.hasOwnProperty.call(normalized, key)) {
      clean[key] = normalized[key];
    }
  }
  return sanitizeLedgerForCloud(clean);
}

/**
 * A page or an app from before other countries were added leaves them out when it saves.
 * Those lists are put back, so an old copy cannot delete them.
 */
export function keepHomes(before, ledger) {
  if (!Array.isArray(before?.homes) || Array.isArray(ledger.homes)) return ledger;
  const years = Object.fromEntries(Object.entries(ledger.years || {}).map(([id, year]) => {
    const { more, rates } = before.years?.[id] || {};
    return [id, year && typeof year === "object" ? { ...(more && { more }), ...(rates && { rates }), ...year } : year];
  }));
  return { ...ledger, homes: before.homes, years };
}

/**
 * What the server alone writes about people's investments stays as it was, whatever a device sends: an older app
 * leaves it out, and nobody can write another person's worth. A country taken out of Family shows none any more,
 * and does not by itself when it comes back: its people choose again.
 */
export function keepInvestShared(before, ledger) {
  const { investWorth: _worth, investKinds: _kinds, zakatMoney: _zakat, ...sent } = ledger;
  const now = homesOf(sent);
  const worth = Object.fromEntries(Object.entries(before?.investWorth ?? {}).map(([code, people]) => [code, now.includes(code) ? people : Object.fromEntries(Object.keys(people).map((id) => [id, false]))]));
  return { ...sent, ...(before?.investWorth ? { investWorth: worth } : {}), ...(before?.investKinds ? { investKinds: before.investKinds } : {}), ...(before?.zakatMoney ? { zakatMoney: before.zakatMoney } : {}) };
}

/**
 * True when one list of one year has more lines than a ledger keeps. Saving it would drop the
 * rest without a word, so the save is refused instead.
 */
export function tooManyLines(ledger) {
  const years = ledger?.years && typeof ledger.years === "object" ? Object.values(ledger.years) : [];
  const over = (year) => Object.values(year).some((list) => Array.isArray(list) && list.length > TXN_LIST_MAX);
  return years.some((year) => year && typeof year === "object" && (over(year) || Object.values(year.more ?? {}).some((home) => home && typeof home === "object" && over(home))));
}

/** True when a save adds a country to a household that has the most already. The ones it has always stay. */
export function tooManyCountries(before, ledger) {
  const had = new Set(homesOf(before ?? {}));
  const now = homesOf(normalizeState(structuredClone(ledger)));
  return now.length > LIMITS.countries && now.some((code) => !had.has(code));
}

export function ledgerPayloadBytes(ledger) {
  try {
    return Buffer.byteLength(JSON.stringify(ledger), "utf8");
  } catch {
    return Number.POSITIVE_INFINITY;
  }
}

/** Compare ledger updated_at values by millisecond epoch (ISO / Date / number). */
export function ledgerTimestampsMatch(expected, actual) {
  if (expected == null || actual == null) return false;
  const a = expected instanceof Date ? expected.getTime() : Date.parse(String(expected));
  const b = actual instanceof Date ? actual.getTime() : Date.parse(String(actual));
  if (Number.isNaN(a) || Number.isNaN(b)) return false;
  return a === b;
}
