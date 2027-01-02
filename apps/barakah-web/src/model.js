import { zakatMetal, metalExtras } from "./metals.js";
import { AFTER_TAX, normalizeZakatRules, zakatCounts, zakatPenalty, zakatTax } from "./zakat.js";
import { normalizeZakatFrozen } from "./zakatYear.js";
import { resolveGivingCategory } from "./calc.js";
import {
  categoriesForKind,
  guessCategory,
  normalizeCustomCategories,
} from "./categories.js";
import { canFetchLiveFx, currentCalendarYearId, defaultFxForYear, finishedYearRate } from "./fx.js";
import { emptySummary, emptyYear, firstYears, uid } from "./seed.js";
import { MONEY, homeOf } from "./countries.js";
import { LIMITS } from "./limits.js";
import { LIST_TYPES, homesOf, isFirst, isHome } from "./homes.js";
import { cleanInvestChosen, cleanInvestKinds, cleanInvestWorth } from "./yearInvest.js";
import { cleanZakatMoney } from "./daily/zakatMoney.js";
import { isRole } from "./roles.js";

/** Keep ids as short safe tokens for HTML attributes / DOM selectors. */
export function sanitizeId(raw, fallback = "") {
  const cleaned = String(raw ?? "")
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, "")
    .slice(0, 64);
  return cleaned || fallback || uid();
}

/** Keep only valid ISO timestamps; drop junk so old rows stay blank until edited. */
export function normalizeTimestamp(raw) {
  if (raw == null || raw === "") return null;
  const t = Date.parse(String(raw));
  if (!Number.isFinite(t)) return null;
  return new Date(t).toISOString();
}

export function nowTimestamp() {
  return new Date().toISOString();
}

const TXN_LABEL_MAX = 200;
const TXN_CATEGORY_MAX = 48;
/** The most lines one list of one year keeps. Daily sends one for each person, month and category, so a big family has thousands. */
export const TXN_LIST_MAX = LIMITS.familyLines;
const YEAR_KEY_RE = /^\d{4}$/;

function clipText(raw, max, fallback = "") {
  const text = String(raw ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
  return text || fallback;
}

export function normalizeItem(item) {
  const src = item && typeof item === "object" ? item : {};
  const label = clipText(src.label, TXN_LABEL_MAX, "Untitled");
  const rawCategory = clipText(src.category, TXN_CATEGORY_MAX) || guessCategory(label);
  // Remap mask/maask/fitra aliases (and clear giving labels) onto built-in buckets.
  const giving = resolveGivingCategory({ category: rawCategory, label, group: src.group });
  return {
    id: sanitizeId(src.id),
    label,
    amount: Number(src.amount) || 0,
    category: giving || rawCategory,
    // Lines from Daily keep Daily's icon and the month they cover, so the Year list can look like Daily.
    ...(typeof src.symbol === "string" && /^[a-z0-9.]{1,60}$/.test(src.symbol) ? { symbol: src.symbol } : {}),
    ...(typeof src.period === "string" && /^\d{4}(-(0[1-9]|1[0-2]))?$/.test(src.period) ? { period: src.period } : {}),
    // A line picked from a Daily transfer remembers which one, so a later change there can be pointed out.
    ...(src.source && typeof src.source === "object" && typeof src.source.entry === "string" && /^[A-Za-z0-9_-]{1,80}$/.test(src.source.entry)
      ? { source: { entry: src.source.entry, amount: Number(src.source.amount) || 0, date: /^\d{4}-\d{2}-\d{2}$/.test(String(src.source.date)) ? String(src.source.date) : "" } }
      : {}),
    // And the name and colour of their Daily group, so the Year list can be grouped like Daily.
    ...(typeof src.group === "string" && src.group.trim() && ![...src.group].some((ch) => ch.charCodeAt(0) < 32) ? { group: src.group.trim().slice(0, 60) } : {}),
    ...(typeof src.tint === "string" && /^#[0-9a-f]{6}$/i.test(src.tint) ? { tint: src.tint } : {}),
    createdAt: normalizeTimestamp(src.createdAt),
    updatedAt: normalizeTimestamp(src.updatedAt) || normalizeTimestamp(src.createdAt),
  };
}

function capItems(list) {
  return (Array.isArray(list) ? list : []).slice(0, TXN_LIST_MAX);
}

function normalizeAuditEntry(raw) {
  if (!raw || typeof raw !== "object") return null;
  const message = clipText(raw.message ?? raw.msg, 400);
  if (!message) return null;
  return {
    id: sanitizeId(raw.id),
    at: normalizeTimestamp(raw.at) || nowTimestamp(),
    message,
    // Written by the server when the change is saved: who made it.
    ...(clipText(raw.by, 60) && { by: clipText(raw.by, 60) }),
    ...(isRole(raw.role) && { role: raw.role }),
    ...(typeof raw.member === "string" && /^[\w-]{1,64}$/.test(raw.member) && { member: raw.member }),
  };
}

/**
 * Clone transaction lines into another year (fresh ids + timestamps).
 * A line from Daily leaves its month behind: "Groceries, December 2026" is not something 2027 spent.
 * @param {object[]} list
 * @param {{ includeAmounts?: boolean }} [opts] — when false (default), amount is 0
 */
export function copyTxnLines(list, { includeAmounts = false } = {}) {
  return (list || []).map(({ period, source: _source, ...item }) =>
    normalizeItem({
      ...item,
      label: period ? String(item.label || "").replace(/,? \d{4}$/, "") : item.label,
      id: uid(),
      amount: includeAmounts ? item.amount : 0,
      createdAt: nowTimestamp(),
      updatedAt: nowTimestamp(),
    })
  );
}

function txnLabelKey(label) {
  return String(label || "")
    .trim()
    .toLowerCase();
}

/**
 * Source rows whose labels are not already on the target list (case-insensitive).
 * Also skips duplicate labels within the source itself (keeps first).
 * @returns {{ importable: object[], skipped: number }}
 */
export function filterNewTxnLines(sourceList, targetList) {
  const taken = new Set(
    (targetList || []).map((i) => txnLabelKey(i.label)).filter(Boolean)
  );
  const importable = [];
  let skipped = 0;
  for (const row of sourceList || []) {
    const key = txnLabelKey(row.label);
    if (!key || taken.has(key)) {
      skipped += 1;
      continue;
    }
    importable.push(row);
    taken.add(key);
  }
  return { importable, skipped };
}

const inMoney = (raw) => (MONEY.has(String(raw || "").toUpperCase()) ? String(raw).toUpperCase() : "USD");

/** The lists of every country other than the USA and India. */
function normalizeMore(raw) {
  const out = {};
  for (const [country, home] of Object.entries(raw && typeof raw === "object" ? raw : {})) {
    if (isFirst(country) || !isHome(country) || !home || typeof home !== "object") continue;
    out[country] = {
      ...Object.fromEntries(LIST_TYPES.map((type) => [type, capItems(home[type]).map((x) => normalizeItem(type === "income" ? { ...x, category: x?.category || "income" } : x))])),
      monthlyInvest: Math.max(0, Number(home.monthlyInvest) || 0),
    };
  }
  return Object.keys(out).length ? { more: out } : {};
}
function normalizeRates(raw) {
  const kept = Object.entries(raw && typeof raw === "object" ? raw : {})
    .filter(([code, rate]) => MONEY.has(code) && code !== "USD" && code !== "INR" && Number.isFinite(Number(rate)) && Number(rate) > 0);
  return kept.length ? { rates: Object.fromEntries(kept.map(([code, rate]) => [code, Number(rate)])) } : {};
}

/**
 * A year's stored totals, set from its lines. Reading a year makes a line up from a total that has none
 * ("from year total"), so whoever changes the lines must keep these in step.
 */
export function totalsFollowLines(year) {
  if (!year?.summary) return;
  const sum = (list) => Number((Array.isArray(list) ? list : []).reduce((all, x) => all + (Number(x?.amount) || 0), 0).toFixed(2));
  if (Array.isArray(year.usaItems)) year.summary.usaExpenses = sum(year.usaItems);
  if (Array.isArray(year.indiaInvestItems)) year.summary.indiaInvestInr = sum(year.indiaInvestItems);
  if (Array.isArray(year.usaInvestItems)) year.summary.usaInvest = sum(year.usaInvestItems);
}

/**
 * Lines typed by hand before Daily took over a list, kept out of sight so nothing is lost.
 * Keyed "US:income" and so on; never counted in any total.
 */
function normalizeTypedBefore(raw) {
  if (!raw || typeof raw !== "object") return {};
  // One of each line, and never a line that was only made up from a year total: no person typed that.
  const once = (list) => [...new Map(list.filter((x) => !String(x?.id ?? "").startsWith("migrated-")).map((x) => [x.id, x])).values()];
  const kept = Object.entries(raw)
    .filter(([key, list]) => /^[A-Z]{2}:(income|expense|invest)$/.test(key) && Array.isArray(list) && list.length)
    .map(([key, list]) => [key, capItems(once(list)).map(normalizeItem)])
    .filter(([, list]) => list.length);
  return kept.length ? { typedBefore: Object.fromEntries(kept) } : {};
}

/**
 * An empty year that starts with the exchange rates and zakat rules of the one before it.
 * A year that is over already gets its own rate for rupees, not the latest one.
 */
export function yearAfter(id, prev) {
  const year = emptyYear(id, finishedYearRate(id) ?? prev?.summary?.fxRate);
  // The choices stay; the price of silver or gold is looked up again.
  const zakatRules = normalizeZakatRules(prev?.zakatRules);
  if (zakatRules) year.zakatRules = { ...zakatRules, pricePerGram: 0, pricedOn: "" };
  // Other currencies of a year that is over are typed: the latest ones would look like its own.
  if (prev?.rates && canFetchLiveFx(id)) year.rates = { ...prev.rates };
  return year;
}

/**
 * @param {object} year
 * @param {string|number} key
 * @param {{ indiaFixed?: object[], usaFixed?: object[], monthlyInvestInr?: number, monthlyInvestUsd?: number }} [legacy]
 */
export function normalizeYear(year, key, legacy = {}) {
  const id = String(year.id || key || "2026");
  const fxFallback = defaultFxForYear(id);
  const summary = { ...emptySummary(year.summary?.fxRate || fxFallback), ...(year.summary || {}) };
  let usaItems = capItems(year.usaItems).map(normalizeItem);
  // Preserve prior year-total USA spend as a single line the first time USA items appear.
  if (!usaItems.length && Number(summary.usaExpenses) > 0) {
    usaItems = [
      normalizeItem({
        id: "migrated-usa-expenses",
        label: "USA expenses (from year total)",
        amount: summary.usaExpenses,
        category: "other",
      }),
    ];
  }
  let indiaInvestItems = capItems(year.indiaInvestItems).map(normalizeItem);
  if (!indiaInvestItems.length && Number(summary.indiaInvestInr) > 0) {
    indiaInvestItems = [
      normalizeItem({
        id: "migrated-india-invest",
        label: "India investments (from year total)",
        amount: summary.indiaInvestInr,
        category: "other",
      }),
    ];
  }
  let usaInvestItems = capItems(year.usaInvestItems).map(normalizeItem);
  if (!usaInvestItems.length && Number(summary.usaInvest) > 0) {
    usaInvestItems = [
      normalizeItem({
        id: "migrated-usa-invest",
        label: "USA investments (from year total)",
        amount: summary.usaInvest,
        category: "other",
      }),
    ];
  }
  let items = capItems(year.items).map(normalizeItem);
  // Move legacy Year-totals Zakat (₹) into India expenses under the Zakat category.
  // Skip when any expense already counts as zakat (id, category, or resolveGivingCategory).
  const legacyZakat = Number(summary.zakatInr) || 0;
  const hasZakatItem = items.some(
    (i) =>
      i.id === "migrated-zakat" ||
      i.category === "zakat" ||
      resolveGivingCategory(i) === "zakat"
  );
  if (legacyZakat > 0) {
    if (!hasZakatItem) {
      items = [
        ...items,
        normalizeItem({
          id: "migrated-zakat",
          label: "Zakat (from year total)",
          amount: legacyZakat,
          category: "zakat",
        }),
      ];
    }
    summary.zakatInr = 0;
    summary.zakatUsd = 0;
  }
  const legacyIndia = (legacy.indiaFixed || []).map(normalizeItem);
  const legacyUsa = (legacy.usaFixed || []).map(normalizeItem);
  const indiaFixed = Object.prototype.hasOwnProperty.call(year, "indiaFixed")
    ? capItems(year.indiaFixed).map(normalizeItem)
    : legacyIndia.map((item) => normalizeItem({ ...item }));
  const usaFixed = Object.prototype.hasOwnProperty.call(year, "usaFixed")
    ? capItems(year.usaFixed).map(normalizeItem)
    : legacyUsa.map((item) => normalizeItem({ ...item }));
  const monthlyInvestInr = Object.prototype.hasOwnProperty.call(year, "monthlyInvestInr")
    ? Number(year.monthlyInvestInr) || 0
    : Number(legacy.monthlyInvestInr) || 0;
  const monthlyInvestUsd = Object.prototype.hasOwnProperty.call(year, "monthlyInvestUsd")
    ? Number(year.monthlyInvestUsd) || 0
    : Number(legacy.monthlyInvestUsd) || 0;

  const normalizeZakatAsset = (raw, fallbackCountry = "") => {
    if (!raw || typeof raw !== "object") return null;
    const category = String(raw.category || "")
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, "")
      .slice(0, 48);
    if (!category) return null;
    const currency = inMoney(raw.currency);
    let country = isHome(raw.country) ? raw.country : fallbackCountry;
    if (!isHome(country)) country = homeOf(currency);
    const gramsRaw = Number(raw.grams);
    const liveRateRaw = Number(raw.liveRatePerGram);
    const adjustedRaw = raw.adjustedRatePerGram;
    const adjustedNum = Number(adjustedRaw);
    const karatRaw = String(raw.karat || "").replace(/k$/i, "").trim();
    const karat =
      zakatMetal(category) === "gold" && (karatRaw === "22" || karatRaw === "18" || karatRaw === "24")
        ? karatRaw
        : zakatMetal(category) === "gold"
          ? "24"
          : "";
    return {
      id: sanitizeId(raw.id, category),
      category,
      label: String(raw.label || "").trim().slice(0, 80),
      amount: Number(raw.amount) || 0,
      currency,
      country,
      notes: String(raw.notes || "").trim().slice(0, 200),
      manual: raw.manual !== false,
      grams: Number.isFinite(gramsRaw) && gramsRaw > 0 ? gramsRaw : 0,
      liveRatePerGram:
        Number.isFinite(liveRateRaw) && liveRateRaw > 0 ? liveRateRaw : 0,
      adjustedRatePerGram:
        adjustedRaw === null ||
        adjustedRaw === undefined ||
        adjustedRaw === "" ||
        !Number.isFinite(adjustedNum)
          ? null
          : adjustedNum,
      adjustPercent: (() => {
        const p = Number(raw.adjustPercent);
        return raw.adjustPercent != null && Number.isFinite(p) && p >= 0 && p <= 100 ? p : null;
      })(),
      karat,
      // A price typed by hand stays when today's is looked up, and what was bought since the last Zakat day waits a year.
      ...metalExtras(raw, category),
      counts: zakatCounts(raw.counts),
      // Typed while 401(k), IRA and crypto had their own rows, so it does not include them.
      ...(category === "investments" && raw.apart === true ? { apart: true } : {}),
      ...(AFTER_TAX.has(String(raw.category)) && zakatTax(raw.taxPct) !== null ? { taxPct: zakatTax(raw.taxPct) } : {}),
      ...(AFTER_TAX.has(String(raw.category)) && zakatPenalty(raw.penaltyPct) !== null ? { penaltyPct: zakatPenalty(raw.penaltyPct) } : {}),
    };
  };
  // Prefer unified list; migrate legacy India/USA split arrays once.
  let zakatAssets = (year.zakatAssets || []).map((r) => normalizeZakatAsset(r)).filter(Boolean);
  if (!zakatAssets.length) {
    const legacyIn = (year.zakatIndiaAssets || [])
      .map((r) => normalizeZakatAsset({ ...r, currency: r.currency || "INR", country: "IN" }, "IN"))
      .filter(Boolean);
    const legacyUs = (year.zakatUsaAssets || [])
      .map((r) => normalizeZakatAsset({ ...r, currency: r.currency || "USD", country: "US" }, "US"))
      .filter(Boolean);
    zakatAssets = [...legacyIn, ...legacyUs];
  }
  zakatAssets = zakatAssets.slice(0, 60);

  // null = the usual ones (src/zakat.js); [] = none; string[] = explicit pick.
  let zakatPriorYearIds = null;
  if (Array.isArray(year.zakatPriorYearIds)) {
    zakatPriorYearIds = year.zakatPriorYearIds
      .map((id) => String(id || "").trim())
      .filter((id) => /^\d{4}/.test(id))
      .slice(0, 40);
  }

  const zakatRules = normalizeZakatRules(year.zakatRules);

  return {
    id,
    label: clipText(year.label, 40, id),
    items,
    income: capItems(year.income).map((i) =>
      normalizeItem({ ...i, category: i.category || "income" })
    ),
    usaItems,
    usaIncome: capItems(year.usaIncome).map((i) =>
      normalizeItem({ ...i, category: i.category || "income" })
    ),
    indiaInvestItems,
    usaInvestItems,
    indiaFixed,
    usaFixed,
    monthlyInvestInr,
    monthlyInvestUsd,
    zakatAssets,
    zakatPriorYearIds,
    ...normalizeMore(year.more),
    ...normalizeRates(year.rates),
    ...(normalizeRates(year.rateGuess).rates ? { rateGuess: normalizeRates(year.rateGuess).rates } : {}),
    ...(zakatRules ? { zakatRules } : {}),
    // Null is the owner unfreezing it, and has to reach the server: leaving the key out means an app that does not know it.
    ...(year.zakatFrozen === null ? { zakatFrozen: null } : normalizeZakatFrozen(year.zakatFrozen) ? { zakatFrozen: normalizeZakatFrozen(year.zakatFrozen) } : {}),
    ...normalizeTypedBefore(year.typedBefore),
    // When true, live FX fetch (and rate edits) are locked for this year.
    fxFrozen: Boolean(year.fxFrozen),
    summary,
  };
}

export function normalizeState(raw) {
  const base = {
    activeYear: currentCalendarYearId(),
    wifiActiveFrom2026: false,
    monthlyInvestInr: 0,
    monthlyInvestUsd: 0,
    indiaFixed: [],
    usaFixed: [],
    customCategories: {
      expense: [],
      income: [],
      invest: [],
      fixed: [],
      zakat: [],
    },
    years: {},
    audit: [],
    onboardingDone: false,
    lastSavedAt: null,
    role: "owner", // owner | viewer
    ownerPassHash: null, // SHA-256 hash; required to unlock owner edits
  };
  const merged = { ...base, ...raw };
  if (merged.ownerPassHash != null && typeof merged.ownerPassHash !== "string") {
    merged.ownerPassHash = null;
  }
  if (merged.role !== "owner" && merged.role !== "viewer") merged.role = "owner";
  const legacyFixed = {
    indiaFixed: capItems(merged.indiaFixed).map(normalizeItem),
    usaFixed: capItems(merged.usaFixed).map(normalizeItem),
    monthlyInvestInr: Number(merged.monthlyInvestInr) || 0,
    monthlyInvestUsd: Number(merged.monthlyInvestUsd) || 0,
  };
  const years = {};
  Object.entries(merged.years || {}).forEach(([k, y]) => {
    if (!YEAR_KEY_RE.test(String(k))) return;
    years[k] = normalizeYear(y, k, legacyFixed);
  });
  if (!Object.keys(years).length) {
    Object.assign(years, firstYears());
  }
  merged.years = years;
  merged.homes = homesOf(merged);
  // Homes whose investments are chosen in Year instead of sent by Daily.
  merged.investChosen = cleanInvestChosen(merged.investChosen);
  // What people's own choices for investments bring: written by the server alone (src/daily/familyInvest.js).
  for (const [name, clean] of [["investWorth", cleanInvestWorth], ["investKinds", cleanInvestKinds], ["zakatMoney", cleanZakatMoney]]) {
    const value = merged[name] === undefined ? undefined : clean(merged[name], merged.homes, Object.keys(merged.years));
    if (value) merged[name] = value;
    else delete merged[name];
  }
  if (merged.fxNov15Anchored == null) merged.fxNov15Anchored = false;
  // Globals are deprecated; year objects own fixed lines + invest targets.
  merged.monthlyInvestInr = 0;
  merged.monthlyInvestUsd = 0;
  merged.indiaFixed = [];
  merged.usaFixed = [];
  merged.customCategories = normalizeCustomCategories(merged.customCategories);
  merged.audit = (Array.isArray(merged.audit) ? merged.audit : [])
    .map(normalizeAuditEntry)
    .filter(Boolean)
    // Newest first, so the oldest go.
    .slice(0, 200);
  if (!merged.years[merged.activeYear]) {
    merged.activeYear = Object.keys(merged.years).sort().at(-1);
  }
  return merged;
}

export function pushAudit(state, message) {
  const entry = {
    id: uid(),
    at: new Date().toISOString(),
    message: clipText(message, 400, "Changed Family"),
  };
  state.audit = [entry, ...(state.audit || [])].slice(0, 200);
  return entry;
}

export function validateAmount(n) {
  if (!Number.isFinite(n)) return "Enter a valid number";
  if (n < 0) return "Amount is negative";
  return null;
}

/** Normalize add-expense / add-income modal fields before persist. */
export function parseTxnAddForm({
  label,
  category,
  amount,
  kind = "expense",
  customCategories = null,
} = {}) {
  const trimmed = String(label || "").trim();
  if (!trimmed) return { ok: false, error: "Enter a description" };
  const amt = Number(amount);
  const amountError = validateAmount(amt);
  if (amountError) return { ok: false, error: amountError };
  if (amt === 0) return { ok: false, error: "Enter an amount greater than 0" };
  const allowed = new Set(
    categoriesForKind(kind, customCategories).map((c) => c.id)
  );
  const fallback =
    kind === "income" || kind === "usa-income"
      ? "income"
      : kind.includes("fixed")
        ? "fixed"
        : kind.includes("invest")
          ? "other"
          : "other";
  const cat = allowed.has(category) ? category : fallback;
  return {
    ok: true,
    error: null,
    item: { label: trimmed, amount: amt, category: cat },
  };
}

/** Format a stored ISO timestamp for table / modal display (America/Los_Angeles label via locale). */
export function formatTxnDate(iso, { withTime = false } = {}) {
  // A plain day has no time, so it is shown as that day in every time zone.
  if (!withTime && /^\d{4}-\d{2}-\d{2}$/.test(String(iso || ""))) {
    const day = new Date(`${iso}T12:00:00Z`);
    if (!Number.isNaN(day.getTime())) return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric", year: "numeric" }).format(day);
  }
  const normalized = normalizeTimestamp(iso);
  if (!normalized) return "—";
  const d = new Date(normalized);
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: "America/Los_Angeles",
      month: "short",
      day: "numeric",
      year: "numeric",
      ...(withTime
        ? { hour: "numeric", minute: "2-digit" }
        : {}),
    }).format(d);
  } catch {
    return d.toLocaleDateString();
  }
}

/**
 * Stable on-ledger date for the table: first saved time only.
 * Edits bump updatedAt for audit hints but must not move this date.
 */
export function txnLineDate(item) {
  return normalizeTimestamp(item?.createdAt);
}

/**
 * Replace exactly one line by id. Siblings keep their own createdAt/updatedAt.
 * @param {object[]} list
 * @param {string} id
 * @param {object} fields
 * @returns {object|null} the new item, or null if id was missing
 */
export function applyTxnLinePatch(list, id, fields = {}) {
  if (!Array.isArray(list) || id == null || id === "") return null;
  const idx = list.findIndex((x) => x && x.id === id);
  if (idx < 0) return null;
  const prev = list[idx];
  const next = {
    ...prev,
    ...fields,
    id: prev.id,
  };
  list[idx] = next;
  return next;
}

export function txnDateTitle(item) {
  const created = formatTxnDate(item?.createdAt, { withTime: true });
  const updated = formatTxnDate(item?.updatedAt || item?.createdAt, { withTime: true });
  if (created === "—" && updated === "—") return "No date recorded yet";
  if (created === updated) return `Added ${created} Pacific time`;
  return `Added ${created} Pacific time · Changed ${updated} Pacific time`;
}

export function findDuplicateLabels(items) {
  const seen = new Map();
  const dups = [];
  items.forEach((item) => {
    const key = (item.label || "").trim().toLowerCase();
    if (!key) return;
    if (seen.has(key)) dups.push(item.label);
    else seen.set(key, true);
  });
  return [...new Set(dups)];
}
