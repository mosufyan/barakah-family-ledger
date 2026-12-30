/**
 * "Yes", "break it down" and "what about November?" lean on the question before them. Each request
 * reaches the server alone, so the app sends that question back, and it is read exactly as if the
 * person had typed it again: it is their own words, never an answer, and it opens nothing new to them.
 */
import { listLedgerYearIds, meantYearId } from "./ledgerTools.js";
import { answerDailyDetails } from "./daily.js";
import { MONTHS } from "./dailyWords.js";
import { answerFromLedger } from "./ledgerAnswers.js";

const SAID = String.raw`(?:ok(?:ay)?|please|sure|yes|yeah|yep|yup|ya)`;
const AGREES = new RegExp(String.raw`^\W*(?:${SAID}\W+)*(?:${SAID}|go ahead|do it|do that|i do|i want (?:it|that|to)|of course|haan|ji|हाँ|हां|ہاں)\W*(?:please|thanks|thank you)?\W*$`, "iu");
/** Asks for the single transactions behind a total. */
const EACH = /\b(?:drill(?:ed)?(?:[\s-]*(?:down|in(?:to)?))?|break(?:s|ing)?\s+(?:it|that|this|them|these|those)\s+down|(?:it|that|this)\s+broken\s+down|(?:in\s+)?(?:more\s+|full\s+|the\s+)?details?|in\s+detail|itemi[sz]ed?|line\s+by\s+line|one\s+by\s+one|(?:each|every|all|individual|single)\s+(?:of\s+)?(?:the\s+|my\s+|our\s+|those\s+|these\s+)?(?:\w+\s+){0,3}?transactions?)\b/i;
/** What is left when nothing but asking for more was said: "show me the details of that". */
const EMPTY = /\b(?:can|could|would|will|you|please|show|give|tell|list|see|me|us|i|we|want|need|like|to|the|a|of|for|about|on|it|that|this|them|these|those|more|yes|yeah|ok|okay|sure|further|again|my|our|down|break|and|what|are|is|transactions?|in|full)\b/gi;
const MONTH = `(?:${MONTHS.join("|")})`;
const WHEN = new RegExp(String.raw`\b(?:(?:in|for|during|of|over)\s+)?(?:(?:the\s+)?(?:this|last|previous|current)\s+(?:month|week|year)|${MONTH}(?:\s+20\d\d)?|20\d\d)\b`, "i");
const ABOUT = new RegExp(String.raw`^\W*(?:(?:ok(?:ay)?|and|so|now|then)\W+)*(?:(?:what|how)\s+about|and|same\s+(?:for|in)|in|for)\s+(?:(?:in|for)\s+)?(${WHEN.source})\W*$`, "i");

/** The words with the asking for detail taken out: "each subscription transaction in May" keeps what and when. */
export const withoutEach = (text) => String(text || "")
  .replace(/\b(?:each|every|all|individual|single)\s+(?:of\s+)?(?:the\s+|my\s+|our\s+|those\s+|these\s+)?((?:\w+\s+){0,3}?)transactions?\b/gi, " $1 ")
  .replace(new RegExp(EACH.source, "gi"), " ").replace(/\s+/g, " ").trim();

/**
 * @param {{ message: string, before?: string, pending?: string }} given `before` is the question the last answer was for
 * @returns {{ question: string, details: boolean }} the question to answer, and whether it is about the single transactions
 */
export function readFollowUp({ message, before = "", pending = "" } = {}) {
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
  return { question: text, details: each };
}

const TOTALS_ONLY = "_Family keeps one total a month for each category. The single transactions stay in the Daily of the person who added them._";

/**
 * Reads the message with the question before it, and answers when it asks what is behind a total.
 * @returns {Promise<{ question: string, about: string, reply: null | { answer: string, spoken: string, local: true, usedLlm: false } }>}
 *   `question` is what to answer when there is no reply yet; `about` is what the next "yes" will lean on
 */
export async function answerFollowUp({ message, before, pending, place, country, today, ledger, members = [], member, policy } = {}) {
  const { question, details } = readFollowUp({ message, before, pending });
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
  const family = answerFromLedger(`${plain.replace(/[?.!\s]+$/, "")} by category`, { ledger, members, member, today }) || answerFromLedger("What are the top spending categories?", { ledger, members, member, today });
  return done(family ? `${family.answer}\n\n${TOTALS_ONLY}` : TOTALS_ONLY);
}
