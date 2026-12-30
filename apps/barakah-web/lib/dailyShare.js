import { countsBy, titleOf } from "../src/daily/book.js";

/*
 * A Daily that its person lets the rest of the household open. `share` is kept, encrypted,
 * inside the same row as the book: { on, private: [wallet ids], log: [changes, newest first] }.
 * What is private never leaves the server, and nothing says that something was left out.
 */

const MOST_LOG = 200;
/** More changes than this in one save, such as an import, become one line. */
const MOST_EACH = 25;

export const noShare = () => ({ on: false, private: [], log: [] });

const byId = (list) => new Map(list.map((item) => [item.id, item]));
const plain = ({ by: _by, at: _at, ...rest }) => rest;
/** The same whatever order the fields came in. */
const same = (a, b) => canon(a) === canon(b);
const canon = (value) =>
  JSON.stringify(value, (_, x) => (x && typeof x === "object" && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const touches = (item) => [item.wallet, item.to].filter(Boolean);

/** Who last changed each entry, worked out here: what a device says about it is not used. */
export function stamp(before, after, by, on) {
  const at = Math.floor(Date.now() / 1000);
  const mark = (list = [], old = []) => {
    const known = byId(old);
    return list.map((item) => {
      const was = known.get(item.id);
      if (was && same(plain(was), plain(item))) return was;
      return on ? { ...plain(item), by, at } : plain(item);
    });
  };
  return { ...after, entries: mark(after.entries, before?.entries), bills: mark(after.bills, before?.bills) };
}

/** What one save changed, as lines for the list of changes. */
export function changesIn(before, after, by) {
  const at = Math.floor(Date.now() / 1000);
  const lines = [];
  for (const [name, kind] of [["entries", "entry"], ["bills", "bill"], ["wallets", "wallet"]]) {
    const old = byId(before[name]);
    const now = byId(after[name]);
    const line = (what, item, book) => {
      const wallets = kind === "wallet" ? [item.id] : touches(item);
      const home = book.wallets.find((w) => w.id === wallets[0]);
      lines.push({ at, by, what, kind, title: kind === "wallet" ? item.name : titleOf(book, item), ...(kind === "wallet" ? {} : { type: item.type, amount: item.amount, currency: home?.currency }), wallets });
    };
    for (const item of now.values()) {
      const was = old.get(item.id);
      if (!was) line("added", item, after);
      else if (!same(plain(was), plain(item))) line("changed", item, after);
    }
    for (const item of old.values()) if (!now.has(item.id)) line("deleted", item, before);
  }
  if (!same([before.groups, before.categories, before.budget], [after.groups, after.categories, after.budget])) lines.push({ at, by, what: "changed", kind: "plan", title: "Categories or budget", wallets: [] });
  if (lines.length <= MOST_EACH) return lines;
  return [{ at, by, what: "changed", kind: "many", title: "", count: lines.length, wallets: [...new Set(lines.flatMap((x) => x.wallets))] }];
}
export const addToLog = (log, lines) => [...lines, ...log].slice(0, MOST_LOG);

/**
 * The book as the rest of the household may see it. Private wallets and everything that
 * touches them are left out. Money that moved between them and a wallet others see
 * is counted in what that wallet began with, so its balance is still right.
 */
export function seenByOthers(book, share, today) {
  const secret = new Set(share.private);
  const hidden = (item) => touches(item).some((id) => secret.has(id));
  const moved = new Map();
  const add = (id, amount) => moved.set(id, (moved.get(id) ?? 0) + amount);
  for (const entry of book.entries) {
    if (entry.type !== "transfer" || !hidden(entry) || !countsBy(entry, today)) continue;
    add(entry.wallet, -entry.amount);
    add(entry.to, entry.toAmount ?? entry.amount);
  }
  const { sends: _sends, wallet, ...settings } = book.settings;
  // Which file each import came from stays with its owner.
  const { imports: _imports, ...rest } = book;
  const own = ({ imp: _imp, ...item }) => item;
  return {
    ...rest,
    wallets: book.wallets.filter((w) => !secret.has(w.id)).map((w) => (moved.get(w.id) ? { ...w, opening: Math.round((w.opening + moved.get(w.id)) * 1000) / 1000 } : w)),
    entries: book.entries.filter((x) => !hidden(x)).map(own),
    bills: book.bills.filter((x) => !hidden(x)).map(own),
    settings: { ...settings, ...(wallet && !secret.has(wallet) ? { wallet } : {}) },
  };
}
export const logForOthers = (share) => {
  const secret = new Set(share.private);
  return share.log.filter((line) => !line.wallets.some((id) => secret.has(id))).map(({ wallets: _wallets, ...line }) => line);
};

/**
 * Puts what someone else changed into the whole book. They may add, change and delete
 * transactions and repeating ones, only in wallets they can see.
 * @returns {{ book: object } | { stale: true } | { problem: string, status: number }}
 */
export function mergeFromOthers(whole, seen, next, name) {
  const fixed = (book) => [book.wallets.map(({ opening: _opening, ...w }) => w), book.groups, book.categories, book.budget, book.settings];
  if (!same(fixed(seen), fixed(next))) return { problem: `Only ${name} can change wallets, categories, the budget and settings here.`, status: 403 };
  const wallets = new Set(seen.wallets.map((w) => w.id));
  const categories = new Set(whole.categories.map((c) => c.id));
  const merged = { ...whole };
  for (const list of ["entries", "bills"]) {
    const all = byId(whole[list]);
    const before = byId(seen[list]);
    const after = byId(next[list]);
    for (const item of after.values()) {
      const was = before.get(item.id);
      if (!was && all.has(item.id)) return { stale: true };
      if (was && same(plain(was), plain(item))) continue;
      if (!touches(item).every((id) => wallets.has(id)) || !categories.has(item.category)) return { problem: "Choose a wallet and a category from the list.", status: 400 };
      // An edit keeps the import it came from, which others never see.
      const { imp } = all.get(item.id) ?? {};
      all.set(item.id, imp ? { ...item, imp } : item);
    }
    for (const id of before.keys()) if (!after.has(id)) all.delete(id);
    merged[list] = [...all.values()];
  }
  return { book: merged };
}
