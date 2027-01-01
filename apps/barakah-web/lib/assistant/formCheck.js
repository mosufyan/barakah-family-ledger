/**
 * Reads what an AI service sent back. It is untrusted: only a form with exactly the known fields and values, tokens
 * that were sent and words the person really said gets through. Nothing in it is ever shown to anybody.
 */
import { COUNTRIES, MONEY } from "../../src/countries.js";
import { amountsInWords, plainDigits } from "./numberWords.js";
import { ALSO, AS, ASK_BACK, ASKS, BY, CHANGES, FORM_VERSION, MEASURES, ORDER, PER, PERIODS, ROLES, TOPICS, UNITS, WHOSE } from "./askForm.js";
import { countryWords } from "./places.js";
import { isDay } from "./formTime.js";
import { digitsFromSpokenNumbers } from "./writeParse.js";

const MOST = 6000, WORDS = 60, THINGS = 8, AMOUNTS = 8;
const TOKEN = /⟦[LP]\d{1,6}⟧/g;
const KEYS = { form: ["v", "ask", "topic", "whose", "person", "measure", "of", "things", "than_things", "except", "when", "than_when", "countries", "currency", "by", "order", "top", "change", "amounts", "ask_back", "also"], thing: ["said", "english", "as"], time: ["period", "n", "from", "to"], amount: ["n", "unit", "per", "role"] };
const has = (map, key) => typeof key === "string" && (Array.isArray(map) ? map.includes(key) : Object.hasOwn(map, key));
const plainObject = (x) => Boolean(x) && typeof x === "object" && !Array.isArray(x);
const exactly = (x, keys) => plainObject(x) && Object.keys(x).length === keys.length && keys.every((k) => Object.hasOwn(x, k));
const small = (n, most) => Number.isInteger(n) && n >= 0 && n <= most;

const flat = (text) => String(text).normalize("NFKC").toLowerCase().replace(/[‘’`´]/g, "'").replace(/[ً-ْٰـ]/g, "");
const wordsOf = (text) => flat(text).replace(TOKEN.source.toLowerCase(), " ").match(/[\p{L}\p{M}\p{N}]+/gu) || [];
const tokensOf = (text) => String(text).match(TOKEN) || [];
/** Every word is one they typed. In Arabic script a word may have "and" or "the" joined on in front. */
function wasSaid(words, sent) {
  const mine = wordsOf(words.replace(TOKEN, " ")), own = wordsOf(sent.replace(TOKEN, " ")), set = new Set(own);
  return (mine.length > 0 || tokensOf(words).length > 0) && mine.every((w) => set.has(w) || (w.length > 2 && /[\p{Script=Arabic}\p{Script=Devanagari}]/u.test(w) && own.some((o) => o.endsWith(w) || o.startsWith(w))));
}

const COUPLE = /\b(?:couple|few|several|half|decade|dozen|quarter|fortnight|a (?:week|month|year)|(?:last|past|next|this|each|every|per|coming|one) (?:day|week|month|year)|an? \w+)\b/i;
const COUNTS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** Numbers they said, as digits or in words. */
function numbersSaid(sent) {
  const bare = plainDigits(sent.replace(TOKEN, " ")), out = new Set((bare.match(/\d+(?:\.\d+)?/g) || []).map(Number));
  for (const n of digitsFromSpokenNumbers(bare.toLowerCase()).match(/\d+(?:\.\d+)?/g) || []) out.add(Number(n));
  COUNTS.forEach((word, i) => { if (new RegExp(`\\b${word}\\b`, "i").test(bare)) out.add(i + 1); });
  for (const word of amountsInWords(bare, { aboutMoney: true })) out.add(word.value());
  return out;
}
const PARTS = { "1/2": /\bhalf|halv|aadh|adh|آدھ|आध|نصف/i, "1/3": /\bthirds?\b|tihai|तिहाई|تہائی|ثلث/i, "2/3": /\btwo[- ]thirds\b/i, "1/4": /\bquarters?\b|\bfourth\b|chautha|चौथाई|چوتھائی|ربع/i, "3/4": /\bthree[- ](?:quarters|fourths)\b/i };

const thing = (x, sent) => exactly(x, KEYS.thing) && typeof x.said === "string" && typeof x.english === "string" && has(AS, x.as) && x.said.trim().length > 0 && x.said.length <= WORDS && wasSaid(x.said, sent) && tokensOf(x.said).every((t) => sent.includes(t))
  // A translation is only ever used to look a name up here: letters alone, and short.
  && x.english.length <= WORDS && /^[a-z' &-]*$/i.test(x.english);
const time = (x, now) => exactly(x, KEYS.time) && has(PERIODS, x.period) && small(x.n, 2100) && [x.from, x.to].every((d) => d === "" || (isDay(d) && Math.abs(Number(d.slice(0, 4)) - now) <= 60))
  && (x.period === "range" ? Boolean(x.from || x.to) && (!x.from || !x.to || x.from <= x.to) : !x.from && !x.to) && (!/^(?:last|next)_(?:days|weeks|months|years)$/.test(x.period) || (x.n >= 1 && x.n <= 400));

function shaped(x, sent, year) {
  const amount = (a) => exactly(a, KEYS.amount) && typeof a.n === "string" && has(UNITS, a.unit) && has(PER, a.per) && has(ROLES, a.role) && (/^⟦L\d{1,6}⟧$/.test(a.n) ? sent.includes(a.n) : a.unit === "part" ? PARTS[a.n]?.test(sent) : /^\d{1,7}(?:\.\d{1,3})?$/.test(a.n) && numbersSaid(sent).has(Number(a.n)));
  const several = (list, most, fits) => Array.isArray(list) && list.length <= most && list.every(fits);
  return exactly(x, KEYS.form) && x.v === FORM_VERSION && has(ASKS, x.ask) && (x.topic === "" || (has(TOPICS, x.ask) && has(TOPICS[x.ask], x.topic))) && has(WHOSE, x.whose) && (x.person === "" || (/^⟦P\d{1,6}⟧$/.test(x.person) && sent.includes(x.person)))
    && [x.measure, x.of].every((m) => m === "" || has(MEASURES, m)) && [x.things, x.than_things, x.except].every((l) => several(l, THINGS, (t) => thing(t, sent))) && time(x.when, year) && time(x.than_when, year)
    && !["before", "usual"].includes(x.when.period) && several(x.countries, 4, (c) => typeof c === "string" && COUNTRIES.has(c)) && typeof x.currency === "string" && (x.currency === "" || MONEY.has(x.currency))
    && has(BY, x.by) && has(ORDER, x.order) && small(x.top, 50) && has(CHANGES, x.change) && several(x.amounts, AMOUNTS, amount) && has(ASK_BACK, x.ask_back) && several(x.also, 3, (a) => has(ALSO, a)) && (x.ask !== "unsure" || x.ask_back !== "");
}

/* ---------- Nothing they said may be missing ---------- */

const MONTH_WORDS = [/\bjan(?:uary)?\b/, /\bfeb(?:ruary)?\b/, /\b(?:in|last|this|since|by|until|till|from|to|next|of|for) mar(?:ch)?\b|\bmarch\b/, /\bapr(?:il)?\b/, /\b(?:in|last|this|since|by|until|till|from|to|next|of|for|\d{1,2}(?:st|nd|rd|th)?) may\b/, /\bjune?\b/, /\bjuly?\b/, /\baug(?:ust)?\b/, /\bsept?(?:ember)?\b/, /\boct(?:ober)?\b/, /\bnov(?:ember)?\b/, /\bdec(?:ember)?\b/];
const TIME_WORDS = /\b(?:today|yesterday|(?:last|this|next|past) (?:week|month|quarter|year|summer|winter|spring|autumn|\d+ (?:days|weeks|months|years))|ramad[ah]a?n|since|month by month|by month)\b/;
const EXCEPT = /\b(?:excluding|except|not (?:counting|including)|apart from|other than|leaving out)\b/;
/** Words of the question that the form has no place for. Then its answer would be a true answer to another question. */
export function lost(form, sent, homes = [], now = new Date().getUTCFullYear()) {
  if (["help", "change", "other", "cannot", "unsure", "people", "islamic_date", "zakat", "advice"].includes(form.ask)) return tokensOf(sent).filter((t) => t[1] === "L" && !form.amounts.some((a) => a.n === t) && form.ask === "zakat" && form.topic === "enough")[0] || "";
  const text = plainDigits(flat(sent)), all = [...form.things, ...form.than_things, ...form.except], told = all.map((x) => x.said).join(" ");
  const token = [...new Set(tokensOf(sent))].find((t) => (t[1] === "L" ? form.amounts.filter((a) => a.n === t).length !== 1 : form.person !== t && !told.includes(t)));
  if (token) return token;
  const times = [form.when, form.than_when].filter((t) => t.period), inside = flat(told);
  const covers = (fits) => times.some((t) => (t.period === "range" ? fits(t) : true));
  /** Whether a year they named is inside one of the form's times. */
  const holds = (t, y) => {
    if (t.period === "range") return (t.from || "0").slice(0, 4) <= y && (t.to || "9").slice(0, 4) >= y;
    const near = { this_year: 0, last_year: -1, next_year: 1 }[t.period];
    return near !== undefined ? Number(y) === now + near : ["ramadan", "eid_fitr", "eid_adha"].includes(t.period) ? t.n === Number(y) || !t.n : !["today", "yesterday"].includes(t.period);
  };
  const year = (text.match(/\b20\d\d\b/g) || []).find((y) => !inside.includes(y) && !times.some((t) => holds(t, y)));
  if (year) return year;
  const month = MONTH_WORDS.findIndex((re, i) => re.test(text) && !re.test(inside) && !covers((t) => [t.from, t.to].some((d) => Number(d.slice(5, 7)) === i + 1) || (t.from && t.to && t.from.slice(0, 7) < t.to.slice(0, 7))));
  if (month >= 0) return text.match(MONTH_WORDS[month])[0];
  const when = text.match(TIME_WORDS);
  if (when && !times.length && !/month/.test(form.by) && !inside.includes(when[0]) && !form.amounts.some((a) => a.per || a.unit !== "money")) return when[0];
  if (EXCEPT.test(text) && !form.except.length) return text.match(EXCEPT)[0];
  const place = homes.find((code) => new RegExp(`(?<![\\p{L}\\p{N}])(?:${countryWords(code)})(?![\\p{L}\\p{N}])`, "iu").test(code === "US" ? sent.replace(/\bus\b/g, " ") : sent) && !form.countries.includes(code) && !new RegExp(`(?<![\\p{L}\\p{N}])(?:${countryWords(code)})(?![\\p{L}\\p{N}])`, "iu").test(told));
  return place && !form.currency ? place : "";
}

const SECOND = [["why", /\bwhy\b|\bwhys\b|\bhow come\b|\bwhat(?:'s| is| was) the reason\b|\bkyu+n?\b|\bkyon\b|क्यों|کیوں|لماذا|ليش/], ["what_for", /\bwhat (?:(?:was|were|is) (?:it|that|this|they) (?:all )?(?:for|used for|spent on))\b|\bwhat for\b|\b(?:and|but) (?:for|on) what\b|\b(?:for|on) what\s*\??$/]];
const MINE = /\b(?:i|i'm|i've|my|me|mine|myself|main|mera|meri|mere|mujhe|maine)\b/, OURS = /\b(?:we|we're|we've|our|ours|us|family|household|ham|hum|humne|hamne|hamara|hamari|hamare|humara|humari|humare|ghar)\b/;
/**
 * @param {unknown} reply what the service sent back
 * @param {string} sent the message as it was sent, tokens and all
 * @param {{ today: string, homes?: string[] }} known
 * @returns {{ form: object } | { why: string }} `why` is for tests and never shown
 */
export function readForm(reply, sent, { today, homes = [] }) {
  const text = typeof reply === "string" ? reply.trim() : "";
  if (!text || text.length > MOST) return { why: "size" };
  // One wrapping some services add. Anything else around the object is not JSON, and is turned down.
  const body = text.match(/^```(?:json)?\s*\n([\s\S]*)\n```$/)?.[1] ?? text;
  let form;
  try { form = JSON.parse(body); } catch { return { why: "not json" }; }
  if (!shaped(form, sent, Number(today.slice(0, 4)))) return { why: "not the form" };
  const n = [form.when, form.than_when].find((t) => /^(?:last|next)_(?:days|weeks|months|years)$/.test(t.period) && !numbersSaid(sent).has(t.n) && !COUPLE.test(sent) && !/[^\p{ASCII}⟦⟧’‘“”–—£€₹]/u.test(sent));
  if (n) return { why: "a number nobody said" };
  if (form.top > 1 && !numbersSaid(sent).has(form.top)) form.top = 0;
  const missing = lost(form, sent, homes, Number(today.slice(0, 4)));
  if (missing) return { why: `left out: ${missing}` };
  // A second half of the question that the service passed over.
  const words = plainDigits(flat(sent));
  if (!["help", "change", "other", "cannot", "unsure", "people", "convert", "advice"].includes(form.ask)) for (const [also, re] of SECOND) if (re.test(words) && !form.also.includes(also)) form.also.push(also);
  // Whose money it is can be read from the words themselves.
  const said = flat(sent), mine = MINE.test(said), ours = OURS.test(said.replace(/\bus dollars?\b/g, " "));
  if (["me", "family", ""].includes(form.whose) && mine !== ours) form.whose = mine ? "me" : "family";
  else if (form.whose === "family" && !ours && /^[\p{ASCII}⟦⟧’‘“”–—£€₹]*$/u.test(sent)) form.whose = "";
  return { form };
}
