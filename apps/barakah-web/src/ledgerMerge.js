/**
 * Two people changed the ledger at the same time. Puts this device's changes on
 * top of the other person's version, so neither is lost.
 */

const isObject = (v) => Boolean(v) && typeof v === "object" && !Array.isArray(v);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const hasIds = (list) => list.every((x) => isObject(x) && typeof x.id === "string" && x.id);

function mergeById(base, mine, theirs) {
  const index = (list) => new Map(list.map((x) => [x.id, x]));
  const [was, here, there] = [index(base), index(mine), index(theirs)];
  const out = [];
  for (const item of theirs) {
    const before = was.get(item.id);
    if (here.has(item.id)) out.push(mergeLedger(before, here.get(item.id), item));
    // Deleted here. One they changed since then stays: losing it would be worse.
    else if (!before || !same(before, item)) out.push(item);
  }
  // New here, or deleted by them but changed here since.
  const extra = mine.filter((x) => !there.has(x.id) && (!was.has(x.id) || !same(was.get(x.id), x)));
  const atStart = extra.length > 0 && mine[0] === extra[0];
  return atStart ? [...extra, ...out] : [...out, ...extra];
}

/**
 * @param {any} base the version both started from
 * @param {any} mine
 * @param {any} theirs
 * @returns {any}
 */
export function mergeLedger(base, mine, theirs) {
  if (same(mine, theirs) || same(mine, base)) return theirs;
  if (same(theirs, base)) return mine;
  if (Array.isArray(mine) && Array.isArray(theirs)) {
    const start = Array.isArray(base) ? base : [];
    if (hasIds(mine) && hasIds(theirs) && hasIds(start)) return mergeById(start, mine, theirs);
    // A plain list, such as the homes that choose their investments: what this side removed stays removed,
    // what it added is kept, and the other side's changes stay too.
    const key = (x) => JSON.stringify(x);
    const [was, here] = [new Set(start.map(key)), new Set(mine.map(key))];
    const removed = new Set([...was].filter((k) => !here.has(k)));
    const kept = theirs.filter((x) => !removed.has(key(x)));
    const have = new Set(kept.map(key));
    const added = mine.filter((x) => !was.has(key(x)) && !have.has(key(x)));
    return [...added, ...kept];
  }
  if (isObject(mine) && isObject(theirs)) {
    const start = isObject(base) ? base : {};
    const out = {};
    for (const key of new Set([...Object.keys(theirs), ...Object.keys(mine)])) {
      // A frozen Zakat is one whole copy, never a mix of two.
      if (key === "zakatFrozen" && key in mine && key in theirs) out[key] = same(theirs[key], start[key]) ? mine[key] : theirs[key];
      else if (key in mine && key in theirs) out[key] = mergeLedger(start[key], mine[key], theirs[key]);
      else {
        const [has, kept] = key in mine ? [mine, mine[key]] : [theirs, theirs[key]];
        // Gone on one side: it stays only if the other side made or changed it.
        if (!(key in start) || !same(start[key], has[key])) out[key] = kept;
      }
    }
    return out;
  }
  return mine;
}
