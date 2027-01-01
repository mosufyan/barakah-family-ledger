/**
 * The form of askForm.js filled in here, by plain rules and in any of the app's languages, for a question the usual steps
 * did not answer. Nothing is sent anywhere. Strict on purpose: a word that has no place in the form means no form at all,
 * so an answer from here is never about less than what was asked.
 */
import { currencyOf, MONEY } from "../../src/countries.js";
import { formOf } from "./askForm.js";
import { MONTHS } from "./dailyWords.js";
import { inEverydayEnglish, withNames } from "./everydayWords.js";
import { match, saysNothing } from "./formFigures.js";
import { countryWords } from "./places.js";
import { homeName } from "../../src/homes.js";
import { plansIn } from "./plainPlans.js";
import { digitsFromSpokenNumbers } from "./writeParse.js";

const pad = (n) => String(n).padStart(2, "0"), escaped = (x) => String(x).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const lastDay = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
const MON = MONTHS.map((m) => (m === "may" ? "may" : m === "september" ? "sept?(?:ember)?" : `${m.slice(0, 3)}(?:${m.slice(3)})?`)), MONTH = `(?:${MON.join("|")})`;
const monthOf = (word) => MONTHS.findIndex((m) => m.slice(0, 3) === word.toLowerCase().slice(0, 3)) + 1;
const shift = (day, n) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
const range = (from, to = from) => ({ period: "range", n: 0, from, to });
const whole = (y, m) => range(`${y}-${pad(m)}-01`, `${y}-${pad(m)}-${pad(lastDay(y, m))}`);
const NUMBER = { a: 1, one: 1, couple: 2, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, eighteen: 18 };
const number = (w) => NUMBER[w] || Number(w) || 0;
const SPAN = "(\\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|eighteen|couple(?: of)?)";

/** Every time said, in order, with the text without them. */
function timesIn(text, today) {
  const [Y, M] = today.split("-").map(Number), found = [];
  let rest = text;
  const take = (re, make) => { for (;;) { const m = re.exec(rest); if (!m) return; const when = make(m); if (!when) return; found.push({ at: m.index, when }); rest = `${rest.slice(0, m.index)}${"◦".padEnd(m[0].length, " ")}${rest.slice(m.index + m[0].length)}`; } };
  const past = (m, y) => Number(y) || (m > M ? Y - 1 : Y), lead = "(?:(?:in|during|for|over|on|of|from|by|through|throughout) )?(?:the )?(?:(?:whole|entire|month|year|rest) of )?";
  const yearSaid = (mo, said) => (/^this/i.test(said || "") ? Y : /^last/i.test(said || "") ? Y - 1 : past(mo, said));
  const d = `(?:the )?(?:(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTH})|(${MONTH}) (\\d{1,2})(?:st|nd|rd|th)?)(?!\\d)(?:,? (20\\d\\d))?`, dayOf = (a, i) => { const m = monthOf(a[i + 1] || a[i + 2]), n = Number(a[i] || a[i + 3]), y = past(m, a[i + 4]); return n <= lastDay(y, m) ? `${y}-${pad(m)}-${pad(n)}` : ""; };
  // "From 10 to 20 October", and a week at either end of a month.
  take(new RegExp(`\\b(?:between |from )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:and|to|till|until|-) (?:the )?(\\d{1,2})(?:st|nd|rd|th)? (?:of )?(${MONTH})(?: (20\\d\\d))?\\b`, "i"), (m) => { const mo = monthOf(m[3]), y = past(mo, m[4]), [a, b] = [Number(m[1]), Number(m[2])]; return a > 0 && a <= b && b <= lastDay(y, mo) && range(`${y}-${pad(mo)}-${pad(a)}`, `${y}-${pad(mo)}-${pad(b)}`); });
  take(new RegExp(`\\b(?:in |during |over )?(?:the )?(first|last) (week|\\d{1,2} days) (?:of|in) (?:(${MONTH})(?: (20\\d\\d))?|(this|last) month)\\b`, "i"), (m) => { const back = m[5]?.toLowerCase() === "last" ? 1 : 0, mo = m[3] ? monthOf(m[3]) : ((M - 1 - back + 12) % 12) + 1, y = m[3] ? past(mo, m[4]) : back && M === 1 ? Y - 1 : Y, n = parseInt(m[2], 10) || 7, end = lastDay(y, mo); return n < 28 && (/first/i.test(m[1]) ? range(`${y}-${pad(mo)}-01`, `${y}-${pad(mo)}-${pad(n)}`) : range(`${y}-${pad(mo)}-${pad(end - n + 1)}`, `${y}-${pad(mo)}-${pad(end)}`)); });
  take(/\b(?:on |over |at )?(?:the )?last weekend\b/i, () => { const saturday = shift(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) - 2); return range(saturday, shift(saturday, 1)); });
  // Before and after: the month that is named is not in it.
  take(new RegExp(`\\bafter ${d}`, "i"), (m) => { const a = dayOf(m, 1); return a && a < today && { ...range(shift(a, 1)), to: "" }; });
  take(new RegExp(`\\bbefore ${d}`, "i"), (m) => { const a = dayOf(m, 1); return a && a.slice(5) !== "01-01" && range(`${a.slice(0, 4)}-01-01`, shift(a, -1)); });
  take(new RegExp(`\\bafter (?:the end of )?(${MONTH})(?: (20\\d\\d))?\\b`, "i"), (m) => { const mo = monthOf(m[1]), y = past(mo, m[2]), from = mo === 12 ? `${y + 1}-01-01` : `${y}-${pad(mo + 1)}-01`; return from <= today && { ...range(from), to: "" }; });
  take(new RegExp(`\\bbefore (${MONTH})(?:,? (20\\d\\d|this year|last year))?\\b`, "i"), (m) => { const mo = monthOf(m[1]), y = yearSaid(mo, m[2]); return mo > 1 && range(`${y}-01-01`, `${y}-${pad(mo - 1)}-${pad(lastDay(y, mo - 1))}`); });
  take(new RegExp(`\\b(?:until|till|up to) (?:the end of )?(${MONTH})(?:,? (20\\d\\d|this year|last year))?\\b`, "i"), (m) => { const mo = monthOf(m[1]), y = yearSaid(mo, m[2]); return range(`${y}-01-01`, `${y}-${pad(mo)}-${pad(lastDay(y, mo))}`); });
  take(/\b(?:since|after) (?:the )?summer(?: (?:ended|finished|was over|holidays?))?\b(?! (?:start|began))/i, () => ({ ...range(`${M > 8 ? Y : Y - 1}-09-01`), to: "" }));
  take(new RegExp(`\\b(?:between|from) ${d} (?:and|to|till|until) ${d}`, "i"), (m) => { const [a, b] = [dayOf(m, 1), dayOf(m, 6)]; return a && b && range(m[10] && !m[5] ? `${m[10]}${a.slice(4)}` : a, b); });
  take(new RegExp(`\\b(?:between|from) (${MONTH})(?: (20\\d\\d))? (?:and|to|till|until|through) (?:the end of )?(${MONTH})(?: (20\\d\\d))?\\b`, "i"), (m) => { const [a, b] = [monthOf(m[1]), monthOf(m[3])], to = past(b, m[4]), from = Number(m[2]) || (a <= b ? to : to - 1); return range(`${from}-${pad(a)}-01`, `${to}-${pad(b)}-${pad(lastDay(to, b))}`); });
  take(new RegExp(`\\bsince ${d}`, "i"), (m) => { const a = dayOf(m, 1); return a && { ...range(a), to: "" }; });
  take(new RegExp(`\\bsince (?:the (?:start|beginning) of )?(${MONTH})(?: (20\\d\\d))?\\b`, "i"), (m) => ({ ...range(`${past(monthOf(m[1]), m[2])}-${pad(monthOf(m[1]))}-01`), to: "" }));
  take(/\bsince (?:the (?:start|beginning) of )?(20\d\d)\b/i, (m) => ({ ...range(`${m[1]}-01-01`), to: "" }));
  take(/\b(?:since|from) (?:the (?:start|beginning) of (?:the|this) year|new year)\b/i, () => ({ period: "this_year" }));
  take(new RegExp(`\\b(?:on )?${d}`, "i"), (m) => { const a = dayOf(m, 1); return a && range(a); });
  take(new RegExp(`\\b${lead}(${MONTH})(?:'s)?(?:,? (20\\d\\d)| (last|this) year)?\\b(?! (?:me|we|i)\\b)`, "i"), (m) => (/^may$/i.test(m[0]) && /\bmay (?:be|i|we)\b/i.test(rest) ? null : whole(m[3] ? (m[3].toLowerCase() === "last" ? Y - 1 : Y) : past(monthOf(m[1]), m[2]), monthOf(m[1]))));
  take(new RegExp(`\\b${lead}(?:q([1-4])|(first|second|third|fourth|last) quarter)(?: of)?(?: (20\\d\\d)| (last|this) year)?\\b`, "i"), (m) => { const q = Number(m[1]) || { first: 1, second: 2, third: 3, fourth: 4, last: m[3] || m[4] ? 4 : 0 }[m[2].toLowerCase()]; if (!q) return { period: "last_quarter" }; const y = Number(m[3]) || (m[4]?.toLowerCase() === "last" ? Y - 1 : Y); return range(`${y}-${pad(q * 3 - 2)}-01`, `${y}-${pad(q * 3)}-${pad(lastDay(y, q * 3))}`); });
  take(new RegExp(`\\b${lead}(first|second) half(?: of)?(?: (20\\d\\d)| (last|this|the) year)?\\b`, "i"), (m) => { const y = Number(m[2]) || (m[3]?.toLowerCase() === "last" ? Y - 1 : Y); return m[1].toLowerCase() === "first" ? range(`${y}-01-01`, `${y}-06-30`) : range(`${y}-07-01`, `${y}-12-31`); });
  take(new RegExp(`\\b${lead}(?:last|past|previous) ${SPAN} (day|week|month|year)s?\\b`, "i"), (m) => ({ period: `last_${m[2].toLowerCase()}s`, n: number(m[1].toLowerCase().split(" ")[0]) }));
  take(new RegExp(`\\b${lead}(?:next|coming) ${SPAN} (day|week|month|year)s?\\b`, "i"), (m) => ({ period: `next_${m[2].toLowerCase()}s`, n: number(m[1].toLowerCase().split(" ")[0]) }));
  take(new RegExp(`\\b${lead}(last|this|next) (week|month|quarter|year)(?:'s)?\\b`, "i"), (m) => { const p = `${m[1]}_${m[2]}`.toLowerCase(); return p === "next_week" || p === "next_quarter" ? null : { period: p }; });
  take(/\b(?:in |during |for |over )?(?:the )?(last |this )?ramadan(?: (20\d\d))?\b/i, (m) => ({ period: "ramadan", n: Number(m[2]) || 0 }));
  take(new RegExp(`\\b${lead}(20[0-4]\\d)(?:'s)?\\b`, "i"), (m) => range(`${m[1]}-01-01`, `${m[1]}-12-31`));
  take(/\b(today|yesterday)(?:'s)?\b/i, (m) => ({ period: m[1].toLowerCase() }));
  take(/\b(?:all together so far|of all time|all time|ever|so far in total|in my life)\b/i, () => ({ period: "all" }));
  return { times: found.sort((a, b) => a.at - b.at), rest };
}

const SCALE = { k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, million: 1e6, m: 1e6, crore: 1e7 };
const CODES = [...new Set([...MONEY].flatMap(([code, { name, symbol }]) => [code.toLowerCase(), name.toLowerCase(), name.toLowerCase().split(" ").at(-1), symbol.trim().toLowerCase()]))].filter((w) => w && !/^(?:all|try|top|mad|cup|won|real|som|mark|sole?|pa|le|l|r|k|t|e|g|d)$/.test(w) && !/^\p{Sc}$/u.test(w)).concat("rm", "rs", "quid", "bucks?").sort((a, b) => b.length - a.length);
const UNIT = `(?:${CODES.map((w) => (w === "bucks?" ? w : `${escaped(w)}${w.length > 3 ? "s?" : ""}`)).join("|")})`;
const AMOUNT = new RegExp(`(?<![\\p{L}\\p{N}.,])(?:(?:\\p{Sc}|${UNIT})\\s?)?\\d[\\d,]*(?:\\.\\d+)?(?:\\s?(?:${Object.keys(SCALE).join("|")})(?![\\p{L}]))?(?:\\s?(?:\\p{Sc}|${UNIT})(?![\\p{L}]))?(?![\\p{L}\\p{N}%]|\\s?(?:%|percent|times|days?|weeks?|months?|years?|biggest|largest|most))`, "giu");

const MEASURE = [
  ["paid_off", /\b(?:paid|pay|paying|put) (?:off|towards?|back on) (?=.*\b(?:loan|debt|card|mortgage)s?\b)|\brepaid\b/i],
  ["saved", /\b(?:did|do|have|has|had|are|am|were|can)? ?(?:i|we)? ?(?:managed? to )?(?:saved?|saving)\b|\bsavings? rate\b|\bput (?:by|away)\b/i],
  ["invested", /\b(?:put|pay|paid|add(?:ed)?|move[d]?) (?:money |more )?(?:in|into|to|towards) (?:my |our |the )?investments?\b|\b(?:invest(?:ed|ing)?)\b/i],
  ["given", /\b(?:donat\w+|giv(?:e|en|ing) (?:to|in|as) (?:charity|sadaqah)|gave (?:to|in|as) (?:charity|sadaqah)|given away|giving away)\b/i],
  ["income", /\b(?:earn(?:ed|ing|ings|s)?|income|got paid|get paid|paid me|come in|came in|coming in|received?|made|make|brought in|brings? in|takings)\b/i],
  ["spending", /\b(?:spen[dt]|spendings?|spends|expenses?|paid|pay|paying|payments?|costs?|costing|went on|gone on|going on|goes on|go on|gone|went out|bought|buy|buying|blew|expenditure|outgoings?|used|put into|run (?:me|us)|(?:fork(?:ed)?|shell(?:ed)?|splash(?:ed)?) out|set (?:me|us) back|bills?|total(?:led)?)\b/i],
];
const GLUE = /\b(?:how much|how many|how|what's|whats|what|is|was|were|are|am|be|been|being|has|have|had|having|did|do|does|the|a|an|my|our|i|we|me|us|mine|ours|you|your|in|on|at|for|of|to|from|with|by|and|so|then|also|please|pls|just|now|right now|really|actually|altogether|overall|total|in total|totals|in all|all|all in|that|this|it|its|there|tell|show|give|see|know|can|could|will|would|want|need|get|let|money|cash|amount|sum|figure|much|many|far|up|out|about|around|roughly|been|kind|sort|stuff|things?|everything|any|some|or|if|when|which|where|who|bank|check|looking|look|find|work|add|sum|each|every|per|month|months|monthly|mein|bhai|yaar|hey|hi|hello|salam|assalamualaikum|ok|okay|thanks|thank|again|still|exactly|say|said|think|got|as|not|i'm|we're|i've|we've|i'd|dear|quick|question|quickly|account|accounts|family|household|house|whole|together|between|both|over|during|entries|entry|transactions?|daily|barakah|app|new)\b|[?!.,;:"()-]|(?<![\p{L}])'|'(?![\p{L}])|~(?:from|to|in)\b/giu;

const HEAD = /^\W*(?:(?:hey|hi|hello|salam|assalam\w*(?: alaikum)?|ok(?:ay)?|so|and|also|please|pls|barakah|um+|uh+|just|quick question|bhai|yaar|listen|umm)\b[\s,.!:-]*|(?:can|could|would|will) you (?:please )?(?:tell|show|give|check|work out|find out|let)?\b(?: me| us)?(?: know)?\s*|(?:i|we)(?:'d| would)? (?:want|like|need) to (?:know|see|check)\b\s*|(?:do you know|any idea|remind me|tell me|let me know|i wonder|i was wondering|wondering)\b\s*)+/i;

/** A question whose subject is a relative: their own money, which nobody else can see here. */
const RELATIVE = "(?:my |our )?(?:wife|husband|mum|mom|mother|ammi|dad|father|abbu|brother|sister|son|daughter|cousin|uncle|aunt|parents|in-laws|mama|papa|baba|khala|mamu)";
const HOLDS_MONEY = "(?:salary|income|spending|balances?|wallets?|accounts?|savings|expenses|daily|debts?|loans?|net worth|funds?|pots?|goals?|purse|pocket|card|money|budget|bills?)";
/** @param {string[]} names the first names of the others in the household */
export const aboutTheirs = (text, names = []) => {
  const who = [RELATIVE, ...names.filter((n) => n.length > 1).map(escaped)].join("|");
  return new RegExp(`\\b(?:did|does|do|is|has|was|can|will) (?:${who})(?:'s)?\\b.*\\b(?:spend|spent|spending|earn|earned|earning|make|made|save|saved|saving|owe|owes|have|got|paid|pay|buy|bought|in debt)\\b|\\b(?:${who})'?s (?:[\\p{L}]+ ){0,2}?${HOLDS_MONEY}\\b|\\bhow much (?:money )?(?:has|does|did) (?:${who})\\b`, "iu").test(text) && !/\b(?:send|sent|give|gave|given|cost|owe|owes|pay|paid)(?: back)? (?:to )?(?:me|us|her|him|them)\b|\b(?:did|do|have|can|could) (?:i|we)\b|\bback\b/i.test(text);
};

/**
 * @param {string} message
 * @param {{ today: string, figures: object, homes: string[] }} known `figures` as formFigures.js makes them, for the names in it
 * @returns {{ form: object, restore: (text: string) => string, whose: string } | null}
 */
export function readPlainForm(message, known) {
  const read = readWords(message, known);
  if (!read) return null;
  // A time that was not understood must not pass for a name: "the past 115 days" is not the wallet called Rainy day.
  const { wallets, names } = known.figures, whole = [...wallets.map((w) => w.name), ...names.categories.map((c) => c.name)].filter((n) => OF_TIME.test(n)).sort((x, y) => y.length - x.length);
  const said = [...(read.form.things || []), ...(read.form.than_things || []), ...(read.form.except || [])].map((t) => whole.reduce((t2, n) => t2.replace(new RegExp(escaped(n), "ig"), " "), t.said));
  if (said.some((t) => OF_TIME.test(t))) return null;
  return read;
}
const OF_TIME = /\b(?:days?|weeks?|months?|years?|weekends?|past|last|previous|ago|before|after|since|until|yesterday|today|tomorrow|tonight)\b/i;
function readWords(message, { today, figures, homes = [], left = "" }) {
  const typed = String(message || "").replace(/\bUS\b(?! (?:dollars?|\$))/g, "USA").replace(/\s+/g, " ").trim().slice(0, 400);
  const names = [...figures.wallets.map((w) => w.name), ...figures.wallets.flatMap((w) => w.name.split(" ")).filter((w) => w.length > 3), ...figures.names.categories.map((c) => c.name)];
  const plain = inEverydayEnglish(typed);
  let text = withNames(plain.text, names).replace(/(?<=\p{L})’(?=\p{L})/gu, "'").replace(HEAD, "").replace(/\bevery month\b/gi, "per month").trim();
  if (!text || /[\p{Script=Arabic}\p{Script=Devanagari}]/u.test(text) || aboutTheirs(text)) return null;
  text = digitsFromSpokenNumbers(text).replace(/\b(?:eating|eat|ate|dining|meals|food) out\b(?: food)?/gi, "restaurants").replace(/\b(\p{L}+ (?:total )?bill)\b(.*)\b(?:received|came|come)\b/giu, "$1$2 cost");
  // "The cat in 2026, food and vet and everything": what comes after the comma is all part of it.
  text = text.replace(/,[^,?]*\band (?:everything|all(?: that| of it)?|the lot|so on)\b[^,?]*/i, " ");
  text = text.replace(/^\W*(?:at (?:the|this) (?:pace|rate)(?: (?:we|i)(?: are|'re|'m| am) going)?|if (?:i|we) (?:keep|carry) (?:going|on)(?: like this)?),? /i, "").replace(/\bprevious year\b/i, "last year").replace(/\b(petrol|fuel|diesel|gas) fill(?:ed)?[- ]?ups?\b/i, "$1").replace(/\b(?:the )?(first|1st) of (?=(?:january|february|march|april|may|june|july|august|september|october|november|december)\b)/i, "1 ").replace(/,? all in\W*$/i, "");
  text = text.replace(/\b(?:bring|brought|bringing|take|took) home\b/gi, "earn");
  // Two wishes at once, whether a loan came back, and how often a budget was passed have steps of their own.
  if (/\bboth\b|\bpa(?:id|y)\b.*\bback\b|\b(?:how often|how many times)\b.*\bover\b|\binterest\b.*\bpa(?:y|id|ying)\b/i.test(text)) return null;
  text = text.replace(/\bwhen (?:will )?((?:the |my |our )?[\p{L}' ]*\bloan)\b(?: will)? (?:finish\w*|end\w*|be (?:finished|over|done|paid off)|is? over|over)\b/iu, "when will $1 be paid off");
  text = text.replace(/^\W*((?:the |my |our )?[\p{L}' ]*\bloan)\b when(?: will)? finish\w*(?: be)?\W*$/iu, "when will $1 be paid off");
  if (/^\W*(?:i|we) keep\b/i.test(text)) return null;
  text = text.replace(/\b(?:mon|tues?|wed(?:nes)?|thur?s?|fri|sat(?:ur)?|sun)(?:day)?,? (?=(?:the )?\d{1,2}(?:st|nd|rd|th)?\b)/gi, "").replace(/^\W*(?:on )?(?:what|which) (?:days|dates) (?:did|have) (?:i|we) (?:go(?:ne)? to|been to|buy|bought|pay|paid(?: for)?|visit(?:ed)?|eat at|use)\b/i, "show all");
  text = text.replace(/\b(?:up|down|higher|lower)(?: or down)? (?:on|than|from|compared (?:to|with)) (?:the )?last (year|month)\b/i, "this $1 compared to last $1");
  text = text.replace(/\bin an? (?:normal|usual|typical|average|ordinary) (week|day)\b/i, "per $1").replace(/\btop (\d{1,2}|two|three|four|five|six|ten) things (?:that )?(?:i|we) (?:spen[dt]|bought|buy)(?: (?:money |most )?on)?\b/i, "top $1 categories").replace(/\bfill(?:ed)?[- ]up (?=(?:my|the|our) (?!car\b|van\b|tank\b|bike\b))/i, "");
  if (/\beating (?:up|into)\b|^\W*remind\b|\b(?:normal|average|typical|usual) (?:day|week)\b/i.test(text)) return null;
  text = text.replace(/\b(my|our) pay(?=\s+(?:come|came|land|landed|arrive|arrived|get|go|went)\b)/i, "$1 salary");
  // Asked for the day, for the wallet that holds most, for one payment, for money both ways, or for how far apart two are: none of them is a total.
  const extreme = /\b(?:most|least|highest|lowest|biggest|smallest|cheapest|dearest|priciest|busiest|expensive)\b/i.test(text);
  if (!extreme) text = text.replace(/^\W*(?:on )?(?:what|which) (?:day|date) (did|was|were)\b/i, "when $1");
  // One shop for each kind of place, and one trip there.
  text = text.replace(/\b(?:which|what) (restaurant|takeaway|caf[eé]|coffee shop|supermarket|market|grocery (?:shop|store))s?\b/i, (_m, kind) => `which shop ${/^c/i.test(kind) ? "coffee" : /^[rt]/i.test(kind) ? "restaurants" : "groceries"}`);
  const often = extreme && /\bwhich shops?\b/i.test(text) && /\b(?:go|goes|went|visit\w*|use|used|been|shop at|order(?:ed)? from|eat|ate)\b[^?]*\bmost\b|\bmost often\b/i.test(text);
  if (/\bwhich shops?\b/i.test(text)) text = text.replace(/\b(?:gets?|got|takes?|took|visit(?:ed)?|used?|eat|ate|shop at|order(?:ed)? from|often|most of(?= my| our| the))\b/gi, (w) => (/^most/i.test(w) ? "most" : " ")).replace(/\b(?:do|did|have|has|had) (?:i|we)(?: been)?(?: (?:go|gone|went|been))?(?: to)?\b/gi, " ");
  text = text.replace(/\b(smallest|cheapest|biggest|largest) (grocery|supermarket|food) (?:shop|trip|visit|run)\b/i, "$1 groceries purchase").replace(/^\W*(?:what(?:'s| is) )?(?:my |our |the )?(?:average|usual|typical) (?!(?:month|week|day|monthly|weekly|daily)\b)([\p{L}'& ]+?) (?:trip|visit|shop|order|price)\b/iu, "average $1 per time").replace(/^\W*(?:what(?:'s| is) )?(?:my |our |the )?(?:average|usual|typical) (restaurant|caf[eé]|coffee|takeaway|food) (?:bill|meal)\b/i, "average $1 per time");
  text = text.replace(/\bmore on (.+?) or (?:on )?(.+?)(?= (?:this|last|in|over|since)\b|\W*$)/i, "compare $1 vs $2");
  // Tips by their own name: what was left as one, or tipped.
  text = text.replace(/\b(?:leave|left|give|gave|pay|paid) (?:in|as) (?=tips?\b)/i, "spend on ").replace(/\b(did|have|do) (i|we) (?:tip|tipped)\b/i, "$1 $2 spend on tips");
  // A part of what comes in or goes out.
  text = text.replace(/^\W*(?:how much|what(?: share| part| percent(?:age)?)?) of (?:my|our) (wages?|salary|income|pay|earnings|money|spending)( \p{L}+ | )(?:goes?|went|is going|is spent|do (?:i|we) spend|did (?:i|we) spend)(?: (?:on|to|into|towards))? /iu, (_m, of, said) => `what share of my ${/money|spending/i.test(of) ? "spending" : "income"}${said}goes to `);
  text = text.replace(/\b(?:send|sent) (?=(?!to\b|money\b|home\b|back\b|into\b|from\b|in\b|over\b|each\b|every\b|last\b|this\b)\p{L})/giu, "spent on ");
  if ((!extreme && /^\W*(?:what|which) (?:day|date|time)\b/i.test(text)) || /\bwhich (?:wallet|account)\b.*\b(?:has|holds|money in)\b|\b(?:biggest|largest|smallest|dearest) shop at\b|\bcame in and\b.*\bout\b|\bdifference between\b.*\b(?:balance|wallets?|accounts?)\b|\bbills? (?:and|plus|&) |(?:\band|\bplus|&|,) (?:the |my |our )?bills?\b/i.test(text)) return null;
  text = text.replace(/\btotal amount\b(?: (?:that|of))?/i, "total").replace(/\b(i|we)'ve\b/gi, "$1 have");
  const early = planned(text, { today, figures });
  if (early) return early;
  // Two questions in one: the first is answered here, and what is left is handed back, to be said and offered.
  const second = /\b(?:compare|difference)\b/i.test(text) ? null : text.match(/^(.{8,}?)(?:\s*,\s*(?:and )?|\s+and\s+(?:also )?|\s*\?\s*(?:and )?)(?=((?:when|why|how|what|who|where|which|did|do|does|is|are|was|were|can|has|have|cost)\b\s*.*?)\W*$)/i);
  // "Kids clothes, how much have I put into that this year" names its subject first: one question, read as one.
  if (second && !left && !/\b(?:how|what|whats|when|who|which|where|why|did|do|does|is|are|was|were|can|has|have|spent|spend|spending|total|paid|cost|show|list|give)\b/i.test(second[1])) {
    const joined = second[2].replace(/\b(?:it|that|this|them|those|these)\b(?!\s+(?:year|month|week|quarter|day))/i, second[1].trim());
    const whole = joined === second[2] ? null : readPlainForm(joined, { today, figures, homes, left: "one" }) || readPlainForm(joined.replace(/\b(?:put|puts|putting) (?:in(?:to)?|on|towards)\b/i, "spent on"), { today, figures, homes, left: "one" });
    if (whole || second[1].trim().split(/\s+/).length > 3) return whole;
    const read = readPlainForm(second[1], { today, figures, homes, left: second[2] });
    return read && { ...read, left: second[2].trim() };
  }
  if (second) {
    const read = left ? null : readPlainForm(second[1], { today, figures, homes, left: second[2] });
    return read && { ...read, left: second[2].trim() };
  }
  // Plans, reasons and advice have forms of their own that need more than words put in their places.
  if (/\b(?:why|should|afford|if|suppose|predict|forecast|expected?|estimate|likely|will|would|going to|next (?:month|year)|plan|suggest|recommend|idea|ideas|zakat|nisab|convert|exchange|rate|how (?:do|can|should) (?:i|we)|goal|goals|target|retire|by when|on track|enough|reach|worth it|run out|last (?:me|us)|budgeted for|split|set (?:up|a|my|the|our)|halal|haram|riba)\b/i.test(text)) return null;

  text = text.replace(/\b(?:for )?(?:all|the) year(?: long)?\b(?=\W*$)/i, "this year").replace(/\b(?:damage|bill total|amount|costs me|so far)\b(?=\W*$|\s+(?:this|last|in)\b)/i, " ").replace(/\b(take|took|taken) from me\b/i, "cost").replace(/\b(?:bring|brought|brings) in\b/i, "earn").replace(/(?<!\b(?:until|till|to|after|before|since) )\b(?:at |by )?the end of (?=(?:january|february|march|april|may|june|july|august|september|october|november|december|last|20\d\d)\b)/i, "in ").replace(/\blast time (?=(?:i|we)\b)/i, "when did last ").replace(/^\W*last (?=[\p{L}' ]+ (?:visit|payment|trip)\W*$)/iu, "when was the last ").replace(/\b(when\b.*) (?:visit|payment|trip)(?=\W*$)/i, "$1").replace(/^\W*(?:average|avg\.?|usual|typical) (?:cost|price) of (?:a|an|one) (.+?)\W*$/i, "average $1 per time").replace(/\bper visit(?: to)?\b/i, "per time").replace(/\bavg\b\.?/gi, "average").replace(/\b(?:how many times|how often|when)\b(.*?)\bfill(?:ed)?[- ]?up\b(?! (?:at|with|from))/i, (m) => m.replace(/fill(?:ed)?[- ]?up/i, "fuel")).replace(/\b(?:send|sent)(?: money)? to\b/gi, "give to").replace(/^\W*(?:everything|all)(?: i)?(?: spent)? (?=except|but|other than|apart from)/i, "spending ").replace(/\b(?:over |in |during )?the (?:summer|winter|autumn|spring),? (?=(?:january|february|march|april|may|june|july|august|september|october|november|december) (?:to|till|until)\b)/i, "from ").replace(/^(.+?) visits\b/i, "how many times $1").replace(/\bweekly spend\w*/i, "spending a week").replace(/^\W*show (?:me )?all (.+?) (?:rides?|trips?|visits?|orders?)\W*$/i, "show all $1");
  // Rupees, naira, lira: the money of one of their countries stands for that country, when it is spending that is asked about.
  for (const code of homes.length > 1 ? homes : []) { const m = MONEY.get(currencyOf(code)), last = m?.name.toLowerCase().split(" ").at(-1); if (last && homes.filter((h) => MONEY.get(currencyOf(h))?.name.toLowerCase().endsWith(last)).length === 1) text = text.replace(new RegExp(`\\b(?:in )?${escaped(last)}s?\\b(?= (?:spending|expenses|income)\\b)`, "i"), `${homeName(code)}`); }
  // What no form can say: who paid, for each person, the cash of one purse, one trip.
  if (/\b(?:who|whose|where|cash|trips?|persons?|people|head|capita|child|kid|km|mile|litre|liter|hour|hourly|receipts?)\b/i.test(text.replace(/\b(?:per|a|each) trip\b|\bhow many trips\b/gi, " "))) return null;
  const form = { ask: "", things: [], than_things: [], except: [], countries: [] };
  // Whose.
  form.whose = /\b(?:we|our|ours|us|family|household)\b/i.test(text) ? "family" : /\b(?:i|my|me|mine|i've|i'd|i'm)\b/i.test(text) || (plain.language && /\bmy\b/i.test(text)) ? "me" : "";
  const read = timesIn(text, today), { times } = read;
  let { rest } = read;
  if (times.length > 2 || /\b(?:between|before|after|since|until|till)\b/i.test(rest)) return null;
  // "Is electricity down since October": the months from then on beside the ones before.
  const turned = text.match(new RegExp(`\\b(?:up or down|up|down|higher|lower|more|less|cheaper|dearer|risen|fallen|rising|falling|dropped|increased|decreased)\\b.*\\b(after|since) (?:the end of )?(${MONTH})\\b(?! \\d)`, "i"));
  if (turned && times.length === 1 && times[0].when.from && !times[0].when.to && !/\bhow (?:much|many)\b|\b(?:most|least)\b/i.test(text)) {
    const list = thingsIn(rest.replace(/\b(?:up|down|or|higher|lower|more|less|cheaper|dearer|risen|fallen|rising|falling|dropped|increased|decreased|gone|go|went|going|come|came|spen[dt]\w*|expenses?|costs?|bills?)\b/gi, " "));
    if (!list || list.length > 1 || list.some((said) => !["category", "group", "note"].includes(match({ said, english: "", as: "spent_on" }, figures)?.kind))) return null;
    return { form: Object.assign(formOf({ ...form, ask: "trend", measure: "spending", by: "month", things: list.map((said) => ({ said, english: "", as: "spent_on" })), when: times[0].when }), { turn: true }), restore: String, whose: form.whose, sure: true };
  }
  // Weekends or weekdays alone. "Which weekday" and "by weekday" ask for all seven.
  const local = often ? { often } : {}, ends = rest.match(/(?<!\b(?:which|what|by|per|each|every|a) )(?:\b(?:on|at|over|during|in) )?(?:\bthe )?\b(weekend|weekday)s?\b/i);
  if (ends && !/\bweekend/i.test(rest) !== !/\bweekday/i.test(rest)) { local.days = `${ends[1].toLowerCase()}s`; rest = rest.replace(ends[0], " "); }

  // "The last 3 payments" counts them: it is no amount of money.
  rest = rest.replace(/\b(last|latest|recent|top|biggest|largest|smallest|cheapest) ([2-9]|10)\b(?= \p{L})/giu, (_m, w, n) => `${w} ${["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"][Number(n) - 2]}`);
  // Amounts: over or under one only.
  const kept = [];
  rest = rest.replace(AMOUNT, (m, ...a) => { const at = a.at(-2), before = rest.slice(Math.max(0, at - 24), at); kept.push({ said: m, role: /\b(?:over|above|more than|bigger than|at least|exceed\w*)\s*$/i.test(before) ? "over" : /\b(?:under|below|less than|smaller than|at most|up to)\s*$/i.test(before) ? "under" : "" }); return " • "; });
  if (kept.length > 1 || kept.some((k) => !k.role)) return null;
  if (kept.length) { form.amounts = [{ n: "⟦L1⟧", unit: "money", per: "", role: kept[0].role }]; rest = rest.replace(/\b(?:over|above|more than|bigger than|at least|exceed\w*|under|below|less than|smaller than|at most|up to)\s+•/gi, " "); }
  const restore = (x) => String(x).replace(/⟦L1⟧/g, kept[0]?.said ?? "");

  // Countries by name.
  for (const code of homes) { const re = new RegExp(`(?<![\\p{L}])(?:in |for |from )?(?:the )?(?:${code === "US" ? "usa|us|u\\.s\\.a?\\.?|america" : countryWords(code)})(?![\\p{L}])`, code === "US" ? "gu" : "giu"); if (re.test(rest)) { form.countries.push(code); rest = rest.replace(re, " "); } }
  if (code2(homes, rest)) return null;

  const has = (re) => { const hit = re.test(rest); if (hit) rest = rest.replace(new RegExp(re.source, re.flags.includes("g") ? re.flags : `${re.flags}g`), " "); return hit; };
  /** Except, without: up to the end or the next time. */
  const out = rest.match(/\b(?:except|excluding|without|not counting|not including|apart from|other than|leaving out|minus|but not)\s+(?:for |the |my |our )*([^◦?]+?)(?=\s*(?:◦|\?|$))/i);
  if (out) { rest = rest.replace(out[0], " "); form.except = out[1].split(/\s*(?:,|\band\b|\bor\b)\s*/).filter(Boolean).map((x) => ({ said: x.trim(), english: "", as: "spent_on" })); }
  const versus = /\b(?:vs\.?|versus|compared? (?:to|with)|against|than)\b/i.test(rest) || (/\bcompare\b/i.test(rest) && times.length === 2);

  let measure = "";
  const top = rest.match(/\b(?:top|biggest|largest|highest|last|latest|most recent|recent)\s+(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\b|\b(\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\s+(?:biggest|largest|highest|smallest|latest|most recent|most expensive|last)\b/i);
  const SHAPES = [
    ["over_budget", () => /\bbudgets?\b/i.test(rest)],
    ["count", () => has(/\bhow (?:many times|often|many)\b|\bnumber of (?:times)?\b|\bhow much times\b/i)],
    ["last", () => has(/\b(?:the |my |our )?first time\b/i) ? Boolean(form.order = "first") : /\bwhen\b/i.test(rest) && has(/\bfirst\b/i) && Boolean(form.order = "first")],
    ["last", () => /^\W*when (?:was|were|did)\b/i.test(rest) || /\bwhen\b/i.test(rest) && has(/\b(?:last|latest|most recent(?:ly)?)\b/i)],
    ["share", () => has(/\b(?:what |which )?(?:percent(?:age)?|proportion|share|fraction|part)(?: of)?\b|%/i)],
    ["rank", () => /\b(?:most|least|highest|lowest|biggest|top|cheapest|largest|smallest|best|worst|priciest|dearest|busiest|expensive)\b/i.test(rest) && /\b(?:month|months|week|day|weekday|category|categories|shops?|stores?|countr(?:y|ies)|wallet|year)\b/i.test(rest.replace(/\b(?:per|a|each) month\b/gi, " "))],
    ["list", () => /\b(?:biggest|largest|most expensive|priciest|highest|smallest|cheapest|lowest|latest|most recent|last|recent)\b/i.test(rest)],
    ["average", () => has(/\b(?:on )?average(?: of)?\b|\bavg\b|\busual(?:ly)?\b|\bnormal(?:ly)?\b|\btypical(?:ly)?\b|\b(?:per|a|each) (?=month|week|day|time|visit|trip)/i)],
    ["trend", () => has(/\b(?:by|per|each|every) month\b|\bmonth by month\b|\bmonthly\b|\bmonth to month\b|\bover time\b|\btrend\b|\bgoing (?:up|down)\b|\bgone (?:up|down)\b|\b(?:rising|falling|increasing|decreasing|climbing|growing)\b/i)],
    ["by", () => /\b(?:by|per|each) (?:category|shop|store|country|wallet|week|day|weekday)\b/i.test(rest)],
    ["debt", () => /\b(?:owe|owes|owed|owing|debts?)\b/i.test(rest) || (/\b(?:left|remaining|still|balance|outstanding|remains)\b/i.test(rest) && figures.wallets.some((w) => w.kind === "debt" && w.name.toLowerCase().split(/\W+/).filter((x) => x.length > 2).every((x) => rest.toLowerCase().includes(x)))) || (/\b(?:left|remaining|still to pay|outstanding)\b/i.test(rest) && /\b(?:loan|car|house|home|van|mortgage)\b/i.test(rest))],
    ["balance", () => /\b(?:balance|balances|holds?|holding|contains?)\b|\b(?:how much|what|what's|whats)\b.*\b(?:in|have|got|there|sitting|sits|left)\b/i.test(rest) && !/\b(?:spen[dt]|earn\w*|paid|income|cost|bought|receive\w*|saved|invested|came|come|go|went|gone)\b/i.test(rest)],
    ["list", () => /^\W*(?:show|list|see|all)\b/i.test(rest) && !/\b(?:total|how much|spending|income)\b/i.test(rest)],
    ["total", () => true],
  ];
  const [shape] = SHAPES.find(([, test]) => test());
  if (local.days && !["total", "count", "average", "list", "rank", "trend", "share", "by"].includes(shape)) return null;
  if (shape === "over_budget") return budgetForm(form, rest, times, { figures, restore });
  // Charity is what was given, under any of its names.
  if (/\b(?:charity|charitable|donations?)\b/i.test(rest) && !figures.names.categories.some((c) => /charity|donation/i.test(c.name) && figures.rows("expense", figures.unit).some((r) => r.names.includes(c.name)))) { measure = "given"; rest = rest.replace(/\b(?:charity|charitable|donations?|give|gave|given|giving|donated?|spen[dt]|total|paid|pay)\b/gi, " "); }
  // Into a wallet of theirs, or toward a debt: "how much did I put in the ISA", "how much gold did I buy".
  const into = !local.days && text.match(/\b(?:put|paid|pay|moved|move|added|add|transferred|transfer|sent|saved|bought|buy|invested?)\b/i) && figures.wallets.length && !measure && (times.length || /\b(?:did|have (?:i|we)|has)\b/i.test(text)) && !/\b(?:saved|now)\b/i.test(times.length ? "" : text) ? movedInto(rest, figures) : null;
  if (into && ["total", "balance", "count", "trend", "average", "compare"].includes(shape)) return movedForm(into, { form, shape, times, text, restore });
  // What is measured.
  if (!measure) for (const [m, re] of MEASURE) if (re.test(rest) && !(m === "income" && /\b(?:purchases?|expenses?|payments?|buy|bought|spen[dt])\b/i.test(rest))) { measure = m; rest = rest.replace(new RegExp(re.source, "gi"), " "); break; }
  if (measure === "spending" || measure === "income") rest = rest.replace(MEASURE.at(-1)[1].source ? new RegExp(MEASURE.at(-1)[1].source, "gi") : "", " ");
  // "Everything I have invested": what it is worth, when no time is said.
  if (measure === "invested" && shape === "total" && !times.length && !rest.replace(GLUE, " ").replace(/\b(?:everything|all|so far|total)\b/gi, " ").trim() && !/\b(?:did|do)\b/i.test(text)) return { form: formOf({ ...form, ask: "balance", measure: "investments" }), restore, whose: form.whose };
  if (measure === "saved" && !times.length && /^(?:all|total|everything|sum|together|combined|in|have|got|of)?$/i.test(rest.replace(GLUE, " ").replace(/\b(?:pots?|wallets?|funds?|goals?|combined|total)\b/gi, " ").trim()) && /\b(?:pots?|accounts?|wallets?|funds?)\b/i.test(text)) return { form: formOf({ ...form, ask: "balance", measure: "savings" }), restore, whose: form.whose };
  if (measure === "saved" && /\b(?:in|have|got|total)\b.*\b(?:account|wallet|pot)\b/i.test(rest)) return null;

  const by = rest.match(/\b(month|week|weekday|day|category|categories|shop|shops|store|stores|country|countries|wallet|wallets|year)\b/i)?.[1]?.toLowerCase().replace(/ies$/, "y").replace(/(?<!s)s$/, "").replace("store", "shop") || "";
  const low = /\b(?:least|lowest|smallest|cheapest)\b/i.test(rest), late = /\b(?:latest|recent|last)\b/i.test(rest);
  if (shape === "rank" || shape === "by" || shape === "list") {
    form.top = top ? number((top[1] || top[2]).toLowerCase()) : 1;
    rest = rest.replace(/\b(?:the )?(?:top|biggest|largest|highest|lowest|smallest|cheapest|most expensive|priciest|dearest|busiest|most recent|recent|latest|last|most|least|best|worst|single|ones?|purchases?|transactions?|buys?|items?|expenses?|spending|spend|payments?|show|list|see|all|\d{1,2}|two|three|four|five|six|seven|eight|nine|ten)\b/gi, " ").replace(/\b(?:by |per |each )?(?:month|months|week|weekday|day|category|categories|shops?|stores?|country|countries|wallets?|year)\b/gi, " ");
  }
  if (shape === "average" || shape === "trend") rest = rest.replace(/\b(?:month|week|day|time|visit|trip)\b/gi, " ");
  if (shape === "debt") rest = rest.replace(/\b(?:owe[sd]?|owing|debts?|left|remaining|remains|still|balance|outstanding|to pay|pay|to go|on)\b/gi, " ");
  if (shape === "balance") rest = rest.replace(/\b(?:at )?the end of\b|\bend\b/gi, " ").replace(/\b(?:balances?|holds?|holding|contains?|sitting|sits|left|saved)\b/gi, " ");
  if (shape === "share" && measure === "income" && form.things) measure = "spending";
  if (shape === "last") rest = rest.replace(/\b(?:eat|ate|eaten|shop|shopped|order|ordered)(?= (?:at|from|in)\b)/gi, " ").replace(/\b(?:last|latest|most recent(?:ly)?|fixed|happen(?:ed)?|done|go|went|been|come|came|visit(?:ed)?|get|got|give|gave|bought|buy|pay|paid)\b/gi, " ");
  if (shape === "count") rest = rest.replace(/\b(?:times|visits?|visited|trips?|went|go|gone|fill(?:ed)?[- ]?ups?|orders?|orderd?|take|took|eat|ate)\b/gi, " ");

  // The two halves of a comparison.
  let halves = [rest];
  if (versus) halves = rest.split(/\b(?:vs\.?|versus|compared? (?:to|with)|against|than)\b/i);
  if (halves.length > 2) return null;
  const things = halves.map((h) => thingsIn(h.replace(/\b(?:compare|compared|more|less|higher|lower|bigger|smaller|same|did|cheaper|dearer|better|worse|difference)\b/gi, versus || times.length === 2 ? " " : "$&")));
  if (things.some((x) => !x)) return null;
  const clean1 = (x) => x.replace(/\b(?:pots?|wallets?|accounts?|funds?)\b/gi, " ").replace(/\s+/g, " ").trim();
  // What only ever came in is income, however it was asked: "salary total 2026", "Christmas bonus".
  const ever = (hit, type) => figures.rows(type, figures.unit).some(hit.fits), onlyIn = (said) => { const hit = match({ said, english: "", as: "source" }, figures, { types: ["income"] }); return hit && hit.kind !== "wallet" && ever(hit, "income") && !ever(hit, "expense") && (hit.kind === "category" || said.includes(" ") || match({ said, english: "", as: "wallet" }, figures)?.kind !== "wallet"); };
  if ((!measure || (measure === "spending" && !/\b(?:spen[dt]\w*|paid|pay|cost\w*|bought|buy|bills?)\b/i.test(text))) && !["balance", "debt"].includes(shape) && shape !== "share" && things.flat().length && things.flat().every(onlyIn)) measure = "income";
  // Only a wallet was named, with a day or nothing at all: what is in it.
  if (!measure && shape === "total" && things[0].length && !things[1]?.length && !/\b(?:spen[dt]|spending|cost|total|move[d]?|put|sen[dt]|transfer\w*|t(?:ake|ook|aken)|paid|pay|add(?:ed)?|use[d]?|withdr[ae]w\w*|from|came|come|coming|went|go|out)\b/i.test(text) && things[0].every((x) => /^savings?$/i.test(clean1(x)) || match({ said: x, english: "", as: "wallet" }, figures, { types: ["expense", "income"] })?.kind === "wallet")) return { form: formOf({ ...form, ask: "balance", measure: /^(?:savings?)$/i.test(clean1(things[0][0])) ? "savings" : "", things: /^(?:savings?)$/i.test(clean1(things[0][0])) ? [] : things[0].map((x) => ({ said: x, english: "", as: "wallet" })), ...(times[0] ? { when: times[0].when } : {}) }), restore, whose: form.whose };
  const income = measure === "income", one = (said) => match({ said, english: "", as: shape === "balance" ? "wallet" : shape === "debt" ? "debt" : "spent_on" }, figures, { types: income ? ["income"] : measure ? ["expense"] : ["expense", "income"] });
  /** "Baby things from Boots", "hair salon": a shop beside its own category is that shop. */
  const known = (said) => {
    const hit = one(said), words = said.split(" ");
    if (hit || words.length < 2 || words.length > 4) return hit && { ...hit, said };
    const rows = figures.rows(income ? "income" : "expense", figures.unit), each = words.map((w) => ({ w, hit: one(w) }));
    const shop = each.find((x) => x.hit?.kind === "note") || each.find((x) => x.hit && x.hit.kind !== "wallet"), all = shop && rows.filter(shop.hit.fits);
    // "Tips at restaurants": what is both, never all of either.
    const [a, b] = each, both = words.length === 2 && a.hit && b.hit && a.hit.kind !== "wallet" && b.hit.kind !== "wallet" ? rows.filter((r) => a.hit.fits(r) && b.hit.fits(r)) : [];
    if (both.length && both.length < rows.filter(a.hit.fits).length + rows.filter(b.hit.fits).length && !(all?.length && each.every((x) => x === shop || all.every(x.hit.fits)))) { const inner = a.hit.kind === "note" ? a : b; local.within = (inner === a ? b : a).w; return { ...inner.hit, said: inner.w }; }
    return all?.length && each.every((x) => x === shop || (x.hit && x.hit.kind !== "wallet" && all.every(x.hit.fits)) || (x.w.length > 3 && all.every((r) => r.names.some((n) => n.toLowerCase().includes(x.w.toLowerCase())))) || /^(?:card|shop|store|club|company)$/i.test(x.w)) ? { ...shop.hit, said: shop.w } : null;
  };
  for (const [i, list] of things.entries()) for (const said of list) {
    const hit = known(said);
    if (!hit) return null;
    if (shape === "balance" && hit.kind !== "wallet") return null;
    if (shape === "debt" && !(hit.kind === "wallet" && hit.wallets.some((w) => w.kind === "debt"))) return null;
    const as = shape === "balance" ? "wallet" : shape === "debt" ? "debt" : income ? "source" : hit.kind === "wallet" ? walletRole(text, said, measure) : hit.kind === "note" ? "shop" : "spent_on";
    if (!as) return null;
    (i ? form.than_things : form.things).push({ said: hit.said || said, english: "", as });
  }
  if (form.except.some((x) => !known(x.said))) return null;
  // "How much on the last weekend": a time and nothing else is all that was spent.
  if (!measure && shape === "total" && !form.things.length && times.length === 1 && /^\W*how much (?:on|in|for|over|during|this|last|today|yesterday)\b/i.test(text)) measure = "spending";
  // Something must say that it is a question about money at all.
  if (!measure && shape === "total" && !(form.things.length && (times.length || form.things.every((t) => t.as === "shop") || /\b(?:how much|total|cost)\b/i.test(text)))) return null;
  if (shape === "total" && !measure && form.things.every((t) => t.as === "wallet")) return null;

  if (times[0]) form.when = times[0].when;
  if (times[1]) form.than_when = times[1].when;
  form.measure = measure || (shape === "count" || shape === "last" || shape === "list" || shape === "rank" || shape === "average" || shape === "trend" || shape === "share" || shape === "by" || shape === "total" ? "spending" : "");
  if (times.length === 2 || (versus && form.than_things.length)) {
    if (!["total", "rank", "list", "trend", "average"].includes(shape) || (times.length === 2 && form.than_things.length)) return null;
    // "Between May and June" went as one range; two times are a comparison only when they are set side by side.
    if (!versus && !/\b(?:and|or|to)\b/i.test(rest)) return null;
    if (!versus && !/\b(?:compare|more|less|higher|lower|difference|better|worse)\b/i.test(text)) return null;
    form.ask = "compare";
  } else if (versus) return null;
  else if (shape === "by") { form.ask = "total"; form.by = by; delete form.top; }
  else if (shape === "rank") { if (!by) return null; form.ask = "rank"; form.by = by; form.order = low ? "least" : "most"; }
  else if (shape === "list") { form.ask = "list"; form.order = late ? "latest" : low ? "least" : /\b(?:biggest|largest|expensive|priciest|highest|top)\b/i.test(text) ? "most" : "latest"; if (!top && !/\b(?:biggest|largest|expensive|priciest|highest|smallest|cheapest|lowest|latest|last|recent)\b/i.test(text)) form.top = 0; if (late && !top && /\b(?:purchases|transactions|payments|expenses|ones)\b/i.test(text)) form.top = 5; }
  else if (shape === "average") { form.ask = "average"; form.by = /\bweek(?:ly)?\b/i.test(text.replace(/\b(?:this|last|\d+) weeks?\b/gi, " ")) ? "week" : /\b(?:per|a|each) day\b|\bdaily\b/i.test(text) ? "day" : /\b(?:per|a|each) (?:time|visit|trip|purchase)\b/i.test(text) ? "purchase" : "month"; }
  else if (shape === "trend") { form.ask = "trend"; form.by = "month"; }
  else if (shape === "debt") { form.ask = "debt"; form.topic = "total"; form.measure = ""; if (times.length) return null; }
  else if (shape === "balance") { if (!form.things.length) return null; form.ask = "balance"; }
  else if (shape === "share") { if (!form.things.length) return null; form.ask = "share"; form.of = /\b(?:income|salary|earn\w*|what i make)\b/i.test(text) ? "income" : "spending"; form.measure = "spending"; }
  else form.ask = shape;
  if (form.amounts && !["list", "count", "total"].includes(form.ask)) return null;
  if (form.whose === "family" && ["balance", "debt", "list", "last"].includes(form.ask)) return null;
  if (local.often && !(form.ask === "rank" && form.by === "shop")) return null;
  return { form: Object.assign(formOf(form), local), restore, whose: form.whose };
}
/** A wallet of theirs that money was put into, and nothing else named. */
function movedInto(rest, figures) {
  const things = thingsIn(rest.replace(/\b(?:put|puts|paid|pay|paying|moved?|add(?:ed)?|transfer(?:red)?|sent|send|saved?|bought|buy|invest(?:ed)?|into|towards?|on|off|in|have|times|average|a month|per month)\b/gi, " "));
  if (things?.length !== 1) return null;
  const hit = match({ said: things[0], english: "", as: "wallet" }, figures, { types: ["expense"] });
  if (hit?.kind !== "wallet" || hit.wallets.length !== 1) return null;
  // "Put on my Amex" was bought with it; "put on the car loan" was paid off it.
  if (hit.wallets[0].kind === "debt" && /\b(?:put|puts|putting)\b.*\bon\b/i.test(rest) && !/\bloan|mortgage\b/i.test(`${rest} ${hit.wallets[0].name}`)) return null;
  // "Put into investing" is every investment, not the one wallet it sounds like.
  if (/^(?:invest\w*|savings?)$/i.test(things[0])) return null;
  const [wallet] = hit.wallets, bought = /\b(?:bought|buy)\b/i.test(rest);
  if (bought && !["investing", "retirement"].includes(wallet.kind)) return null;
  // "Paid with Barclays" went out of it. Only a pot, a holding or a debt is paid into.
  return ["savings", "investing", "retirement", "debt", "other"].includes(wallet.kind) && !/\b(?:with|from|using|out of)\b/i.test(rest) ? { said: things[0], debt: wallet.kind === "debt" } : null;
}
function movedForm({ said, debt }, { form, shape, times, restore }) {
  if (times.length > 1) return null;
  return { form: formOf({ ...form, ask: shape === "balance" ? "total" : shape, whose: "me", measure: debt ? "paid_off" : "moved", things: [{ said, english: "", as: debt ? "debt" : "to" }], ...(shape === "trend" || shape === "average" ? { by: "month" } : {}), ...(times[0] ? { when: times[0].when } : { when: { period: "all", n: 0, from: "", to: "" } }) }), restore, whose: "me", sure: true };
}
/** A question about later, a price, a goal or a debt: see plainPlans.js. */
function planned(text, { today, figures }) {
  const money = [], codes = [];
  let said = text.replace(/(\d+(?:\.\d+)?) ?(?:%|percent)/g, (m, n) => { codes.push(n); return `⟦P${codes.length}⟧`; });
  const ends = /\b(?:by|before|until)\s+(?:the )?(?:end of )?(?=(?:20\d\d|next|this|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec)\b)/gi;
  // An amount with its money, or one put as a price, is never a year: "is £2000 on a laptop affordable".
  const kept = (m, offset, all) => (/⟦[LPC]$/.test(all.slice(0, offset)) ? m : (money.push(m), `⟦L${money.length}⟧`));
  said = said.replace(AMOUNT, (m, ...a) => (/[\p{Sc}\p{L},]/u.test(m) || /^\s*(?:on|for) (?:a|an|the|my|our|some|new)\b/i.test(a.at(-1).slice(a.at(-2) + m.length)) ? kept(m, a.at(-2), a.at(-1)) : m));
  said = said.replace(ends, "⇥ ").replace(/\b(?:at|by) the end of (?=last|20\d\d)/gi, " ");
  const read = timesIn(said, today);
  if (read.times.length > 1) return null;
  said = read.rest.replace(/◦\s+/g, "◦ ").replace(AMOUNT, (m, ...a) => (/^\s*(?:years?|months?)\b/i.test(a.at(-1).slice(a.at(-2) + m.length)) ? m : kept(m, a.at(-2), a.at(-1)))).replace(new RegExp(`\\bin (${UNIT})\\s*\\??$`, "iu"), (m, c) => { codes.money = c; return "in ⟦C1⟧"; });
  const all = plansIn(said.replace(/\s+/g, " ").replace(/^(?:and|so|hey|please)\b[\s,]*/i, ""));
  const fits = ({ check, things = [] }) => !check || things.every((t) => {
    const hit = match(t, figures, { types: ["expense", "income"] });
    return check === "any" ? Boolean(hit) : check === "flow" ? Boolean(hit) && hit.kind !== "wallet" : hit?.kind === "wallet" && hit.wallets.some({ goal: (w) => w.goal > 0 || w.kind === "savings", debt: (w) => w.kind === "debt", grows: (w) => ["investing", "retirement"].includes(w.kind), wallet: () => true }[check]);
  });
  const found = all.find(fits);
  if (!found) return null;
  const { check: _check, end = false, must = false, currency = false, sure = false, flow = "", ...form } = found;
  if (must && end && !read.times.length) return null;
  form.whose = /\b(?:we|our|us|family)\b/i.test(text) ? "family" : "me";
  if (["goal", "debt", "balance", "owed_to_me", "gain"].includes(form.ask) || (form.ask === "what_if" && form.measure !== "spending")) form.whose = "me";
  if (currency) { const c = codes.money.toLowerCase().replace(/s$/, ""), hit = [...MONEY].find(([code, m]) => code.toLowerCase() === c || m.symbol.trim().toLowerCase() === c || m.name.toLowerCase() === c) || [...MONEY].find(([code, m]) => m.name.toLowerCase().split(" ").at(-1) === c && (figures.homes || []).some((h) => currencyOf(h) === code)); if (!hit) return null; [form.currency] = hit; }
  // Money that more than doubles each year is no fair sum.
  if (codes.some((n) => Number(n) > 100)) return null;
  form.amounts = (form.amounts || []).map((a) => ({ ...a, n: a.n.replace(/^⟦P(\d)⟧$/, (m, i) => codes[i - 1]) }));
  // Everything that was said has to be in the form.
  if (form.amounts.length !== money.length + codes.length || (read.times.length && !said.includes("◦"))) return null;
  if (read.times.length) {
    const { when } = read.times[0];
    if (end || /⇥/.test(said)) { let { to } = when; if (when.period !== "range") { const y = Number(today.slice(0, 4)); to = { this_year: `${y}-12-31`, next_year: `${y + 1}-12-31` }[when.period] || ""; } if (!to) return null; if (to <= today) to = `${Number(today.slice(0, 4)) + 1}${to.slice(4)}`; form.when = { ...range(""), to }; }
    else form.when = when;
  }
  const restore = (x) => String(x).replace(/⟦L(\d)⟧/g, (m, i) => money[i - 1] ?? m);
  if (flow) form.whose = "me";
  return { form: Object.assign(formOf(form), flow ? { flow } : {}), restore, whose: form.whose, plan: true, sure };
}
const code2 = (homes, rest) => /\b(?:usa|america|india|uk|saudi|pakistan|egypt|malaysia|canada|germany|turkey|abroad|overseas)\b/i.test(rest);

/** "Paid from Barclays" is money out of it; "sent to savings" is money into it. */
function walletRole(text, said, measure) {
  const at = text.toLowerCase().indexOf(said.toLowerCase()), before = text.slice(0, Math.max(0, at)).toLowerCase();
  if (/\b(?:from|with|on|using|via|by|out of|through)\s+(?:the |my |our )?$/.test(before)) return "from";
  if (/\b(?:to|into|in)\s+(?:the |my |our )?$/.test(before) && measure === "invested") return "to";
  return "";
}
/** The things a text names, or null when a word in it has no place. */
function thingsIn(text) {
  const bare = text.replace(/[◦•]/g, " ; ");
  return bare.split(/[;,]|\band\b|\bor\b|\bplus\b|\+|&/i).map((x) => x.replace(GLUE, " ").replace(/\s+/g, " ").trim()).filter((x) => x && !saysNothing({ said: x, english: "" }));
}
/** "How much of the food budget is left", "am I over budget", "what is my petrol budget". */
function budgetForm(form, text, times, { figures, restore }) {
  if (/\b(?:make|set(?! (?:at|to)\b)|create|change|new|raise|lower|increase)\b/i.test(text)) return null;
  const topic = /\b(?:ok|okay|fine|inside|within|on track|kept|keeping to|over|exceed\w*|gone past|broke|blown|above)\b/i.test(text) ? "over" : /\b(?:left|remaining|remains|used|still have|to spend|spare)\b/i.test(text) ? "left" : /\b(?:doing|going|running|status|look(?:s|ing)?)\b/i.test(text) ? "over" : "limit";
  const things = thingsIn(text.replace(/\b(?:budgets?|over|exceed\w*|gone past|broke|blown|above|left|remaining|remains|used|still|spare|within|inside|ok|okay|fine|kept|keeping|limits?|spend|spending|spent|anything|anywhere|category|categories|running|going|doing|under|set (?:at|to)|set)\b/gi, " "));
  if (!things || times.length > 1) return null;
  for (const said of things) { if (match({ said, english: "", as: "spent_on" }, figures)?.kind.match(/^(?:category|group)$/) == null) return null; form.things.push({ said, english: "", as: "spent_on" }); }
  if (times[0]) form.when = times[0].when;
  form.ask = "budget"; form.topic = topic; form.whose = "me";
  return { form: formOf(form), restore, whose: "me", sure: topic === "limit" };
}
