import {
  CUSTOM_CATEGORY_BUCKETS,
  OFFERED_BUCKETS,
  builtinCategoriesForKind,
  categoriesForKind,
  categoryMeta,
  kindToCategoryBucket,
  parseCustomCategoryForm,
} from "../../src/categories.js";
import {
  applyTxnLinePatch,
  copyTxnLines,
  filterNewTxnLines,
  normalizeState,
  nowTimestamp,
  parseTxnAddForm,
  pushAudit,
  totalsFollowLines,
  yearAfter,
} from "../../src/model.js";
import { MONEY, currencyOf } from "../../src/countries.js";
import { currenciesOf, homeName, homesOf, inHome, isHome, placesOf, kindFor, kindParts, LIST_TYPES, listOfKind, setListFor, setTargetFor } from "../../src/homes.js";
import { canFetchLiveFx, defaultFxForYear, fetchUsdInrRate } from "../../src/fx.js";
import { metalExtras, normalizeGoldKarat, zakatMetal } from "../../src/metals.js";
import { AFTER_TAX, zakatCounts, zakatPenalty, zakatTax } from "../../src/zakat.js";
import { ZAKAT_FROZEN } from "../../src/zakatYear.js";
import { uid } from "../../src/seed.js";
import { resolveLedgerYearId } from "./ledgerTools.js";
import { effectiveAssistantCaps } from "./permissions.js";
import { policyFor } from "./policy.js";

export const LEDGER_OPS_ACTIONS = new Set([
  "year_add",
  "year_delete",
  "year_switch",
  "fx_set",
  "fx_fetch",
  "fx_freeze",
  "zakat_asset_add",
  "zakat_asset_edit",
  "zakat_asset_delete",
  "bring_from_prior",
  "invest_target_set",
]);

export const WRITE_INTENT_ACTIONS = new Set([
  "txn_add",
  "txn_edit",
  "txn_delete",
  "category_add",
  "category_remove",
  ...LEDGER_OPS_ACTIONS,
]);

const CAP_BY_ACTION = {
  txn_add: "add",
  txn_edit: "edit",
  txn_delete: "delete",
  category_add: "categories",
  category_remove: "categories",
  year_add: "ledgerOps",
  year_delete: "ledgerOps",
  year_switch: "ledgerOps",
  fx_set: "ledgerOps",
  fx_fetch: "ledgerOps",
  fx_freeze: "ledgerOps",
  zakat_asset_add: "ledgerOps",
  zakat_asset_edit: "ledgerOps",
  zakat_asset_delete: "ledgerOps",
  bring_from_prior: "ledgerOps",
  invest_target_set: "ledgerOps",
};

/** What only the household owner may do, whatever the assistant's settings say. The pages and the server hold to the same. */
const OWNER_ONLY = new Set(["fx_set", "fx_fetch", "fx_freeze", "year_delete"]);
export const ownerOnly = (action) => OWNER_ONLY.has(String(action || "").trim());

/** The lists of the USA and India. Those of a household's other countries come from `kindsOf`. */
export const TXN_WRITE_KINDS = [
  "expense",
  "income",
  "usa-expense",
  "usa-income",
  "india-fixed",
  "usa-fixed",
  "india-invest",
  "usa-invest",
];
/** Every list this household can write to. */
export const kindsOf = (state) => homesOf(state).flatMap((country) => LIST_TYPES.map((type) => kindFor(country, type)));

const LIST_NAMES = { expense: "expenses", income: "income", fixed: "fixed costs", invest: "investments" };
/** The rate cards set how many rupees a dollar buys, which is no rate of a household that keeps no rupees. "" when it has them. */
export function noRupees(state) {
  const kept = normalizeState(state), money = currenciesOf(kept).filter((code) => code !== "USD");
  if (placesOf(kept).india || JSON.stringify(state).includes('"INR"')) return "";
  return money.length ? `Your household's own rates, for ${money.map((code) => MONEY.get(code).name).join(" and ")}, are set in **Currencies and rates**. On the website, open Settings. In the iPhone app, tap your profile button at the top. I can't change those from here.` : "Your household keeps only US dollars, so there is no exchange rate to set.";
}

function kindName(kind) {
  const { country, type } = kindParts(kind);
  return `${homeName(country)} ${LIST_NAMES[type]}`;
}
const moneyOf = (kind) => MONEY.get(currencyOf(kindParts(kind).country));

export function formatTxnAmount(kind, amount) {
  const { code, symbol, digits } = moneyOf(kind);
  // Whole amounts stay short; anything with cents shows them in full ("$12.50", never "$12.5").
  const n = Number(amount) || 0, whole = Number.isInteger(n) || !digits;
  return `${symbol}${n.toLocaleString(code === "INR" ? "en-IN" : "en-US", { minimumFractionDigits: whole ? 0 : digits, maximumFractionDigits: whole ? 0 : digits })}`;
}

const categoryName = (kind, id, custom) => categoryMeta(kind, id, "other", custom)?.label || "Other";

export function describeTxnLine(kind, row, yearId, customCategories) {
  return `${row.label}, ${formatTxnAmount(kind, row.amount)} (${kindName(kind)}, ${yearId}, ${categoryName(kind, row.category, customCategories)})`;
}

const CATEGORY_LISTS = {
  expense: "expense categories",
  income: "income categories",
  invest: "investment categories",
  fixed: "fixed cost categories",
  zakat: "zakat categories",
};

function countCategoryUse(state, bucket, id) {
  return Object.values(state.years || {}).reduce((total, year) => {
    const rows = bucket === "zakat"
      ? year.zakatAssets || []
      : kindsOf(state).filter((k) => kindToCategoryBucket(k) === bucket).flatMap((k) => txnListForKind(k, year) || []);
    return total + rows.filter((r) => r?.category === id).length;
  }, 0);
}

/** What a confirm card shows, and what its Edit form starts from. */
function txnCardDetails(title, kind, yearId, { before = null, after = null, custom, homes = [] }) {
  const shown = after || before;
  const row = (label, read) => {
    const value = read(shown);
    const old = before && after ? read(before) : value;
    return { label, value, ...(old !== value ? { was: old } : {}) };
  };
  // The same list in the household's other countries, so a card can move a new line.
  const { type } = kindParts(kind);
  const same = [...homes].sort((a, b) => (b === "IN") - (a === "IN")).map((country) => kindFor(country, type));
  return {
    title,
    rows: [
      row("Description", (r) => String(r.label || "")),
      row("Amount", (r) => formatTxnAmount(kind, r.amount)),
      row("Category", (r) => categoryName(kind, r.category, custom)),
      { label: "Where", value: `${kindName(kind)}, ${yearId}` },
    ],
    ...(after
      ? {
          form: [
            { name: "label", label: "Description", type: "text", value: after.label },
            { name: "amount", label: "Amount", type: "number", value: after.amount },
            // Only a new line can still move to the other home.
            ...(before || same.length < 2
              ? []
              : [{
                  name: "kind", label: "Home", type: "select", value: kind,
                  options: same.map((k) => ({ id: k, label: `${homeName(kindParts(k).country)} (${moneyOf(k).symbol.trim()})` })),
                }]),
            {
              name: "category", label: "Category", type: "select", value: after.category,
              options: categoriesForKind(kind, custom).map((c) => ({ id: c.id, label: c.label })),
            },
          ],
        }
      : {}),
  };
}

/** Keep a line's category when the edit does not touch it, even one from an old import. */
function editedItem(parsed, payload, existing) {
  return payload.category == null ? { ...parsed.item, category: existing.category } : parsed.item;
}

/**
 * @param {string} kind
 * @param {Record<string, unknown>} year
 */
export function txnListForKind(kind, year) {
  return year && typeof year === "object" ? listOfKind(year, kind) : null;
}

/**
 * @param {{ ask?: boolean, add?: boolean, edit?: boolean, delete?: boolean, categories?: boolean }} caps
 * @param {string} action
 */
export function canConfirmWriteIntent(caps, action) {
  const act = String(action || "").trim();
  if (!WRITE_INTENT_ACTIONS.has(act)) return false;
  if (ownerOnly(act) && !caps?.ownerAdmin) return false;
  const key = CAP_BY_ACTION[act];
  return Boolean(caps && caps[key]);
}

/**
 * @param {{ member?: { role?: string, id?: string }, policy?: unknown }} params
 */
export function gateAssistantWrites({ member, policy } = {}) {
  const clean = policyFor(member, policy);
  const caps = effectiveAssistantCaps(member, clean);
  if (!clean.enableAssistant) {
    return { ok: false, status: 503, message: "The assistant is turned off for this household." };
  }
  if (clean.incidentMode) {
    return { ok: false, status: 503, message: clean.incidentMessage };
  }
  if (clean.maintenanceMode) {
    return { ok: false, status: 503, message: clean.maintenanceMessage };
  }
  return { ok: true, policy: clean, caps };
}

function normalizePayload(intent) {
  return intent?.payload && typeof intent.payload === "object" && !Array.isArray(intent.payload)
    ? intent.payload
    : {};
}

function isBuiltinCategoryId(bucket, categoryId) {
  const id = String(categoryId || "").trim();
  if (!id) return true;
  return builtinCategoriesForKind(bucket).some((c) => c.id === id);
}

function sortedYearIds(state) {
  return Object.keys(state.years || {}).sort((a, b) => Number(a) - Number(b));
}

function yearNum(id) {
  const n = Number(String(id || "").slice(0, 4));
  return Number.isFinite(n) ? n : null;
}

function parseYearId(raw) {
  const y = String(raw || "").trim();
  if (!/^\d{4}$/.test(y) || Number(y) < 2000 || Number(y) > 2100) return { ok: false, error: "Give a year from 2000 to 2100." };
  return { ok: true, yearId: y };
}

function zakatAssetsList(year) {
  if (!Array.isArray(year.zakatAssets)) year.zakatAssets = [];
  return year.zakatAssets;
}

function findZakatAsset(year, { id = "", category = "" } = {}) {
  const list = zakatAssetsList(year);
  if (id) {
    const byId = list.find((r) => r.id === id);
    if (byId) return byId;
  }
  if (category) return list.find((r) => r.category === category) || null;
  return null;
}

/** What an edit does not mention stays. A new amount replaces a weight, unless the edit has one. */
function keepUnmentioned(row, patch) {
  const said = Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
  const { label, currency, country, notes, counts } = row;
  const sameAmount = Number(said.amount) === Number(row.amount);
  return { ...(sameAmount ? row : { label, currency, country, notes, counts }), ...said };
}

function upsertZakatAssetRow(year, changes) {
  const list = zakatAssetsList(year);
  const category = String(changes.category || "").trim();
  // Someone can own gold in two countries: another one never replaces the first.
  const before = changes.another === true ? undefined : list.find((r) => changes.id && r.id === changes.id) || list.find((r) => r.category === category);
  const patch = before ? keepUnmentioned(before, changes) : changes;
  if (!category) return { ok: false, error: "Zakat category required" };
  const said = String(patch.currency || "USD").toUpperCase();
  const currency = MONEY.has(said) ? said : "USD";
  const country = isHome(patch.country) ? patch.country : "US";
  let idx = -1;
  if (patch.id) idx = list.findIndex((r) => r.id === patch.id);
  if (idx < 0 && changes.another !== true) idx = list.findIndex((r) => r.category === category);
  const grams = Number(patch.grams);
  const liveRate = Number(patch.liveRatePerGram);
  const adjRaw = patch.adjustedRatePerGram;
  const adjNum = Number(adjRaw);
  const pctRaw = Number(patch.adjustPercent);
  const karat =
    zakatMetal(category) === "gold" ? normalizeGoldKarat(patch.karat || "24") : "";
  const next = {
    id: patch.id || (idx >= 0 ? list[idx].id : uid()),
    category,
    label: String(patch.label || "").trim(),
    amount: Number(patch.amount) || 0,
    currency,
    country,
    notes: String(patch.notes || "").trim(),
    manual: true,
    grams: Number.isFinite(grams) && grams > 0 ? grams : 0,
    liveRatePerGram: Number.isFinite(liveRate) && liveRate > 0 ? liveRate : 0,
    adjustedRatePerGram:
      adjRaw === null ||
      adjRaw === undefined ||
      adjRaw === "" ||
      !Number.isFinite(adjNum)
        ? null
        : adjNum,
    adjustPercent:
      Number.isFinite(pctRaw) && pctRaw >= 0 && pctRaw <= 100 ? pctRaw : null,
    karat,
    counts: zakatCounts(patch.counts),
  };
  if (idx >= 0) {
    const { ownPrice: _price, newGrams: _fresh, ...was } = list[idx];
    list[idx] = { ...was, ...next, ...metalExtras(patch, category) };
  } else list.push({ ...next, ...metalExtras(patch, category) });
  // A retirement pot counted after tax and the early-withdrawal penalty; empty clears it.
  const row = list[idx >= 0 ? idx : list.length - 1];
  for (const [key, value] of [["taxPct", AFTER_TAX.has(category) ? zakatTax(patch.taxPct) : null], ["penaltyPct", AFTER_TAX.has(category) ? zakatPenalty(patch.penaltyPct) : null]]) {
    if (value === null) delete row[key];
    else row[key] = value;
  }
  return { ok: true, row };
}

/** "3 expense transactions in India", with 1 said right. */
function broughtWord(kind, n) {
  const parts = kindParts(kind);
  const type = { expense: "expense", income: "income", invest: "investment", fixed: "fixed cost" }[parts?.type] || "";
  const noun = type === "investment" || type === "fixed cost" ? `${type}${n === 1 ? "" : "s"}` : `${type ? `${type} ` : ""}${n === 1 ? "transaction" : "transactions"}`;
  return parts ? `${noun} in ${inHome(parts.country)}` : noun;
}

function validateLedgerOpsIntent(action, intent, { state, payload, yearId, year }) {
  if (action.startsWith("zakat_") && year?.zakatFrozen) return { ok: false, error: ZAKAT_FROZEN(yearId) };

  if (action === "year_switch") {
    const target = parseYearId(payload.yearId || intent.yearId);
    if (!target.ok) return target;
    if (!state.years[target.yearId]) return { ok: false, error: "Year not found" };
    return { ok: true, preview: `Switch to ${target.yearId}` };
  }

  if (action === "year_add") {
    const parsed = parseYearId(payload.yearId);
    if (!parsed.ok) return parsed;
    if (state.years[parsed.yearId]) {
      return { ok: true, preview: `Switch to ${parsed.yearId}, which you already have` };
    }
    return { ok: true, preview: `Add the year ${parsed.yearId}` };
  }

  if (action === "year_delete") {
    const ids = sortedYearIds(state);
    if (ids.length <= 1) return { ok: false, error: "Keep at least one year" };
    const parsed = parseYearId(payload.yearId || yearId || state.activeYear);
    if (!parsed.ok) return parsed;
    if (!state.years[parsed.yearId]) return { ok: false, error: "Year not found" };
    return { ok: true, preview: `Delete year ${parsed.yearId}${state.years[parsed.yearId].zakatFrozen ? ". Its frozen Zakat goes too" : ""}` };
  }

  if (action === "fx_set") {
    if (!year) return { ok: false, error: "Year not found" };
    if (noRupees(state)) return { ok: false, error: noRupees(state) };
    if (year.fxFrozen) return { ok: false, error: "This year's exchange rate is frozen" };
    const rate = Number(Number(payload.fxRate).toFixed(4));
    const oldRate = Number(year.summary?.fxRate) || 0;
    if (!Number.isFinite(rate) || rate <= 0) return { ok: false, error: "The exchange rate must be more than 0" };
    return {
      ok: true,
      preview: `Set the ${yearId} exchange rate to ₹${rate} for $1`,
      details: {
        title: "Set exchange rate",
        rows: [
          { label: "₹ for $1", value: String(rate), ...(oldRate && oldRate !== rate ? { was: String(oldRate) } : {}) },
          { label: "Year", value: yearId },
        ],
        form: [{ name: "fxRate", label: "Rupees for one dollar", type: "number", value: rate }],
      },
    };
  }

  if (action === "fx_fetch") {
    if (!year) return { ok: false, error: "Year not found" };
    if (noRupees(state)) return { ok: false, error: noRupees(state) };
    if (year.fxFrozen) return { ok: false, error: "This year's exchange rate is frozen" };
    if (!canFetchLiveFx(yearId)) {
      return { ok: false, error: "Today's rate can only be looked up for this year or later" };
    }
    return {
      ok: true,
      preview: `Update the ${yearId} exchange rate to the latest one`,
      details: {
        title: "Update exchange rate",
        rows: [
          { label: "₹ for $1", value: "Latest published rate", was: String(Number(year.summary?.fxRate) || 0) },
          { label: "Year", value: yearId },
        ],
      },
    };
  }

  if (action === "fx_freeze") {
    if (!year) return { ok: false, error: "Year not found" };
    if (typeof payload.frozen !== "boolean") {
      return { ok: false, error: "frozen must be true or false" };
    }
    const next = payload.frozen;
    return {
      ok: true,
      preview: next ? `Freeze the ${yearId} exchange rate` : `Unfreeze the ${yearId} exchange rate`,
      details: {
        title: next ? "Freeze exchange rate" : "Unfreeze exchange rate",
        rows: [
          ...(homesOf(state).includes("IN") ? [{ label: "₹ for $1", value: String(Number(year.summary?.fxRate) || 0) }] : []),
          { label: "Year", value: yearId },
          { label: "Effect", value: next ? "The rate can't change until you unfreeze it" : "The rate can be changed again" },
        ],
      },
    };
  }

  if (action === "invest_target_set") {
    if (!year) return { ok: false, error: "Year not found" };
    const inr = Number(payload.monthlyInvestInr);
    const usd = Number(payload.monthlyInvestUsd);
    if (
      (payload.monthlyInvestInr != null && (!Number.isFinite(inr) || inr < 0)) ||
      (payload.monthlyInvestUsd != null && (!Number.isFinite(usd) || usd < 0))
    ) {
      return { ok: false, error: "Invest targets must be non-negative numbers" };
    }
    // Any other country's target names the country.
    if (payload.country != null && (!homesOf(state).includes(payload.country) || !(Number(payload.amount) >= 0) || !Number.isFinite(Number(payload.amount)))) {
      return { ok: false, error: "That target could not be read" };
    }
    return { ok: true, preview: `Set investment targets for ${yearId}` };
  }

  if (action === "bring_from_prior") {
    if (!year) return { ok: false, error: "Year not found" };
    const kind = String(intent.kind || payload.kind || "").trim();
    if (!kindsOf(state).includes(kind)) {
      return { ok: false, error: "Invalid transaction kind" };
    }
    const sourceYearId = String(payload.sourceYearId || "").trim();
    if (!sourceYearId) return { ok: false, error: "Source year required" };
    const sourceYear = state.years[sourceYearId];
    if (!sourceYear) return { ok: false, error: "Source year not found" };
    const targetN = yearNum(yearId);
    const sourceN = yearNum(sourceYearId);
    if (targetN == null || sourceN == null || sourceN >= targetN) {
      return { ok: false, error: "Source year must be before target year" };
    }
    const sourceList = txnListForKind(kind, sourceYear) || [];
    const targetList = txnListForKind(kind, year) || [];
    const lineIds = Array.isArray(payload.lineIds)
      ? payload.lineIds.map(String)
      : sourceList.map((r) => String(r.id));
    const checked = sourceList.filter((r) => lineIds.includes(String(r.id)));
    const { importable } = filterNewTxnLines(checked, targetList);
    return {
      ok: true,
      preview: `Bring ${importable.length} ${broughtWord(kind, importable.length)} from ${sourceYearId} into ${yearId}`,
    };
  }

  if (action === "zakat_asset_add" || action === "zakat_asset_edit") {
    if (!year) return { ok: false, error: "Year not found" };
    const category = String(payload.category || "").trim();
    if (!category) return { ok: false, error: "Zakat category required" };
    if (action === "zakat_asset_add" && payload.another !== true && findZakatAsset(year, { category })) {
      return { ok: false, error: "Zakat asset already exists for this category" };
    }
    if (action === "zakat_asset_edit") {
      const existing = findZakatAsset(year, {
        id: String(payload.id || "").trim(),
        category,
      });
      if (!existing) return { ok: false, error: "Zakat asset not found" };
    }
    const amount = Number(payload.amount);
    if (!Number.isFinite(amount) || amount < 0) {
      return { ok: false, error: "Amount must be a non-negative number" };
    }
    const label = String(payload.label || category).trim() || category;
    return {
      ok: true,
      preview: `${action === "zakat_asset_add" ? "Add" : "Edit"} zakat asset: ${label}`,
    };
  }

  if (action === "zakat_asset_delete") {
    if (!year) return { ok: false, error: "Year not found" };
    const existing = findZakatAsset(year, {
      id: String(payload.id || "").trim(),
      category: String(payload.category || "").trim(),
    });
    if (!existing) return { ok: false, error: "Zakat asset not found" };
    return {
      ok: true,
      preview: `Delete zakat asset: ${existing.label || existing.category}`,
    };
  }

  return { ok: false, error: "Invalid intent" };
}

/**
 * @param {unknown} intent
 * @param {{ ledger?: Record<string, unknown> }} [ctx]
 */
export function validateWriteIntent(intent, { ledger = {} } = {}) {
  if (!intent || typeof intent !== "object") {
    return { ok: false, error: "Invalid intent" };
  }
  const action = String(intent.action || "").trim();
  if (!WRITE_INTENT_ACTIONS.has(action)) {
    return { ok: false, error: "Unknown write action" };
  }
  const payload = normalizePayload(intent);
  const state = normalizeState(ledger);
  const yearId = resolveLedgerYearId(state, intent.yearId);
  const year = state.years?.[yearId];

  if (LEDGER_OPS_ACTIONS.has(action)) {
    return validateLedgerOpsIntent(action, intent, { state, payload, yearId, year });
  }

  if (action === "txn_add" || action === "txn_edit" || action === "txn_delete") {
    const kind = String(intent.kind || payload.kind || "expense").trim();
    if (!kindsOf(state).includes(kind)) {
      return { ok: false, error: "Invalid transaction kind" };
    }
    if (!year) return { ok: false, error: "Year not found" };
    const list = txnListForKind(kind, year);
    if (!list) return { ok: false, error: "Invalid transaction list" };

    if (action === "txn_add") {
      const parsed = parseTxnAddForm({
        label: payload.label,
        category: payload.category,
        amount: payload.amount,
        kind,
        customCategories: state.customCategories,
      });
      if (!parsed.ok) return { ok: false, error: parsed.error };
      return {
        ok: true,
        preview: `Add ${describeTxnLine(kind, parsed.item, yearId, state.customCategories)}`,
        details: txnCardDetails("Add transaction", kind, yearId, {
          after: parsed.item,
          custom: state.customCategories,
          homes: homesOf(state),
        }),
      };
    }

    const txnId = String(payload.id || intent.id || "").trim();
    if (!txnId) return { ok: false, error: "Transaction id required" };
    const existing = list.find((x) => x && x.id === txnId);
    if (!existing) return { ok: false, error: "Transaction not found" };

    if (action === "txn_delete") {
      return {
        ok: true,
        preview: `Delete ${describeTxnLine(kind, existing, yearId, state.customCategories)}`,
        details: txnCardDetails("Delete transaction", kind, yearId, {
          before: existing,
          custom: state.customCategories,
        }),
      };
    }

    const parsed = parseTxnAddForm({
      label: payload.label ?? existing.label,
      category: payload.category ?? existing.category,
      amount: payload.amount ?? existing.amount,
      kind,
      customCategories: state.customCategories,
    });
    if (!parsed.ok) return { ok: false, error: parsed.error };
    const after = editedItem(parsed, payload, existing);
    return {
      ok: true,
      preview: `Change ${describeTxnLine(kind, existing, yearId, state.customCategories)} to ${describeTxnLine(kind, after, yearId, state.customCategories)}`,
      details: txnCardDetails("Change transaction", kind, yearId, {
        before: existing,
        after,
        custom: state.customCategories,
      }),
    };
  }

  if (action === "category_add") {
    const type = String(payload.type || payload.bucket || "").trim();
    const parsed = parseCustomCategoryForm({
      type,
      label: payload.label,
      customCategories: state.customCategories,
    });
    if (!parsed.ok) return { ok: false, error: parsed.error };
    return {
      ok: true,
      preview: `Add “${parsed.category.label}” to ${CATEGORY_LISTS[parsed.bucket]}`,
      details: {
        title: "Add category",
        rows: [
          { label: "Name", value: parsed.category.label },
          { label: "List", value: CATEGORY_LISTS[parsed.bucket] },
        ],
        form: [
          { name: "label", label: "Name", type: "text", value: parsed.category.label },
          {
            name: "type", label: "List", type: "select", value: parsed.bucket,
            options: OFFERED_BUCKETS.map((id) => ({ id, label: CATEGORY_LISTS[id] })),
          },
        ],
      },
    };
  }

  if (action === "category_remove") {
    const type = String(payload.type || payload.bucket || "").trim();
    if (!CUSTOM_CATEGORY_BUCKETS.includes(type)) {
      return { ok: false, error: "Choose a transaction type" };
    }
    const categoryId = String(payload.id || "").trim();
    if (!categoryId) return { ok: false, error: "Category id required" };
    if (!categoryId.startsWith("custom-")) {
      return { ok: false, error: "Only categories you added can be deleted" };
    }
    if (isBuiltinCategoryId(type, categoryId)) {
      return { ok: false, error: "Built-in categories cannot be deleted" };
    }
    const bucket = state.customCategories?.[type] || [];
    if (!bucket.some((c) => c && c.id === categoryId)) {
      return { ok: false, error: "Custom category not found" };
    }
    const label = bucket.find((c) => c.id === categoryId)?.label || categoryId;
    const used = countCategoryUse(state, type, categoryId);
    return {
      ok: true,
      preview: `Delete “${label}” from ${CATEGORY_LISTS[type]}`,
      details: {
        title: "Delete category",
        rows: [
          { label: "Name", value: label },
          { label: "List", value: CATEGORY_LISTS[type] },
          { label: "Used by", value: used ? `${used} ${used === 1 ? "transaction, which stays" : "transactions, which stay"} but will show as Other` : "Nothing" },
        ],
      },
    };
  }

  return { ok: false, error: "Invalid intent" };
}

/**
 * Mutate a normalized ledger state for a validated write intent.
 * @param {Record<string, unknown>} ledger
 * @param {object} intent
 * @param {{ newId?: string }} [options] the new transaction's id, the same at every try of one card
 */
export async function applyWriteIntent(ledger, intent, { newId = "" } = {}) {
  const checked = validateWriteIntent(intent, { ledger });
  if (!checked.ok) return { ok: false, error: checked.error };

  const state = normalizeState(ledger);
  const action = String(intent.action || "").trim();
  const payload = normalizePayload(intent);
  const yearId = resolveLedgerYearId(state, intent.yearId);
  const year = state.years[yearId];

  if (LEDGER_OPS_ACTIONS.has(action)) {
    if (action === "year_switch") {
      const target = parseYearId(payload.yearId || intent.yearId);
      if (!target.ok) return { ok: false, error: target.error };
      state.activeYear = target.yearId;
      const summary = `Switched active year to ${target.yearId}`;
      pushAudit(state, summary);
      return { ok: true, ledger: state, summary };
    }

    if (action === "year_add") {
      const parsed = parseYearId(payload.yearId);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      if (state.years[parsed.yearId]) {
        state.activeYear = parsed.yearId;
        const summary = `Active year ${parsed.yearId}`;
        pushAudit(state, summary);
        return { ok: true, ledger: state, summary };
      }
      const ids = sortedYearIds(state);
      const prev = ids.length ? state.years[ids.at(-1)] : null;
      const nextYear = yearAfter(parsed.yearId, prev || { summary: { fxRate: defaultFxForYear(parsed.yearId) } });
      state.years[parsed.yearId] = nextYear;
      state.activeYear = parsed.yearId;
      const summary = `Added year ${parsed.yearId}`;
      pushAudit(state, summary);
      return { ok: true, ledger: state, summary };
    }

    if (action === "year_delete") {
      const parsed = parseYearId(payload.yearId || yearId || state.activeYear);
      if (!parsed.ok) return { ok: false, error: parsed.error };
      delete state.years[parsed.yearId];
      const remaining = sortedYearIds(state);
      state.activeYear = remaining.at(-1) || state.activeYear;
      const summary = `Deleted year ${parsed.yearId}`;
      pushAudit(state, summary);
      return { ok: true, ledger: state, summary };
    }

    if (action === "fx_set") {
      const rate = Number(payload.fxRate);
      year.summary = year.summary || {};
      year.summary.fxRate = Number(rate.toFixed(4));
      year.summary.fxSource = "manual";
      // This year follows today's rate, so one that is typed is frozen: nothing replaces it.
      if (canFetchLiveFx(yearId)) year.fxFrozen = true;
      const summary = `Set the ${yearId} exchange rate to ₹${year.summary.fxRate} for $1${year.fxFrozen ? " and froze it" : ""}`;
      pushAudit(state, summary);
      return { ok: true, ledger: state, summary };
    }

    if (action === "fx_fetch") {
      const fetched = await fetchUsdInrRate();
      year.summary = year.summary || {};
      year.summary.fxRate = fetched.rate;
      year.summary.fxSource = fetched.source || "fetch";
      if (fetched.asOf) year.summary.fxAsOf = fetched.asOf;
      const summary = `Updated the ${yearId} exchange rate to today's ₹${fetched.rate} for $1`;
      pushAudit(state, summary);
      return { ok: true, ledger: state, summary };
    }

    if (action === "fx_freeze") {
      year.fxFrozen = Boolean(payload.frozen);
      const summary = payload.frozen
        ? `Froze the ${yearId} exchange rate`
        : `Unfroze the ${yearId} exchange rate`;
      pushAudit(state, summary);
      return { ok: true, ledger: state, summary };
    }

    if (action === "invest_target_set") {
      if (payload.monthlyInvestInr != null) {
        year.monthlyInvestInr = Number(payload.monthlyInvestInr) || 0;
      }
      if (payload.monthlyInvestUsd != null) {
        year.monthlyInvestUsd = Number(payload.monthlyInvestUsd) || 0;
      }
      if (payload.country != null) setTargetFor(year, payload.country, Number(payload.amount));
      const summary = `Updated investment targets for ${yearId}`;
      pushAudit(state, summary);
      return { ok: true, ledger: state, summary };
    }

    if (action === "bring_from_prior") {
      const kind = String(intent.kind || payload.kind || "").trim();
      const sourceYearId = String(payload.sourceYearId || "").trim();
      const sourceYear = state.years[sourceYearId];
      const sourceList = txnListForKind(kind, sourceYear) || [];
      const targetList = txnListForKind(kind, year) || [];
      const lineIds = Array.isArray(payload.lineIds)
        ? payload.lineIds.map(String)
        : sourceList.map((r) => String(r.id));
      const checked = sourceList.filter((r) => lineIds.includes(String(r.id)));
      const { importable, skipped } = filterNewTxnLines(checked, targetList);
      const clones = copyTxnLines(importable, {
        includeAmounts: Boolean(payload.includeAmounts),
      });
      targetList.push(...clones);
      let summary = `Brought ${clones.length} ${kind} from ${sourceYearId}`;
      if (skipped) summary += ` (skipped ${skipped} duplicates)`;
      pushAudit(state, summary);
      return { ok: true, ledger: state, summary };
    }

    if (action === "zakat_asset_add" || action === "zakat_asset_edit") {
      const upserted = upsertZakatAssetRow(year, {
        ...payload,
        id: action === "zakat_asset_edit" ? payload.id : undefined,
      });
      if (!upserted.ok) return upserted;
      const summary = `${action === "zakat_asset_add" ? "Added" : "Updated"} zakat asset: ${
        upserted.row.label || upserted.row.category
      }`;
      pushAudit(state, summary);
      return { ok: true, ledger: state, summary };
    }

    if (action === "zakat_asset_delete") {
      const existing = findZakatAsset(year, {
        id: String(payload.id || "").trim(),
        category: String(payload.category || "").trim(),
      });
      year.zakatAssets = (year.zakatAssets || []).filter((r) => {
        if (existing?.id) return r.id !== existing.id;
        return r.category !== existing?.category;
      });
      const summary = `Deleted zakat asset: ${existing?.label || existing?.category}`;
      pushAudit(state, summary);
      return { ok: true, ledger: state, summary };
    }

    return { ok: false, error: "Invalid intent" };
  }

  if (action === "txn_add") {
    const kind = String(intent.kind || payload.kind || "expense").trim();
    const parsed = parseTxnAddForm({
      label: payload.label,
      category: payload.category,
      amount: payload.amount,
      kind,
      customCategories: state.customCategories,
    });
    const list = txnListForKind(kind, year);
    const stamp = nowTimestamp();
    // An earlier try was saved although its answer never came: adding it again would make two.
    if (newId && list.some((x) => x?.id === newId)) {
      return { ok: true, already: true, ledger: state, summary: `Added ${kind}: ${parsed.item.label}` };
    }
    const item = {
      id: newId || uid(),
      ...parsed.item,
      createdAt: stamp,
      updatedAt: stamp,
    };
    list.push(item);
    const summary = `Added ${kind}: ${item.label}`;
    pushAudit(state, summary);
    return { ok: true, ledger: state, summary };
  }

  if (action === "txn_edit") {
    const kind = String(intent.kind || payload.kind || "expense").trim();
    const txnId = String(payload.id || intent.id || "").trim();
    const list = txnListForKind(kind, year);
    const existing = list.find((x) => x && x.id === txnId);
    const parsed = parseTxnAddForm({
      label: payload.label ?? existing.label,
      category: payload.category ?? existing.category,
      amount: payload.amount ?? existing.amount,
      kind,
      customCategories: state.customCategories,
    });
    const stamp = nowTimestamp();
    applyTxnLinePatch(list, txnId, {
      ...editedItem(parsed, payload, existing),
      createdAt: existing.createdAt || stamp,
      updatedAt: stamp,
    });
    const summary = `Updated ${kind}: ${parsed.item.label}`;
    pushAudit(state, summary);
    return { ok: true, ledger: state, summary };
  }

  if (action === "txn_delete") {
    const kind = String(intent.kind || payload.kind || "expense").trim();
    const txnId = String(payload.id || intent.id || "").trim();
    const list = txnListForKind(kind, year);
    const existing = list.find((x) => x && x.id === txnId);
    const next = list.filter((x) => x && x.id !== txnId);
    const { country, type } = kindParts(kind);
    setListFor(year, country, type, next);
    // Or the next reading makes a line up from the old total.
    totalsFollowLines(year);
    const summary = `Deleted ${kind}: ${existing?.label || txnId}`;
    pushAudit(state, summary);
    return { ok: true, ledger: state, summary };
  }

  if (action === "category_add") {
    const parsed = parseCustomCategoryForm({
      type: payload.type || payload.bucket,
      label: payload.label,
      customCategories: state.customCategories,
    });
    state.customCategories = state.customCategories || {
      expense: [],
      income: [],
      invest: [],
      fixed: [],
      zakat: [],
    };
    state.customCategories[parsed.bucket] = [
      ...(state.customCategories[parsed.bucket] || []),
      parsed.category,
    ];
    const summary = `Added category: ${parsed.category.label}`;
    pushAudit(state, summary);
    return { ok: true, ledger: state, summary };
  }

  if (action === "category_remove") {
    const type = String(payload.type || payload.bucket || "").trim();
    const categoryId = String(payload.id || "").trim();
    state.customCategories[type] = (state.customCategories[type] || []).filter(
      (c) => c && c.id !== categoryId
    );
    const summary = `Deleted category: ${categoryId}`;
    pushAudit(state, summary);
    return { ok: true, ledger: state, summary };
  }

  return { ok: false, error: "Invalid intent" };
}

/**
 * Parse a structured JSON write intent embedded in an ask message.
 * @param {string} message
 */
export function tryParseWriteIntentFromMessage(message) {
  const text = String(message || "").trim();
  if (!text) return null;
  const jsonStart = text.startsWith("{") ? 0 : text.indexOf("{");
  if (jsonStart < 0) return null;
  const slice = text.slice(jsonStart);
  try {
    const parsed = JSON.parse(slice);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    const action = String(parsed.action || "").trim();
    if (!WRITE_INTENT_ACTIONS.has(action)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * @param {{
 *   message: string,
 *   ledger: Record<string, unknown>,
 *   member: { id?: string, role?: string },
 *   policy: unknown,
 * }} params
 */
export function detectWriteIntentFromMessage({ message, member, policy }) {
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok) return null;
  const intent = tryParseWriteIntentFromMessage(message);
  if (!intent) return null;
  if (!canConfirmWriteIntent(gate.caps, intent.action)) return null;
  return intent;
}