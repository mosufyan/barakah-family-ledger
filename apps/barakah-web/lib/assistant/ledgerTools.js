import { yearMetrics } from "../../src/calc.js";
import { currencyOf } from "../../src/countries.js";
import { homesOf } from "../../src/homes.js";
import { categoryBreakdown } from "../../src/insights.js";
import { normalizeState } from "../../src/model.js";
import { resolveZakatPriorYearIds, resolveZakatSheet } from "../../src/zakat.js";

/**
 * @param {Record<string, unknown>} ledger
 */
export function listLedgerYearIds(ledger) {
  const ledgerYears =
    ledger && typeof ledger.years === "object" && ledger.years && !Array.isArray(ledger.years)
      ? ledger.years
      : {};
  return Object.keys(ledgerYears).sort();
}

/**
 * @param {Record<string, unknown>} ledger
 * @param {string} [yearId]
 */
export function resolveLedgerYearId(ledger, yearId) {
  const ledgerYears =
    ledger && typeof ledger.years === "object" && ledger.years && !Array.isArray(ledger.years)
      ? ledger.years
      : {};
  const active =
    typeof ledger?.activeYear === "string" && ledger.activeYear.trim()
      ? ledger.activeYear.trim()
      : Object.keys(ledgerYears).sort().at(-1) || "";
  const wanted = String(yearId || active || "").trim();
  if (wanted && ledgerYears[wanted]) return wanted;
  if (active && ledgerYears[active]) return active;
  const ids = Object.keys(ledgerYears).sort();
  return ids.at(-1) || wanted || active;
}

/**
 * The year a member means when they name none: this one. The ledger's own "active year" is only the
 * year someone last looked at, so it is used when this year is not in the ledger.
 * @param {Record<string, unknown>} ledger
 * @param {string} [yearId] the year they named
 * @param {string} [today] YYYY-MM-DD
 */
export function meantYearId(ledger, yearId, today) {
  const now = String(today || new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date())).slice(0, 4);
  return resolveLedgerYearId(ledger, yearId || (ledger?.years?.[now] ? now : undefined));
}

const SPOKEN_ONES = {
  one: "1",
  two: "2",
  three: "3",
  four: "4",
  five: "5",
  six: "6",
  seven: "7",
  eight: "8",
  nine: "9",
};

/**
 * Pull a calendar year from a member question (digits or spoken "twenty twenty-five").
 * Returns the asked year even when it is not in the ledger so callers can report missing.
 * @param {string} message
 * @returns {string | null}
 */
export function extractYearIdFromMessage(message) {
  const text = String(message || "").toLowerCase();
  if (!text.trim()) return null;
  const digit = text.match(/\b(20\d{2})\b/);
  if (digit) return digit[1];

  const spokenTeen = text.match(
    /\btwenty\s+twenty[-\s]*(one|two|three|four|five|six|seven|eight|nine)\b/
  );
  if (spokenTeen) return `202${SPOKEN_ONES[spokenTeen[1]]}`;

  if (/\btwenty\s+twenty\b/.test(text)) return "2020";

  const thousand = text.match(
    /\btwo\s+thousand\s+(?:and\s+)?twenty[-\s]*(one|two|three|four|five|six|seven|eight|nine)\b/
  );
  if (thousand) return `202${SPOKEN_ONES[thousand[1]]}`;

  return null;
}

const SPOKEN_COUNT = { two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };

function spokenYearsToDigits(text) {
  return text
    .replace(
      /\b(?:twenty\s+twenty|two\s+thousand\s+(?:and\s+)?twenty)[-\s]*(one|two|three|four|five|six|seven|eight|nine)\b/g,
      (_m, ones) => `202${SPOKEN_ONES[ones]}`
    )
    .replace(/\btwenty\s+twenty\b/g, "2020");
}

/**
 * Every year a question covers: ranges ("2024 to 2026"), lists ("2024, 2025 and 2026"),
 * "all years" / "over the years", and "last N years". Sorted ascending.
 * Explicitly named years are kept even when missing so the answer can say so.
 * @param {string} message
 * @param {string[]} availableYears
 * @returns {string[]}
 */
export function extractYearIdsFromMessage(message, availableYears = []) {
  const text = spokenYearsToDigits(String(message || "").toLowerCase());
  const available = [...availableYears].map(String).sort();
  const sorted = (ids) => [...new Set(ids)].sort();

  if (
    /\b(?:all|every|each)\s+(?:the\s+)?years?\b|\ball\s+(?:\d+|two|three|four|five|six|seven|eight|nine|ten)\s+years\b|\bover\s+the\s+years\b|\bover\s+time\b|\bacross\s+(?:the\s+|all\s+)?years\b|\byear[-\s]+(?:over|on|by)[-\s]+year\b|\ball[-\s]time\b|\byearly\s+trend\b|\bby\s+year\b/.test(
      text
    )
  ) {
    return available;
  }

  const lastN = text.match(/\b(?:last|past|previous|recent)\s+(\d+|two|three|four|five|six|seven|eight|nine|ten)\s+years\b/);
  if (lastN) {
    const n = Number(lastN[1]) || SPOKEN_COUNT[lastN[1]] || 0;
    return n > 0 ? available.slice(-n) : available;
  }

  const range =
    text.match(/\b(20\d{2})\s*(?:-|–|—|to|through|thru|till|until)\s*(20\d{2})\b/) ||
    text.match(/\bbetween\s+(20\d{2})\s+and\s+(20\d{2})\b/);
  if (range) {
    const lo = Math.min(Number(range[1]), Number(range[2]));
    const hi = Math.max(Number(range[1]), Number(range[2]));
    const inside = available.filter((y) => Number(y) >= lo && Number(y) <= hi);
    return inside.length ? inside : sorted([String(lo), String(hi)]);
  }

  return sorted(text.match(/\b20\d{2}\b/g) || []);
}

function yearFromLedger(ledger, yearId) {
  const id = resolveLedgerYearId(ledger, yearId);
  const year = ledger?.years?.[id];
  return { id, year };
}

/**
 * @param {Record<string, unknown>} ledger
 * @param {string} [yearId]
 */
export function ledgerYearSummary(ledger, yearId) {
  const { id, year } = yearFromLedger(ledger, yearId);
  if (!year) {
    return {
      yearId: id,
      missing: true,
      incomeUsd: 0,
      expensesUsd: 0,
      savings: 0,
      net: 0,
      investUsd: 0,
      givingUsd: 0,
      fxRate: null,
    };
  }
  const m = yearMetrics(year);
  return {
    yearId: id,
    missing: false,
    incomeUsd: Number(m.incomePool.toFixed(2)),
    expensesUsd: Number(m.spendPool.toFixed(2)),
    savings: m.savings,
    net: m.net,
    investUsd: m.investPool,
    givingUsd: m.givingUsd,
    fxRate: Number(year.summary?.fxRate) || m.fx || null,
  };
}

/**
 * @param {Record<string, unknown>} ledger
 * @param {string} [yearId]
 */
export function ledgerCategoryBreakdown(ledger, yearId) {
  const { id, year } = yearFromLedger(ledger, yearId);
  if (!year) return [];
  // India, or the first country of a household that has no home there.
  const homes = homesOf(ledger);
  const country = homes.includes("IN") ? "IN" : homes[0];
  return categoryBreakdown(year, country).map((row) => ({
    id: row.id,
    label: row.meta?.label || row.id,
    amount: row.amount,
    share: row.share,
    currency: currencyOf(country),
    country,
    yearId: id,
  }));
}

function priorYearsForZakat(ledger, yearId) {
  const ids = Object.keys(ledger?.years || {}).sort();
  const idx = ids.indexOf(yearId);
  if (idx <= 0) return [];
  return ids.slice(0, idx).map((y) => ledger.years[y]).filter(Boolean);
}

/**
 * Same inputs as the Zakat page: cleaned ledger, and only the prior years ticked there.
 * @param {Record<string, unknown>} rawLedger
 * @param {string} [yearId]
 */
export function ledgerZakatDue(rawLedger, yearId) {
  const ledger = normalizeState(rawLedger);
  const { id, year } = yearFromLedger(ledger, yearId);
  if (!year) {
    return { yearId: id, totalUsd: 0, dueUsd: 0, displayCurrency: "USD" };
  }
  const available = priorYearsForZakat(ledger, id);
  const selected = new Set(
    resolveZakatPriorYearIds(
      year.zakatPriorYearIds,
      available.map((y) => String(y.id))
    )
  );
  const sheetIn = (displayCurrency) => resolveZakatSheet({
    year,
    priorYears: available.filter((y) => selected.has(String(y.id))),
    customCategories: ledger.customCategories?.zakat || [],
    displayCurrency,
  });
  const sheet = sheetIn("USD");
  return {
    yearId: id,
    totalUsd: sheet.totalUsd,
    dueUsd: sheet.dueUsd,
    /** As the Zakat page shows it in rupees: money from an earlier year at that year's rate. */
    dueInr: sheetIn("INR").due,
    rate: sheet.rate,
    belowNisab: sheet.belowNisab,
    nisabUsd: sheet.nisabUsd,
    nisabGrams: sheet.nisabGrams,
    rules: sheet.rules,
    paidUsd: sheet.paidUsd,
    leftUsd: sheet.leftUsd,
    debtsUsd: sheet.debtsUsd,
    displayCurrency: sheet.displayCurrency,
    fx: sheet.fx,
  };
}

/**
 * @param {Record<string, unknown>} ledger
 * @param {string} [yearId]
 */
export function ledgerFxStatus(ledger, yearId) {
  const { id, year } = yearFromLedger(ledger, yearId);
  if (!year) {
    return { yearId: id, fxRate: null, frozen: false, source: "", asOf: null };
  }
  const summary = year.summary && typeof year.summary === "object" ? year.summary : {};
  const rate = Number(summary.fxRate) || null;
  const source =
    typeof summary.fxSource === "string" && summary.fxSource.trim()
      ? summary.fxSource.trim()
      : rate
        ? "ledger"
        : "";
  return {
    yearId: id,
    fxRate: rate,
    frozen: Boolean(year.fxFrozen),
    source,
    asOf: typeof summary.fxAsOf === "string" ? summary.fxAsOf : null,
  };
}

/**
 * @param {Array<Record<string, unknown>>} members
 */
export function ledgerMemberRoles(members) {
  const list = Array.isArray(members) ? members : [];
  return list
    .map((m) => ({
      id: typeof m.id === "string" ? m.id : "",
      name: typeof m.name === "string" ? m.name : "",
      role: typeof m.role === "string" ? m.role : "viewer",
    }))
    .filter((m) => m.id);
}

export {
  LEDGER_OPS_ACTIONS,
  WRITE_INTENT_ACTIONS,
  TXN_WRITE_KINDS,
  applyWriteIntent,
  canConfirmWriteIntent,
  detectWriteIntentFromMessage,
  gateAssistantWrites,
  tryParseWriteIntentFromMessage,
  txnListForKind,
  validateWriteIntent,
} from "./ledgerWrite.js";