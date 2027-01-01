/**
 * "Yes", "break it down" and "what about November?" lean on the question before them. Each request
 * reaches the server alone, so the app sends that question back, and it is read exactly as if the
 * person had typed it again: it is their own words, never an answer, and it opens nothing new to them.
 */
import { listLedgerYearIds, meantYearId } from "./ledgerTools.js";
import { answerDailyDetails } from "./daily.js";
import { MONTHS } from "./dailyWords.js";
import { HOMES, homesOf, inHome, isHome } from "../../src/homes.js";
import { EVERYWHERE, answerFromLedger, namedHome } from "./ledgerAnswers.js";
import { countryWords, placeAway } from "./places.js";

const SAID = String.raw`(?:ok(?:ay)?|please|sure|yes|yeah|yep|yup|ya)`;
const AGREES = new RegExp(String.raw`^\W*(?:${SAID}\W+)*(?:${SAID}|go ahead|do it|do that|i do|i want (?:it|that|to)|of course|haan|ji|हाँ|हां|ہاں)\W*(?:please|thanks|thank you)?\W*$`, "iu");
/** Asks for the single transactions behind a total. */
const EACH = /\b(?:drill(?:ed)?(?:[\s-]*(?:down|in(?:to)?))?|break(?:s|ing)?\s+(?:it|that|this|them|these|those)\s+down|(?:it|that|this)\s+broken\s+down|(?:in\s+)?(?:more\s+|full\s+|the\s+)?details?|in\s+detail|itemi[sz]ed?|line\s+by\s+line|one\s+by\s+one|(?:each|every|all|individual|single)\s+(?:of\s+)?(?:the\s+|my\s+|our\s+|those\s+|these\s+)?(?:\w+\s+){0,3}?transactions?)\b/i;
/** What is left when nothing but asking for more was said: "show me the details of that". */
const EMPTY = /\b(?:can|could|would|will|you|please|show|give|tell|list|see|me|us|i|we|want|need|like|to|the|a|of|for|about|on|it|that|this|them|these|those|more|yes|yeah|ok|okay|sure|further|again|my|our|down|break|and|what|are|is|transactions?|in|full)\b/gi;
const MONTH = `(?:${MONTHS.join("|")})`;
const WHEN = new RegExp(String.raw`\b(?:(?:in|for|during|of|over)\s+)?(?:(?:the\s+)?(?:this|last|previous|current)\s+(?:month|week|year)|${MONTH}(?:\s+20\d\d)?|20\d\d)\b`, "i");
const ABOUT = new RegExp(String.raw`^\W*(?:(?:ok(?:ay)?|and|so|now|then)\W+)*(?:(?:what|how)\s+about|and|only|just|same\s+(?:for|in)|in|for)\s+(?:(?:in|for)\s+)?(${WHEN.source})\W*$`, "i");

const LEAD = String.raw`^\W*(?:(?:ok(?:ay)?|and|so|now|then|please)\W+)*(?:(?:can|could|would)\s+you\s+)?`;
const TURN = String.raw`(?:(?:what|how)\s+about|same(?:\s+(?:for|in))?|and|or|now|only|just|show(?:\s+(?:me|us))?|give\s+(?:me|us)|i\s+(?:want|need|mean|meant)|for|in)`;
const TAIL = String.raw`(?:\s+(?:home|house|side|only|alone|instead|please|too|as\s+well|then|now))*\W*$`;
const EVERY = String.raw`(?:(?:all|both|every|each)(?:\s+(?:of\s+)?(?:the\s+|our\s+|my\s+)?(?:homes?|countr(?:y|ies)))|everywhere|(?:the\s+|our\s+)?(?:whole|entire)\s+(?:family|household))`;
/** "US" and "the us" are the country; the "us" of "show us" never is. */
const spelled = (text) => String(text).replace(/\bUS\b/g, "USA").replace(/\bthe\s+us\b/gi, "the USA");
const AS_USA = String.raw`usa|u\.s\.a?\.?|united\s+states|america|american`;
const wordsOf = (code) => (code === "US" ? AS_USA : code === "IN" ? "india|indian" : countryWords(code));
const placesOf = (homes) => [...new Set([...HOMES, ...homes])].filter(isHome).sort((a, b) => wordsOf(b).length - wordsOf(a).length);
const anyPlace = (homes) => placesOf(homes).map(wordsOf).join("|");

/** The country a short reply turns to ("only USA"), "all" for every one, or "". */
function placeSaid(text, homes) {
  const said = spelled(text);
  if (new RegExp(`${LEAD}(?:${TURN}\\s+)*(?:(?:only|just|for|in|the|our|my)\\s+)*${EVERY}${TAIL}`, "i").test(said)) return "all";
  return placesOf(homes).find((code) => new RegExp(`${LEAD}(?:${TURN}\\s+)*(?:(?:only|just|for|in|the|our|my)\\s+)*(?:${wordsOf(code)})(?:'s)?${TAIL}`, "iu").test(said)) || "";
}
const tidy = (text) => text.replace(/\s+/g, " ").replace(/\s+([?.!,])/g, "$1").replace(/\s*[?.!]*\s*$/, "").trim();
/** A question without where it was about. One that set countries side by side becomes one about a single country. */
function withoutPlace(question, homes) {
  const places = anyPlace(homes);
  return tidy(spelled(question)
    .replace(/\b(?:which|what)\s+(?:home|house|country|side)\s+(spent|earned|invested|saved)\s+(?:the\s+)?(?:more|most|less|least)\b/gi, (_m, verb) => `How much did we ${{ spent: "spend", earned: "earn", invested: "invest", saved: "save" }[verb.toLowerCase()]}`)
    .replace(new RegExp(`(?<![\\p{L}])(?:(?:in|for|from|of|at|by|to|across|between)\\s+)?(?:the\\s+|our\\s+|my\\s+)?(?:(?:${places})(?:'s)?|${EVERY})(?:\\s+(?:home|house|side))?(?:\\s*(?:,|and|vs\\.?|versus|or)\\s*(?:the\\s+)?(?:${places})(?:'s)?)*(?![\\p{L}])`, "giu"), " "));
}
const inWhere = (code) => (code === "all" ? "in all countries" : `in ${inHome(code)}`);

const TOPICS = [
  ["saved", /\b(?:sav(?:e|ed|ing|ings)|surplus)\b/i, "save", "savings"],
  ["invest", /\binvest\w*\b/i, "invest", "investments"],
  ["income", /\b(?:incomes?|earn\w*|salar(?:y|ies))\b/i, "earn", "income"],
  ["expense", /\b(?:spen[dt]\w*|expens\w*|costs?|paid|pay)\b/i, "spend", "spending"],
  ["fixed", /\bfixed(?:\s+costs?)?\b/i, "", "fixed costs"],
];
const TOPIC = new RegExp(`${LEAD}(?:${TURN}\\s+)+(?:(?:our|my|the|total)\\s+)*(savings?|income|earnings|investments?|investing|spending|expenses?|fixed\\s+costs?)${TAIL}`, "i");
const SHAPE = new RegExp(`${LEAD}(?:(?:show|give|make|draw|see|put|break)(?:\\s+(?:me|us|it|that|this))*\\s+)?(?:(?:as|in|with|on|a|the|down|it|that|this)\\s+)*((?:(?:pie|bar|line)\\s+)?(?:chart|graph|diagram)|by\\s+(?:category|month|year|country)|month\\s+by\\s+month)(?:\\s+(?:of\\s+)?(?:it|that|this))?${TAIL}`, "i");
const THING = new RegExp(`${LEAD}(?:(?:what|how)\\s+about|same\\s+for|and)\\s+(?:(?:on|for|the|our|my)\\s+)*([\\p{L}][\\p{L}\\p{N}&'-]*(?:\\s+[\\p{L}\\p{N}&'-]+){0,2})\\s*\\?*\\s*$`, "iu");
/** Subjects with an answer of their own, never the name of something bought. */
const OTHER_SUBJECT = /\b(?:gold|silver|cash|jewel\w*|zakat|nisab|rates?|exchange|members?|people|roles?|access|budget|wallets?|balance|worth|you|me|us|it|that|this|them|day|week|month|quarter|year|today|yesterday|tomorrow|thanks?|help|why|how|what|who|when|where|is|are|do|does|did|can|no|not|yes|then|now|next|last|weather)\b/i;
const TIMES = new RegExp(String.raw`\b(?:(?:in|for|during|of|over|since|from)\s+)?(?:(?:the\s+)?(?:this|last|previous|current)\s+(?:month|week|year|\d+\s+(?:months|years|days|weeks))|today|yesterday|${MONTH}(?:\s+20\d\d)?(?:\s*(?:to|and|through)\s*${MONTH}(?:\s+20\d\d)?)?|20\d\d(?:\s*(?:,|to|and|vs\.?|or)\s*(?:20\d\d|(?:this|last)\s+year))*)\b`, "gi");

/** The place, the time and the shape of a question, to ask something else with the rest kept. */
function restOf(question, homes) {
  const said = spelled(question);
  const places = placesOf(homes).filter((code) => new RegExp(`(?<![\\p{L}])(?:${wordsOf(code)})(?![\\p{L}])`, "iu").test(said));
  const where = places.length > 1 || new RegExp(`\\b${EVERY}`, "i").test(said) ? "in all countries" : places.length ? inWhere(places[0]) : "";
  const when = [...said.matchAll(TIMES)].map((m) => m[0].replace(/^(?:of|over|for)\s+/i, "in ").trim());
  const years = [...new Set(said.match(/\b20\d\d\b/g) || [])];
  const side = years.length > 1 || /\b(?:compar\w*|vs\.?|versus|by year|over the years|years)\b/i.test(said);
  return { where, when: when.join(" and ").replace(/\band in\b/g, "and"), side, mine: /\bdaily\b/i.test(said) || (/\b(?:i|my)\b/i.test(said) && !/\b(?:we|our|family)\b/i.test(said)), daily: /\bdaily\b/i.test(said) ? "in Daily" : "", topic: TOPICS.find(([, re]) => re.test(said)) };
}
const join = (...parts) => `${tidy(parts.filter(Boolean).join(" "))}?`;

/** A short reply that changes one part of the question before it: the country, the figure, the thing, or how it is shown. */
function changedPart(text, last, homes) {
  if (text.split(/\s+/).length > 9) return "";
  const place = placeSaid(text, homes);
  if (place) {
    const rest = withoutPlace(last, homes);
    return rest.split(/\s+/).length > 1 ? join(rest, inWhere(place)) : "";
  }
  const about = restOf(last, homes);
  const who = about.mine ? "I" : "we";
  const our = about.mine ? "my" : "our";
  const figure = text.match(TOPIC)?.[1];
  if (figure) {
    const [, , verb, noun] = TOPICS.find(([, re]) => re.test(figure));
    if (about.side) return join("Compare", our, noun, about.where, about.when || "by year", about.daily);
    return verb ? join("How much did", who, verb, about.where, about.when, about.daily) : join("Show", our, noun, about.where, about.when, about.daily);
  }
  const shape = text.match(SHAPE)?.[1];
  if (shape) return join(tidy(last), /^(?:by|month)/i.test(shape) ? shape : `as a ${shape}`);
  const thing = text.match(THING)?.[1];
  const topic = about.topic?.[0] || "";
  if (thing && !OTHER_SUBJECT.test(thing) && !placeAway(thing, homes) && (topic === "expense" || topic === "income" || /\bcategor/i.test(last))) {
    const income = topic === "income";
    if (about.side) return join("Compare", our, thing, income ? "income" : "spending", about.where, about.when || "by year", about.daily);
    return join("How much did", who, income ? "earn from" : "spend on", thing, about.where, about.when, about.daily);
  }
  return "";
}

/** The words with the asking for detail taken out: "each subscription transaction in May" keeps what and when. */
export const withoutEach = (text) => String(text || "")
  .replace(/\b(?:each|every|all|individual|single)\s+(?:of\s+)?(?:the\s+|my\s+|our\s+|those\s+|these\s+)?((?:\w+\s+){0,3}?)transactions?\b/gi, " $1 ")
  .replace(new RegExp(EACH.source, "gi"), " ").replace(/\s+/g, " ").trim();

/**
 * @param {{ message: string, before?: string, pending?: string, homes?: string[] }} given `before` is the question the last answer was for
 * @returns {{ question: string, details: boolean }} the question to answer, and whether it is about the single transactions
 */
export function readFollowUp({ message, before = "", pending = "", homes = HOMES } = {}) {
  const text = String(message || "").replace(/[‘’]/g, "'").trim();
  const last = typeof before === "string" ? before.trim().slice(0, 500) : "";
  // A half-made change is waiting for its own answer.
  if (String(pending || "").trim()) return { question: text, details: false };
  const each = EACH.test(text);
  const bare = each && !text.replace(new RegExp(EACH.source, "gi"), " ").replace(EMPTY, " ").replace(/[^\p{L}\p{N}]+/gu, "");
  if (AGREES.test(text) || bare) return last ? { question: last, details: true } : { question: text, details: false };
  const when = last && text.match(ABOUT)?.[1];
  if (when) {
    const time = /^(?:in|for|during|of|over)\s/i.test(when) || /^(?:the\s+)?(?:this|last|previous|current)\b/i.test(when) ? when : `in ${when}`;
    const rest = last.replace(new RegExp(WHEN.source, "gi"), " ").replace(/\s+/g, " ").replace(/\s*[?.!]*\s*$/, "").trim();
    return { question: `${rest} ${time}?`, details: false };
  }
  const changed = last && changedPart(text, last, homes);
  if (changed) return { question: changed.slice(0, 500), details: false };
  return { question: text, details: each };
}

const TOTALS_ONLY = "_Family keeps one total a month for each category. The single transactions stay in the Daily of the person who added them._";

/**
 * Reads the message with the question before it, and answers when it asks what is behind a total.
 * @returns {Promise<{ question: string, about: string, reply: null | { answer: string, spoken: string, local: true, usedLlm: false } }>}
 *   `question` is what to answer when there is no reply yet; `about` is what the next "yes" will lean on
 */
export async function answerFollowUp({ message, before, pending, place, country, today, ledger, members = [], member, policy } = {}) {
  const { question, details } = readFollowUp({ message, before, pending, homes: homesOf(ledger) });
  const leans = question !== String(message || "").trim();
  if (!details) return { question, about: question.slice(0, 500), reply: null };
  const plain = withoutEach(question) || question;
  const about = plain.slice(0, 500);
  const done = (answer, spoken = "The details are on the screen.") => ({ question, about, reply: { answer, spoken, local: true, usedLlm: false } });
  if (/\bzakat/i.test(plain)) return { question: leans ? `Break down zakatable wealth by asset type${plain.match(/\b20\d\d\b/) ? ` in ${plain.match(/\b20\d\d\b/)[0]}` : ""}` : question, about, reply: null };
  // Only money that was spent or earned has transactions behind it.
  if (/\b(?:rate|exchange|members?|roles?|access|gold|nisab|wallets?|net worth|budget)\b/i.test(plain)) {
    return leans ? done("That is everything I have on it. Ask about a category, a month or a country to see more.") : { question, about, reply: null };
  }
  const year = plain.match(/\b20\d\d\b/)?.[0] || (listLedgerYearIds(ledger).length ? meantYearId(ledger, undefined, today) : "");
  const mine = await answerDailyDetails({ question: plain, place, country, today, year, ledger, member, policy });
  if (mine && (mine.named || mine.own)) {
    const shared = !mine.own && members.length > 1 ? "\n_Family's total can be higher: it also counts what others in your home added._" : "";
    return done(mine.answer + shared, mine.spoken);
  }
  // Asked in one go, without a question before it, the usual answers know what to do.
  if (!leans) return { question, about, reply: null };
  const family = answerFromLedger(`${plain.replace(/[?.!\s]+$/, "")} by category`, { ledger, members, member, today, country }) || answerFromLedger("What are the top spending categories?", { ledger, members, member, today, country });
  return done(family ? `${family.answer}\n\n${TOTALS_ONLY}` : TOTALS_ONLY);
}

/** The question to lean on next, with the country it was answered for when only the screen said which one. */
export function aboutWithPlace(about, { ledger, country, daily = false }) {
  const homes = homesOf(ledger);
  if (!about || daily || homes.length < 2 || !homes.includes(country) || EVERYWHERE.test(about) || namedHome(about, ledger) || /\b(?:zakat|nisab|rates?|exchange|members?|roles?|access|gold|silver)\b/i.test(about)) return about;
  return `${about.replace(/\s*[?.!]*\s*$/, "").slice(0, 460)} in ${inHome(country)}?`;
}
