/**
 * Blank local template only — no real household finances.
 * Cloud users load the shared ledger from /api/ledger after sign-in.
 */
import { currentCalendarYearId, defaultFxForYear, finishedYearRate } from "./fx.js";

export const STORAGE_KEY = "family-ledger-v2";

const uid = () => Math.random().toString(36).slice(2, 10);

export function emptySummary(fxRate = 90) {
  return {
    usaExpenses: 0,
    indiaExpensesInr: 0,
    indiaExpensesUsd: 0,
    zakatInr: 0,
    zakatUsd: 0,
    usaSavingsWithoutIndiaZakat: 0,
    indiaSavings: 0,
    totalSavings: 0,
    indiaInvestInr: 0,
    indiaInvestUsd: 0,
    usaInvest: 0,
    netSavingsExInvest: 0,
    indiaIncomeInr: 0,
    indiaIncomeUsd: 0,
    usaIncomeUsd: 0,
    fxRate,
  };
}

export function emptyYear(year, fxRate) {
  const id = String(year);
  const rate = Number.isFinite(Number(fxRate)) && Number(fxRate) > 0 ? Number(fxRate) : defaultFxForYear(id);
  return {
    id,
    label: id,
    items: [],
    income: [],
    usaItems: [],
    usaIncome: [],
    indiaInvestItems: [],
    usaInvestItems: [],
    indiaFixed: [],
    usaFixed: [],
    monthlyInvestInr: 0,
    monthlyInvestUsd: 0,
    zakatAssets: [],
    fxFrozen: false,
    summary: emptySummary(rate),
  };
}

/** The years a new household starts with: this one and the two before it. */
export function firstYears() {
  const now = Number(currentCalendarYearId());
  return Object.fromEntries([now - 2, now - 1, now].map((year) => [String(year), emptyYear(year, finishedYearRate(year))]));
}

/** Anonymous empty starter — safe to ship in the client bundle. */
export const SEED = {
  activeYear: currentCalendarYearId(),
  wifiActiveFrom2026: false,
  // Deprecated globals — migrated into each year by normalizeState.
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
  homes: ["US", "IN"],
  years: firstYears(),
  audit: [],
  onboardingDone: false,
  lastSavedAt: null,
  role: "owner",
  ownerPassHash: null,
  fxNov15Anchored: true,
};

export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      // One-time migrate from v1 key without keeping a financial seed in the bundle.
      const legacy = localStorage.getItem("family-ledger-v1");
      if (legacy) {
        localStorage.setItem(STORAGE_KEY, legacy);
        localStorage.removeItem("family-ledger-v1");
        return { ...structuredClone(SEED), ...JSON.parse(legacy) };
      }
      return structuredClone(SEED);
    }
    return { ...structuredClone(SEED), ...JSON.parse(raw) };
  } catch {
    return structuredClone(SEED);
  }
}

export function saveState(state) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}

/** Remove the ledger copy kept in this browser (household sign-out). */
export function clearSavedState() {
  localStorage.removeItem(STORAGE_KEY);
  localStorage.removeItem("family-ledger-v1");
}

export { uid };
