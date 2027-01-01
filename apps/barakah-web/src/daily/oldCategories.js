/**
 * Family once had categories of its own, next to Daily's. They stay saved there, so old lines keep their names, and here
 * someone can bring them into their own Daily. The website and, through the shared core, the iPhone app both read this.
 */
import { categoryMeta, guessCategory, normalizeCustomCategories } from "../categories.js";
import { HOMES, listFor, moreIn } from "../homes.js";
import { LIMITS } from "../limits.js";
import { lineSymbol } from "../yearList.js";
import { put } from "./book.js";
import { ICONS } from "./icons.js";

const key = (name) => String(name ?? "").trim().toLowerCase();
/** What each list was for, as Daily groups it. Zakat's own categories stay with Zakat. */
const FLOW = { expense: "expense", income: "income", invest: "savings" };

/** The group it fits: the one holding Daily's category for the same thing, otherwise the plainest of that kind. */
function groupFor(book, label, flow) {
  const fits = book.groups.filter((g) => g.type === flow);
  const like = flow === "expense" ? key(categoryMeta("expense", guessCategory(label)).label) : "";
  const near = like && like !== "other" ? book.categories.find((c) => key(c.name) === like)?.group : "";
  const usual = book.categories.find((c) => c.id === { expense: "other", income: "income", savings: "savings" }[flow])?.group;
  return [near, usual].map((id) => fits.find((g) => g.id === id)).find(Boolean)?.id ?? fits[0]?.id ?? "";
}

/**
 * Family's own categories that this Daily has none of the same name for, hidden ones included: a hidden one was put away on purpose.
 * @param {object} state Family @param {object} book the person's own Daily
 * @returns {{ id: string, name: string, group: string, icon: string, used: number }[]} ready to be put in the book. `used` is how many Family lines have it.
 */
export function oldCategories(state, book) {
  const custom = normalizeCustomCategories(state?.customCategories), used = new Map();
  for (const year of Object.values(state?.years ?? {}))
    for (const country of [...HOMES, ...moreIn(year)])
      for (const kind of Object.keys(FLOW)) for (const line of listFor(year, country, kind)) used.set(line.category, (used.get(line.category) ?? 0) + 1);
  const have = new Set(book.categories.map((c) => key(c.name))), ids = new Set(book.categories.map((c) => c.id)), found = [];
  for (const [kind, flow] of Object.entries(FLOW)) for (const c of custom[kind]) {
    const name = c.label.trim().slice(0, 60).trim(), group = groupFor(book, name, flow);
    // The same id each time, so adding twice after a lost answer is still one category.
    const id = `family-${kind}-${c.id}`.slice(0, 64);
    if (!name || !group || have.has(key(name)) || ids.has(id)) continue;
    have.add(key(name));
    ids.add(id);
    const icon = lineSymbol({ label: name }, c.id);
    found.push({ id, name, group, icon: ICONS.includes(icon) ? icon : "tag.fill", used: used.get(c.id) ?? 0 });
  }
  return found;
}

/** What Categories offers: nothing unless this person may change Family, in their own Daily, and has not hidden it here. */
export const oldCategoriesRow = ({ state, book, mayEdit, own, hidden }) => (state && mayEdit && own && !hidden ? oldCategories(state, book) : []);

/** Adds them to Daily. Family is not touched. Safe to run twice. */
export function addOldCategories(book, list) {
  const fresh = list.filter((x) => !book.categories.some((c) => c.id === x.id || key(c.name) === key(x.name)) && book.groups.some((g) => g.id === x.group));
  if (book.categories.length + fresh.length > LIMITS.categories) throw new Error(`Daily can keep ${LIMITS.categories} categories.`);
  for (const { id, name, group, icon } of fresh) put(book.categories, { id, name, group, icon });
}

const hiddenKey = (member) => `barakah-old-categories-hidden:${member}`;
export function isOldCategoriesHidden(member) {
  try { return localStorage.getItem(hiddenKey(member)) === "1"; } catch { return false; }
}
export function hideOldCategories(member) {
  try { localStorage.setItem(hiddenKey(member), "1"); } catch { /* A private window may keep nothing. The row then comes back next time. */ }
}
