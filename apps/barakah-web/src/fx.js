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
