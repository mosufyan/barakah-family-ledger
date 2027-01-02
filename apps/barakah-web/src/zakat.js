import { metalFinalAmount } from "./metals.js";
import { sum, yearMetrics } from "./calc.js";
import { plural } from "./words.js";
import { currencyOf, MONEY } from "./countries.js";
import { HOMES, homeName, isHome, listFor, moreIn, rateFor, rateIn } from "./homes.js";

/** Classical zakat rate on zakatable wealth. */
export const ZAKAT_RATE = 0.025;

/** The same share for people who count a solar year, which is 11 days longer. */
export const ZAKAT_RATE_SOLAR = 0.02577;

/**
 * Pure metal that makes the least wealth zakat is due on. Scholars weigh the old coins
 * differently: the Hanafi weights (National Zakat Foundation UK) are 20 dinars of 4.374 g and
 * 200 dirhams of 3.0618 g; others round them to 85 g and 595 g.
 */
export const NISAB_STANDARDS = {
  hanafi: { gold: 87.48, silver: 612.36, name: "Hanafi weights" },
  rounded: { gold: 85, silver: 595, name: "Rounded weights" },
};
/** The weights a household's rules use; the Hanafi ones unless it chose otherwise. */
export const nisabGrams = (rules) => NISAB_STANDARDS[rules?.standard === "rounded" ? "rounded" : "hanafi"];
/** @deprecated The Hanafi weights; use nisabGrams(rules). */
export const NISAB_GRAMS = { gold: NISAB_STANDARDS.hanafi.gold, silver: NISAB_STANDARDS.hanafi.silver };

/** Retirement pots where tax and an early-withdrawal penalty can be taken off. */
export const AFTER_TAX = new Set(["401k", "ira", "pension", "nps"]);

/** A share from 0 to the most allowed, or null. */
const share = (value, most) => {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= most ? Math.round(n * 100) / 100 : null;
};
export const zakatTax = (value) => share(value, 60);
export const zakatPenalty = (value) => share(value, 50);

/** A zakat date: a month and day on the Islamic (Umm al-Qura) or the usual calendar. */
export function normalizeZakatDue(raw) {
  if (!raw || typeof raw !== "object") return null;
  const calendar = raw.calendar === "gregorian" ? "gregorian" : raw.calendar === "islamic" ? "islamic" : "";
  const month = Number(raw.month);
  const day = Number(raw.day);
  if (!calendar || !Number.isInteger(month) || month < 1 || month > 12 || !Number.isInteger(day) || day < 1) return null;
  if (day > (calendar === "islamic" ? 30 : [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1])) return null;
  return { calendar, month, day };
}

export const ISLAMIC_MONTHS = ["Muharram", "Safar", "Rabi al-Awwal", "Rabi al-Thani", "Jumada al-Ula", "Jumada al-Thani", "Rajab", "Shaban", "Ramadan", "Shawwal", "Dhu al-Qadah", "Dhu al-Hijjah"];

const ISO = /^(\d{4})-(\d{2})-(\d{2})$/;
const utc = (iso) => {
  const [, y, m, d] = ISO.exec(iso) || [];
  return y ? new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))) : null;
};
const isoOf = (date) => date.toISOString().slice(0, 10);
let islamicParts = null;
/** The Umm al-Qura month and day of one day, or null where the device has no such calendar. */
function islamicDay(date) {
  try {
    islamicParts ??= new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { timeZone: "UTC", year: "numeric", month: "numeric", day: "numeric" });
    const parts = Object.fromEntries(islamicParts.formatToParts(date).map((p) => [p.type, p.value]));
    const month = Number(parts.month);
    const day = Number(parts.day);
    const year = Number(String(parts.year || parts.relatedYear || "").replace(/\D/g, ""));
    return month && day ? { year, month, day } : null;
  } catch {
    return null;
  }
}

/**
 * The next zakat date on or after `today` ("YYYY-MM-DD"), as { on, islamic }.
 * An Islamic date comes about 11 days earlier each year; a day 30 that a month lacks becomes its last day.
 */
export function nextZakatDue(due, today) {
  const rule = normalizeZakatDue(due);
  const start = utc(today);
  if (!rule || !start) return null;
  if (rule.calendar === "gregorian") {
    for (const add of [0, 1, 2]) {
      const year = start.getUTCFullYear() + add;
      const last = new Date(Date.UTC(year, rule.month, 0)).getUTCDate();
      const day = new Date(Date.UTC(year, rule.month - 1, Math.min(rule.day, last)));
      if (day >= start) return { on: isoOf(day), islamic: null };
    }
    return null;
  }
  let candidate = null;
  // Already past the day in this year's month: wait for the month to come round again.
  let passed = false;
  for (let i = 0; i < 400; i++) {
    const day = new Date(start.getTime() + i * 86400000);
    const h = islamicDay(day);
    if (!h) return null;
    if (i === 0 && h.month === rule.month && h.day > rule.day) passed = true;
    if (passed) {
      if (h.month !== rule.month) passed = false;
      continue;
    }
    if (h.month !== rule.month) {
      if (candidate) return candidate;
      continue;
    }
    // The wanted day, or the month's last day when it has fewer.
    candidate = { on: isoOf(day), islamic: { year: h.year, month: h.month, day: h.day } };
    if (h.day >= rule.day) return candidate;
  }
  return candidate;
}

/** "9 Ramadan 1448" */
export const islamicName = (h) => (h ? `${h.day} ${ISLAMIC_MONTHS[h.month - 1]} ${h.year}` : "");

export const ZAKAT_GROUPS = [
  { id: "money", label: "Money" },
  { id: "metal", label: "Gold and silver" },
  { id: "invest", label: "Investments" },
  { id: "retire", label: "Retirement" },
  { id: "business", label: "Business" },
  { id: "property", label: "Property" },
  { id: "owed", label: "Owed to you" },
  { id: "land", label: "Land and finds" },
  { id: "debt", label: "What you owe" },
];

/** Long-term shares and funds: zakat is on the part the companies hold in cash, stock and money due. */
const LONG_TERM =
  "Held for years: only the part the companies hold in cash, stock and money due counts, often about a quarter. Bought to sell soon: all of it counts.";

/**
 * Built-in categories (display order). `rule` says what to enter, in plain words.
 * `longTerm` rows follow the household's choice for long-term shares. `owed` rows are
 * taken off. `rate` rows are paid on what was gathered, not on wealth held for a year.
 * Sources: Fiqh Council of North America (stocks, retirement), AMJA (options),
 * National Zakat Foundation UK and Canada, Darul Qasim, Darul Uloom Deoband (PF, PPF, deposits).
 */
export const ZAKAT_CATEGORIES = [
  { id: "gold", group: "metal", label: "Gold", color: "#c4a35a", icon: "🪙", rule: "Bars, coins and anything kept as gold." },
  { id: "silver", group: "metal", label: "Silver", color: "#6B7FA8", icon: "⚪", rule: "Bars, coins, cutlery and anything kept as silver." },
  { id: "cash", group: "money", label: "Cash (savings account)", color: "#2f6b4f", icon: "💵", rule: "What is in your accounts on your zakat date. Leave out interest and give it away." },
  { id: "stocks", group: "invest", longTerm: true, label: "Stocks", color: "#1f5f78", icon: "📈", rule: LONG_TERM },
  { id: "mutual-funds", group: "invest", longTerm: true, label: "Mutual funds", color: "#2f6b4f", icon: "📊", rule: LONG_TERM },
  { id: "bonds", group: "invest", label: "Bonds", color: "#4a6fa5", icon: "🏛️", rule: "The money you put in counts in full. Give the interest away." },
  { id: "nps", group: "retire", longTerm: true, label: "NPS", color: "#165456", icon: "🧓", rule: "What you chose to pay in counts each year. " + LONG_TERM },
  { id: "ppf", group: "retire", label: "PPF", color: "#1a5f78", icon: "🐷", rule: "You choose to pay in, so it counts every year." },
  { id: "pf", group: "retire", label: "PF", color: "#3d7a9a", icon: "💼", rule: "The part your employer must take counts once you receive it. Enter only what you chose to add." },
  { id: "cash-home", group: "money", label: "Cash at home", color: "#3f7d5c", icon: "👛", rule: "Notes and coins you keep, in any currency." },
  { id: "deposits", group: "money", label: "Fixed deposits (FD, CD)", color: "#2f7d6b", icon: "🔒", rule: "The money you put in counts, not the interest. Give the interest away." },
  { id: "wallets", group: "money", label: "Payment apps and gift cards", color: "#4a7d8c", icon: "📱", rule: "Balances in PayPal, Venmo, Paytm and the like." },
  { id: "gold-jewelry", group: "metal", label: "Gold jewelry", color: "#b8923f", icon: "💍", rule: "The Hanafi school counts all of it. Other schools leave out jewelry that is worn. Weigh the gold, not the stones." },
  { id: "silver-jewelry", group: "metal", label: "Silver jewelry", color: "#7A8FC4", icon: "📿", rule: "The Hanafi school counts all of it. Other schools leave out jewelry that is worn." },
  { id: "crypto", group: "invest", label: "Crypto", color: "#5b63a8", icon: "🔗", rule: "The market value on your zakat date. Scholars differ on whether crypto may be owned." },
  { id: "sukuk", group: "invest", label: "Sukuk", color: "#4a6f8f", icon: "📜", rule: "The market value, unless the issuer tells you a smaller part counts." },
  { id: "reits", group: "invest", longTerm: true, label: "Property funds (REIT)", color: "#6b7d4a", icon: "🏢", rule: LONG_TERM },
  { id: "stock-awards", group: "invest", longTerm: true, label: "Work shares (RSU, options)", color: "#7a5fa0", icon: "🎟️", rule: "Only shares that are yours and that you may sell. Unvested ones do not count yet." },
  { id: "401k", group: "retire", longTerm: true, label: "401(k) or 403(b)", color: "#24606b", icon: "🏦", rule: "The vested balance. Kept until you retire: enter it all and count the long-term part. Cashing out soon: enter it after tax and penalties and count all of it." },
  { id: "ira", group: "retire", longTerm: true, label: "IRA or Roth IRA", color: "#2f6f83", icon: "🌱", rule: "The same as a 401(k)." },
  { id: "pension", group: "retire", longTerm: true, label: "Pension fund in your name", color: "#4c6f7d", icon: "🏖️", rule: "A pot with a balance in your name counts. A promised salary or state pension does not, until it is paid." },
  { id: "inventory", group: "business", label: "Goods to sell", color: "#b8743f", icon: "📦", rule: "What they would sell for today. Tools, shelves, vehicles and buildings you use do not count." },
  { id: "business-cash", group: "business", label: "Business cash", color: "#3f7d5c", icon: "🏪", rule: "Your part of what the business holds in cash and accounts." },
  { id: "receivables", group: "business", label: "Customers owe you", color: "#a0692f", icon: "🧾", rule: "Unpaid bills you expect to be paid." },
  { id: "property-sale", group: "property", label: "Property bought to resell", color: "#8c5f4a", icon: "🏗️", rule: "Counts at market value if you bought it to sell. Your home, and property you rent out or keep, do not count." },
  { id: "rent-saved", group: "property", label: "Rent you still hold", color: "#7d6b4a", icon: "🔑", rule: "Rent that is still with you on your zakat date, if it is not already in your savings." },
  { id: "loans-given", group: "owed", label: "Money you lent", color: "#4a7d6b", icon: "🤝", rule: "Loans you expect back. Leave out what you doubt will return." },
  { id: "deposits-back", group: "owed", label: "Deposits you get back", color: "#5f7d8c", icon: "🏠", rule: "Scholars differ on rent and other deposits. Enter them if yours count them." },
  { id: "animals-sale", group: "business", label: "Animals kept to sell", color: "#8c7a4a", icon: "🐑", rule: "Their market value. Grazing herds follow their own table: ask a scholar." },
  { id: "crops-rain", group: "land", rate: 0.1, label: "Crops watered by rain", color: "#5f9a46", icon: "🌾", rule: "10% of the harvest, at harvest time. Most schools ask it only above about 653 kg." },
  { id: "crops-watered", group: "land", rate: 0.05, label: "Crops you water", color: "#4a8c5f", icon: "🚿", rule: "5% of the harvest, at harvest time. Most schools ask it only above about 653 kg." },
  { id: "treasure", group: "land", rate: 0.2, label: "Buried treasure found", color: "#c4a35a", icon: "🏺", rule: "20% of what was found, once." },
  { id: "debt-bills", group: "debt", owed: true, label: "Bills due now", color: "#a8503f", icon: "🧾", rule: "Rent, bills and tax already due. Not next month's." },
  { id: "debt-cards", group: "debt", owed: true, label: "Credit cards", color: "#a8453a", icon: "💳", rule: "What you owe today, without interest." },
  { id: "debt-loans", group: "debt", owed: true, label: "Loan payments this year", color: "#9a4a5f", icon: "🏦", rule: "Home, car or study loans: only what is due in the next 12 months, without interest. Some councils do not take these off." },
  { id: "debt-people", group: "debt", owed: true, label: "Owed to people", color: "#8c4a5f", icon: "🙋", rule: "Money you borrowed and will pay back within the year." },
];

/** Categories earlier years can fill in. Clearing one of these has to be remembered. */
const LISTED = new Set(["gold", "silver", "cash", "stocks", "mutual-funds", "bonds", "nps", "ppf", "pf", "investments"]);
/** These were part of "Other investments" until each got its own row. */
const ONCE_OTHER = new Set(["401k", "ira", "crypto"]);
export const zakatFillsItself = (id) => LISTED.has(id) || ONCE_OTHER.has(id);
/** Shown on the website even at zero. */
export const zakatAlwaysListed = (id) => LISTED.has(id);

export const zakatCategory = (id) => ZAKAT_CATEGORIES.find((c) => c.id === id) || null;

/** The household's choices. With none made, everything counts and there is no least amount. */
export function normalizeZakatRules(raw) {
  if (!raw || typeof raw !== "object") return null;
  const price = (v) => (Number(v) > 0 && Number(v) < 1e7 ? Number(v) : 0);
  const percent = Number(raw.longTerm);
  const due = normalizeZakatDue(raw.due);
  return {
    nisab: raw.nisab === "gold" || raw.nisab === "silver" ? raw.nisab : "",
    /** Which weights the nisab uses: "hanafi" (87.48 g, 612.36 g) or "rounded" (85 g, 595 g). */
    standard: raw.standard === "rounded" ? "rounded" : "hanafi",
    /** US dollars for a gram of the pure metal, on the day it was looked up. */
    pricePerGram: price(raw.pricePerGram),
    pricedOn: /^\d{4}-\d{2}-\d{2}$/.test(raw.pricedOn) ? raw.pricedOn : "",
    solar: raw.solar === true,
    longTerm: raw.longTerm != null && percent > 0 && percent <= 100 ? percent : 100,
    /** What investments from earlier years count as: "invested", also when it is missing, or "worth". */
    ...(raw.investBy === "invested" || raw.investBy === "worth" ? { investBy: raw.investBy } : {}),
    /** From 2027 on, this year's new money: left "out", also when it is missing, or "count"ed like the rest. */
    ...(raw.newMoney === "out" || raw.newMoney === "count" ? { newMoney: raw.newMoney } : {}),
    ...(due ? { due } : {}),
  };
}

/** A row's own share, or null when it follows the household's choice. */
export function zakatCounts(value) {
  if (value === null || value === undefined || value === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 && n <= 100 ? n : null;
}

/** Shown only when prior-year invest lines have no recognizable breakdown. */
export const ZAKAT_LUMP_INVEST = {
  id: "investments",
  label: "Investments",
  color: "#4F7CA8",
  icon: "💼",
};

/** Invest → zakat auto-fill. Gold/silver are manual-only (metal calculator). */
const INVEST_TO_ZAKAT = {
  stocks: "stocks",
  "mutual-funds": "mutual-funds",
  etf: "mutual-funds",
  bonds: "bonds",
  nps: "nps",
  ppf: "ppf",
  pf: "pf",
  "401k": "401k",
  ira: "ira",
  "roth-ira": "ira",
  crypto: "crypto",
};

/** Skipped entirely from invest auto-fill (not mapped, not residual). */
const INVEST_SKIP_FOR_ZAKAT = new Set(["gold", "silver"]);

export function defaultZakatCategories() {
  return ZAKAT_CATEGORIES.map((c) => ({ ...c }));
}

export function mapInvestCategoryToZakat(categoryId = "") {
  const id = String(categoryId || "")
    .toLowerCase()
    .trim();
  return INVEST_TO_ZAKAT[id] || null;
}

export function previousYearId(yearId) {
  const n = Number(String(yearId || "").slice(0, 4));
  if (!Number.isFinite(n)) return null;
  return String(n - 1);
}

/**
 * Sum net savings ex-invest (USD) for every year strictly before `currentYearId`.
 * Missing / non-numeric year ids are skipped; the active year itself is excluded.
 */
export function priorYearsNetExInvestUsd(yearsMap, currentYearId) {
  const current = Number(String(currentYearId || "").slice(0, 4));
  if (!Number.isFinite(current)) return 0;
  let total = 0;
  for (const [id, year] of Object.entries(yearsMap || {})) {
    const y = Number(String(id).slice(0, 4));
    if (!Number.isFinite(y) || y >= current || !year) continue;
    total += num(yearMetrics(year).net);
  }
  return Number(total.toFixed(2));
}

/** From this year on, a year where nothing is chosen leaves out the one just before: that money has not been held for a year. */
export const SKIPS_LAST_FROM = 2027;
/** The earlier years that count when nothing is chosen. */
export function usualZakatPriorYearIds(availableIds = [], yearId = "") {
  const ids = availableIds.map(String).filter(Boolean);
  return Number(yearId) >= SKIPS_LAST_FROM ? ids.filter((id) => id !== previousYearId(yearId)) : ids;
}

/**
 * Resolve which prior year ids feed Zakat cash + invest auto-fill.
 * - `savedIds == null` → the usual ones for `yearId` (all of them up to 2026)
 * - `savedIds === []` → none
 * - otherwise → intersection with available (order preserved)
 */
export function resolveZakatPriorYearIds(savedIds, availableIds = [], yearId = "") {
  const available = (Array.isArray(availableIds) ? availableIds : [])
    .map((id) => String(id))
    .filter(Boolean);
  if (savedIds == null) return usualZakatPriorYearIds(available, yearId);
  const want = new Set(
    (Array.isArray(savedIds) ? savedIds : []).map((id) => String(id))
  );
  return available.filter((id) => want.has(id));
}

/** Last N ids from an oldest→newest available list. */
export function lastNPriorYearIds(availableIds = [], n = 2) {
  const available = (Array.isArray(availableIds) ? availableIds : []).map(String);
  const count = Math.max(0, Number(n) || 0);
  if (!count) return [];
  return available.slice(Math.max(0, available.length - count));
}

/**
 * “Last to last”: all prior years except the immediate previous one.
 * e.g. active 2026 → [2024]; active 2027 → [2024, 2025] (excludes 2026).
 */
export function lastToLastPriorYearIds(availableIds = []) {
  const available = (Array.isArray(availableIds) ? availableIds : []).map(String);
  if (available.length < 2) return [];
  return available.slice(0, -1);
}

export function zakatDue(totalUsd, rate = ZAKAT_RATE) {
  const base = Number(totalUsd || 0);
  if (!(base > 0)) return 0;
  return Number((base * rate).toFixed(2));
}

function num(v) {
  const x = Number(v);
  return Number.isFinite(x) ? x : 0;
}

/** `fx` is how much of `currency` one dollar buys. */
export function amountToUsd(amount, currency = "USD", fx = 1) {
  const a = num(amount);
  const rate = num(fx) || 1;
  if (String(currency).toUpperCase() !== "USD") {
    return Number((a / rate).toFixed(2));
  }
  return Number(a.toFixed(2));
}

export function usdToDisplay(amountUsd, displayCurrency = "USD", fx = 1) {
  const a = num(amountUsd);
  const rate = num(fx) || 1;
  if (String(displayCurrency).toUpperCase() !== "USD") {
    return Number((a * rate).toFixed(2));
  }
  return Number(a.toFixed(2));
}

/**
 * Combine the invest lines of every country into zakat category buckets (USD).
 */
export function previousYearInvestBreakdown(previousYear, counts = () => true) {
  if (!previousYear) {
    return { byCat: {}, mapped: 0, residual: 0, total: 0, exact: { byCat: {}, total: 0 }, fx: 1 };
  }
  const m = yearMetrics(previousYear);
  const fx = m.fx || 1;
  const byCat = Object.create(null);
  /** The same before rounding to cents, so rupees come back as the rupees they were. */
  const exact = { byCat: Object.create(null), total: 0 };
  let mapped = 0;
  let residual = 0;

  const addItem = (item, asUsd, country) => {
    const amount = num(asUsd);
    if (!amount || !counts(item, country)) return;
    const rawCat = String(item.category || "")
      .toLowerCase()
      .trim();
    // Gold/silver are entered on the Zakat metal calculator — never auto from invest.
    if (INVEST_SKIP_FOR_ZAKAT.has(rawCat)) return;
    const zakatCat = mapInvestCategoryToZakat(item.category);
    exact.total += amount;
    if (zakatCat) exact.byCat[zakatCat] = (exact.byCat[zakatCat] || 0) + amount;
    if (zakatCat) {
      byCat[zakatCat] = Number(((byCat[zakatCat] || 0) + amount).toFixed(2));
      mapped = Number((mapped + amount).toFixed(2));
    } else {
      residual = Number((residual + amount).toFixed(2));
    }
  };

  for (const item of previousYear.indiaInvestItems || []) {
    addItem(item, num(item.amount) / fx, "IN");
  }
  for (const item of previousYear.usaInvestItems || []) {
    addItem(item, item.amount, "US");
  }
  for (const country of moreIn(previousYear)) {
    for (const item of listFor(previousYear, country, "invest")) addItem(item, num(item.amount) / rateFor(previousYear, country), country);
  }

  return {
    byCat,
    mapped,
    residual,
    total: Number((mapped + residual).toFixed(2)),
    exact,
    fx,
  };
}

/** Sum invest breakdowns across every prior year (USD buckets). */
export function priorYearsInvestBreakdown(priorYears = [], counts = undefined) {
  const list = Array.isArray(priorYears) ? priorYears.filter(Boolean) : [];
  if (!list.length) {
    return { byCat: {}, mapped: 0, residual: 0, total: 0, fx: 1 };
  }
  const byCat = Object.create(null);
  let mapped = 0;
  let residual = 0;
  let fx = 1;
  for (const year of list) {
    const part = previousYearInvestBreakdown(year, counts);
    fx = part.fx || fx;
    for (const [cat, amount] of Object.entries(part.byCat || {})) {
      byCat[cat] = Number(((byCat[cat] || 0) + num(amount)).toFixed(2));
    }
    mapped = Number((mapped + num(part.mapped)).toFixed(2));
    residual = Number((residual + num(part.residual)).toFixed(2));
  }
  return {
    byCat,
    mapped,
    residual,
    total: Number((mapped + residual).toFixed(2)),
    fx,
  };
}

const investKind = (item) => String(item?.category || "other").toLowerCase().trim();
const memberMark = (id) => String(id || "").replace(/[^A-Za-z0-9]/g, "").slice(0, 12);

/**
 * "Today's worth" in place of what was invested, only for what someone already shows in Family (`investWorth`) for this
 * same year, and all of it: a worth that leaves money out (`part`) would make the Zakat too low. Their Daily's own lines
 * step aside for it. Anything else keeps what was invested and is named in `missing`.
 * A kind with transfers picked by hand does not say whose they are, so it stays as invested: money is never counted twice.
 * @returns {{ counts: (item: object, country: string) => boolean, worth: { country: string, kind: string, amount: number }[], missing: { country: string, kind: string }[] }}
 */
export function worthInstead(priorYears, year, investWorth) {
  const lines = priorYears.flatMap((y) => [...new Set([...HOMES, ...moreIn(y)])].flatMap((country) => listFor(y, country, "invest")
    .filter((item) => num(item.amount) && !INVEST_SKIP_FOR_ZAKAT.has(investKind(item))).map((item) => ({ item, country, kind: investKind(item) }))));
  const picked = new Set(lines.filter((x) => x.item.source).map((x) => `${x.country} ${x.kind}`));
  const shown = (country, kind) => (picked.has(`${country} ${kind}`) ? [] : Object.entries(investWorth?.[country] ?? {})
    .map(([member, kinds]) => [member, [kinds?.[kind], kinds?.[kind]?.last].find((x) => x && String(x.year) === String(year?.id))])
    .filter(([, x]) => x && !x.part && Number.isFinite(Number(x.worth))));
  const whose = (item, country) => shown(country, investKind(item)).find(([member]) => memberMark(member) && String(item.id ?? "").startsWith(`daily-${memberMark(member)}-${country}invest-`));
  const [worth, missing] = [new Map(), new Map()];
  for (const { item, country, kind } of lines) {
    const mine = whose(item, country);
    if (mine) worth.set(`${country} ${kind} ${mine[0]}`, { country, kind, amount: Math.max(0, num(mine[1].worth)) });
    else missing.set(`${country} ${kind}`, { country, kind });
  }
  return { counts: (item, country) => !whose(item, country), worth: [...worth.values()], missing: [...missing.values()] };
}

/** Money of a country and kind that no earlier year's list has, as one more part to add, at `year`'s own rates. */
function investPart(list, year) {
  const make = (items) => ({ ...(year || {}), summary: year?.summary || {}, indiaInvestItems: [], usaInvestItems: [], more: items });
  const more = {};
  const first = { US: [], IN: [] };
  for (const { country, kind, amount } of list) (first[country] || ((more[country] ||= { invest: [] }).invest)).push({ category: kind, amount });
  return { ...make(more), usaInvestItems: first.US, indiaInvestItems: first.IN };
}

/**
 * From 2027 on: what everyone who said yes has, less the new money of this Zakat year (src/daily/zakatMoney.js), as one
 * household total in dollars. A person's countries are added up first, so money sent from one to another is never new, and
 * one person's new money never comes off what another has. Null when nobody said yes: the earlier years count as before.
 * `by` is what investments count as: what was "put" in, or what they are "worth" now.
 */
export function zakatSavings(year, people, rateOf = (code) => (code === "USD" ? 1 : rateIn(year, code))) {
  const all = Object.values(people ?? {}).filter((x) => x?.homes && String(x.year) === String(year?.id));
  if (!all.length) return null;
  const by = year?.zakatRules?.investBy === "worth" ? "worth" : "put";
  const usd = (amount, country) => amountToUsd(amount, currencyOf(country), rateOf(currencyOf(country)));
  const tidy = (v) => Number(v.toFixed(2));
  const add = (at, more) => { for (const [key, v] of Object.entries(more)) at[key] = typeof v === "number" ? num(at[key]) + v : at[key] || v; };
  const homes = new Map();
  let [cashUsd, newUsd, newInvestUsd, debtsUsd] = [0, 0, 0, 0];
  const invest = new Map(), more = new Map();
  for (const one of all) {
    let [pot, fresh, put] = [0, 0, 0];
    for (const [country, home] of Object.entries(one.homes)) {
      if (!homes.has(country)) homes.set(country, { country, currency: currencyOf(country), cash: 0, invest: {}, more: {}, debts: {}, flow: {}, sentOut: 0, sentIn: 0 });
      const at = homes.get(country);
      at.cash += num(home.cash);
      pot += usd(num(home.cash), country);
      cashUsd += usd(num(home.cash), country);
      for (const [name, into] of [["invest", invest], ["more", more]]) for (const [kind, x] of Object.entries(home[name] ?? {})) {
        add((at[name][kind] ??= {}), x);
        const key = `${country} ${kind}`;
        if (!into.has(key)) into.set(key, { country, currency: currencyOf(country), kind, worth: 0, put: 0, added: 0 });
        add(into.get(key), x);
        pot += usd(x[by], country);
        put += usd(num(x.added), country);
      }
      for (const [kind, x] of Object.entries(home.debts ?? {})) { add((at.debts[kind] ??= {}), x); debtsUsd += usd(x.off, country); }
      if (home.flow) { add(at.flow, home.flow); fresh += usd(home.flow.fresh, country); }
    }
    // Nothing comes off when more was spent than came in, and never more than there is.
    const mine = Math.min(Math.max(0, pot), Math.max(0, fresh));
    newUsd += mine;
    newInvestUsd += Math.min(mine, put);
  }
  // Money in a wallet such as "Sent to India" left one country and is in the other's accounts already.
  for (const one of all) for (const [country, home] of Object.entries(one.homes)) for (const [to, amount] of Object.entries(home.sent ?? {})) {
    if (!homes.has(to)) continue;
    homes.get(country).sentOut += amount;
    homes.get(to).sentIn += usd(amount, country) * (currencyOf(to) === "USD" ? 1 : rateOf(currencyOf(to)));
  }
  const latest = all.reduce((a, b) => (b.on > a.on ? b : a));
  const list = (map) => [...map.values()].map((x) => ({ ...x, worth: tidy(x.worth), put: tidy(x.put), added: tidy(x.added), counts: tidy(x[by]) }));
  return {
    from: latest.from, to: latest.to, day: latest.day, on: latest.on, by, people: all.length, part: all.some((x) => x.part),
    cashUsd: tidy(Math.max(0, cashUsd)), newUsd: tidy(newUsd), newInvestUsd: tidy(newInvestUsd), debtsUsd: tidy(debtsUsd),
    homes: [...homes.values()], invest: list(invest), more: list(more),
  };
}

/** Accounts that count only when their person includes them, as rows. */
const INCLUDED = { retirement: "Retirement you included", children: "Children’s accounts you included", insurance: "Insurance you included", gift: "Gift cards you included", other: "Other accounts you included" };

const countryLabel = (code) => (isHome(code) ? homeName(code) : "");

/**
 * One household zakat sheet (not split by country).
 * The nisab check is in USD. `amount`, `due` and the totals are in `displayCurrency`, money from an
 * earlier year at that year's own rate.
 *
 * Cash and investments auto-fill from sums across `priorYears` (all years
 * before the active one). When `priorYears` is omitted, falls back to a single
 * `previousYear` for backward compatibility.
 *
 * A frozen year answers from its copy, whatever else is given; `live` works it out from the records all the same.
 * `investWorth` is Family's own (who shows today's worth), for a year that counts investments by worth.
 * `investedBefore` is money put in before Barakah: `[{ country, kind, amount }]` in the country's own money, one sum for
 * each country and kind and never a wallet. Nothing fills it in yet: a person's wallets have to offer their starting
 * amounts (`start`), and only after that person says yes.
 * `zakatMoney` is what people share from 2027 on, and `carried` the gold and silver of an earlier year, for a kind this
 * year has nothing typed for.
 */
export function resolveZakatSheet({
  year,
  previousYear = null,
  priorYears = null,
  overrides = null,
  customCategories = [],
  displayCurrency = "USD",
  displayFx = null,
  homes: chosen = HOMES,
  investWorth = null,
  investedBefore = [],
  zakatMoney = null,
  carried = [],
  live = false,
} = {}) {
  if (year?.zakatFrozen && !live) return frozenZakatSheet(year.zakatFrozen, displayCurrency);
  const known = (code) => (MONEY.has(String(code || "").toUpperCase()) ? String(code).toUpperCase() : "USD");
  const display = known(displayCurrency);
  const counted = Object.values(zakatMoney ?? {}).some((x) => x?.homes && String(x.year) === String(year?.id));
  const priorList = counted ? [] : Array.isArray(priorYears)
    ? priorYears.filter(Boolean)
    : previousYear
      ? [previousYear]
      : [];
  const prevMetrics = previousYear ? yearMetrics(previousYear) : null;
  const fx =
    num(displayFx) ||
    num(year?.summary?.fxRate) ||
    num(prevMetrics?.fx) ||
    (priorList[0] ? num(yearMetrics(priorList[0]).fx) : 0) ||
    1;

  /** Dollars and rupees use this year's saved rate, or the last one there is. */
  const rateOf = (code) => (code === "USD" || code === "INR" ? fx : rateIn(year || previousYear, code));
  const shownFx = rateOf(display);
  const savings = counted ? zakatSavings(year, zakatMoney, rateOf) : null;
  const show = (amountUsd) => usdToDisplay(amountUsd, display, shownFx);
  // The USA and India only in a household that has them, then every other country with lists in those years.
  const listed = [...new Set([...HOMES.filter((x) => chosen.includes(x)), ...priorList.flatMap(moreIn)])];
  const homes = listed.length ? listed : chosen;
  const placeNames = homes.map(homeName);
  const together = placeNames.length > 1 ? `${placeNames.slice(0, -1).join(", ")} and ${placeNames.at(-1)}` : placeNames[0] || "";
  const byWorth = !savings && year?.zakatRules?.investBy === "worth" ? worthInstead(priorList, year, investWorth) : null;
  const from = savings ? (savings.by === "worth" ? "worth now" : "what was put in") : byWorth?.worth.length ? "today’s worth where it is shown, and what was invested for the rest" : homes.length > 2 ? "investments in every country" : `investments in ${together}`;
  const fromLoose = from;
  const homeFor = (ov) => (isHome(ov.country) ? ov.country : "");

  const prevNetExInvestUsd = savings
    ? savings.cashUsd
    : Number(priorList.reduce((s, y) => s + num(yearMetrics(y).net), 0).toFixed(2));
  const prevSavingsUsd = Number(
    priorList.reduce((s, y) => s + num(yearMetrics(y).savings), 0).toFixed(2)
  );
  // Gold is typed by weight, so a gold wallet counts beside the other investments instead of in that row.
  const added = savings ? savings.invest.filter((x) => x.counts > 0).map((x) => ({ country: x.country, kind: INVEST_SKIP_FOR_ZAKAT.has(x.kind) ? "other" : x.kind, amount: x.counts })) : [...(byWorth?.worth ?? []), ...investedBefore.filter((x) => isHome(x?.country) && num(x.amount) > 0)];
  const addedYear = added.length ? investPart(added, year) : null;
  const invest = addedYear || byWorth ? joinInvest(priorYearsInvestBreakdown(priorList, byWorth?.counts), previousYearInvestBreakdown(addedYear)) : priorYearsInvestBreakdown(priorList);
  // Money from an earlier year is shown at that year's own rate, so it is the same amount as in Family.
  const own = priorList.map((y) => {
    const m = yearMetrics(y), rate = display === "INR" ? num(m.fx) || fx : display === "USD" ? 1 : rateIn(y, display);
    const saved = num(m.incomePool) - num(m.spendPool), mapped = previousYearInvestBreakdown(y, byWorth?.counts).exact;
    return { net: saved - num(m.investPool), savings: saved, invest: mapped, residual: mapped.total - Object.values(mapped.byCat).reduce((t, v) => t + v, 0), show: (usd) => usd * rate };
  });
  if (addedYear) {
    const mapped = previousYearInvestBreakdown(addedYear).exact;
    own.push({ net: savings ? prevNetExInvestUsd : 0, savings: 0, invest: mapped, residual: mapped.total - Object.values(mapped.byCat).reduce((t, v) => t + v, 0), show: (usd) => usd * (display === "USD" ? 1 : shownFx) });
  }
  if (savings && !addedYear) own.push({ net: prevNetExInvestUsd, savings: 0, invest: { byCat: {}, total: 0 }, residual: 0, show: (usd) => usd * (display === "USD" ? 1 : shownFx) });
  const shownSum = (pick) => Number(own.reduce((s, y) => s + y.show(num(pick(y))), 0).toFixed(2));
  const hasBreakdown = invest.mapped > 0;

  const overrideList = overrides || year?.zakatAssets || [];
  /** All manual rows (same category may appear once per country / id). */
  const manualRows = [];
  for (const o of overrideList) {
    if (!o?.manual || !o.category) continue;
    manualRows.push(o);
  }
  const manualsForCategory = (catId) =>
    manualRows.filter((o) => String(o.category) === String(catId));
  const hasManualCategory = (catId) => manualsForCategory(catId).length > 0;
  // An "Investments" value typed before retirement pots and crypto had their own rows includes them.
  const inTypedLump = manualsForCategory(ZAKAT_LUMP_INVEST.id).some((o) => !o.apart);

  const categories = [
    ...defaultZakatCategories(),
    ...(Array.isArray(customCategories) ? customCategories : []),
  ];
  const seen = new Set();
  const uniqueCats = [];
  for (const c of categories) {
    if (!c?.id || seen.has(c.id)) continue;
    seen.add(c.id);
    uniqueCats.push(c);
  }

  const rules = normalizeZakatRules(year?.zakatRules);
  const rows = [];
  const pushRow = (row) => {
    const amountUsd = num(row.amountUsd);
    const about = zakatCategory(row.category);
    const counts = about?.owed || about?.rate ? 100 : (row.counts ?? (about?.longTerm && rules ? rules.longTerm : 100));
    rows.push({
      ...row,
      group: about?.group || "invest",
      rule: about?.rule || "",
      owed: Boolean(about?.owed),
      rate: about?.rate || 0,
      counts,
      ownCounts: row.counts ?? null,
      counted: Number((((row.shown ?? show(amountUsd)) * counts) / 100).toFixed(2)),
      countedUsd: Number(((amountUsd * counts) / 100).toFixed(2)),
      amountUsd,
      amount: row.shown ?? show(amountUsd),
    });
  };

  const pushManualRow = (typed, cat) => {
    // Where new money counts, so does the gold bought this year.
    const ov = savings && rules?.newMoney === "count" && num(typed.newGrams) > 0 ? { ...typed, amount: metalFinalAmount(typed) } : typed;
    const amountUsd = amountToUsd(ov.amount, known(ov.currency), rateOf(known(ov.currency)));
    const cty = homeFor(ov);
    pushRow({
      category: cat.id,
      label: cat.label,
      color: cat.color,
      icon: cat.icon || "✨",
      amountUsd,
      notes:
        String(ov.notes || "").trim() ||
        `Manual · ${countryLabel(cty) || "asset"} · ${String(ov.currency || "USD").toUpperCase()}`,
      manual: true,
      auto: false,
      country: cty,
      currency: known(ov.currency),
      ...afterTax(cat.id, ov),
      id: ov.id || null,
    });
  };
  /** A retirement pot cashed out today: what is left after tax and the penalty counts in full. */
  function afterTax(id, ov) {
    const tax = AFTER_TAX.has(id) ? zakatTax(ov.taxPct) : null;
    const penalty = AFTER_TAX.has(id) ? zakatPenalty(ov.penaltyPct) : null;
    if (tax === null && penalty === null) return { counts: zakatCounts(ov.counts) };
    return { counts: Math.max(0, Math.round((100 - (tax || 0) - (penalty || 0)) * 100) / 100), taxPct: tax, penaltyPct: penalty };
  }

  for (const cat of uniqueCats) {
    const manuals = manualsForCategory(cat.id);
    if (manuals.length) {
      for (const ov of manuals) pushManualRow(ov, cat);
      // What the wallets hold counts beside what is typed: cash at home is not in any wallet.
      if (!savings || cat.group === "metal") continue;
    }
    if (savings && carried.some((x) => x.category === cat.id)) {
      for (const ov of carried.filter((x) => x.category === cat.id)) {
        pushManualRow(ov, cat);
        Object.assign(rows.at(-1), { manual: false, auto: true, id: ov.id, carried: ov });
      }
      continue;
    }

    let amountUsd = 0;
    let shown;
    let notes = "Edit to set value";
    if (cat.id === "cash") {
      // Years that spent more than they earned leave nothing over. They never cancel other wealth.
      amountUsd = Math.max(0, prevNetExInvestUsd);
      shown = display === "USD" ? undefined : amountUsd ? Math.max(0, shownSum((y) => y.net)) : 0;
      const priorCount = priorList.length;
      notes = savings ? "Filled in · what is in your accounts" : amountUsd
        ? priorCount > 1
          ? `Filled in · left over after investing, across ${plural(priorCount, "earlier year")}`
          : `Filled in · left over after investing in ${previousYear?.label || priorList[0]?.label || "the earlier year"}`
        : priorCount
          ? "Filled in · nothing was left over after investing in earlier years"
          : "No earlier year yet";
    } else if (savings && (cat.id === "debt-cards" || cat.id === "debt-loans")) {
      amountUsd = savings.homes.reduce((s, home) => s + amountToUsd(num(home.debts[cat.id.slice(5)]?.off), home.currency, rateOf(home.currency)), 0);
      notes = "Filled in · from Daily";
    } else if (hasBreakdown && invest.byCat[cat.id] && !(inTypedLump && ONCE_OTHER.has(cat.id))) {
      amountUsd = invest.byCat[cat.id];
      shown = display === "USD" ? undefined : shownSum((y) => y.invest.byCat[cat.id]);
      notes =
        priorList.length > 1
          ? `Filled in · ${from}, across ${plural(priorList.length, "earlier year")}`
          : `Filled in · ${from}`;
    }

    if (manuals.length && !amountUsd) continue;
    pushRow({
      category: cat.id,
      label: cat.label,
      color: cat.color,
      icon: cat.icon || "✨",
      amountUsd,
      shown,
      notes,
      manual: false,
      auto: amountUsd > 0,
      country: "",
      currency: "USD",
      id: null,
    });
  }

  // Lump invest when no category breakdown but money exists.
  if (!hasBreakdown && invest.total > 0 && !hasManualCategory(ZAKAT_LUMP_INVEST.id)) {
    pushRow({
      category: ZAKAT_LUMP_INVEST.id,
      label: ZAKAT_LUMP_INVEST.label,
      color: ZAKAT_LUMP_INVEST.color,
      icon: ZAKAT_LUMP_INVEST.icon,
      amountUsd: invest.total,
      shown: display === "USD" ? undefined : shownSum((y) => y.invest.total),
      notes:
        priorList.length > 1
          ? `Filled in · ${from}, across ${plural(priorList.length, "earlier year")}, not split by type`
          : `Filled in · ${from}, not split by type`,
      manual: false,
      auto: true,
      country: "",
      currency: "USD",
      id: null,
    });
  } else if (hasBreakdown && invest.residual > 0 && !hasManualCategory(ZAKAT_LUMP_INVEST.id)) {
    pushRow({
      category: ZAKAT_LUMP_INVEST.id,
      label: "Other investments",
      color: ZAKAT_LUMP_INVEST.color,
      icon: ZAKAT_LUMP_INVEST.icon,
      amountUsd: invest.residual,
      shown: display === "USD" ? undefined : shownSum((y) => y.residual),
      notes:
        priorList.length > 1
          ? `Filled in · ${fromLoose} without a category, across ${plural(priorList.length, "earlier year")}`
          : `Filled in · ${from} without a category`,
      manual: false,
      auto: true,
      country: "",
      currency: "USD",
      id: null,
    });
  } else if (hasManualCategory(ZAKAT_LUMP_INVEST.id)) {
    for (const ov of manualsForCategory(ZAKAT_LUMP_INVEST.id)) {
      pushManualRow(ov, ZAKAT_LUMP_INVEST);
    }
  }

  // Extra manual categories not in the default/custom list (keep every row).
  for (const ov of manualRows) {
    const catId = String(ov.category);
    if (seen.has(catId) || catId === ZAKAT_LUMP_INVEST.id) continue;
    const amountUsd = amountToUsd(ov.amount, known(ov.currency), rateOf(known(ov.currency)));
    const cty = homeFor(ov);
    pushRow({
      category: catId,
      label: String(ov.label || catId),
      color: "#4F7CA8",
      icon: "✨",
      amountUsd,
      notes: String(ov.notes || "").trim() || "Manual",
      manual: true,
      auto: false,
      country: cty,
      currency: known(ov.currency),
      id: ov.id || null,
    });
  }

  // Retirement and other accounts someone chose to include.
  for (const [kind, label] of savings ? Object.entries(INCLUDED) : []) {
    const amountUsd = savings.more.filter((x) => x.kind === kind).reduce((s, x) => s + amountToUsd(x.counts, x.currency, rateOf(x.currency)), 0);
    if (amountUsd > 0) pushRow({ category: `included-${kind}`, label, color: "#5B63A8", icon: "✅", amountUsd, notes: "Filled in · you chose to count it", manual: false, auto: true, country: "", currency: "USD", id: null });
  }

  const add = (list, value) => Number(sum(list.map((r) => ({ amount: value(r) }))).toFixed(2));
  const wealth = rows.filter((r) => !r.owed && !r.rate);
  const wealthUsd = add(wealth, (r) => r.countedUsd);
  // Where only a part of an investment counts, only that part of what was put in this year comes off.
  const kindPart = (kind) => (wealth.find((r) => !r.manual && r.category === mapInvestCategoryToZakat(kind))?.counts ?? 100) / 100;
  const addedUsd = savings ? savings.invest.reduce((s, x) => s + amountToUsd(x.added, x.currency, rateOf(x.currency)), 0) : 0;
  const partUsd = savings ? savings.invest.reduce((s, x) => s + amountToUsd(x.added, x.currency, rateOf(x.currency)) * (1 - kindPart(x.kind)), 0) : 0;
  const potUsd = add(wealth.filter((r) => !r.manual && !r.carried), (r) => r.countedUsd);
  const freshUsd = savings ? Number(Math.min(potUsd, Math.max(0, savings.newUsd - (addedUsd ? partUsd * Math.min(1, savings.newInvestUsd / addedUsd) : 0))).toFixed(2)) : 0;
  const newUsd = rules?.newMoney === "count" ? 0 : freshUsd;
  const ownUsd = Number((wealthUsd - newUsd).toFixed(2));
  const debtsUsd = add(rows.filter((r) => r.owed), (r) => r.amountUsd);
  const totalUsd = debtsUsd ? Number(Math.max(0, ownUsd - debtsUsd).toFixed(2)) : ownUsd;
  // Harvests and finds are paid on what was gathered, whatever else someone owns.
  const landDueUsd = add(rows.filter((r) => r.rate), (r) => Number((r.amountUsd * r.rate).toFixed(2)));
  const nisabUsd = rules?.nisab ? Number((nisabGrams(rules)[rules.nisab] * rules.pricePerGram).toFixed(2)) : 0;
  const belowNisab = nisabUsd > 0 && totalUsd < nisabUsd;
  const rate = rules?.solar ? ZAKAT_RATE_SOLAR : ZAKAT_RATE;
  const dueUsd = Number(((belowNisab ? 0 : zakatDue(totalUsd, rate)) + landDueUsd).toFixed(2));
  // The same sums in the money shown, each amount at the rate of the year it comes from.
  const ownShown = Number((add(wealth, (r) => r.counted) - show(newUsd)).toFixed(2));
  const debtsShown = add(rows.filter((r) => r.owed), (r) => r.amount);
  const totalShown = Number(Math.max(0, ownShown - debtsShown).toFixed(2));
  const landShown = add(rows.filter((r) => r.rate), (r) => Number((r.amount * r.rate).toFixed(2)));
  const dueShown = display === "USD" ? dueUsd : dueUsd === 0 ? 0 : Number(((belowNisab ? 0 : zakatDue(totalShown, rate)) + landShown).toFixed(2));
  // Zakat already given this year: lines in the Zakat category, typed or sent from Daily.
  // Shown from the unrounded sum: rupees typed come back as the same rupees.
  const paidExact = year ? num(yearMetrics(year).zakatUsd) : 0;
  const paidUsd = Number(paidExact.toFixed(2));
  const leftUsd = Number(Math.max(0, dueUsd - paidUsd).toFixed(2));
  return {
    paidUsd,
    leftUsd,
    paid: show(paidExact),
    left: leftUsd === 0 ? 0 : Number(Math.max(0, dueShown - show(paidExact)).toFixed(2)),
    nisabGrams: rules?.nisab ? nisabGrams(rules)[rules.nisab] : 0,
    displayCurrency: display,
    fx: shownFx,
    rows,
    rules,
    rate,
    ownUsd,
    debtsUsd,
    landDueUsd,
    nisabUsd,
    belowNisab,
    own: ownShown,
    debts: debtsShown,
    nisab: show(nisabUsd),
    totalUsd,
    dueUsd,
    total: totalShown,
    due: dueShown,
    prevNetExInvestUsd,
    prevSavingsUsd,
    prevNetExInvest: shownSum((y) => y.net),
    prevSavings: shownSum((y) => y.savings),
    investTotalUsd: invest.total,
    investTotal: shownSum((y) => y.invest.total),
    overUsd: Number(Math.max(0, paidUsd - dueUsd).toFixed(2)),
    over: dueUsd >= paidUsd ? 0 : Number(Math.max(0, show(paidExact) - dueShown).toFixed(2)),
    /** Investments counted by what was invested, because nobody shows all of what they are worth today. */
    investMissing: byWorth?.missing ?? [],
    /** What each country has and its new money, or null for a year that counts earlier years. `off` is the new money taken off. */
    savings: savings && { ...savings, offUsd: newUsd, off: show(newUsd), fresh: show(freshUsd) },
    frozen: null,
  };
}

const joinInvest = (a, b) => {
  const byCat = { ...a.byCat };
  for (const [cat, amount] of Object.entries(b.byCat)) byCat[cat] = Number(((byCat[cat] || 0) + amount).toFixed(2));
  const [mapped, residual] = [a.mapped + b.mapped, a.residual + b.residual].map((x) => Number(x.toFixed(2)));
  return { byCat, mapped, residual, total: Number((mapped + residual).toFixed(2)), fx: a.fx };
};

/**
 * The sheet of a frozen year, only from its copy (src/zakatYear.js makes it). Money it was not frozen with is shown in
 * dollars: there is no frozen rate for it. Settled, nothing is left to give, and due and given stay as they were.
 */
export function frozenZakatSheet(copy, displayCurrency = "USD") {
  const { sums } = copy;
  const people = copy.people ? zakatSavings({ id: copy.forYear, zakatRules: copy.rules }, copy.people, (code) => copy.rates[code] || 1) : null;
  // Counted new money was never taken off, so the copy says how much there was.
  const freshUsd = copy.rules?.newMoney === "count" ? people?.newUsd : copy.offUsd;
  const currency = Object.hasOwn(copy.money, displayCurrency) ? displayCurrency : "USD";
  const shown = copy.money[currency];
  return {
    ...sums,
    ...shown,
    leftUsd: copy.settled ? 0 : sums.leftUsd,
    left: copy.settled ? 0 : shown.left,
    displayCurrency: currency,
    rules: copy.rules,
    nisabGrams: copy.rules?.nisab ? nisabGrams(copy.rules)[copy.rules.nisab] : 0,
    rows: copy.rows.map(({ in: inMoney, ...row }) => {
      const [amount, counted] = inMoney?.[currency] ?? [row.amountUsd, row.countedUsd];
      return { ...row, rule: zakatCategory(row.category)?.rule || "", amount, counted };
    }),
    investMissing: [],
    savings: people ? { ...people, offUsd: copy.offUsd, off: usdToDisplay(copy.offUsd, currency, shown.fx), fresh: usdToDisplay(freshUsd, currency, shown.fx) } : null,
    /** What was really apart, also when the year counts as fully given. */
    frozen: { on: copy.on, by: copy.by, settled: copy.settled === true, years: copy.years, payments: copy.payments, currencies: Object.keys(copy.money), apart: Math.max(shown.left, shown.over), apartUsd: Math.max(sums.leftUsd, sums.overUsd) },
  };
}
