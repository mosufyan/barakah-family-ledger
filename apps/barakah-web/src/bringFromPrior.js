/**
 * Resolve which prior ledger years can feed "Bring from …" for a txn kind.
 */

function yearNum(id) {
  const n = Number(String(id || "").slice(0, 4));
  return Number.isFinite(n) ? n : null;
}

/**
 * Prior years (oldest → newest) that have ≥1 line for `kind`.
 * @param {Record<string, object>} yearsMap
 * @param {string} activeYearId
 * @param {string} kind — expense | income | usa-expense | …
 * @param {(kind: string, year: object) => object[]|null} listForKind
 * @returns {{ id: string, label: string }[]}
 */
export function priorYearsWithLines(yearsMap, activeYearId, kind, listForKind) {
  const active = yearNum(activeYearId);
  if (active == null) return [];
  const rows = [];
  for (const [id, year] of Object.entries(yearsMap || {})) {
    const y = yearNum(id);
    if (y == null || y >= active || !year) continue;
    const list = typeof listForKind === "function" ? listForKind(kind, year) : null;
    if (!Array.isArray(list) || list.length === 0) continue;
    rows.push({ id: String(year.id || id), label: String(year.label || id), _n: y });
  }
  rows.sort((a, b) => a._n - b._n);
  return rows.map(({ id, label }) => ({ id, label }));
}

/** Newest candidate id, or null. */
export function defaultBringSourceYearId(candidates = []) {
  if (!Array.isArray(candidates) || !candidates.length) return null;
  return String(candidates[candidates.length - 1].id);
}
