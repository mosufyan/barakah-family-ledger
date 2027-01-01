/**
 * Early in January this year has next to nothing in it, and a question that names no time means this year. Then the answer says
 * that this year has nothing, and gives the latest year that has it, with that year's name on it. Two years are never added together.
 */
import { familyFigures } from "./formFigures.js";
import { isOwnWording } from "./ownWords.js";

/** Words that say when, in any way: then only that time is answered for. */
const TIME = /\b(?:20\d\d|(?:this|last|next|past|previous|coming|current|same|first|second|other) (?:\w+ )?(?:days?|weeks?|weekends?|months?|quarters?|half|years?)|(?:\d+|few|couple of|two|three|four|five|six|seven|eight|nine|ten|twelve) (?:days?|weeks?|months?|years?)|(?:days?|weeks?|months?|years?) (?:ago|before|to date)|the (?:year|month|week)|today|tonight|yesterday|tomorrow|so far|recent(?:ly)?|latest|lately|currently|right now|now|since|until|till|ever|all time|always|overall|lifetime|altogether|ytd|q[1-4]|h[12]|ramadan|ramzan|eid|christmas|summer|winter|spring|autumn|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|(?:in|since|for|of|last|during) may|may (?:20\d\d|spending|expenses|income)|\d{1,2}(?:st|nd|rd|th)|\d{1,2}[/-]\d{1,2}|saal|mahin\w*|aaj|kal|haft\w*|abhi)\b|[\u0900-\u097f]*(?:साल|महीन|आज|कल|हफ़?्त)|(?:السنة|العام|الشهر|اليوم|أمس|امس|الأسبوع|سنة|سال|مہین|آج|کل|ہفت)/iu;
/** What an account holds, what is still owed and what is to come are about today, whatever year it is. */
const OF_NOW = /\b(?:balances?|budgets?|left|remain\w*|ow(?:e[sd]?|ing)|debts?|loans?|goals?|net worth|worth|due|nisab|forecast\w*|predict\w*|expect\w*|estimat\w*|will|would|should|could|afford|if|save up|rates?|convert|exchange|bills?|upcoming|coming up|between|compar\w*|versus|vs|years?)\b/i;
export const saysWhen = (text) => TIME.test(String(text || ""));

const NOTHING = /(?:^|\n)(?:There (?:is|are|was|were) (?:nothing|no )|You (?:spent|earned|saved|invested) nothing|I couldn't find (?:“|any (?:transactions|zakat payments|payments?)))/;
/** True for an answer that only says there is nothing, or whose every sum is nought. */
export function hasNothing(answer) {
  const said = String(answer || "").replace(/```[\s\S]*?```/g, " ").replace(/\n+(?:The last one was|Over the last year it comes|Did you mean|- \*\*Zakat due)[^\n]*/g, "");
  const sums = [...said.matchAll(/(?:\p{Sc}|\b[A-Z]{2,3}\$?[ \u00a0]?)(\d[\d,]*(?:\.\d+)?)/gu)].map((m) => Number(m[1].replace(/,/g, "")));
  return !sums.some((n) => n > 0) && (NOTHING.test(said) || (sums.length > 0 && /\b20\d\d\b|\bthis (?:month|year)\b/.test(said)));
}

/** The years that hold anything, newest first: the family's, and this person's own. */
export function yearsWithFigures({ ledger, book, today }) {
  const figures = familyFigures(ledger, today), years = new Set((book?.entries || []).map((e) => String(e.date).slice(0, 4)));
  for (const type of ["expense", "income", "invest"]) for (const r of figures.rows(type, figures.unit)) years.add(r.year);
  return [...years].filter((y) => /^\d{4}$/.test(y) && y <= today.slice(0, 4)).sort().reverse();
}

/** The question with the year in it, before "by month" or "by category", where such a question has it. */
const inYear = (question, year) => { const said = String(question).replace(/[\s?.!؟]+$/u, ""), by = said.match(/^(.*?)(,? (?:by|for each|each|every|per) (?:month|category|country|shop|week|day)(?: .*)?)$/i); return by ? `${by[1]} in ${year}${by[2]}?` : `${said} in ${year}?`; };
/** What was looked for, in the words of the answer that did not find it. */
function missing(answer, year) {
  const thing = answer.match(/There is nothing for (.+?) in (?:your Daily|Family)/)?.[1] || answer.match(/I couldn't find (“[^”]+”)/)?.[1];
  const kind = answer.match(/\bThere (?:is|are) no (spending|income|expenses|investments|savings)\b/)?.[1] || answer.match(/^(Expenses|Income|Savings|Investments|Spending)\b/)?.[1]?.toLowerCase();
  return thing ? `Nothing for ${thing} in **${year}** yet.` : kind ? `No ${kind} in **${year}** yet.` : `Nothing in **${year}** yet.`;
}

/**
 * @param {{ question: string, others?: string[], answer: string, ledger: object, book: object | null, today: string }} given `question` is what was
 *   asked, with what a short reply leaned on; `others` are its other wordings, such as the words themselves
 * @param {(question: string, year: string) => Promise<any>} again the same question, asked for one year
 * @returns {Promise<{ year: string, lead: string, found: any } | null>} null when a time was said, or when nothing changes
 */
export async function latestYearWith({ question, others = [], answer, ledger, book, today }, again) {
  if (!hasNothing(answer) || [question, ...others].some((q) => saysWhen(q) || OF_NOW.test(q))) return null;
  const now = today.slice(0, 4), good = (r) => Boolean(r?.answer) && !r.draft && !r.pending && !hasNothing(r.answer) && /\p{Sc}|\b[A-Z]{3}[ \u00a0]?\d/u.test(r.answer) && !/^(?:I'm not sure|I (?:couldn't|can't|didn't|can only)|You have nothing)/.test(r.answer);
  const years = yearsWithFigures({ ledger, book, today });
  // This month is empty, and this year is not: that is an answer already.
  if (years.includes(now) && good(await again(inYear(question, now), now))) return null;
  for (const year of years.filter((y) => y < now).slice(0, 12)) {
    const found = await again(inYear(question, year), year);
    // Only a figure that says which year it is for.
    if (good(found) && found.answer.replace(/```[\s\S]*?```/g, " ").includes(year) && !found.answer.replace(/```[\s\S]*?```/g, " ").includes(now)) return { year, lead: `${missing(answer, now)} The latest is from **${year}**:`, found };
  }
  return null;
}

/** The same for a question read by the AI service into a form: worked out here once more, with the year in the form. */
export function latestYearOfForm(form, answer, known, work) {
  if (form.when.period || form.than_when.period || !hasNothing(answer)) return answer;
  const now = known.today.slice(0, 4);
  for (const year of yearsWithFigures(known).filter((y) => y < now).slice(0, 12)) {
    const found = work({ ...form, when: { period: "range", n: 0, from: `${year}-01-01`, to: `${year}-12-31` } });
    if (typeof found === "string" && !hasNothing(found) && /\p{Sc}|\b[A-Z]{3}[ \u00a0]?\d/u.test(found) && found.includes(year)) return `Nothing in **${now}** yet. The latest is from **${year}**:\n\n${found}`;
  }
  return answer;
}

/** Questions to tap next, when this year is still empty: about the latest year that is not. */
export function chipsForYear(chips, { ledger, book, today }) {
  const now = today.slice(0, 4), years = yearsWithFigures({ ledger, book, today });
  if (!chips?.length || !years.length || years[0] === now) return chips;
  const moved = (q) => q.replace(/\bSummarise this year\b/i, `Summarise ${years[0]}`).replace(/\bthis year\b(?!')/i, `in ${years[0]}`).replace(/\b(for|of|from|in) in (?=20)/i, "$1 ");
  return [...new Set(chips.map((q) => (/\bthis year than last year\b/i.test(q) ? "" : isOwnWording(moved(q)) ? moved(q) : q)).filter(Boolean))];
}
