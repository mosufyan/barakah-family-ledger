/**
 * A card may only be shown when every word of the message was used, or says nothing. A word that was left over, or that
 * landed in the note though it means a day, a wallet, a repeat or a doubt, is asked about first: one question, no card.
 * Pure text work on their own book.
 */
import { categoryOf, countryOf, openCategories, openWallets, titleOf, walletOf } from "../../src/daily/book.js";
import { daysBetween } from "../../src/daily/day.js";
import { COUNTRIES, MONEY } from "../../src/countries.js";
import { moneySaid } from "./moneySaid.js";
import { paysWith, walletsNamed } from "./walletSaid.js";
import { cleanLabel, digitsFromSpokenNumbers, withoutCourtesies } from "./writeParse.js";

const DAY = "(?:sun|mon|tues|wednes|thurs|fri|satur)day", MONTH = "(?:january|february|march|april|may|june|july|august|september|october|november|december)";
const UNIT = "(?:day|night|week|weekend|fortnight|month|quarter|year)";
const REPEATS = new RegExp(String.raw`\b(?:every|each|per)\s+(?:single\s+|other\s+|\d+\s+)?(?:${UNIT}s?|morning|evening|${DAY}|time)\b|\bevery\b|\ba (?:day|week|month|year|fortnight)\b(?!\s+(?:ago|off|away|trip|pass|abroad|out))|\d\S*\s+(?:monthly|weekly|yearly|annually|fortnightly)\b|\b(?:monthly|weekly|yearly|annually|fortnightly)[\s.!]*$|\b(?:recurring|repeating|har (?:mahine|hafte|saal|roz))\b`, "i");
const LASTS = /\bfor (?:the next )?\d+ (?:days?|weeks?|months?|years?)\b|\b\d+ (?:weeks?|months?|years?)\b/i;
const WHEN = new RegExp(String.raw`\b(?:today|yesterday|tomorrow|tonight|kal|aaj|parso|ago|${DAY}s?)\b(?!\.\w)|\b(?:last|next|this|previous|past|coming)\s+(?:${UNIT}|${DAY}|${MONTH}|morning|evening|ramadan|eid|summer|winter|spring|autumn)s?\b|\b(?:in|from|for|on|since|during|before|after|until|by)\s+${MONTH}\b|\b\d{1,2}[/.-]\d{1,2}(?:[/.-]\d{2,4})?\b|\bon\s+(?:the\s+)?\d{1,2}(?:st|nd|rd|th)?\b|\bon\s+(?:christmas|boxing|new year|eid)\b[\w' ]*|\bafter jumm?u?'?ah?\b`, "i");
const DOUBTS = /\b(?:if|unless|until|till|whether|maybe|perhaps|or|not|never|don'?t|didn'?t|won'?t|wasn'?t|isn'?t|can'?t|cannot|instead|except|twice|same as)\b.*|\b(?:i|we|it|you|they|he|she)(?:'ll| will| would| should| could| might)\b.*|\bhalf\s+(?:is|was|of|each|for)\b.*|\bsplit\b.*|\b(?:remind|supposed)\b.*/i;
/** What puts an edit in doubt. "Should be 210, not 201" is no doubt at all. */
const EDIT_DOUBTS = /\b(?:if|unless|until|till|whether|maybe|perhaps|or)\b.*/i;
const SEVERAL = /(?:\b(?:and|plus|minus|less)\b|[,&+])\s*\p{Sc}?\s?\d[\d.,]*[^,]*|\b\d[\d.,]*\s*(?:tip|discount|off|each|for)\b/iu;
const PERCENT = /\d\s*(?:%|percent|per cent)[\p{L} ]*/iu;
const PAID_WITH = /\b(?:from|with|using|via|by|on|out of)\s+(?:(?:my|the|our|his|her)\s+)?((?:\p{L}[\p{L}'’]*\s+){0,2}(?:card|account|wallet|bank|visa|mastercard|paypal|cheque))\b/iu;
const LED = /\b(?:from|with|using|via|by|out of)\s+(?:(?:my|the|our)\s+)?(\p{L}[\p{L}\p{N}'’]*(?:\s+\p{L}[\p{L}\p{N}'’]*)?)/giu;
/** What a note never starts with: the rest of a verb, or a word that stands for something else. */
const STARTS = /^(?:(?:my )?(?:last|latest|previous)|down|aside|away|back|up|out|into|something|somewhere|it|that|this|me|us|month|week|year|family)\b.*/i;
/** Words that ask for the card, or say nothing by themselves. */
export const HARMLESS = new Set(`a an the this that these those it its i we me us my our you your he she his her him they them their and also then so ok okay please pls plz kindly just now hey hi hello salam thanks thank you yes yeah oh um uh well sorry actually really only new another one some more again extra total altogether
to for from in into on at of by with via using out off up down as is was were be been am are has have had i've we've i'd it's that's there here
add added adding put record recorded log logged note noted enter entered save saved write jot mark make made create include stick chuck bung pop register track keep count show card entry transaction transactions expense expenses income spending item line list daily family barakah app assistant
spent spend paid pay bought buy purchased got get gave give given earned earn received receive came cost costs costing went took take sent send moved move transfer transferred shift shifted deposit deposited invest invested contribute contributed put towards toward back repaid repay cleared settled withdrew withdraw topped top set aside need want would like can could will let lets let's
money amount cash wallet account card bank about around roughly like nearly almost exactly worth value price bill payment payments
morning evening afternoon night day date dated today yesterday tomorrow tonight last ago days week the st nd rd th am pm
wala wali wale ka ki ke ko se par pe mein me ne hai hain tha thi kiya kiye kya liya liye diya diye aur aaj kal daalo dalo jodo likho hua hue`.split(/\s+/));

const lower = (x) => String(x ?? "").toLowerCase().replace(/[’]/g, "'");
const wordsOf = (x) => lower(x).match(/\p{L}[\p{L}\p{M}']*/gu) || [];
const escaped = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const root = (w) => w.replace(/'s$/, "").replace(/(?:ies)$/, "y").replace(/(?<=\p{L}{3})s$/u, "");
export const CURRENCY = new Set([...MONEY].flatMap(([code, { name }]) => [code, ...name.split(" ")]).flatMap((x) => [lower(x), root(lower(x))]).concat("dollar", "buck", "quid", "rupee", "rs", "inr", "rial", "riyal", "dirham", "taka", "cent", "penny", "pence", "k", "lakh", "lac", "thousand", "hundred", "million", "crore", "half", "grand", "rupay", "rupaye", "rupiya"));

/** The message without anything they themselves already named, so a shop called "Next" or "Friday Market" is no day. */
function withoutNames(text, book) {
  const names = [...openWallets(book).map((w) => w.name), ...openCategories(book).map((c) => c.name), ...new Set(book.entries.map((e) => e.note))].map((n) => String(n || "").trim()).filter((n) => n.length > 2 && /\s|^(?:next|daily|may|june|april|august|friday|sunday|every\w+)$/i.test(n)).sort((a, b) => b.length - a.length);
  return names.reduce((all, n) => (lower(all).includes(lower(n)) ? all.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(n)}(?![\\p{L}\\p{N}])`, "giu"), " ") : all), text);
}

/** The words of the message that are in no part of the card. */
export function leftOver(message, entry, { book, means = {}, taken = "", answered = false }) {
  const wallets = [walletOf(book, entry.wallet), walletOf(book, entry.to)].filter(Boolean), category = categoryOf(book, entry.category);
  const place = countryOf(wallets[0]), known = new Set([entry.note, COUNTRIES.get(place)?.name, { US: "usa us america american states", IN: "india indian", GB: "uk britain british england" }[place], category?.name, means[category?.id], taken, ...wallets.map((w) => `${w.name} ${w.kind}`), ...openCategories(book).filter((c) => c.id === entry.category || c.group === category?.group).map((c) => `${c.name} ${means[c.id] || ""}`)].flatMap(wordsOf).flatMap((w) => [w, root(w)]));
  const day = new Set([...String(entry.date).matchAll(/\d+/g)].map((m) => Number(m[0])));
  const spoken = digitsFromSpokenNumbers(withoutCourtesies(message) || message).replace(/\b(?:the )?day before yesterday\b|\b(?:\p{L}+|\d+) (?:days?|weeks?) ago\b/giu, " "), dated = new RegExp(`^(?:${DAY}|${MONTH}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|mon|tues?|wed|thurs?|fri|sat|sun)$`);
  const words = wordsOf(spoken).filter((w) => !(w.length < 2 || HARMLESS.has(w) || HARMLESS.has(root(w)) || known.has(w) || known.has(root(w)) || CURRENCY.has(w) || CURRENCY.has(root(w)) || dated.test(w) || !/^[a-z']+$/.test(w)));
  const numbers = [...spoken.matchAll(/(?<![\p{L}\d.,])\d[\d,]*(?:\.\d+)?/gu)].map((m) => m[0]).filter((n) => { const v = Number(n.replace(/,/g, "")); return v !== Number(entry.amount) && !day.has(v) && !String(entry.note || "").includes(n) && ![1000, 100000].some((k) => v * k === Number(entry.amount)); });
  // The answer to "How much was it?" takes the place of whatever amount was said first.
  return answered ? words : [...words, ...numbers];
}

/**
 * What has to be asked before this change may become a card, or null when every word was used.
 * @returns {null | { message: string, spoken: string, choices: string[] }}
 */
export function askedFirst(message, entry, { book, today, means = {}, answered = false }) {
  if (!entry || !["expense", "income", "transfer"].includes(entry.type)) return null;
  const spoken = digitsFromSpokenNumbers(withoutCourtesies(message) || String(message)), text = withoutNames(spoken, book).replace(/\s+/g, " ").trim(), moving = entry.type === "transfer";
  const filed = entry.note && book.entries.some((e) => lower(e.note) === lower(entry.note)), note = filed ? "" : withoutNames(String(entry.note || ""), book).replace(/\s+/g, " ").trim();
  const wallet = walletOf(book, entry.wallet), into = walletOf(book, entry.to), money = `${entry.amount} ${wallet?.currency ?? ""}`.trim();
  /** The same request, with only what was certain. */
  const thing = (cut) => cleanLabel(note.replace(cut, " ").replace(/\s+/g, " ").replace(/\s*\b(?:from|for|on|in|with|at|and|plus|of|to)\s*$/i, "")).trim() || categoryOf(book, entry.category)?.name || "";
  const again = (cut, { on = "", from = wallet?.name } = {}) => (moving ? `Move ${money} from ${from} to ${into?.name}${on} in Daily` : `Add ${money} ${entry.type === "income" ? "income " : ""}for ${thing(cut)} from ${from}${on} to Daily`);
  const ask = (said, choices, aloud = "Ask what they meant. The question is on the screen.") => ({ message: said, spoken: aloud, choices });
  const quoted = (x) => `“${String(x).replace(/\s+/g, " ").trim().slice(0, 60)}”`;
  let m;

  if ((m = text.match(PERCENT))) return ask(`I'm not sure what to do with ${quoted(m[0])}. Tell me the whole amount in one number, such as “add 210 for dinner”, and I'll make the card.`, []);
  if ((m = text.match(REPEATS)) || (moving && (m = note.match(LASTS)))) return ask(`I add one ${moving ? "transfer" : "payment"} at a time, not one that repeats (${quoted(m[0])}). To make it repeat, open Daily, choose **+**, fill it in and choose how often it repeats. It is then added by itself each time.\n\nShall I add it once, for today?`, [again(m[0], { on: " today" })], "A repeating payment is set up in Daily, with plus. They can also add it once.");
  if ((m = note.match(SEVERAL))) return ask(`There is more than one amount in that (${quoted(m[0])}), and I add one at a time so nothing gets mixed up. Which one first?`, [again(note.slice(m.index))], "There is more than one amount. Ask which one first.");
  if ((m = text.match(DOUBTS)) && !(entry.note && /^or$/i.test(m[0].split(" ")[0]) && filed)) return ask(`I haven't made a card yet, because of ${quoted(m[0])}. Do you want this added now?`, [again(m[0])], "Ask if they want it added now.");
  if ((m = note.match(WHEN))) return ask(`Which day was it? I'm not sure about ${quoted(m[0])}. Say a date, such as “on 12 December”.`, [again(m[0], { on: " today" }), again(m[0], { on: " yesterday" })], "Ask which day it was.");
  // "1 January", said on 31 December: last January, or tomorrow?
  if (!/\b20\d\d\b/.test(text) && entry.date < today && new RegExp(`\\b(?:${MONTH}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\\b`, "i").test(text) && daysBetween(entry.date, today) > 300) {
    const year = Number(entry.date.slice(0, 4)), on = (y) => ` on ${y}${entry.date.slice(4)}`;
    return ask(`Which year is that: ${year} or ${year + 1}?`, [again("", { on: on(year) }), again("", { on: on(year + 1) })], "Ask which year.");
  }
  const spends = openWallets(book).filter((w) => paysWith(w) && w.currency === wallet?.currency).slice(0, 5);
  const which = (said, cut, list) => ask(`Which wallet was it? ${said}`, list.map((w) => again(cut, { from: w.name })), "Ask which wallet it was. The names are on the screen.");
  if ((m = note.match(PAID_WITH))) return which(`I don't see one called ${quoted(m[1])}.`, m[0], spends);
  for (const led of note.matchAll(LED)) {
    const fits = [led[1], led[1].split(" ")[0]].map((x) => walletsNamed(x, openWallets(book).filter((w) => w.id !== entry.wallet && w.id !== entry.to))).find((x) => x.length);
    if (fits) return which(`I wasn't sure about ${quoted(led[0])}.`, led[0], fits.slice(0, 5));
  }
  if ((m = note.match(STARTS))) return ask(`What was it for? I'm not sure about ${quoted(m[0])}. For example: “add ${money} for groceries”.`, [], "Ask what it was for.");
  const left = leftOver(message, entry, { book, means, answered });
  if (left.length) return ask(`I haven't made a card yet, because I'm not sure what ${quoted(left.slice(0, 4).join(" "))} means here. Say it again with only the amount, what it was for, the day and the wallet, or use this one:`, [again("")], "Ask them to say it again: the amount, what for, the day and the wallet.");
  return null;
}

/** The same for a change to something already written down: its money, a share of it, and a doubt. */
export function askedFirstEdit(message, id, changes, { book }) {
  const entry = book.entries.find((e) => e.id === id), wallet = entry && walletOf(book, entry.wallet);
  if (!entry) return null;
  const text = withoutNames(digitsFromSpokenNumbers(withoutCourtesies(message) || String(message)), book), name = titleOf(book, entry);
  const ask = (said, choices = []) => ({ message: said, spoken: "Ask what they meant. The question is on the screen.", choices });
  const doubt = text.match(EDIT_DOUBTS), share = text.match(PERCENT);
  if (share) return ask(`I'm not sure what to do with “${share[0].trim()}”. Tell me the new amount of ${name} in one number, such as “change ${name} to 12”.`);
  if (doubt) return ask(`I haven't made a card yet, because of “${doubt[0].trim().slice(0, 60)}”. Tell me again what to do with ${name}, without it.`);
  const other = changes?.amount ? moneySaid(text, wallet?.currency).code : "";
  if (other && other !== wallet?.currency) return ask(`${name} is in ${wallet?.name}, which keeps ${MONEY.get(wallet?.currency)?.name}s. How much was it in that money?`);
  return null;
}

/** And for a budget, which is one amount a month, the same every month until it is changed. */
export function askedFirstBudget(message, intent, { book }) {
  const lines = intent?.payload?.lines || [], text = digitsFromSpokenNumbers(withoutCourtesies(message) || String(message)), doubt = text.match(DOUBTS);
  const line = lines.length === 1 ? lines[0] : null, name = line && categoryOf(book, line.category)?.name, place = intent?.payload?.country ? ` in ${COUNTRIES.get(intent.payload.country)?.short}` : "";
  const ask = (said, amount = line?.amount) => ({ message: said, spoken: "Ask what they meant. The question is on the screen.", choices: name && amount ? [`Set my ${name} budget to ${amount}${place}`] : [] });
  if (doubt) return ask(`I haven't made a card yet, because of “${doubt[0].trim().slice(0, 60)}”. Do you want this budget now?`);
  if (!name || intent.action === "daily_budget_clear") return null;
  const times = text.match(/\d[^.]*?\b(?:(?:a|per|each|every) (day|week|fortnight|quarter|year)|(daily|weekly|fortnightly|yearly|annually))\b/i);
  if (times) {
    const each = (times[1] || { daily: "day", weekly: "week", fortnightly: "fortnight" }[times[2]?.toLowerCase()] || "year").toLowerCase(), month = Math.round(line.amount * { day: 365 / 12, week: 52 / 12, fortnight: 26 / 12, quarter: 1 / 3, year: 1 / 12 }[each]);
    return ask(`A budget in Daily is for a whole month. ${line.amount.toLocaleString("en-US")} a ${each} is about **${month.toLocaleString("en-US")} a month**. Shall I set that for ${name}?`, month);
  }
  const when = text.match(new RegExp(String.raw`\b(?:for|in|from|until|during|only|just)\s+(?:next month|this month|${MONTH}|ramadan|eid)\b`, "i"));
  if (when) return ask(`A budget in Daily is the same every month until you change it, so I can't set one “${when[0]}” alone. Shall I set ${name} to ${line.amount.toLocaleString("en-US")} a month from now on?`);
  const more = text.match(/\b(?:and|plus|,)\s+[\p{L} ]+?(?:\bto\b|\bat\b)?\s*\p{Sc}?\s?\d[\d.,]*/iu);
  if (more && (text.match(/\d[\d,.]*/g) || []).length > 1) return { ...ask(`I set one budget at a time, so nothing gets mixed up. Which one first?`), choices: [] };
  return null;
}
