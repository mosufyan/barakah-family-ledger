/** What the checks of a card share: words, days and the names this person uses. Pure text work on their own book. */
import { openCategories, openWallets } from "../../src/daily/book.js";
import { spanName } from "../../src/daily/report.js";
import { isThing } from "./thingsBought.js";

export const escaped = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const lower = (x) => String(x ?? "").toLowerCase().replace(/[’‘`]/g, "'");
export const root = (w) => w.replace(/'s$/, "").replace(/ies$/, "y").replace(/(?<=\p{L}{3})s$/u, "");
export const wordsOf = (x) => lower(x).match(/\p{L}[\p{L}\p{M}']*/gu) || [];
export const quoted = (x) => `“${String(x).replace(/\s+/g, " ").trim().slice(0, 60)}”`;
export const dayName = (day) => spanName({ start: day, end: day });
export const ask = (message, choices = []) => ({ ask: message, choices });
export const onDay = (day, today) => (day && day !== today ? ` on ${dayName(day)}` : "");

/* ---------- What the person has ---------- */

/** Words of a wallet's name that many share, or that are everyday words, so that one alone names nothing. */
export const COMMON = new Set("account wallet bank money balance main card fund funds savings saving loan debt deposit pot cash investment credit debit coins coin gold silver car house home day rainy holiday travel school emergency bonus pocket purse family food gift gifts charity health daily joint personal business current the my our and new old of for spending pension".split(" "));
export function wordsOfMine(book) {
  const names = [...openWallets(book).map((w) => w.name), ...openCategories(book).map((c) => c.name), ...new Set(book.entries.map((e) => e.note).filter(Boolean))];
  return new Set(names.flatMap(wordsOf).flatMap((w) => [w, root(w)]));
}
export const LEAD = String.raw`(?:from|out of|off of|off|with|using|via|through|by|onto|on|into|in|towards?|to|at|for)`;
/** Every wallet named in the text, by its whole name or by a word only it has, in the order they stand. */
export function walletsIn(text, book) {
  const open = openWallets(book), found = [];
  let rest = lower(text);
  const take = (re, w, whole) => {
    const m = rest.match(re);
    if (!m) return;
    found.push({ wallet: w, lead: (m[1] || "").trim(), at: m.index, end: m.index + m[0].length, whole });
    rest = `${rest.slice(0, m.index)}${" ".repeat(m[0].length)}${rest.slice(m.index + m[0].length)}`;
  };
  const around = (name) => new RegExp(`(?<![\\p{L}\\p{N}])(?:(${LEAD})\\s+)?(?:(?:my|the|our)\\s+)?${name}(?:'s)?(?:\\s+(?:wallet|account|card|bank|pot|fund|savings|bill|balance))?(?![\\p{L}\\p{N}])`, "iu");
  for (const w of [...open].sort((a, b) => b.name.length - a.name.length)) if (w.name.trim().length > 1) take(around(escaped(lower(w.name).trim())), w, true);
  for (const w of open) {
    if (found.some((f) => f.wallet === w)) continue;
    for (const t of wordsOf(w.name)) if (t.length > 2 && !COMMON.has(t) && !isThing(t) && open.filter((x) => wordsOf(x.name).includes(t)).length === 1) { take(around(escaped(t)), w, false); break; }
  }
  return { found: found.sort((a, b) => a.at - b.at), rest };
}

/* ---------- A wallet whose name reads as something else ---------- */

/** A day, a month, a number or a holiday in a name: "Sunday pot", "Santander 123". */
const READS_AS = /\d|(?:mon|tues|wednes|thurs|fri|satur|sun|pay|birth|holi|yester|to)day|\b(?:january|february|march|april|may|june|july|august|september|october|november|december|christmas|xmas|eid|ramadan|easter|diwali|halloween|tomorrow|tonight|weekend|percent)\b|%/i;
/**
 * The message and the book with a plain word in place of such a name, so that the name is read as the wallet and as nothing else.
 * @returns {{ text: string, book: object, back: (value: any) => any }} `back` puts the real names into what is said or offered
 */
export function plainNames(text, book) {
  const names = openWallets(book).filter((w) => READS_AS.test(w.name) && lower(text).includes(lower(w.name))).sort((a, b) => b.name.length - a.name.length).map((w, i) => ({ w, word: `Zqu${"bcdfg"[i % 5]}ax` }));
  if (!names.length || names.length > 5) return { text, book, back: (x) => x };
  const out = names.reduce((all, { w, word }) => all.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(w.name)}(?![\\p{L}\\p{N}])`, "giu"), word), text);
  const back = (x) => (typeof x === "string" ? names.reduce((all, { w, word }) => all.replace(new RegExp(word, "gi"), () => w.name), x) : Array.isArray(x) ? x.map(back) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, back(v)])) : x);
  return { text: out, book: { ...book, wallets: book.wallets.map((w) => { const n = names.find((y) => y.w.id === w.id); return n ? { ...w, name: n.word } : w; }) }, back };
}
