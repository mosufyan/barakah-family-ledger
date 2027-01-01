/**
 * The "Barakah data" page at the end of a Year or whole-Barakah Excel file. People read the pages
 * before it; Barakah reads this one, so the file comes back in exactly as it left.
 * The iPhone makes and reads the same page through ledger-core.js.
 */
import { MOST_HOMES, homesOf, yearsWith } from "./homes.js";
import { normalizeState } from "./model.js";

export const DATA_PAGE = "Barakah data";
const VERSION = 1;
/** Excel keeps up to 32,767 letters in a cell. */
const PIECE = 30_000;
const KINDS = new Set(["year", "whole"]);
const readable = (words) => Object.assign(new Error(words), { readable: true });

/** What the whole ledger is, without anything that only belongs to this device or this person. */
export function ledgerOnly(state) {
  const { ownerPassHash: _hash, role: _role, lastSavedAt: _saved, ...ledger } = state;
  return ledger;
}

/**
 * @param {{ kind: "year"|"whole", ledger: object, daily?: object|null }} payload
 * @returns {[string, string[][]]}
 */
export function dataPage({ kind, ledger, daily = null }) {
  const json = JSON.stringify({ app: "barakah", kind, version: VERSION, made: new Date().toISOString().slice(0, 10), ledger, daily });
  const rows = [[DATA_PAGE, "Barakah reads this page to bring the file back in. If it is changed, the file cannot be brought back."]];
  for (let at = 0; at < json.length; ) {
    // Never between the two halves of an emoji: a file cannot hold half of one.
    const end = at + PIECE - (/[\uD800-\uDBFF]/.test(json[at + PIECE - 1] ?? "") ? 1 : 0);
    rows.push([json.slice(at, end)]);
    at = end;
  }
  return [DATA_PAGE, rows];
}

/** One year, ready to come back in. */
export const yearData = (state, yearId) => dataPage({ kind: "year", ledger: { years: { [yearId]: state.years[yearId] }, customCategories: state.customCategories } });

/** Everything: every year, the categories, and the person's own Daily. */
export const wholeData = (state, daily) => dataPage({ kind: "whole", ledger: ledgerOnly(state), daily: daily ?? null });

/**
 * @param {[string, (string|number)[][]][]} pages from readWorkbook
 * @returns {null | { kind: string, made: string, ledger: object, daily: object|null }} null when the file has no data page
 */
export function readData(pages) {
  const page = pages.find(([name]) => name === DATA_PAGE);
  if (!page) return null;
  let data;
  try {
    data = JSON.parse(page[1].slice(1).map((row) => String(row[0] ?? "")).join(""));
  } catch {
    throw readable("The Barakah data page in this file was changed, so it cannot come back in. Export it again from Barakah.");
  }
  if (data?.app !== "barakah" || !KINDS.has(data.kind)) throw readable("This file was not made by Barakah.");
  if (data.version !== VERSION) throw readable("This file was made by a newer Barakah. Update the app, then try again.");
  const years = data.ledger?.years;
  if (!years || typeof years !== "object" || !Object.keys(years).length) throw readable("This file has no years in it.");
  // The same checks as any ledger the app opens: bad years are dropped, amounts and dates cleaned.
  const ledger = normalizeState({ ...data.ledger, years: Object.fromEntries(Object.entries(years).filter(([id]) => /^\d{4}$/.test(id))) });
  const book = data.kind === "whole" && data.daily && typeof data.daily === "object" && Array.isArray(data.daily.entries) ? data.daily : null;
  return { kind: data.kind, made: String(data.made ?? ""), ledger: { years: ledger.years, customCategories: ledger.customCategories, activeYear: ledger.activeYear, ...(data.kind === "whole" ? { homes: homesOf(ledger), investChosen: ledger.investChosen } : {}) }, daily: book };
}

const lines = (year) =>
  Object.values(year ?? {}).reduce((sum, part) => sum + (Array.isArray(part) ? part.length : 0), 0);

/**
 * What the import would do, for the screen that asks which parts to bring in.
 * @returns {{ years: { id: string, label: string, here: boolean, lines: number }[], daily: null | { entries: number, wallets: number } }}
 */
export function importPlan(state, data) {
  const years = Object.keys(data.ledger.years)
    .sort()
    .map((id) => ({ id, label: data.ledger.years[id].label || id, here: Boolean(state.years[id]), lines: lines(data.ledger.years[id]) }));
  return { years, daily: data.daily ? { entries: data.daily.entries.length, wallets: (data.daily.wallets ?? []).length } : null };
}

/**
 * Puts the chosen years into the ledger. A year that is already here is replaced only when `replace` says so.
 * Categories the file adds are kept; none are taken away. The countries' order comes too when nothing is
 * saved here yet, otherwise new ones go last; so does the choice to keep a country's investments in Family,
 * for a country with nothing saved here.
 * @param {{ years: string[], replace: boolean }} choice
 * @returns {{ state: object, added: string[], replaced: string[], kept: string[] }}
 */
export function bringYears(start, data, { years, replace }) {
  const state = JSON.parse(JSON.stringify(start));
  const [added, replaced, kept] = [[], [], []];
  for (const id of years) {
    const year = data.ledger.years[id];
    if (!year) continue;
    if (state.years[id] && !replace) {
      kept.push(id);
      continue;
    }
    (state.years[id] ? replaced : added).push(id);
    state.years[id] = JSON.parse(JSON.stringify(year));
  }
  for (const [kind, list] of Object.entries(data.ledger.customCategories ?? {})) {
    const have = state.customCategories?.[kind];
    if (!Array.isArray(have) || !Array.isArray(list)) continue;
    const names = new Set(have.map((c) => String(c?.id ?? c?.label ?? c).toLowerCase()));
    for (const item of list) if (!names.has(String(item?.id ?? item?.label ?? item).toLowerCase())) have.push(JSON.parse(JSON.stringify(item)));
  }
  const { homes, investChosen = [] } = data.ledger;
  if (homes?.length && (added.length || replaced.length)) {
    const empty = !homesOf(start).some((code) => yearsWith(start, code).length);
    const mine = homesOf(start);
    state.homes = empty ? [...homes] : [...new Set([...mine, ...homes])].slice(0, Math.max(MOST_HOMES, mine.length));
    state.investChosen = [...(start.investChosen ?? []), ...investChosen.filter((code) => !yearsWith(start, code).length)];
  }
  return { state: normalizeState(state), added, replaced, kept };
}
