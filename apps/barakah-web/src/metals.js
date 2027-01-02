/** Troy ounce → grams (LBMA / ISO). */
export const TROY_OZ_GRAMS = 31.1034768;

/** Gold purity options shown in the Zakat metal calculator. */
export const GOLD_KARATS = [
  { id: "24", label: "24 karat", purity: 24 / 24 },
  { id: "22", label: "22 karat", purity: 22 / 24 },
  { id: "18", label: "18 karat", purity: 18 / 24 },
];

function num(v) {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

/** The metal a zakat category is weighed in, or "". */
export function zakatMetal(categoryId = "") {
  return /^(gold|silver)(-jewelry)?$/.exec(String(categoryId || "").toLowerCase().trim())?.[1] || "";
}

export function isMetalZakatCategory(categoryId = "") {
  return Boolean(zakatMetal(categoryId));
}

export function normalizeGoldKarat(karat = "24") {
  const id = String(karat || "24").replace(/k$/i, "").trim();
  if (id === "22" || id === "18") return id;
  return "24";
}

/** What a weighed row also keeps: a price typed by hand, and the grams bought since the last Zakat day, never more than there are. */
export function metalExtras(row, category = row?.category) {
  const grams = num(row?.grams), fresh = Math.min(grams, num(row?.newGrams));
  return zakatMetal(category) ? { ...(row?.ownPrice === true ? { ownPrice: true } : {}), ...(fresh > 0 ? { newGrams: fresh } : {}) } : {};
}

/** Scale a 24K (pure) rate to the selected karat. Silver ignores karat. */
export function rateForKarat(rate24kPerGram, karat = "24") {
  const base = num(rate24kPerGram);
  const k = normalizeGoldKarat(karat);
  const purity = GOLD_KARATS.find((g) => g.id === k)?.purity ?? 1;
  return Number((base * purity).toFixed(4));
}

/**
 * Final saved value = grams × (adjusted rate if set, else live rate).
 */
export function metalFinalAmount({
  grams = 0,
  liveRatePerGram = 0,
  adjustedRatePerGram = null,
} = {}) {
  const g = num(grams);
  const live = num(liveRatePerGram);
  const adjRaw = adjustedRatePerGram;
  const hasAdjust =
    adjRaw !== null &&
    adjRaw !== undefined &&
    adjRaw !== "" &&
    Number.isFinite(Number(adjRaw));
  const rate = hasAdjust ? num(adjRaw) : live;
  return Number((g * rate).toFixed(2));
}

export function metalCalculatedAmount({ grams = 0, liveRatePerGram = 0 } = {}) {
  return Number((num(grams) * num(liveRatePerGram)).toFixed(2));
}

/** Common % of live rate presets for the adjust dropdown (null = use live as-is). */
export const LIVE_RATE_PERCENT_PRESETS = [100, 95, 90, 85, 80, 75, 70];

/**
 * Adjusted per-gram rate from a % of the live rate.
 * Returns null when percent is empty/invalid (caller should treat as “no adjust”).
 */
export function adjustedRateFromPercent(liveRatePerGram, percent) {
  if (percent === null || percent === undefined || percent === "") return null;
  const p = Number(percent);
  if (!Number.isFinite(p) || p < 0) return null;
  return Number((num(liveRatePerGram) * (p / 100)).toFixed(4));
}

export function percentOfLiveRate(liveRatePerGram, adjustedRatePerGram) {
  const live = num(liveRatePerGram);
  const adj = num(adjustedRatePerGram);
  if (live <= 0 || adj < 0) return null;
  return Number(((adj / live) * 100).toFixed(2));
}

/**
 * Live spot per gram via XAUS (no API key). Gold uses requested currency
 * (24K/spot), then scaled by karat. Silver is derived from USD/oz × FX.
 *
 * Other currencies are worked out from dollars, with `perDollar`: how much of it one dollar buys.
 * @param {{ metal: "gold"|"silver", currency?: string, perDollar?: number, karat?: "24"|"22"|"18" }} opts
 */
export async function fetchMetalRatePerGram({
  metal,
  currency = "USD",
  karat = "24",
  perDollar = 0,
  fetchImpl = fetch,
} = {}) {
  if (currency !== "USD" && currency !== "INR") {
    if (!(perDollar > 0)) throw new Error("Invalid exchange rate");
    const inDollars = await fetchMetalRatePerGram({ metal, karat, fetchImpl });
    const own = (n) => Number((n * perDollar).toFixed(4));
    return { ...inDollars, currency, ratePerGram24k: own(inDollars.ratePerGram24k), ratePerGram: own(inDollars.ratePerGram) };
  }
  const kind = String(metal || "").toLowerCase();
  if (kind !== "gold" && kind !== "silver") {
    throw new Error("Metal must be gold or silver");
  }
  const cur = String(currency || "USD").toUpperCase() === "INR" ? "INR" : "USD";
  const res = await fetchImpl(
    `https://xaus.com/api/v1/spot?currency=${cur}&unit=gram`,
    { cache: "no-store" }
  );
  if (!res.ok) throw new Error(`Metal rate ${res.status}`);
  const data = await res.json();

  if (kind === "gold") {
    const price24 = num(data?.xau?.price);
    if (price24 <= 0) throw new Error("Invalid gold rate");
    const k = normalizeGoldKarat(karat);
    return {
      metal: "gold",
      currency: cur,
      karat: k,
      ratePerGram24k: Number(price24.toFixed(4)),
      ratePerGram: rateForKarat(price24, k),
      source: "XAUS",
      asOf: null,
    };
  }

  const ozUsd = num(data?.silver_usd_oz);
  if (ozUsd <= 0) throw new Error("Invalid silver rate");
  const usdPerGram = ozUsd / TROY_OZ_GRAMS;
  const fx = cur === "INR" ? num(data?.fx_rate) : 1;
  // Without a rate, dollars would be counted as rupees.
  if (fx <= 0) throw new Error("Invalid exchange rate");
  const ratePerGram = Number((usdPerGram * fx).toFixed(4));
  if (ratePerGram <= 0) throw new Error("Invalid silver rate");
  return {
    metal: "silver",
    currency: cur,
    karat: null,
    ratePerGram24k: ratePerGram,
    ratePerGram,
    source: "XAUS",
    asOf: null,
  };
}
