import { countryOf, dailySums, freshBook, titleOf } from "../src/daily/book.js";
import { allColors } from "../src/pageColors.js";
import { LIMITS } from "../src/limits.js";
import { mayEditShared } from "../src/roles.js";

/*
 * A Daily that its person lets others in the household open. `share` is kept, encrypted,
 * inside the same row as the book: { on, only?, private: [wallet ids], log: [changes, newest first] }.
 *   `on` alone: everyone in the household, people who join later too, to view and edit.
 *   `only: { everyone: { edit: false } | null, people: [{ id, edit }] }`: anything narrower. `on` is then false, and so is
 *   the row's own `shared`, so a server from before people could be chosen reads it as not shared and never opens it wider.
 * Once read (`readShare`), it is always { on, everyone, people, private, log }.
 * What is private never leaves the server, and nothing says that something was left out.
 */

const MOST_LOG = 200;
/** More changes than this in one save, such as an import, become one line. */
const MOST_EACH = 25;

export const noShare = () => ({ on: false, everyone: null, people: [], private: [], log: [] });

/** A stored share as the rest of the app uses it. `shared` is the row's own column. Anything unclear is less, never more. */
export function readShare(stored, shared) {
  // Without the list of private wallets nothing is shared, whatever else is there.
  if (!Array.isArray(stored?.private)) return noShare();
  const { only, ...kept } = stored;
  const base = { ...noShare(), ...kept, on: false, everyone: null, people: [] };
  if (only && typeof only === "object") {
    const everyone = only.everyone ? { edit: false } : null;
    const people = everyone || !Array.isArray(only.people) ? [] : only.people.filter((p) => typeof p?.id === "string").map((p) => ({ id: p.id, edit: p.edit === true }));
    return { ...base, on: Boolean(everyone || people.length), everyone, people };
  }
  return stored.on === true && shared === true ? { ...base, on: true, everyone: { edit: true } } : base;
}
/** What to store for a share, and what the row's `shared` says: true only when it is open to everyone, to view and edit. */
export function storeShare({ on, everyone, people, private: hidden, log }) {
  const wide = Boolean(on && everyone?.edit);
  const only = on && !wide && (everyone || people.length) ? { only: { everyone, people } } : {};
  return { shared: wide, share: { on: wide, ...only, private: hidden, log } };
}
/** What one person may do in a Daily that is not theirs, by their role now: { edit }, or null for nothing at all. */
export function rightFor(who, person) {
  const given = who.everyone ?? who.people.find((p) => p.id === person.id);
  return given ? { edit: given.edit && mayEditShared(person.role) } : null;
}
/** Who can open it today: those who left are gone, and a Viewer only looks. */
export function whoNow(who, others) {
  return { everyone: who.everyone, people: others.flatMap((m) => {
    const given = !who.everyone && who.people.some((p) => p.id === m.id) && rightFor(who, m);
    return given ? [{ id: m.id, ...given }] : [];
  }) };
}

/**
 * Checks who someone asked to share with.
 * @param {{ on: boolean, everyone?: unknown, people?: unknown }} asked
 * @param {{ id: string, role: string }[]} others everyone else in the same household
 * @returns {{ who?: { everyone: { edit: boolean } | null, people: { id: string, edit: boolean }[] } } | { problem: string }}
 *   no `who` when an app from before people could be chosen asked: then it stays as it is
 */
export function whoAsked({ on, everyone, people }, others) {
  const unclear = { problem: "Something went wrong sending that. Try again." };
  if (everyone === undefined && people === undefined) return {};
  const right = (x) => x && typeof x === "object" && typeof x.edit === "boolean";
  if (everyone !== undefined && everyone !== null && !right(everyone)) return unclear;
  const list = people ?? [];
  if (!Array.isArray(list) || !list.every((p) => right(p) && typeof p.id === "string")) return unclear;
  if (list.length > LIMITS.people) return { problem: `You can share with up to ${LIMITS.people} people.` };
  if (new Set(list.map((p) => p.id)).size !== list.length) return unclear;
  if (everyone && list.length) return { problem: "Choose people, or Everyone, not both." };
  const known = byId(others);
  if (!list.every((p) => known.has(p.id))) return { problem: "Someone you chose is not in your household. Open Sharing again and choose from the list." };
  if (on && !everyone && !list.length) return { problem: "Choose who can see your Daily." };
  return { who: { everyone: everyone ? { edit: everyone.edit } : null, people: list.map((p) => ({ id: p.id, edit: p.edit && mayEditShared(known.get(p.id).role) })) } };
}
/** The same people with the same rights, in whatever order. */
export const sameWho = (a, b) => {
  const key = ({ everyone, people }) => [everyone?.edit ?? null, people.map((p) => `${p.id} ${p.edit}`).sort()];
  return JSON.stringify(key(a)) === JSON.stringify(key(b));
};
/** Said in the person's own list of changes only. It names nobody. */
export const WHO_CHANGED = { what: "changed", kind: "who", title: "who can see this Daily", wallets: [] };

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
 * The private wallets to remember after sharing is saved. One that was deleted while private stays on the list
 * for as long as a change still names it, or its name and amounts would show to everyone.
 */
export function privateAfter(was, wanted, book, log) {
  const here = new Set((book.wallets ?? []).map((w) => w.id));
  const named = new Set(log.flatMap((line) => line.wallets));
  return [...new Set([...wanted, ...was.filter((id) => !here.has(id) && named.has(id))])];
}

const EVERYDAY = new Map(freshBook().categories.map((c) => [c.id, c.name]));
/**
 * What only private wallets use, so it would give them away: countries, and categories and groups someone made
 * themselves with the limits set on them. The categories everyone starts with say nothing, so they stay.
 */
function onlyPrivate(book, secret, hidden) {
  const items = [...book.entries, ...book.bills];
  const seen = new Set(items.filter((x) => !hidden(x)).map((x) => x.category));
  const needed = new Set([book.settings.expenseCategory, book.settings.incomeCategory, book.settings.transferCategory]);
  const names = new Map(book.categories.map((c) => [c.id, c.name]));
  const categories = new Set(items.filter(hidden).map((x) => x.category)
    .filter((id) => !seen.has(id) && !needed.has(id) && !(EVERYDAY.has(id) && EVERYDAY.get(id) === names.get(id))));
  const left = new Set(book.categories.filter((c) => !categories.has(c.id)).map((c) => c.group));
  const groups = new Set(book.categories.filter((c) => categories.has(c.id) && !left.has(c.group)).map((c) => c.group));
  const open = new Set(book.wallets.filter((w) => !secret.has(w.id)).map(countryOf));
  const countries = new Set(book.wallets.filter((w) => secret.has(w.id)).map(countryOf).filter((c) => !open.has(c)));
  return { categories, groups, countries };
}
/** The budget without limits on what only private wallets use. */
function budgetWithout(budget, { categories, countries }) {
  if (!Array.isArray(budget?.sections) || !(categories.size || countries.size)) return budget;
  const sections = budget.sections.filter((s) => !countries.has(s.country))
    .map((s) => ({ ...s, lines: s.lines.filter((x) => !categories.has(x.category)), had: s.lines.length }))
    .filter((s) => s.lines.length || !s.had).map(({ had: _had, ...s }) => s);
  return { ...budget, sections };
}

const nearly = (amount) => Math.round(amount * 1000) / 1000;
/**
 * The book as anyone else may see it. Private wallets and everything that
 * touches them are left out. Money that moved between them and a wallet others see
 * is counted in what that wallet began with, in its own currency, so its balance is still right. So is what was put
 * into an investing wallet, by the same amount, so its gain is right and says nothing more.
 */
export function seenByOthers(book, share, today, rates) {
  const secret = new Set(share.private);
  const hidden = (item) => touches(item).some((id) => secret.has(id));
  const crossing = book.entries.filter((entry) => entry.type === "transfer" && hidden(entry));
  const sums = crossing.length ? dailySums(book, rates, today) : null;
  const moved = new Map();
  const add = (id, amount) => moved.set(id, (moved.get(id) ?? 0) + amount);
  for (const entry of crossing) {
    if (!sums.hasCounted(entry)) continue;
    add(entry.wallet, -entry.amount);
    add(entry.to, sums.arrived(entry));
  }
  // Family and Zakat are drawn in each reader's own colours.
  const { sends: _sends, invest: _invest, zakat: _zakat, wallet, countries, familyColor: _f, familyBody: _fb, zakatColor: _z, zakatBody: _zb, ...settings } = book.settings;
  const alone = onlyPrivate(book, secret, hidden);
  const shownCountries = countries?.filter((c) => !alone.countries.has(c)) ?? [];
  // Which file each import came from stays with its owner.
  const { imports: _imports, ...rest } = book;
  const own = ({ imp: _imp, ...item }) => item;
  // Only its owner needs what a wallet held when a year began, for what counts in Family.
  const now = ({ yearCash: _cash, ...w }) => w;
  return {
    ...rest,
    wallets: book.wallets.filter((w) => !secret.has(w.id)).map(now).map((w) => (moved.get(w.id) ? { ...w, opening: nearly(w.opening + moved.get(w.id)), ...(w.start == null ? {} : { start: nearly(w.start + moved.get(w.id)) }) } : w)),
    entries: book.entries.filter((x) => !hidden(x)).map(own),
    bills: book.bills.filter((x) => !hidden(x)).map(own),
    groups: book.groups.filter((g) => !alone.groups.has(g.id)),
    categories: book.categories.filter((c) => !alone.categories.has(c.id)),
    budget: budgetWithout(book.budget, alone),
    settings: { ...settings, ...(shownCountries.length ? { countries: shownCountries } : {}), ...(wallet && !secret.has(wallet) ? { wallet } : {}) },
  };
}
export const logForOthers = (share) => {
  const secret = new Set(share.private);
  // Who else it is shared with stays with its person.
  return share.log.filter((line) => line.kind !== WHO_CHANGED.kind && !line.wallets.some((id) => secret.has(id))).map(({ wallets: _wallets, ...line }) => line);
};

/**
 * Puts what someone else changed into the whole book. They may add, change and delete
 * transactions and repeating ones, only in wallets they can see.
 * @returns {{ book: object } | { stale: true } | { problem: string, status: number }}
 */
export function mergeFromOthers(whole, seen, next, name) {
  // An app that does not send a page colour, or sends the usual one where none was saved, has changed nothing.
  // Nor has one that does not know when a wallet's worth was typed. What was put in moves with the opening, so neither is compared.
  const days = new Map(seen.wallets.map((w) => [w.id, w.valuedOn]));
  const fixed = (book) => [book.wallets.map(({ opening: _opening, start: _start, valuedOn, ...w }) => ({ ...w, valuedOn: valuedOn ?? days.get(w.id) })), book.groups, book.categories, book.budget, { ...book.settings, ...allColors(book.settings) }];
  if (!same(fixed(seen), fixed(next))) return { problem: `Only ${name} can change wallets, categories, the budget and settings here.`, status: 403 };
  const wallets = new Set(seen.wallets.map((w) => w.id));
  const categories = new Set(seen.categories.map((c) => c.id));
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
