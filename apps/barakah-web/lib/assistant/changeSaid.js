/**
 * A change told in everyday words of any of the app's languages, read against the person's own book: something to add, an
 * entry to put right, or one to delete. It ends in one of three ways: a card in which every word was used, one short
 * question that names what is missing, or, when it is no change at all, null. Pure text work: nothing is saved or sent.
 */
import { categoryOf, coins, countryOf, GROWS, moneyText, openCategories, openWallets, titleOf, walletOf } from "../../src/daily/book.js";
import { MONEY } from "../../src/countries.js";
import { addDays, partsOf, validDay } from "../../src/daily/day.js";
import { spanName } from "../../src/daily/report.js";
import { inEverydayEnglish, sameLetters, withNames } from "./everydayWords.js";
import { chooseCategory, MEANS, MONTHS, takeChangeDay } from "./dailyWords.js";
import { isTypo } from "./typo.js";
import { isLoan, paysWith, walletsNamed } from "./walletSaid.js";
import { countryWords } from "./places.js";
import { digitsFromSpokenNumbers, tokens } from "./writeParse.js";

const escaped = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lower = (x) => sameLetters(x).toLowerCase();
const capital = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const quoted = (x) => `“${String(x).replace(/\s+/g, " ").trim().slice(0, 60)}”`;
const dayName = (day) => spanName({ start: day, end: day });

/* ---------- Amounts ---------- */

const USUAL = { dollar: "USD", buck: "USD", rupee: "INR", pound: "GBP", quid: "GBP", euro: "EUR", dirham: "AED", riyal: "SAR", dinar: "KWD", franc: "CHF", yen: "JPY", peso: "MXN", lira: "TRY", krona: "SEK", krone: "NOK" };
/** How people write a currency that its code and name do not show. */
const ALSO = { rm: "MYR", rs: "", r: "", le: "EGP", dh: "", dhs: "", kr: "", tk: "BDT", rp: "IDR", bucks: "", quid: "GBP", rupay: "", rinngit: "MYR", ringit: "MYR", ringgits: "MYR", "رینگت": "MYR", "رنجت": "MYR", "رینجت": "MYR", "ریال": "", "درهم": "", "دینار": "", "جنیه": "", "یورو": "EUR", "دولار": "USD", "لیره": "", "رنگٹ": "MYR", "ڈالر": "USD", "پاونڈ": "", "रिंगिट": "MYR", "डॉलर": "USD", "यूरो": "EUR", "रियाल": "", "दिरहम": "", "टका": "BDT", "पाउंड": "" };
const LAST_OF = { r: "rand", "ریال": "riyal", "रियाल": "riyal", "درهم": "dirham", "दिरहम": "dirham", "دینار": "dinar", "جنیه": "pound", "لیره": "lira", "پاونڈ": "pound", "पाउंड": "pound", rs: "rupee", rupay: "rupee", dh: "dirham", dhs: "dirham", bucks: "dollar", kr: "krona" };
const singular = (w) => w.replace(/(?<=\p{L}{2})s$/u, "");
const lastWord = (code) => MONEY.get(code)?.name.toLowerCase().split(" ").at(-1);
const TOLD = /\b(?:spent|paid|bought|got|received|earned|gave|sent|add|log|record|cost|move[d]?|put|transfer(?:red)?|to|was|were|not)\b/i, YEAR_AFTER = /\b(?:in|of|since|during|for|until|year|vs|versus|than|and|jan\w*|feb\w*|mar\w*|apr\w*|may|june?|july?|aug\w*|sep\w*|oct\w*|nov\w*|dec\w*)\s*$/i;
const PLURALS = "(?:e?s)?";
const MONEY_WORDS = [...new Set([...MONEY].flatMap(([code, { name, symbol }]) => [code.toLowerCase(), name.toLowerCase(), name.toLowerCase().split(" ").at(-1), symbol.trim().toLowerCase()]).concat(Object.keys(USUAL), Object.keys(ALSO)))].filter((w) => w && !/^\p{Sc}$/u.test(w)).sort((a, b) => b.length - a.length);
/** Three-letter codes that are everyday words as well only count in capitals. */
const WORDY = new Set(["all", "try", "top", "mad", "lak", "sos", "mop", "gel", "cup", "bam", "ron", "bob", "php", "pen", "cad"]);
const SCALE = { k: 1e3, thousand: 1e3, hazar: 1e3, "हजार": 1e3, "هزار": 1e3, "الف": 1e3, ribu: 1e3, tausend: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, "लाख": 1e5, "لاکه": 1e5, million: 1e6, juta: 1e6, crore: 1e7, "करोड़": 1e7, "کروڑ": 1e7 };
const UNIT = `(?:${MONEY_WORDS.map((w) => (/^[a-z ]+$/.test(w) && w.length > 3 ? `${escaped(w)}${PLURALS}` : escaped(w))).join("|")})`;
const AMOUNT = new RegExp(`(?<![\\p{L}\\p{N}.,/-])(?:(\\p{Sc}|${UNIT})\\.?\\s?)?(\\d[\\d.,]*)(?:\\s?(${Object.keys(SCALE).join("|")})(?![\\p{L}\\p{N}]))?(?:\\s?(\\p{Sc}|${UNIT})(?![\\p{L}\\p{N}]))?(?![\\p{L}\\p{N}/%]|\\s?(?:%|percent|years?|months?|weeks?|days?|hours?|times|people|persons|minutes?)(?!\\p{L}))`, "giu");

/** "31,40" and "1,250" as a person means them. */
function numberOf(said) {
  let text = said.replace(/[.,]+$/, "");
  if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(text)) text = text.replace(/\./g, "").replace(",", ".");
  else if (/^\d+,\d{1,2}$/.test(text)) text = text.replace(",", ".");
  text = text.replace(/,(?=\d)/g, "");
  return /^\d+(?:\.\d+)?$/.test(text) ? Number(text) : NaN;
}
/** The code a money word stands for, by the wallets this person has. "" when it is money of no certain country. */
function codeOf(word, mine) {
  const w = lower(word).replace(/\.$/, ""), up = w.toUpperCase();
  if (!w) return "";
  if (MONEY.has(up)) return up;
  if (ALSO[w]) return ALSO[w];
  const last = LAST_OF[w] || singular(w);
  const all = [...MONEY].filter(([, m]) => [m.name.toLowerCase(), m.symbol.trim().toLowerCase()].includes(w) || m.name.toLowerCase() === singular(w) || lastWord(m.code) === last).map(([code]) => code);
  const own = all.filter((c) => mine.includes(c));
  return own.length ? own[0] : all.length === 1 ? all[0] : { $: "USD", "₹": "INR", "£": "GBP", "¥": "JPY" }[w] || USUAL[last] || "?";
}
/** Every amount in the text, with its place. */
export function amountsOf(text, mine) {
  return [...text.matchAll(AMOUNT)].flatMap((m) => {
    if (/^40[13]\s?[kb]$/i.test(m[0].trim())) return [];
    const [, before = "", digits, scale = "", after = ""] = m, n = numberOf(digits) * (SCALE[lower(scale)] || 1);
    if (!Number.isFinite(n) || n <= 0) return [];
    // A year, as in "rent in May 2025".
    if (/^20[0-4]\d$/.test(digits) && !before && !after && !scale && (!TOLD.test(text) || YEAR_AFTER.test(text.slice(0, m.index)))) return [];
    if (!before && !after && new RegExp(`^\\s*(?:of )?${MONTH}\\b`, "i").test(text.slice(m.index + m[0].length))) return [];
    // "Won 2000 in a raffle" is no Korean money.
    if (lower(before) === "won") return [{ n, code: "", said: m[0].slice(m[0].search(/\d/)), unit: "", at: m.index + m[0].search(/\d/), end: m.index + m[0].length }];
    const unit = before || after, typed = unit && WORDY.has(lower(unit)) && unit !== unit.toUpperCase() ? "" : unit;
    return [{ n, code: codeOf(typed, mine), said: m[0], unit: typed, at: m.index, end: m.index + (typed || !after ? m[0].length : m[0].length - after.length) }];
  });
}

/* ---------- Words ---------- */

/** Say nothing by themselves, wherever they stand. */
export const QUIET = new Set(`alhamdulillah mashallah inshallah a an the this that it its it's i i'm i've we we've me my mine our us you your he she they them his her their and also then so ok okay please pls plz kindly just now hey hi hello salam assalamualaikum thanks thank yes yeah oh um uh hmm well sorry actually actualy really only new another some more again extra
is was were be been am are has have had having will would can could did do does to for from in into on at of by with via using out off up down as there here again too one ones
card entry entries transaction transactions item line record daily barakah app money cash amount wallet account bank cost costs costing total worth about around roughly altogether each
today's yesterday's day date dated morning evening afternoon night days ago ~from ~to ~in don't didn't doesn't back over away sent went gone come came`.split(/\s+/));
/** A word that means something here, so it must never be hidden in a note. */
const MEANS_MORE = /^(?:x\d+|\d+x|if|unless|until|till|maybe|perhaps|or|not|never|every|each|per|monthly|weekly|yearly|daily|half|twice|double|split|percent|instead|except|without|than|rather|should|shall|might|tomorrow|next|budget|budgets|limit|goal|goals|target|repeat|repeats|repeating|recurring|remind|reminder|rename|all|everything|total|average|how|what|when|where|why|who|which|show|list|compare|rate|zakat due|left|owe|owes|debt|undo|move|change|delete|remove|edit|wallet|share|percentage|interest rate|forecast|plan|afford|save|saved|minus|less|more)$/i;

export const POLITE = /^\W*(?:(?:hey|hi|hello|salam|assalam\w*(?: alaikum)?|ok(?:ay)?|so|and|also|please|pls|barakah|um+|uh+|oh|thanks|quick question|one more thing|question)\b[\s,.!:-]*|(?:can|could|would|will) you\b\s*|(?:i|we) (?:want|need|would like|'d like) (?:you )?to\b\s*|(?:i'?d|we'?d) like (?:you )?to\b\s*|let'?s\s+|just\s+(?=(?:add|log|record|note|put|delete|remove|change)\b))+/i;
const ADDS = /\b(?:add|log|record|note(?: down)?|jot(?: down)?|write(?: down)?|enter|register|book|chuck in|put (?:in|down)|include)\b/i;
const DELETES = /\b(?:delete|remove|erase|scrap|bin|get rid of|take (?:out|off|away)|strike out|wipe|cancel)\b/i;
const EDITS = /\b(?:(?:was|were|is) (?:on\b|(?:\p{Sc}|\p{L}{1,3})? ?\d+)|change|fix|correct|edit|update|amend|adjust|set|make|move|shift|switch|recategori[sz]e|re-?file|file|put|should(?:'ve| have)? (?:be|been|say)|(?:is|was|were) (?:actually|really|supposed to be|meant to be)|actually|instead of|rather than|not \p{Sc}?\d+|wrong|mistake|typo|note)\b/iu;
const SPENT = /\b(?:spent|spend|paid|pay|bought|buy|cost(?:s|ed)?|gave|given|give|donated|ordered|grabbed|picked up|got (?:myself|us|me|the|some|a|an)|fill(?:ed)?(?: up)?|topped? up|treated|charged|blew|went on|settled|cleared|booked)\b/i;
const GOT = /\b(?:(?:gave|sent|gifted|transferred) (?:me|us)|got|received|receive|earned|earn|landed|came in|come in|credited|credit(?=ed)|paid me|paid us|was paid|been paid|got paid|deposited|sold|refunded|won|collected|returned|made|arrived|hit (?:my|the|our) account|dropped)\b/i;
const MOVES = /\b(?:move|moved|transfer|transferred|put|send|sent|shift|shifted|set aside|put aside|stash(?:ed)?|top(?:ped)? up|withdrew|withdraw|drew out|took out|take|took|deposit(?:ed)?|set\b.*\baside|saved?|invest(?:ed)?|pay(?: off| back)?|paid(?: off| back)?|repaid|repay|add|added|log|record)\b/i;
export const ASKS = /\?\s*$|^\W*(?:how|what|when|where|why|who|whose|which|whats|what's|is|are|am|was|were|do|does|did|should|shall|can i|can we|could i|could we|may i|will|would|if|suppose|imagine|show|list|compare|tell|suggest|recommend|summari[sz]e|give me|explain|calculate|forecast)\b|\b(?:how much|how many|how often|should (?:i|we)|can (?:i|we) afford|do (?:i|we) (?:have|need|still)|will (?:i|we)|what (?:if|happens|would)|is it|are we|am i)\b/i;
/** Words of a question or a plan that has no question word in it: "my petrol spending in May", "I want to save 9000". */
export const ABOUT = /\b(?:spendings?|expenses|expenditure|outgoings|versus|vs|against|between|compar\w+|biggest|highest|lowest|largest|average|avg|since|during|quarter|half|total (?:i|we|our|my|money|salary|income|amount|spent)|(?:sum|add) up|add together|chart|graph|plot|predict\w*|forecast\w*|estimat\w*|expected|projected|want to|would like to|(?:didn'?t|did not|never) (?:spend|buy|pay|get|receive)|left over|so far|based on|going by|on track|enough|normally|usually|in (?:q[1-4]|\d+ (?:months?|years?|weeks?))|by (?:20\d\d|the end|next))\b|^\W*(?:sum|total|(?:i |we )?save)\b/i;
const LATER = /\b(?:tomorrow|next (?:week|month|year)|from (?:next|january|february|march|april|may|june|july|august|september|october|november|december)|starting|going (?:up|down)|every|each (?:day|week|month|year)|monthly|weekly|yearly|annually|a month|per month)\b/i;
export const NOT_SAID = /\b(?:budgets?|limits?|goals?|targets?|exchange rate|interest rate|fx|zakat (?:rate|date|due)|nisab|password|passkey|people|member|role|owner|editor|viewer|contributor|household|fixed costs?|family (?:page|year\w*|ledger)|yearly page|backup|theme|language|notifications?|alerts?|net worth|categor(?:y|ies) (?:called|named|for)|reminders?|remind)\b/i;

/** Every wallet named in the text by its whole name, or after a word that leads to one. */
function walletsSaid(text, book) {
  const list = openWallets(book), found = [];
  let rest = text;
  const take = (at, length, wallets, lead, words) => { found.push({ wallets, lead, words, at }); rest = `${rest.slice(0, at)}${" ".repeat(length)}${rest.slice(at + length)}`; };
  // Whole names first, the longest one before others inside it.
  for (const w of [...list].sort((a, b) => b.name.length - a.name.length)) {
    const name = lower(w.name).trim();
    if (name.length < 2) continue;
    const m = lower(rest).match(new RegExp(`(?<![\\p{L}\\p{N}])(?:(from|out of|via|using|with|by|on|to|into|in|under|at|off)\\s+)?(?:(?:my|the|our)\\s+)?(${escaped(name)})(?:\\s+(?:wallet|account|card|bank))?(?![\\p{L}\\p{N}])(\\s+~(?:from|to|in))?`, "iu"));
    if (!m) continue;
    const same = list.filter((x) => lower(x.name).trim() === name);
    // "Coffee with cash" and a wallet called Gold: a plain word needs a lead, or it is what was bought.
    const plain = /^(?:cash|gold|silver|savings?|travel|house|car|food|home|gift|gifts|charity|school|health)$/i.test(name) && !m[1] && !m[3];
    if (plain) continue;
    take(m.index, m[0].length, same, (m[1] || m[3] || "").trim().replace("~", ""), w.name);
  }
  // Then part of a name, after a word that leads to a wallet: "from the credit card", "out of hsbc", "in savings".
  for (const m of [...rest.matchAll(/(?<![\p{L}\p{N}])(from|out of|via|using|with|by|on|to|into|in|off)\s+(?:(?:my|the|our)\s+)?/giu)]) {
    const start = m.index + m[0].length, words = [...rest.slice(start).split(/[,;!?]|\.(?=\s|$)/)[0].matchAll(/\S+/gu)].slice(0, 4);
    for (let k = words.length; k > 0; k -= 1) {
      const phrase = rest.slice(start, start + words[k - 1].index + words[k - 1][0].length), bare = phrase.replace(/\s+(?:wallet|account|card|bank)$/i, "");
      if (!phrase.trim() || /\d/.test(phrase)) continue;
      let fits = walletsNamed(phrase, list);
      if (!fits.length && bare !== phrase) fits = walletsNamed(bare, list);
      if (!fits.length || fits.length > 4) continue;
      take(m.index, start - m.index + phrase.length, fits, m[1].toLowerCase(), phrase);
      break;
    }
  }
  // "Maybank ~from" after a part of the name.
  for (const m of [...rest.matchAll(/(\S+(?:\s\S+)?)\s+~(from|to)(?=\s|$)/gu)]) for (const phrase of [m[1], m[1].split(" ").at(-1)]) {
    const fits = walletsNamed(phrase, list);
    if (fits.length && fits.length < 4) { const at = m.index + m[1].length - phrase.length; take(at, phrase.length + 1 + m[2].length + 1, fits, m[2], phrase); break; }
  }
  // "Paid cash", "cash ones": the payer said by its kind.
  const cash = rest.match(/\b(?:paid|pay|in|by|with|cash)\s+(?:(?:in|by|with)\s+)?cash\b|\bcash\b(?=\W*$)/i), coins = list.filter((w) => w.kind === "cash");
  if (cash && !found.length && coins.length) take(cash.index, cash[0].length, coins, "with", "cash");
  return { found: found.sort((a, b) => a.at - b.at), rest };
}

/** "Am 27.", "the 27th", "27/12", "28th dec": what `takeChangeDay` needs to see a day. */
const daysPlain = (text) => text.replace(/\b(yesterday|today)'?s\b/gi, "$1").replace(/\b(?:in|on|the)\s+(\d{1,2})\.(?=\s|$)/gi, "on the $1th").replace(/(?<!\p{Sc}|\d[.,]?)\b(\d{1,2})\. (?=(?:january|february|march|april|may|june|july|august|september|october|november|december)\b)/giu, "$1 ")
  .replace(/(?<!\b(?:on|from|for|of|dated|to)\s)\b(?:the )?(\d{1,2})(?:st|nd|rd|th)\b(?!\s+(?:of\s+)?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|birthday|floor|time|anniversary))/gi, (all, n, at, whole) => (/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)\w*\s+$/i.test(whole.slice(0, at)) ? all : `on the ${n}th`))
  .replace(/\bto the (\d{1,2})(?:st|nd|rd|th)\b/gi, "to on the $1th").replace(/\bon on the\b/gi, "on the");
const MONTH = `(?:${MONTHS.join("|")}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)`;
export function dayIn(text, today) {
  const plain = daysPlain(text), dotted = [...plain.matchAll(/(?<![\d.,])(?:on )?(\d{1,2})([./])(\d{1,2})(?:\2(\d{2,4}))?(?![\d.,])/gi)].find((x) => x[2] === "/" || x[4]);
  const found = takeChangeDay(plain, today);
  if (found.day) return found;
  if (dotted && Number(dotted[3]) <= 12 && (dotted[2] === "/" || dotted[4])) {
    const [y] = partsOf(today), year = dotted[4] ? Number(dotted[4]) + (dotted[4].length === 2 ? 2000 : 0) : y, day = validDay(year, Number(dotted[3]), Number(dotted[1]));
    if (day) return { day: day > today && !dotted[4] ? validDay(y - 1, Number(dotted[3]), Number(dotted[1])) : day, rest: plain.replace(dotted[0], " ") };
  }
  return { day: "", rest: plain };
}

/** Words left once everything known was taken out. */
const wordsLeft = (text) => (sameLetters(text).match(/[\p{L}\p{M}\p{N}][\p{L}\p{M}\p{N}'&.-]*[\p{L}\p{M}\p{N}]|[\p{L}\p{M}\p{N}]|~\w+/gu) || []);
const quiet = (w) => QUIET.has(w.toLowerCase());
/** The words in one row, without the quiet ones at either end. */
function named(text) {
  const all = wordsLeft(text);
  while (all.length && quiet(all[0])) all.shift();
  while (all.length && quiet(all.at(-1))) all.pop();
  return all.filter((w) => !w.startsWith("~"));
}

const stem = (w) => lower(w).replace(/'s$/, "").replace(/(?:ies)$/, "y").replace(/(?<=\p{L}{3})s$/u, "");
/* ---------- Which entry is meant ---------- */

/** The entries that fit what was said about one: its own words, or its category, and any day, month or amount. */
export function entriesSaid(words, { book, day = "", month = "", amount = 0, wallet = null }) {
  const said = words.map(stem).filter((w) => !quiet(w) && !/^(?:last|latest|recent|first|expense|income|spending|payment|purchase|bill|thing|stuff|visit|trip|run|order|fee)$/.test(w));
  const inTime = book.entries.filter((e) => (!day || e.date === day) && (!month || (month.start ? e.date >= month.start && e.date <= month.end : e.date.startsWith(month))) && (!amount || Math.abs(e.amount - amount) < 0.005) && (!wallet || e.wallet === wallet || e.to === wallet));
  if (!said.length) return day || amount ? inTime : [];
  const has = (text) => { const t = String(text || "").split(/[\s/&,-]+/).map(stem).filter(Boolean); return said.every((w) => t.some((x) => x === w || (w.length > 4 && x.length > 4 && isTypo(w, x)))); };
  // "The 11.11 Shopee one": a day, or a part of its name.
  if (!inTime.length && Number.isFinite(amount) && amount % 1 && amount < 32) {
    const at = String(amount).split("."), md = `${at[1].padStart(2, "0")}-${at[0].padStart(2, "0")}`, named = book.entries.filter((e) => has(e.note) && (e.note.includes(String(amount)) || e.date.slice(5) === md));
    if (named.length) return named;
  }
  // "Rent" is the category before it is a word in "Shop rent", which is income.
  const kind = book.categories.filter((c) => { const t = c.name.split(/[\s&,/-]+/).map(stem).filter(Boolean); return t.length === said.length && t.every((w) => said.includes(w)); }).map((c) => c.id), ofKind = kind.length ? inTime.filter((e) => kind.includes(e.category)) : [];
  if (ofKind.length) return ofKind;
  const byNote = inTime.filter((e) => has(e.note));
  if (byNote.length) return byNote;
  const both = inTime.filter((e) => { const c = categoryOf(book, e.category); return has(`${e.note || ""} ${c?.name || ""} ${MEANS[e.category] || ""} ${walletOf(book, e.to)?.name || ""}`); });
  return both;
}
const describe = (book, e) => `${titleOf(book, e)}, ${moneyText(walletOf(book, e.wallet)?.currency, e.amount)}, ${dayName(e.date)}`;

/** The month of "this month", "last month" or "in November", with the text without it. */
function monthIn(text, today) {
  const [y, m] = partsOf(today), key = (yy, mm) => `${yy}-${String(mm).padStart(2, "0")}`;
  let hit = text.match(/\b(?:in |for |from )?(this|last) week(?:'s)?\b/i);
  if (hit) return { month: hit[1].toLowerCase() === "this" ? { start: addDays(today, -6), end: today } : { start: addDays(today, -13), end: addDays(today, -1) }, rest: text.replace(hit[0], " ") };
  hit = text.match(/\b(?:in |for |from )?this month(?:'s)?\b/i);
  if (hit) return { month: key(y, m), rest: text.replace(hit[0], " ") };
  hit = text.match(/\b(?:in |for |from )?last month(?:'s)?\b/i);
  if (hit) return { month: m === 1 ? key(y - 1, 12) : key(y, m - 1), rest: text.replace(hit[0], " ") };
  hit = text.match(/\b(?:in |for |from )?(this|last) year(?:'s)?\b/i);
  if (hit) return { month: String(hit[1].toLowerCase() === "this" ? y : y - 1), rest: text.replace(hit[0], " ") };
  hit = text.match(new RegExp(`\\b(?:in|for|from|of)?\\s*(${MONTHS.join("|")})(?:'s)?(?: (20\\d\\d))?\\b(?!\\s+\\d)`, "i"));
  if (hit && !(hit[1].toLowerCase() === "may" && !/\b(?:in|for|from|of)\s+may\b/i.test(hit[0]))) { const at = MONTHS.indexOf(hit[1].toLowerCase()) + 1; return { month: key(hit[2] ? Number(hit[2]) : at > m ? y - 1 : y, at), rest: text.replace(hit[0], " ") }; }
  return { month: "", rest: text };
}

const ask = (message, choices = [], found = false) => ({ ask: message, choices, found });

/* ---------- Things a card can't do, each with the place where it is done ---------- */

/** A payment that was made, even for what repeats: "paid the Netflix bill 12.99 yesterday". Not a new price, and nothing to stop. */
const ALREADY_PAID = /\b(?:paid|spent|settled|came out|went out|was taken|got charged|(?:was|been|were) charged|charged me|gave|sent|cost me)\b/i;
const FROM_NOW_ON = /\b(?:from (?:now|next|january|february|march|april|may|june|july|august|september|october|november|december)|starting|start(?:s)? (?:on|from)|going (?:up|down)|goes (?:up|down)|new price|(?:every|each) (?:\w+ )?(?:month|week|year|day)|set up|cancel|stop|end|repeat\w*|recurring|will be|is now|change)\b/i;
export const paidAlready = (text) => ALREADY_PAID.test(text) && /\d/.test(text) && !FROM_NOW_ON.test(text) && !/\bto be paid\b|\bnot paid\b|\bunpaid\b/i.test(text);

/** @returns {string} where to do it, or "" */
export function whereElse(text, book) {
  const t = lower(text), tells = !ASKS.test(text.replace(POLITE, "")) && !/\bhow\b|\bif\b|\bwhen (?:are|is|will)\b/i.test(text);
  if (!tells || paidAlready(text)) return "";
  const REPEATING = "open **Daily tools › Repeating** (on an iPhone, Daily tools is behind your profile button at the top)";
  const bill = (book?.bills || []).find((b) => { const name = lower(titleOf(book, b)); return name.length > 2 && new RegExp(`(?<![\\p{L}\\p{N}])${escaped(name)}(?![\\p{L}\\p{N}])`, "u").test(t); });
  if (/\b(?:cancel|stop|end|delete|remove|drop)\b/.test(t) && (/\b(?:bill|subscription|repeating|recurring|standing order|membership)\b/.test(t) || (bill && /\b(?:cancel|stop|end)\b/.test(t)))) return `I can't stop a repeating bill from here. To stop ${bill ? `**${titleOf(book, bill)}** (${moneyText(walletOf(book, bill.wallet)?.currency, bill.amount)})` : "one"}, ${REPEATING}, open it and choose **Stop**. What it has already added stays. The company itself still has to be told.`;
  if (bill && /\b(?:going (?:up|down)|goes (?:up|down)|bill|from (?:next|january|february|march|april|may|june|july|august|september|october|november|december)|every month|new price|price)\b/.test(t) && /\d/.test(t)) return `**${titleOf(book, bill)}** repeats by itself at ${moneyText(walletOf(book, bill.wallet)?.currency, bill.amount)}, next on ${dayName(bill.next)}. I can't change a repeating bill from here: ${REPEATING}, open it, type the new amount and save. What it has already added stays as it was.`;
  if (/\b(?:every|each|per|a) (?:month|week|year|day)\b|\b(?:monthly|weekly|yearly|annual|recurring|repeating)\b/.test(t) && /\d/.test(t.replace(/\b20\d\d\b/g, "")) && !/\b(?:avg|average|typical|usual)\b/.test(t) && /\b(?:add|log|record|set up|create|start|starting|take|pay|bill|payment|record)\b/.test(t) && !/\b(?:save|saving|budget|goal|spend|limit|put aside|set aside)\b/.test(t)) return `I add one payment at a time, not one that repeats. To make it repeat, open Daily, choose **+**, fill it in with the day it starts, and choose how often under **Repeat**. It is then added by itself each time.`;
  if (/\b(?:goal|target)\b/.test(t) && /\d/.test(t) && /\b(?:should be|make|change|set|raise|lower|increase|reduce|now|to)\b/.test(t) && !/\b(?:save|by (?:january|february|march|april|may|june|july|august|september|october|november|december|20\d\d)|how|month)\b/.test(t)) {
    const goals = openWallets(book).filter((w) => w.goal > 0), about = goals.find((w) => tokens(w.name).some((x) => x.length > 3 && tokens(t).includes(x)));
    return `I can't change a goal from here.${about ? ` **${about.name}** has a goal of ${moneyText(about.currency, about.goal)} now.` : ""} Open **Daily › Wallets**, open ${about ? "that wallet" : "the wallet you save in"}, choose **Edit** and type the new amount under **Goal**.`;
  }
  const wallet = /\b(?:delete|remove|close|archive|get rid of)\b/.test(t) && openWallets(book).find((w) => new RegExp(`(?<![\\p{L}])${escaped(lower(w.name))} (?:wallet|account|pot)\\b`, "u").test(t));
  if (wallet) return `I can't take a wallet away from here. Open **Daily › Wallets**, open **${wallet.name}** and choose **Edit**. **Archive** hides it and keeps its history; **Delete wallet** removes it.`;
  if (/\b(?:rename|call)\b/.test(t) && (/\bwallet|account\b/.test(t) || openWallets(book).some((w) => lower(w.name).length > 2 && t.includes(lower(w.name))))) return "I can't rename a wallet from here. Open **Daily › Wallets**, open the wallet, choose **Edit**, type the new name and save. Its transactions stay in it.";
  if (/\b(?:new|add|create|open|make|set up|another)\b.*\b(?:wallet|account)\b|\bwallet (?:for|called|named)\b/.test(t) && !(/\d/.test(t) ? /\b(?:from|with|out of|using|via|into|to|on|in) (?:(?:my|the|our|his|her) )?(?:[\p{L}'-]+ ){0,3}(?:accounts?|wallets?)\b/u : /\b(?:from|with) (?:my |the )?(?:new )?(?:account|wallet)\b/).test(t)) return "I can't make a wallet from here. Open **Daily › Wallets** and choose **Add a wallet**: give it a name, its kind and currency, and type what is in it now as the balance.";
  if (/^\W*split\b/.test(t) && /\d/.test(t)) return "I change one thing at a time, so I can't split a transaction into two from here. Open it in Daily and change its amount to the first part, then add the rest as a new one with the same day and wallet. Or tell me the two steps one after another.";
  if (/^\W*(?:please )?(?:rename|recolou?r|hide)\b.*\bcategor/.test(t)) return "I can't change a category from here. Open **Daily tools › Categories**, open it, change it and save. Its transactions stay in it.";
  return "";
}

/* ---------- Reading ---------- */

/**
 * @param {string} message
 * @param {{ book: object, today: string }} known
 * @returns {null | { ask: string, choices: string[] } | { action: "add" | "edit" | "delete", payload: object, note?: string }}
 */
export function readChangeSaid(message, { book, today }) {
  if (!book?.wallets?.length) return null;
  const typed = String(message || "").replace(/\bam (\d{1,2})\.(?!\d)/gi, "on the $1th").replace(/\s+/g, " ").trim().slice(0, 500);
  const names = [...openWallets(book).map((w) => w.name), ...openWallets(book).flatMap((w) => w.name.split(" ")).filter((w) => w.length > 3), ...new Set(book.entries.map((e) => e.note).filter(Boolean))];
  const plain = inEverydayEnglish(typed);
  let text = withNames(plain.text, names).replace(/^(.+?) ~to (.*?\S) change$/, "change $1 to $2").replace(POLITE, "").replace(/^\W*(?:i think|i guess|i believe|i'm pretty sure)(?: that)?\s+(?=(?:i|we)\b)/i, "").replace(/^\W*(?:roughly|approximately|about|around)\s+(?=(?:how|what|when)\b)/i, "").replace(/[\s.!]+$/, "").trim();
  if (!text || ASKS.test(text) || (plain.language && /\bhow much\b|\bwhen\b|\bwhich\b/i.test(text))) return null;
  if (!/\d/.test(text)) text = digitsFromSpokenNumbers(text);
  const mine = [...new Set(openWallets(book).map((w) => w.currency))], known = { book, today, mine, foreign: Boolean(plain.language) };
  // "Took 80 out of the cash machine": it went into the cash wallet.
  const coins = openWallets(book).filter((w) => w.kind === "cash");
  if (coins.length === 1) text = text.replace(/\b(?:out of|from|at) (?:the |an? )?(?:cash ?(?:machine|point)|atm|hole in the wall)\b/i, `to ${coins[0].name}`);
  // What gold or a fund is worth now is not the amount of an entry.
  if (/\bvalue\b/i.test(text) && openWallets(book).some((w) => GROWS.includes(w.kind) && lower(w.name).split(" ").some((x) => x.length > 2 && lower(text).includes(x)))) return null;
  if (NOT_SAID.test(text) || (/\b(?:all|everything|every)\b/i.test(text) && DELETES.test(text))) return null;
  return readDelete(text, known) || readEdit(text, known) || readAdd(text, known, message);
}

/** Which one of several, asked with the newest three as buttons. */
function whichOne(list, words, make, book) {
  const newest = [...list].sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3);
  return ask(`Which ${words ? quoted(words) : "one"} do you mean? I found ${list.length}. The latest are:\n${newest.map((e) => `- ${describe(book, e)}`).join("\n")}\n\nTell me its day or its amount.`, newest.map(make), true);
}
/** One entry, or the question that finds it. `latest` says that the newest was asked for. */
function find(words, hints, make) {
  const { book, latest } = hints, said = words.join(" "), list = entriesSaid(words, hints).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  if (latest && !words.filter((w) => !/^(?:last|latest|most|recent|expense|transaction|one|payment|purchase)$/i.test(w)).length) {
    const all = book.entries.filter((e) => e.date <= hints.today && (!/\bincome\b/i.test(said) || e.type === "income") && (!/\b(?:expense|payment|purchase)\b/i.test(said) || e.type === "expense")).sort((a, b) => (a.date < b.date ? 1 : -1));
    if (all.length > 1 && all[0].date === all[1].date) return whichOne(all.filter((e) => e.date === all[0].date), "", make, book);
    return all.length ? { entry: all[0] } : ask("There is nothing in your Daily yet.");
  }
  if (!list.length) return null;
  if (list.length === 1) return { entry: list[0] };
  if (latest && list[0].date > list[1].date) return { entry: list[0] };
  return whichOne(list, said, make, book);
}
const nothing = (words, { day, amount, book, today }) => ask(`I can't find ${words.length ? quoted(words.join(" ")) : "that one"}${amount ? ` of ${amount}` : ""}${day ? ` on ${dayName(day)}` : ""} in your Daily, so I haven't made a card. Your latest are:\n${[...book.entries].filter((e) => e.date <= today).sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 3).map((e) => `- ${describe(book, e)}`).join("\n")}\n\nTell me its name as it is there, its day or its amount.`);

const LATEST = /\b(?:(?:my|the|our) )?(?:very )?(?:last|latest|most recent)\b(?! (?:week|month|year|january|february|march|april|may|june|july|august|september|october|november|december|night|sunday|monday|tuesday|wednesday|thursday|friday|saturday))/i;
const CORRECTING = /\b(?:change|fix|correct|edit|update|amend|adjust|please|it|should be|entry|transaction|the|my|our|was|were|a|mistake|wrong|typo)\b/gi;

function readDelete(text, { book, today, mine }) {
  const never = /\b(?:i|we) (?:didn'?t|did not|never) (?:actually )?(?:go|went|buy|bought|pay|paid|take|took|get|got|have|had|order|ordered|do|did|spend|spent|end up)\b|\b(?:never happened|didn'?t happen|was (?:a )?(?:duplicate|refused|cancelled|declined)|(?:added|entered|logged|in there|it'?s in) twice|by mistake)\b/i;
  const asks = DELETES.test(text) && !/\b(?:remove|take|delete|cancel) .*\b(?:bill|subscription)\b/i.test(text);
  if (!asks || /\b(?:took|take|taken) (?:out|off)\b.*\bfrom\b/i.test(text) && /\d/.test(text)) return null;
  // Money taken out of a pot is a transfer, and "remove 20 from groceries" is no entry.
  // ", it never arrived": why, which finds nothing.
  text = text.replace(/\s*(?:,|;|\bbecause\b|\bsince\b|\bas\b)\s*(?:because |since |as )?(?:it|i|we|they|he|she|that)\b.*$/i, (why, at) => (DELETES.test(text.slice(0, at)) ? "" : why));
  const latest = LATEST.test(text), about = text.replace(never, " ").replace(DELETES, " ").replace(/\b(?:to|it|that|so|because|entry|please|from (?:my |the )?(?:list|daily|records?|book)|twice|duplicate|one of (?:the|them))\b/gi, " ").replace(LATEST, " ");
  const when = dayIn(about, today), month = when.day ? { month: "", rest: when.rest } : monthIn(when.rest, today), amounts = amountsOf(month.rest, mine);
  if (amounts.length > 1) return null;
  let rest = month.rest;
  for (const a of amounts) rest = `${rest.slice(0, a.at)} ${rest.slice(a.end)}`;
  const words = named(rest), hints = { book, today, day: when.day, month: month.month, amount: amounts[0]?.n || 0, latest };
  if (!words.length && !when.day && !amounts.length && !latest) return null;
  if (words.some((w) => /^(?:if|unless|or|maybe|budget|goal|wallet|category)$/i.test(w))) return null;
  const got = find(words, hints, (e) => `Delete ${titleOf(book, e)} ${e.amount} of ${dayName(e.date)}`) || nothing(words, hints);
  return got.entry ? { action: "delete", payload: { id: got.entry.id } } : got;
}

/** A category said by its whole name or by an everyday word for it. */
function categorySaid(text, book, type) {
  const said = lower(text).replace(/^(?:the|my|our|a|an)\s+/, "").replace(/\s+(?:category|instead|please|then)$/g, "").trim(), flow = { expense: "expense", income: "income", transfer: "savings" }[type];
  const list = openCategories(book).filter((c) => book.groups.find((g) => g.id === c.group)?.type === flow), same = (a, b) => { const [x, y] = [a, b].map((t) => String(t).split(/[\s&,/-]+/).map(stem).filter(Boolean).join(" ")); return x === y; };
  const exact = list.filter((c) => same(c.name, said));
  if (exact.length) return exact[0];
  const words = said.split(/\s+/).map(stem), meant = words.length <= 2 ? list.filter((c) => words.every((w) => `${c.name.toLowerCase()} ${MEANS[c.id] || ""}`.split(" ").map(stem).includes(w))) : [];
  return meant.length === 1 ? meant[0] : EATING.test(said) ? list.find((c) => c.id === "restaurant") || null : null;
}
const EATING = /^(?:eating out|eat(?:ing)? outside|dining(?: out)?|restaurants?)$/i;

function readEdit(text, { book, today, mine }) {
  if (!EDITS.test(text) && !/\b(?:was|were|is|should be)\b.*\bnot\b/i.test(text)) return null;
  if (/^\W*(?:put|move|transfer|shift)\b/i.test(text) && /\d/.test(text) && walletsSaid(text, book).found.length > 1) return null;
  const latest = LATEST.test(text), clean = text.replace(LATEST, " ").replace(/\bfix (?:it|that|this)\b|\b(?:please|pls) (?:fix|correct|change)\b\W*$/gi, " ").replace(/[,;]\s*$/, "");
  const again = (tail) => (e) => `Change ${titleOf(book, e)} ${e.amount} of ${dayName(e.date)} ${tail}`;
  /** The target of a change, from the words before it. */
  const target = (said, more, make) => {
    const when = dayIn(said, today), month = when.day ? { month: "", rest: when.rest } : monthIn(when.rest, today), amounts = amountsOf(month.rest, mine);
    let rest = month.rest;
    for (const a of [...amounts].reverse()) rest = `${rest.slice(0, a.at)} ${rest.slice(a.end)}`;
    const words = named(rest.replace(CORRECTING, " ").replace(/\b(?:move|put|shift|file|recategori[sz]e|switch|set|make|mark|dated?|amount|category|note|on|of|from|for|under|as|to|be|say|thing)\b/gi, " "));
    const hints = { book, today, latest, day: when.day, month: month.month, amount: more?.amount ?? amounts[0]?.n ?? 0, ...(more?.day ? { day: more.day } : {}), ...(more?.month ? { month: more.month } : {}) };
    if (!words.length && !hints.day && !hints.amount && !latest) return ask("Which one should I change? Tell me its name, its day or its amount.");
    return find(words, hints, make) || (words.length || hints.day ? nothing(words, hints) : ask("Which one should I change? Tell me its name, its day or its amount."));
  };
  const done = (got, changes) => {
    if (!got.entry) return got;
    const e = got.entry, real = Object.fromEntries(Object.entries(changes(e)).filter(([k, v]) => v !== undefined && v !== e[k]));
    return Object.keys(real).length ? { action: "edit", payload: { id: e.id, ...real } } : ask(`${describe(book, e)} already says that, so there is nothing to change.`);
  };
  /** A name that is there only once: "boiler service was 6200" may put it right or be a new one. */
  const once = (said) => { const words = named(dayless(said, today).replace(AMOUNT, " ").replace(/\b(?:was|were|is)\b/gi, " ")); return words.length > 0 && entriesSaid(words, { book }).length === 1; };
  const newOrOld = (e, right) => ask(`Is that a new one, or should I correct ${describe(book, e)}?`, [`Change ${titleOf(book, e)} ${e.amount} of ${dayName(e.date)} to ${right.said.trim()}`, `Add ${right.said.trim()} for ${titleOf(book, e)} today`], true);
  let m;

  // "The note on my last fuel should say Shell".
  if ((m = clean.match(/^\W*(?:change |edit |set )?(?:the )?(?:note|description|name|label) (?:on|of|for) (.+?) (?:should (?:say|be|read)|to(?: say| read| be)?|says|as) (.+)$/i))) {
    const note = m[2].replace(/^["“']|["”']$/g, "").replace(/ (?:not|instead of) .+$/i, "").trim();
    return done(target(m[1], null, again(`note to ${note}`)), () => ({ note: capital(note).slice(0, 200) }));
  }
  // What category it belongs in.
  m = clean.match(/^(.*?)\b(?:should(?:'ve| have)? (?:be|been|go)(?: (?:in|under|into|filed under|counted as))?|(?:belongs?|goes) (?:in|under|to)|(?:is|was|are|were)(?: really| actually)?(?: under| in| for)?|to|under|as|in|into)\s+(?:the )?([\p{L}][\p{L} &'-]*?)(?:\s*,?\s*(?:not|instead of|rather than)\s+(?:under |in |as )?([\p{L}][\p{L} &'-]*?))?[\s.!]*$/iu);
  if (m && !/\d/.test(m[2])) {
    for (const type of ["expense", "income"]) {
      const to = categorySaid(m[2], book, type), was = m[3] ? categorySaid(m[3], book, type) : null;
      if (!to || (m[3] && !was) || !m[1].trim()) continue;
      const got = target(m[1], null, again(`to ${to.name}`));
      if (got.entry && got.entry.type !== type) continue;
      // Two of them, and only one is in the category it should leave.
      return done(got, () => ({ category: to.id }));
    }
  }
  // Which wallet paid.
  const wallets = walletsSaid(clean, book).found;
  if (wallets.length && !amountsOf(dayIn(clean, today).rest, mine).length && /\b(?:not|instead of|wrong|should be|change|move|switch|was paid|paid)\b/i.test(clean) && /\b(?:from|with|on|to|by)\b/i.test(clean)) {
    const right = wallets.find((w) => !/\b(?:not|instead of)\s+(?:\w+ ){0,2}$/i.test(clean.slice(0, w.at))) || wallets[0], bare = walletsSaid(clean, book).rest.replace(/\b(?:not|instead of|paid|wallet|account)\b/gi, " ");
    if (right.wallets.length === 1) {
      const got = target(bare, null, again(`to wallet ${right.wallets[0].name}`));
      if (got.entry && walletOf(book, got.entry.wallet)?.currency !== right.wallets[0].currency) return ask(`${describe(book, got.entry)} is in ${walletOf(book, got.entry.wallet)?.name}, and ${right.wallets[0].name} keeps other money. Delete it and add it again with that wallet and the amount in its money.`);
      if (got.entry) return done(got, () => ({ wallet: right.wallets[0].id }));
    }
  }
  // Another day: "move the Shopee one to the 12th", "the haircut was on Friday, not Saturday".
  const all = amountsOf(dayless(clean, today), mine);
  if (DATED(clean) && (!all.length || /\bmove|shift|date\b/i.test(clean))) {
    const spot = [...clean.matchAll(/\b(?:to|on|was|is|be|been|actually|not)\b/gi)].map((x) => x.index), at = spot.map((i) => ({ i, before: clean.slice(0, i), after: clean.slice(i).replace(/^(?:to|was|is|be|been|actually|on)\s+(?=on\b|the\b|yesterday|today|\d|\p{L})/iu, "on ").replace(/^on on\b/i, "on") })).filter((x) => x.before.trim());
    for (const { before, after } of at) {
      if (/^not\b/i.test(after)) continue;
      const [first, second = ""] = after.split(/,?\s*\b(?:not|instead of|rather than)\b/i), day = dayIn(first.replace(/^on (?=yesterday|today|the day before)/i, ""), today);
      if (!day.day || named(day.rest.replace(/\b(?:actually|really|please)\b/gi, " ")).length) continue;
      const old = second ? dayIn(` on ${second}`.replace(/on\s+(?:on|the day|yesterday|today)/i, (x) => x.replace(/^on\s+/, "")), today).day : "";
      const got = target(before.replace(/\b(?:was|is|should|happened|were|move|change|the date of|date|not)\b/gi, " "), old ? { day: old } : null, again(`to ${dayName(day.day)}`));
      if (got.entry && day.day > today) return ask(`${dayName(day.day)} has not come yet. Which day was ${titleOf(book, got.entry)}?`);
      // "The 12th" of an entry in November is in November.
      return done(got, (e) => { const bare = !new RegExp(MONTH, "i").test(first) && /\b(\d{1,2})(?:st|nd|rd|th)?\b/.exec(first)?.[1], [y, mo] = partsOf(e.date), same = bare && !/\b(?:yesterday|today|ago|\w+day)\b|\//i.test(first) ? validDay(y, mo, Number(bare)) : ""; return { date: same && same <= today ? same : day.day }; });
    }
  }
  // Another amount.
  if (all.length && all.length <= 2) {
    const body = dayless(clean, today), minus = body.match(/\b(?:not|instead of|rather than|from)\s+(?=[^\d]{0,6}\d)/i), old = all.length === 2 ? (minus ? all.find((a) => a.at >= minus.index) : all[0]) : null, right = all.find((a) => a !== old);
    if (!right || (all.length === 1 && minus && !/^from/i.test(minus[0]))) return null;
    const lead = body.slice(0, right.at);
    // "Put 200 in the pot" and "set 300 for food" are no corrections: the new amount follows a word that says so.
    if (!/\b(?:to|was|were|is|be|been|actually|really|only|it's|cost|make (?:it|that)|=|for|not|instead of|rather than)\s*(?:\p{Sc}|rm|rs)?\s*$/iu.test(lead) && !(old && minus) && !/\b(?:actually|correct|fix|wrong)\b/i.test(body)) return null;
    // "Shoppers on the 20th was 48" puts one right when it is there; "lunch was 48" is a new one.
    const told = /\b(?:not|actually|should|change|fix|correct|instead|update|edit|amend|adjust|wrong|really|make)\b/i.test(body), certain = latest || DATED(clean) || monthIn(clean, today).month || /\bthis year\b|^\W*the\b/i.test(clean);
    if (!told && (!certain && (!once(clean) || /\b(?:today|yesterday|tonight)\b/i.test(clean)))) return null;
    let rest = clean;
    for (const a of all) rest = rest.replace(a.said, " ");
    rest = rest.replace(/\b(?:not|instead of|rather than|actually|really|only|cost|make|total)\b/gi, " ");
    const got = target(rest.replace(/\bthis year\b/gi, " "), { amount: old?.n || 0, ...(/\bthis year\b/i.test(rest) ? { month: today.slice(0, 4) } : {}) }, again(`to ${right.said.trim()}`));
    if (!told && got.entry && !certain) return newOrOld(got.entry, right);
    if (!told && !got.entry && !got.choices?.length) return null;
    if (got.entry) {
      const wallet = walletOf(book, got.entry.wallet);
      if (right.code && right.code !== wallet?.currency) return ask(`${titleOf(book, got.entry)} is in ${wallet?.name}, which keeps ${MONEY.get(wallet?.currency)?.name}s. How much was it in that money?`);
    }
    return done(got, (e) => ({ amount: coins(walletOf(book, e.wallet)?.currency ?? "USD", right.n) }));
  }
  return null;
}
const DATED = (text) => new RegExp(`\\b(?:yesterday|today|the day before|\\d{1,2}(?:st|nd|rd|th)|(?:sun|mon|tues|wednes|thurs|fri|satur)day|${MONTH} \\d{1,2}|\\d{1,2} ${MONTH}|\\d{1,2}/\\d{1,2})\\b`, "i").test(text);
/** The text with the days in it blanked, so that their numbers are no amounts. */
function dayless(text, today) {
  let out = daysPlain(text);
  for (let i = 0; i < 3; i += 1) { const found = dayIn(out, today); if (!found.day) break; out = found.rest; }
  return out;
}

/** Everyday words the usual list of a category does not have. */
const ALSO_FOR = { utilities: /\b(?:gas|heating|council) bill\b|\bheating\b/i, gifts: /\b(?:birthday|wedding|eid) (?:present|gift)\b|\bpresent for\b|\bbouquet\b/i, groceries: /\b(?:vegetables?|fruit|bread|eggs|meat|butcher|bakery|rice|flour)\b/i, clothes: /\b(?:trainers|sneakers|boots|jacket|coat|jeans|hijab|abaya|kurta|socks|shoes)\b/i, health: /\b(?:clinic|chemist|physio|optician|glasses|vitamins|tablets)\b/i, transit: /\b(?:tram|bus (?:card|pass|fare)|metro card|train ticket|travel card)\b/i, repairs: /\b(?:plumber|electrician|repair|mechanic)\b/i, restaurant: /\b(?:burger|kebab|shawarma|sushi|noodles|sandwich)\b/i };
const ONLY_IN = new Set(["salary", "bonus", "cashback", "interest", "dividends", "refund", "profit", "received"]);
/** Words that show income without any verb. */
const INCOME = /\b(?:salary|wages?|pay ?che(?:ck|que)|payday|bonus|refund|cash ?back|dividends?|pension|stipend|freelance|commission|tips|overtime|side job)\b/i;

/** Words of a time. One that is still there when the day has been read was not understood, and never becomes part of a note. */
const OF_TIME = /^(?:last|past|previous|prev|ago|this|coming|days?|weeks?|months?|years?|weekends?|fortnight|jan(?:uary)?|feb(?:ruary)?|march|apr(?:il)?|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?|mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs|rsday)?|fri(?:day)?|saturday|sunday|\d{1,2}(?:st|nd|rd|th)|before|after|since|jummah|same|again|يوم|یوم|دن|दिन|महीने|مهینے|شهر)$/iu;
/** "Don't add 60 for lunch": what must not be done, so nothing is made of it. */
/** "Top 3 things I spent on" asks for a list. The number is no amount. */
const LISTS = /^\W*(?:show |list |give me |what (?:are|were) )*(?:me )?(?:the |my |our )*(?:top|biggest|largest|last|latest) \d{1,2}\b|\b\d{1,2} (?:things|places|shops|biggest|largest) (?:that )?(?:i|we) (?:spen[dt]|bought|buy|went)\b/i;
const NOT_THIS = /^\W*(?:i |we )?(?:please )?(?:don'?t|do not|dont|didn'?t|did not|never|no need to|not)\b/i;
const MONTH_WORD = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
function readAdd(text, { book, today, mine, foreign }, message) {
  text = text.replace(/(?<=\p{L}|\d)\s+(?:on )?(mon|tue|wed|thu|fri|sat|sun)$/iu, (m, d) => ` on ${{ mon: "monday", tue: "tuesday", wed: "wednesday", thu: "thursday", fri: "friday", sat: "saturday", sun: "sunday" }[d.toLowerCase()]}`);
  const when = dayIn(text, today), all = amountsOf(when.rest, mine);
  if (!all.length) return null;
  const verb = ADDS.test(text) || SPENT.test(text) || GOT.test(text);
  if (/^\W*(?:please )?(?:don'?t|do not|dont|no need to|never) (?:add|log|record|note|put|enter|save|move|transfer|include)\b/i.test(text)) return ask("All right, nothing was added. To add something, say how much and what it was for.");
  if (NOT_THIS.test(text) || LISTS.test(text)) return null;
  if (/\b(?:the other|one|some|in the) (?:day|night|week|month)\b|\b(?:recently|a while (?:ago|back)|a few days ago)\b/i.test(text)) return ask(`Which day was it? Say the whole thing again with one day, such as “yesterday”, “on Monday” or “on ${dayName(today)}”.`);
  // Bought for one day of the year that repeats, or for some months: not one payment.
  if (/\bfrom (?:the )?\d{1,2}(?:st|nd|rd|th)? \p{L}+|\bfrom (?:the )?1st\b/iu.test(message) && /\b(?:rent|bill|subscription|membership|salary)\b/i.test(text)) return ask("Is that one payment, or does it repeat from then? I add one at a time: give me the day it was paid. For one that repeats, open Daily, choose **+** and set **Repeat**.");
  // "Faisal paid back 50" is his money coming in, or theirs going out to him: not known, so asked.
  const giver = text.match(/^\W*(\p{L}+) (?:has |just )?(?:paid|gave|sent|returned) (?:me |us )?(?:back\b|\p{Sc}?[\d.,]+ back\b)/iu)?.[1];
  if (giver && !/^(?:i|we)$/i.test(giver)) return ask(`Did ${capital(giver)} give the ${all[0].said.trim()} back to you? Then say which wallet it came into, such as “received ${all[0].said.trim()} from ${capital(giver)} in ${openWallets(book).find((w) => w.id === book.settings.wallet)?.name || openWallets(book)[0].name}”.`);
  if (LATER.test(text) || ABOUT.test(text) || /%|\bpercent\b|\bfor (?:\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|some|a few|several) (?:years?|months?|weeks?)\b|\b(?:say|if) (?:i|we)\b|\bgive up\b/i.test(text)) return null;
  // Shares and investments are for the steps that know which wallet they go to; so is buying what a wallet of theirs holds.
  if (/\b(?:invest(?:ed|ing|ments?)?|shares|stocks?)\b/i.test(text) || (/\b(?:bought|buy|buying|purchased?)\b/i.test(text) && openWallets(book).some((w) => ["investing", "retirement"].includes(w.kind) && !/\b\d+(?:[.,]\d+)?\s?(?:g|gm|grams?|kg|tolas?)\b/i.test(text) && new RegExp(`\\b(?:bought|buy|buying|purchased?) (?:some |more )?${w.name.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i").test(text)))) return null;
  // "Groceries over 1500 this year" and "100 pounds in naira" ask something.
  if (/\b(?:over|above|under|below|more than|less than|at least)\s+\p{Sc}?\d/iu.test(text) || (!verb && new RegExp(`^\\W*(?:how much is |what(?:'s| is) )?\\p{Sc}?[\\d.,]+k?\\s*[\\p{L} ]{0,20} (?:in|to|into) (?:${[...MONEY].flatMap(([c, m]) => [c, m.name, m.name.split(" ").at(-1)]).map((w) => w.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})s?\\W*$`, "iu").test(text))) return null;
  // Two days of a month are a time, not a sum: "groceries june 1 to june 15".
  if (new RegExp(`\\b${MONTH_WORD} \\d{1,2}(?:st|nd|rd|th)? (?:to|till|until|-) (?:${MONTH_WORD} )?\\d{1,2}\\b|\\b\\d{1,2}(?:st|nd|rd|th)? ${MONTH_WORD} (?:to|till|until|-) \\d{1,2}(?:st|nd|rd|th)? ${MONTH_WORD}\\b`, "i").test(text)) return null;
  let body = when.rest, grams = "";
  // "3 grams of gold for 1950": a weight or a count belongs in the note.
  const weight = body.match(/\b\d+(?:[.,]\d+)?\s?(?:g|gm|gms|grams?|kg|kgs|kilos?|litres?|liters?|l|tolas?|pcs|pieces|packs?|bottles?|boxes|tickets?|nights?|shares?|x)\b(?: of)?(?=\s+\p{L})/iu);
  if (weight && all.length > 1) { grams = weight[0]; body = body.replace(weight[0], " ".repeat(weight[0].length)); }
  const amounts = amountsOf(body, mine);
  if (!amounts.length) return null;
  if (amounts.length === 2 && /\b(?:no,? (?:sorry|wait)|sorry|i mean|i meant|correction|actually)\b/i.test(body)) return ask(`Which amount is right, ${amounts[0].said.trim()} or ${amounts[1].said.trim()}? Say the whole thing again with only that one.`);
  if (amounts.length > 1) return severalIn(body, amounts, { book, today, when, verb });
  const [amount] = amounts, said = walletsSaid(`${body.slice(0, amount.at)} ${body.slice(amount.end)}`, book);
  const words = named(said.rest).filter((w) => !quiet(w)), verbs = /^(?:add|added|log|logged|record|recorded|note|noted|jot|write|enter|register|book|booked|put|include|spent|spend|paid|pay|bought|buy|cost|costs|gave|given|give|donated|ordered|grabbed|picked|got|received|receive|earned|earn|landed|came|credited|credit|deposited|deposit|sold|refunded|won|collected|made|returned|arrived|dropped|hit|move|moved|transfer|transferred|send|sent|shift|shifted|aside|stash|stashed|top|topped|withdrew|withdraw|took|take|taken|invest|invested|repaid|repay|filled|fill|treated|charged|blew|settled|cleared|expense|income|payment|purchase|towards|toward|set|chuck|save|saved|account|myself|everyone|the|some|us|me)$/i;
  const label = trimmed(words, verbs).filter((w) => !openWallets(book).some((x) => new RegExp(`^(?:${placeWords(countryOf(x))})$`, "iu").test(w)) || words.length < 2), left = label.filter((w) => MEANS_MORE.test(w)), time = label.filter((w) => OF_TIME.test(w) || (/^(?:christmas|eid|ramadan|raya|easter|diwali)$/i.test(w) && new RegExp(`\\b(?:on|at|during|in) ${w}\\b`, "i").test(text)));
  if (left.length) return verb || ADDS.test(text) ? ask(`I haven't made a card yet, because I'm not sure about ${quoted(left[0])}. Say it with only the amount, what it was for, the day and the wallet, such as “add ${amount.n} for groceries today”.`) : null;
  if (time.length) return verb || when.day ? ask(`Which day was it? I'm not sure about ${quoted(time.join(" "))}, so I haven't made a card. Give me one day, such as “yesterday”, “on Monday” or “on ${dayName(today)}”.`) : null;
  // "Lunch hdfc": the name of a wallet, with nothing to say that it paid.
  const hinted = said.found.length ? null : openWallets(book).find((w) => label.length > 1 && label.some((x) => x.length > 2 && lower(x) !== "bank" && lower(w.name).split(" ").includes(lower(x))) && paysWith(w) && w.kind !== "cash");
  if (hinted) return ask(`Was that paid from ${hinted.name}?`, [`Add ${amount.said.trim()} for ${label.filter((x) => !lower(hinted.name).split(" ").includes(lower(x))).join(" ")} from ${hinted.name}`]);
  const lender = /\b(?:pay|paid|repay|repaid|gave|give)\b/i.test(text) && !said.found.length && openWallets(book).find((w) => isLoan(w) && label.some((x) => x.length > 2 && !/^(?:loan|card|credit|debt)$/i.test(x) && lower(w.name).split(" ").includes(lower(x))));
  if (lender) return ask(`Is that money towards ${lender.name}?`, [`Pay ${amount.said.trim()} to ${lender.name}`]);
  const uncertain = said.found.find((f) => f.wallets.length > 1), code = amount.code === "?" ? "" : amount.code;
  // A country says which wallets it can be: "25000 rent received India".
  const home = [...new Set(openWallets(book).map(countryOf))].find((c) => new RegExp(`(?<![\\p{L}])(?:in |for |from )?(?:the )?(?:${placeWords(c)})(?![\\p{L}])`, "iu").test(said.rest)), open = openWallets(book);
  const list = home ? open.filter((w) => countryOf(w) === home) : open, usual = list.find((w) => w.id === book.settings.wallet) || list.find((w) => w.kind === "spending") || list[0];
  const inMoney = (ws) => (code ? ws.filter((w) => w.currency === code) : ws);
  const day = when.day || today, put = (w) => coins(w.currency, amount.n);
  const lead = (f) => f.lead.toLowerCase(), outOf = (f) => /^(?:from|out of|via|using|with|by|on|off)$/.test(lead(f)), into = (f) => /^(?:to|into|in|under|at)$/.test(lead(f));
  // "Into the rainy day fund": the last word belongs to the wallet that was found.
  if (said.found.length && label.length === 1 && /^(?:fund|pot|account|wallet|card|goal)$/i.test(label[0])) label.pop();
  const rest = label.join(" ");
  if (day > today) return ask(`${dayName(day)} has not come yet, and I only add what has happened. Which day was it?`);

  // "With the blue zebra card" names a wallet, and it is not one of theirs.
  const strange = !said.found.length && said.rest.match(/\b(?:with|on|from|using|via|by|to|into)\s+(?:my |the |our )((?:[\p{L}\p{N}&'-]+\s){1,3}?)(?:card|account|wallet)\b/iu)?.[1].trim();
  if (strange && !/^(?:bank|credit|debit|usual|same|other|gift)$/i.test(strange)) return ask(`I don't see a wallet called ${quoted(strange)}. Which wallet was it? You have ${list.map((w) => w.name).slice(0, 6).join(", ")}.`);
  const unknown = !said.found.length && !GOT.test(text) && !/\b(?:bought|buy|got|ordered|picked up)\b/i.test(text) && said.rest.match(/\b(?:from|via|using|out of|through)\s+(?:my |the |our )?(\p{L}[\p{L}\p{N}&'-]*(?:\s\p{L}[\p{L}\p{N}&'-]*)?)/iu);
  if (unknown && verb) return ask(`I don't see a wallet called ${quoted(unknown[1])}. Which wallet paid?`, list.filter(paysWith).slice(0, 5).map((w) => `Add ${amount.said.trim()} for ${label.filter((x) => !unknown[1].split(" ").includes(x)).join(" ") || "this"} from ${w.name}${when.day ? ` on ${dayName(when.day)}` : ""}`));

  // Money moving between two of their own wallets, or into one that is not spent from.
  const got = GOT.test(text) && !SPENT.test(text.replace(/\b(?:gave|paid) (?:me|us)\b|\b(?:got|was|been) paid\b/gi, " ")), toOne = said.found.find((f) => into(f) || (!f.lead && f.wallets.some((w) => !paysWith(w)))), fromOne = said.found.find((f) => f !== toOne && outOf(f)) || said.found.find((f) => f !== toOne);
  if (/^\W*(?:move|moved|transfer|transferred|shift|shifted)\b/i.test(text) && !toOne) return ask(`Which of your wallets did the ${amount.said.trim()} leave, and which did it go to? You have ${list.map((w) => w.name).slice(0, 8).join(", ")}.`);
  if (/^\W*(?:i |we )?(?:invest|invested)\b/i.test(text) && !toOne) return ask(`Which wallet did the ${amount.said.trim()} go into? I don't see it by that name in your Daily.`, list.filter((w) => GROWS.includes(w.kind)).slice(0, 5).map((w) => `Move ${amount.said.trim()} from ${usual.name} to ${w.name}`));
  const pot = toOne?.wallets.length === 1 ? toOne.wallets[0] : null, gold = !toOne && /\b(?:bought|buy)\b/i.test(text) ? list.filter((w) => (w.invest || GROWS.includes(w.kind)) && tokens(w.name).some((t) => t.length > 2 && tokens(rest).includes(t))) : [];
  if (gold.length === 1) return moved(fromOne?.wallets || inMoney([usual]), gold[0], [grams, rest].filter(Boolean).join(" ").replace(/\s+/g, " ").trim());
  if (toOne && !uncertain && (MOVES.test(text) || (fromOne && into(toOne) && outOf(fromOne) && !SPENT.test(text))) && !got && (said.found.length === 2 || (pot && !paysWith(pot))) && !(said.found.length === 1 && SPENT.test(text) && !/\b(?:paid|pay|repaid)\b/i.test(text))) return moved(fromOne?.wallets || inMoney([usual]), pot, rest);
  function moved(from, to, note) {
    const source = from.find((w) => w.id !== to.id);
    if (!source) return ask(`Which wallet did the ${moneyText(code || to.currency, amount.n)} come from?`, list.filter((w) => paysWith(w) && w.id !== to.id).slice(0, 5).map((w) => `Move ${amount.said.trim()} from ${w.name} to ${to.name}`));
    if (code && code !== source.currency) {
      const other = list.filter((w) => paysWith(w) && w.currency === code && w.id !== to.id);
      if (fromOne || other.length !== 1) return ask(`${source.name} keeps ${MONEY.get(source.currency)?.name}s. How much left it in that money?`);
      return card({ type: "transfer", amount: put(other[0]), wallet: other[0].id, to: to.id, category: book.settings.transferCategory || "transfer", date: day, note: capital(note) });
    }
    const category = openCategories(book).some((c) => c.id === "transfer") ? "transfer" : book.settings.transferCategory || "transfer";
    return card({ type: "transfer", amount: put(source), wallet: source.id, to: to.id, category, date: day, note: capital(note) });
  }
  if (uncertain) return ask(`Which wallet was it? ${quoted(uncertain.words)} fits ${uncertain.wallets.map((w) => w.name).join(" and ")}.`, uncertain.wallets.slice(0, 5).map((w) => `Add ${amount.said.trim()} for ${rest || "this"} from ${w.name}${when.day ? ` on ${dayName(when.day)}` : ""}`));
  if (said.found.length > 1) return ask(`I see more than one wallet in that: ${said.found.map((f) => f.words).join(" and ")}. Which one was it?`, said.found.slice(0, 4).map((f) => `Add ${amount.said.trim()} for ${rest || "this"} from ${f.wallets[0].name}`));

  // One wallet: what was bought, or what came in.
  const past = pastLike(book, label), income = got || INCOME.test(rest) || (past && past.type === "income" && !SPENT.test(text)) || (label.length > 0 && !SPENT.test(text) && ONLY_IN.has(chooseCategory(book, "income", { category: "", note: rest })) && !/^(?:gifts?|presents?)$/i.test(rest) && chooseCategory(book, "income", { category: "", note: rest }) !== book.settings.incomeCategory);
  // "Got lunch for 12" bought it; "got 300 for a cake order" sold it.
  const bought = got && !INCOME.test(rest) && /^\W*(?:i |we )?(?:just )?got (?:a |an |the |some |my |us |me )?\p{L}/iu.test(text) && !/\bgot (?:paid|money)\b/i.test(text) && text.search(/\d/) > text.search(/\bfor\b/i) && !(past?.type === "income");
  const type = income && !bought ? "income" : "expense", isKnown = Boolean(past) || label.some((w) => Object.values(MEANS).some((m) => m.split(" ").includes(stem(w)))) || openCategories(book).some((c) => lower(c.name) === lower(rest));
  if (!verb && !isKnown && !when.day && !said.found.length && !amount.unit && !/^\W*\d[\d.,]*k? (?:for|on) (?:an? |some |the )?\p{L}{3}/iu.test(text)) return null;
  if (!label.length && type === "expense") return ask(`What was the ${amount.said.trim()} for${when.day ? ` on ${dayName(when.day)}` : ""}? For example: “${amount.said.trim()} for groceries${when.day ? ` on ${dayName(when.day)}` : ""}”.`);
  if (!label.length && type === "income" && !foreign) return ask(`Where did the ${amount.said.trim()} come from? For example: “salary ${amount.said.trim()}” or “a refund of ${amount.said.trim()}”.`);
  if (label.length > 7) return ask(`I haven't made a card yet, because I'm not sure I read all of that right. Say it shorter: the amount, what it was for, the day and the wallet.`);
  const given = said.found[0]?.wallets[0], wanted = given || (!code || usual.currency === code ? usual : list.filter((w) => w.currency === code && paysWith(w)).sort((a, b) => (a.kind === "spending" ? -1 : 1) - (b.kind === "spending" ? -1 : 1))[0]);
  if (!wanted) return ask(`None of your Daily wallets keeps ${MONEY.get(code)?.name || code}s. Tell me the amount in the money of one of your wallets, or add a wallet for it in Daily, under **Wallets**.`);
  if (given && code && given.currency !== code) return ask(`${given.name} keeps ${MONEY.get(given.currency)?.name}s, not ${MONEY.get(code)?.name || code}s. How much was it in ${MONEY.get(given.currency)?.name}s?`);
  if (type === "expense" && (isLoan(wanted) || !paysWith(wanted))) return ask(`${wanted.name} is not a wallet you pay from. Which wallet paid for it?`, list.filter(paysWith).slice(0, 5).map((w) => `Add ${amount.said.trim()} for ${rest} from ${w.name}`));
  const note = label.join(" "), extra = type === "expense" && !past ? Object.entries(ALSO_FOR).find(([id, words]) => words.test(note) && openCategories(book).some((c) => c.id === id))?.[0] : "", category = past && past.type === type ? past.category : extra || (type === "income" && /\brefund(?:ed)?\b|\bback from\b|\bgot\b.*\bback\b/i.test(text) && openCategories(book).some((c) => c.id === "refund") ? "refund" : chooseCategory(book, type, { category: "", note: foreign ? note.toLowerCase() : note }));
  const bare = tokens(note).join(" ") === tokens(categoryOf(book, category)?.name || "").join(" ");
  return card({ type, amount: put(wanted), wallet: wanted.id, category, date: day, note: bare ? "" : capital([grams, note].filter(Boolean).join(" ").trim()).slice(0, 200) });

  function card(entry) {
    const twin = book.entries.find((e) => e.date === entry.date && e.type === entry.type && e.wallet === entry.wallet && Math.abs(e.amount - entry.amount) < 0.005 && (e.category === entry.category || lower(e.note) === lower(entry.note)));
    return { action: "add", payload: entry, ...(twin ? { note: `Your Daily already has ${describe(book, twin)}. Confirm only if this is another one.` } : {}), message };
  }
}
/** The words of a label with the verbs at its ends taken off, and any verb that stands between. */
function trimmed(words, verbs) {
  const all = words.filter((w) => !quiet(w));
  while (all.length && verbs.test(all[0])) all.shift();
  while (all.length && verbs.test(all.at(-1))) all.pop();
  return all;
}
const placeWords = (code) => (code === "US" ? "usa|u\\.?s\\.?a?|america" : countryWords(code));
/** The latest entry whose note has these very words, so a shop keeps its category. */
function pastLike(book, label) {
  const said = label.map(stem);
  if (!said.length) return null;
  const all = book.entries.filter((e) => e.type !== "transfer" && e.note).map((e) => ({ e, t: e.note.split(/[\s/&,-]+/).map(stem).filter(Boolean) }));
  const fits = all.filter(({ t }) => said.length === t.length && said.every((w) => t.includes(w)));
  const wide = fits.length ? fits : all.filter(({ t }) => said.every((w) => w.length > 2 && t.includes(w)) || (t.length > 0 && t.every((w) => w.length > 3 && said.includes(w))));
  const kinds = new Set(wide.map(({ e }) => `${e.type}|${e.category}`));
  return wide.length && (fits.length || kinds.size === 1) ? wide.map(({ e }) => e).sort((a, b) => (a.date < b.date ? 1 : -1))[0] : null;
}
/** "72.50 petronas and 6 parking": more than one, so each is offered by itself. */
function severalIn(body, amounts, { when, verb, today }) {
  const day = when.day && when.day !== today ? ` on ${dayName(when.day)}` : when.day ? " today" : "", at = (i) => (i < amounts.length ? amounts[i].at : body.length);
  const after = amounts.map((a, i) => named(body.slice(a.end, at(i + 1)).replace(/\b(?:both|all|and|plus)\b|[,&+]/gi, " ")).filter((w) => !quiet(w))), before = amounts.map((a, i) => named(body.slice(i ? amounts[i - 1].end : 0, a.at).replace(/\b(?:both|all|and|plus|add|log|record|note|spent|paid|bought)\b|[,&+]/gi, " ")).filter((w) => !quiet(w)));
  const labels = after.every((x) => x.length) ? after : before.every((x) => x.length) ? before : null;
  if (!labels || labels.some((l) => l.length > 5 || l.some((w) => MEANS_MORE.test(w)))) return verb ? ask("There is more than one amount in that, and I add one at a time so nothing gets mixed up. Which one first? Say its amount and what it was for.") : null;
  return ask(`That is ${amounts.length} transactions, and I add one at a time so nothing gets mixed up. Which one first?`, amounts.map((a, i) => `Add ${a.said.trim()} for ${labels[i].join(" ")}${day}`), true);
}

const ASKING = /\?|\b(?:how|what|whats|which|when|where|who|why|can|could|should|would|is|are|did|do|does|has|have|total|average|avg|vs|versus|than|over|under|budget|convert|in|last|this|per|every|show|list|percent|goal|zakat|if|at)\b|%/i;
/** A name and an amount with nothing asked, "BIM 1.250,50 bugün", in a language not all of which is known here. Most likely something to add, so it is not sent anywhere. */
export function looksTold(message) {
  const text = String(message || "").trim(), english = inEverydayEnglish(text).text;
  return text.split(/\s+/).length <= 5 && /\p{L}{2}/u.test(text) && /(?<!\p{L})\d/u.test(text.replace(/\b20\d\d\b/g, "")) && !ASKING.test(text) && !ASKING.test(english);
}
