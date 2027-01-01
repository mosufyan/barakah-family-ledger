/**
 * USD→INR rates anchored to 15 November of each ledger year.
 * Tries Frankfurter historical, then latest as a last resort.
 * No API key required.
 */

/** Known Nov-15 (or nearest trading-day) defaults used for seed / offline. */
export const FX_NOV15_DEFAULTS = {
  "2024": 84.43,
  "2025": 88.68,
  "2026": 94.25,
};

export function fxAnchorDateForYear(yearId) {
  const y = String(yearId || "").trim();
  if (!/^\d{4}$/.test(y)) throw new Error("Choose a year, such as 2026");
  return `${y}-11-15`;
}

export function defaultFxForYear(yearId) {
  const y = String(yearId);
  return FX_NOV15_DEFAULTS[y] ?? 90;
}

/**
 * The rate of 15 November, or the last trading day before it, for every year that has one.
 * 2009 on: European Central Bank (Frankfurter). Before that: US Federal Reserve (DEXINUS).
 * Only for a year that is being added. `defaultFxForYear` stays as it was, because years
 * already saved without a rate are read with it.
 */
const NOV15_RATES = {
  2000: 46.83, 2001: 48.03, 2002: 48.23, 2003: 45.44, 2004: 45.03, 2005: 45.61, 2006: 45.26, 2007: 39.18, 2008: 48.78,
  2009: 46.254, 2010: 45.165, 2011: 50.68, 2012: 54.685, 2013: 63.12, 2014: 61.816, 2015: 66.146, 2016: 67.755, 2017: 65.215,
  2018: 71.977, 2019: 71.745, 2020: 74.642, 2021: 74.397, 2022: 80.86, 2023: 83.08, 2024: 84.43, 2025: 88.68, 2026: 94.25,
};

/** The rate a finished year starts with when it is added, or null when it is not known here or the year is still open. */
export const finishedYearRate = (yearId) => (canFetchLiveFx(yearId) ? null : NOV15_RATES[String(yearId)] ?? null);

export function currentCalendarYearId() {
  return String(new Date().getFullYear());
}

/** Live FX fetch is only for the current calendar year and future years. */
export function canFetchLiveFx(yearId) {
  const y = Number(yearId);
  const now = Number(currentCalendarYearId());
  return Number.isFinite(y) && y >= now;
}

async function fetchFrankfurterOnDate(isoDate) {
  const res = await fetch(
    `https://api.frankfurter.dev/v1/${isoDate}?base=USD&symbols=INR`,
    { cache: "no-store" }
  );
  if (!res.ok) throw new Error(`Frankfurter ${res.status}`);
  const data = await res.json();
  const rate = Number(data?.rates?.INR);
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("Invalid Frankfurter rate");
  return {
    rate: Number(rate.toFixed(4)),
    source: "Frankfurter",
    asOf: data.date || isoDate,
    requested: isoDate,
  };
}

async function fetchFrankfurterLatest() {
  const res = await fetch(
    "https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR",
    { cache: "no-store" }
  );
  if (!res.ok) throw new Error(`Frankfurter ${res.status}`);
  const data = await res.json();
  const rate = Number(data?.rates?.INR);
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("Invalid Frankfurter rate");
  return {
    rate: Number(rate.toFixed(4)),
    source: "Frankfurter",
    asOf: data.date || null,
    requested: "latest",
  };
}

async function fetchOpenErLatest() {
  const res = await fetch("https://open.er-api.com/v6/latest/USD", {
    cache: "no-store",
  });
  if (!res.ok) throw new Error(`Open ER ${res.status}`);
  const data = await res.json();
  const rate = Number(data?.rates?.INR);
  if (!Number.isFinite(rate) || rate <= 0) throw new Error("Invalid Open ER rate");
  return {
    rate: Number(rate.toFixed(4)),
    source: "Open Exchange Rates",
    asOf: data.time_last_update_utc || null,
    requested: "latest",
  };
}

/** Fetch USD→INR for a ledger year using that year's 15 Nov rate (or nearest prior trading day). */
export async function fetchUsdInrRateForYear(yearId) {
  const isoDate = fxAnchorDateForYear(yearId);
  const errors = [];

  try {
    return await fetchFrankfurterOnDate(isoDate);
  } catch (err) {
    errors.push(err?.message || String(err));
  }

  // If Nov 15 is still unpublished (weekend / holiday / future), fall back to latest.
  try {
    const latest = await fetchFrankfurterLatest();
    return { ...latest, requested: isoDate };
  } catch (err) {
    errors.push(err?.message || String(err));
  }

  try {
    const latest = await fetchOpenErLatest();
    return { ...latest, requested: isoDate };
  } catch (err) {
    errors.push(err?.message || String(err));
  }

  const fallback = defaultFxForYear(yearId);
  if (Number.isFinite(fallback) && fallback > 0) {
    return {
      rate: fallback,
      source: "Nov 15 default",
      asOf: isoDate,
      requested: isoDate,
    };
  }

  throw new Error(errors.join(" · ") || "Could not look up the exchange rate");
}

/** Latest USD→INR (kept for callers that do not target a ledger year). */
export async function fetchUsdInrRate() {
  const errors = [];
  try {
    return await fetchFrankfurterLatest();
  } catch (err) {
    errors.push(err?.message || String(err));
  }
  try {
    return await fetchOpenErLatest();
  } catch (err) {
    errors.push(err?.message || String(err));
  }
  throw new Error(errors.join(" · ") || "Could not look up the exchange rate");
}
