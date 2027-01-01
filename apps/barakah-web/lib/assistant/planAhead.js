/**
 * "How much will we spend next month?" and "make me a budget from the last six months".
 * Plain sums over months that are already saved, worked out on this server: nothing goes to an AI service,
 * and every answer says what it is based on, because the future is only ever an estimate.
 */
import { endsToday } from "./familyMonths.js";
import { usualOf } from "./usualMonth.js";
import { MONTH_NAMES, monthBack, monthName, monthShort, NEEDED } from "./insights.js";
import { digitsFromSpokenNumbers, tokens } from "./writeParse.js";
import { countsInDigits } from "./plainQuestion.js";
import { amountSaid } from "./amountSaid.js";
import { xyChart } from "./yearChart.js";

const NAMED_MONTH = new RegExp(`\\b(${MONTH_NAMES.map((m) => m.toLowerCase()).join("|")})\\b(?:,?\\s+(20\\d\\d))?`);
const EARN = /\b(?:earn\w*|incomes?|salar(?:y|ies)|come in|coming in|make|receive|get paid)\b/;
const SPEND = /\b(?:spen[dt]\w*|expens\w*|costs?|bills?|outgoings?|pay)\b/;
const SAVE = /\b(?:sav(?:e|es|ed|ing|ings)|left(?: over)?|surplus|put aside)\b/;
const INVEST = /\binvest\w*/;
const ABOUT_MONEY = new RegExp([EARN, SPEND, SAVE, INVEST, /\b(?:money|budgets?|finances?|afford|cash ?flow|deficit|over ?spend\w*|run out)\b/].map((r) => r.source).join("|"));
/** What nobody can work out from a family's own records, and what is not ours to advise on. */
const NOT_OURS = /\b(?:stocks?|shares?|crypto\w*|bitcoin|gold (?:price|rate)|silver (?:price|rate)|(?:stock|share|housing|property) market|markets?|exchange rate|(?:dollar|rupee|fx|interest|inflation|mortgage) rates?|weather|election|match|lottery|zakat|nisab)\b/;
const GUESS = /\b(?:predict\w*|forecast\w*|projections?|projected|project my|estimat\w*|expect(?:ed|ing)?|probab\w*|chances?|odds|likel(?:y|ihood)|outlook|going forward)\b/;
const LATER = /\bramad[ah]a?n\b|\b(?:next|coming|upcoming|following)\s+(?:(?:\d{1,2}|one|two|three|four|five|six|nine|twelve|few|couple of)\s+)?(?:months?|years?|quarters?)\b|\b(?:rest|end|remainder) of (?:the|this) (?:year|month)\b|\b(?:year|month)[- ]end\b|\bin the future\b|\bfuture (?:\w+ )?(?:expens\w*|spending|income|savings?|invest\w*|costs?)\b/;
const WILL = /\b(?:will|shall|going to|gonna|might|could|can|should|would)\b/;

export const plain = (text) => digitsFromSpokenNumbers(countsInDigits(text || "")).toLowerCase().replace(/[‘’]/g, "'");
/** Years in the words. "Save 2000 a month" and "$2025" are money, not years. */
const YEAR = /(\p{Sc}\s*|\b(?:save|saving|spend|spending|earn|invest|over|under|above|below|than|within|budget of|to)\s+(?:about\s+)?)?\b(20\d\d)\b(?!\s*(?:dollars?|rupees?|pounds?|quid|euros?|dirhams?|riyals?|dinars?|francs?|taka|ringgit|usd|inr|gbp|eur|aed|sar|pkr|cad|aud|a month|per month|each month|every month|monthly|bucks))/gu;
const yearsSaid = (text, today) => [...text.matchAll(YEAR)].filter((m) => !m[1]).map((m) => m[2]).filter((y) => Math.abs(Number(y) - Number(today.slice(0, 4))) <= 15);
/** A year said that has not started yet. */
const comingYear = (text, today) => yearsSaid(text, today).find((y) => y > today.slice(0, 4)) || "";

/** "Our family" is who, not the category "Family support". */
const withoutUs = (text) => String(text).replace(/\b(?:(?:my|our|the|whole|entire)\s+)*(?:family|household)(?:'s|’s)?\b(?!\s+(?:support|help|gifts?|visits?|trips?|outings?|expenses? categor))/gi, " ");

/** "If I cut restaurants by half", "what if we spend 20% less on shopping", "if I stop Netflix". */
const IF = /\b(?:what )?if (?:i|we) (?:(?:cut|reduce|lower|halve|trim)\b|(?:stop|quit|drop|cancel|skip|give up)\b|spen[dt] (?:half|\d+(?:\.\d+)?\s*(?:%|percent) less|less)\b)/;
/** "How much will groceries be in 2027": what it is likely to cost, though no word for spending is said. */
const WILL_BE = /\b(?:how (?:much|expensive)|what) (?:will|would|might|is|are) .+? (?:be|cost|run|come to|look like)\b/;
/** Is this about money that has not come or gone yet? */
export function asksAhead(message, today) {
  const text = plain(message);
  if (NOT_OURS.test(text) || /^\W*(?:add|delete|remove|record|log|invite|freeze|set|change)\b/.test(text)) return false;
  // "How much did I spend next month?" asks what is recorded, and nothing is.
  if (/\b(?:did|have) (?:i|we|my|our)\b/.test(text) && !GUESS.test(text)) return false;
  if (IF.test(text)) return true;
  const later = LATER.test(text) || Boolean(comingYear(text, today));
  if (later && WILL_BE.test(text) && !/\b(?:net worth|balance|worth|gold|weather)\b/.test(text)) return true;
  if (/\b(?:last|past|previous)\b.*\bcompar|\bcompar.*\b(?:last|past|previous)\b/.test(text) && !later && !GUESS.test(text)) return false;
  if (GUESS.test(text)) return later || ABOUT_MONEY.test(text) || /\bmonths?\b|\byears?\b/.test(text);
  // "How much will I spend in March?" is the next one, and "this month in total" counts the days to come.
  if (/\b(?:will|going to|gonna)\b/.test(text) && ABOUT_MONEY.test(text) && (/\bthis (?:month|year)\b/.test(text) || (NAMED_MONTH.test(text) && !yearsSaid(text, today).some((y) => y < today.slice(0, 4))))) return true;
  return later && ABOUT_MONEY.test(text) && (WILL.test(text) || /^\W*(?:how|what|show|give|tell|plan|my|our)\b/.test(text) || /\bfuture\b/.test(text));
}

const MAKE = /\b(?:make|create|build|set ?up|prepare|start|save|apply|use|put)\b/;
const IDEA = /\b(?:suggest\w*|recommend\w*|propose|draft|design|plan|what should|how much should|come up with|give me|show me|need|help|ideal|good|realistic|sensible|reasonable)\b/;
/**
 * What is asked of a budget: "clear" it, "set" one limit, "make" a whole one, or "suggest" one without saving it.
 * Asking how a budget is going is none of these.
 * @returns {"" | "clear" | "set" | "make" | "suggest"}
 */
export function asksForBudget(message) {
  const text = plain(message);
  // 50/30/20 is a rule to compare with: see goals.js.
  if (!/\bbudgets?\b/.test(text) || /\b50\W{0,3}30\W{0,3}20\b/.test(text)) return "";
  if (/^\W*(?:how (?:do|can|to)\b.*\b(?:work|use|page)\b|where|when|who|why|did|have|is|was)\b/.test(text)) return "";
  const asks = /\?\s*$|^\W*(?:what|how|which|should|do)\b/.test(text);
  if (!asks && /\b(?:clear|delete|remove|erase|get rid of|reset)\b/.test(text)) return "clear";
  if (budgetMoved(text)) return "set";
  if (!asks && /^\W*(?:(?:please|can you|could you)\W+)*(?:set|change|update|raise|increase|lower|reduce|make|cap|limit)\b.*\b(?:to|at|of)\s+\D{0,4}\d/.test(text) && !/\b(?:last|past|previous)\b|\bsav(?:e|ing)\b|\b(?:monthly|total|whole|overall)\b/.test(text) && limitFor(text)) return "set";
  if (/\b(?:am i|are we|over|within|left|remaining|on track|so far|doing|used)\b/.test(text) && !MAKE.test(text) && !/\b(?:suggest|recommend)/.test(text)) return "";
  if (!asks && !/\b(?:last|past|previous)\b|\bsav(?:es?|ing)\b/.test(text) && /\bbudget of \D{0,4}\d[\d,.]*\s*(?:\w+\s+)?for \w|\bbudgets? (?:should|must|to) be \D{0,4}\d|\b(?:make|set|cap|limit)\b (?:my |the |our )?(?!a |an |new |me |us )\w[\w ]* budgets? \D{0,4}\d/.test(text) && limitFor(text)) return "set";
  if (/\b(?:suggest\w*|recommend\w*|propose)\b/.test(text)) return "suggest";
  if (!asks && MAKE.test(text)) return "make";
  if (/\bbudget\b.*\b(?:saves?|look like)\b/.test(text)) return "suggest";
  return MAKE.test(text) || IDEA.test(text) || /\bbudget\b.*\b(?:based on|for next|for 20\d\d|for the next)\b|\bhow much\b.*\bbudget\b/.test(text) ? "suggest" : "";
}

const BY = /^\W*(?:(?:please|can you|could you)\W+)*(bump|raise|increase|put|push|lift|lower|reduce|cut|drop|decrease|bring)\b(?: (?:up|down))?\s+(?:my |the |our )?(.+?) budgets?\b(?: (up|down))? by (?:\p{Sc}\s?)?(\d[\d,]*(?:\.\d+)?)(?![\d.,]|\s?(?:%|percent))/iu;
/** "Bump the petrol budget up by 20 a month": the category, and how much more or less than now. */
export function budgetMoved(message) {
  const found = /\?\s*$/.test(message) ? null : String(message).match(BY);
  if (!found) return null;
  const down = found[3] ? /down/i.test(found[3]) : /^(?:lower|reduce|cut|drop|decrease|bring)$/i.test(found[1]);
  return { name: found[2], change: (down ? -1 : 1) * Number(found[4].replace(/,/g, "")) };
}

/** "Set my groceries budget to 400": the words for the category. */
export function limitFor(message) {
  const text = plain(message).replace(/\bin daily\b/g, " ");
  const found = text.match(/\bbudget of \D{0,4}\d[\d,.]*\s*(?:(?!for\b|a\b|per\b)[a-z]+\s+){0,2}(?:a month\s+)?for\s+(?:my |the )?([^,.?!]+)/) || text.match(/^\W*(?:my |the |our )?([\w ]+?) budgets? (?:should|must|to) be\b/) || text.match(/\bbudgets?\s+(?:for|on|of)\s+(.+?)\s+(?:to|at)\s+\D{0,4}\d/) || text.match(/\b(?:set|change|update|raise|increase|lower|reduce|make|cap|limit)\s+(?:my\s+|the\s+|our\s+|a\s+)?(.+?)\s+budgets?\b/) || text.match(/\d[\d,.]*\s*\D{0,12}\bfor\s+(.+?)\s*[.!]?$/);
  return (found?.[1] || "").replace(/\b(?:monthly|new|total|my|the|our|a|an|daily)\b/g, " ").replace(/\s+/g, " ").trim();
}

const SCALE = { k: 1e3, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, million: 1e6, crore: 1e7 };
/** Amounts of money in the words. Years, counts of months and percentages are not amounts. */
export function amountsIn(message) {
  const text = plain(message).replace(/\b\d{1,2}\s*[- ]?(?:months?|years?|weeks?|days?|quarters?)\b/g, " ").replace(/\d+(?:\.\d+)?\s*(?:%|percent\b)/g, " ")
    .replace(YEAR, (all, money) => (money ? all : " "));
  return [...text.matchAll(/(\p{Sc}\s*)?(\d[\d,]*(?:\.\d+)?)\s*(k|thousand|lakhs?|lac|million|crore)?\b/gu)]
    .map((m) => Number(m[2].replace(/,/g, "")) * (SCALE[m[3]] || 1)).filter((n) => n > 0);
}
const percentIn = (message) => { const m = plain(message).match(/(\d+(?:\.\d+)?)\s*(?:%|percent\b)/); return m && Number(m[1]) < 100 ? Number(m[1]) / 100 : 0; };

const sum = (list, by = (x) => x) => list.reduce((s, x) => s + by(x), 0);
const safe = (name) => String(name || "Other").replace(/[*"`\n[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Other";
/** An estimate to the cent would look surer than it is. */
const whole = (money) => (amount) => money(Math.round(amount)).replace(/[.,]00(?![\d.,])/, "");
const listed = (words) => (words.length < 2 ? words.join("") : `${words.slice(0, -1).join(", ")} and ${words.at(-1)}`);

/** The whole months to learn from: those named, or the last six. Never the one that is still running. */
export const learnFrom = (message, today, first) => learning(message, today, first).months;
function learning(message, today, first) {
  const text = plain(message).replace(LATER, " ");
  const now = today.slice(0, 7);
  const year = yearsSaid(text, today).find((y) => y <= today.slice(0, 4));
  let [end, count, named] = [monthBack(now, 1), 6, true];
  const said = text.match(/\b(?:last|past|previous|recent)\s+(\d{1,2}|few|several|couple of)\s+months?\b/)?.[1];
  if (said) { count = Number(said) || (said === "couple of" ? 2 : 3); if (endsToday(today)) end = now; }
  else if (year && year < today.slice(0, 4)) [end, count] = [`${year}-12`, 12];
  else if (/\b(?:last|past|previous) year\b/.test(text)) [end, count] = [`${Number(now.slice(0, 4)) - 1}-12`, 12];
  else if (year || /\bthis year\b/.test(text)) count = Math.max(1, Number(now.slice(5)) - 1);
  else if (/\b(?:last|past|previous) month\b/.test(text)) count = 1;
  else { named = false; if (endsToday(today)) end = now; }
  count = Math.min(24, Math.max(1, count));
  return { months: Array.from({ length: count }, (_, i) => monthBack(end, count - 1 - i)).filter((m) => m >= first), named };
}

/** The months asked about, and what is already known of them. */
/** The month the next Ramadan mostly falls in, from the Umm al-Qura calendar. */
function ramadanMonth(today) {
  const hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { month: "numeric", timeZone: "UTC" });
  const days = new Map();
  for (let i = 0; i < 400; i += 1) {
    const at = new Date(Date.parse(`${today}T00:00:00Z`) + i * 86400000);
    if (parseInt(hijri.format(at), 10) !== 9) { if (days.size) break; continue; }
    const month = at.toISOString().slice(0, 7);
    days.set(month, (days.get(month) || 0) + 1);
  }
  return [...days].sort((a, b) => b[1] - a[1])[0]?.[0] || "";
}
function horizon(message, today) {
  const text = plain(message);
  const now = today.slice(0, 7);
  if (/\bramad[ah]a?n\b/.test(text)) {
    const month = ramadanMonth(today);
    if (month > now) return { months: [month], name: `${monthName(month)}, when most of Ramadan falls` };
  }
  const [year, month] = now.split("-").map(Number);
  const run = (from, count) => Array.from({ length: count }, (_, i) => monthBack(from, -i));
  const next = monthBack(now, -1);
  const many = text.match(/\b(?:next|coming|upcoming|following)\s+(\d{1,2}|few|couple of)\s+(months?|years?)\b/);
  if (many) {
    const n = Number(many[1]) || (many[1] === "few" ? 3 : 2);
    const count = Math.min(36, Math.max(1, n * (/^year/.test(many[2]) ? 12 : 1)));
    return { months: run(next, count), name: count === 1 ? monthName(next) : `the next ${count} months` };
  }
  if (/\b(?:next|coming|upcoming) quarter\b/.test(text)) return { months: run(next, 3), name: "the next 3 months" };
  const named = text.replace(/\b(?:last|past|previous|since|based on|from)\s+\w+/g, " ").match(NAMED_MONTH);
  if (named && !(named[1] === "may" && !named[2] && !/\bin may\b/.test(text))) {
    const at = MONTH_NAMES.findIndex((m) => m.toLowerCase() === named[1]) + 1;
    // "By the end of December", said in December, is this one.
    if (at === month && !named[2]) return { months: [now], name: monthName(now), sofar: "month" };
    const when = `${named[2] || (at > month ? year : year + 1)}-${String(at).padStart(2, "0")}`;
    if (when > now && when <= monthBack(now, -36)) return { months: [when], name: monthName(when) };
  }
  const ahead = comingYear(text, today) || (/\b(?:next|coming|upcoming|following) year\b/.test(text) ? String(year + 1) : "");
  if (ahead && Number(ahead) <= year + 3) return { months: run(`${ahead}-01`, 12), name: ahead, year: true };
  if (/\b(?:rest|remainder) of (?:the|this) year\b/.test(text)) return { months: run(now, 13 - month), name: `the rest of ${year}`, sofar: "year", rest: true };
  if (/\b(?:rest|remainder) of (?:the|this) month\b/.test(text)) return { months: [now], name: `the rest of ${monthName(now)}`, sofar: "month", rest: true };
  if (/\b(?:rest|end|remainder) of (?:the|this) year\b|\byear[- ]end\b|\bthis year\b/.test(text)) return { months: run(now, 13 - month), name: `all of ${year}`, sofar: "year", year: true };
  if (/\b(?:rest|end|remainder) of (?:the|this) month\b|\bmonth[- ]end\b|\bthis month\b/.test(text)) return { months: [now], name: monthName(now), sofar: "month" };
  return { months: [next], name: monthName(next) };
}

/** Chance that a normal amount is under z. Good to three places, which is more than an estimate needs. */
function under(z) {
  const t = 1 / (1 + 0.2316419 * Math.abs(z));
  const tail = 0.3989423 * Math.exp((-z * z) / 2) * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
  return z > 0 ? 1 - tail : tail;
}
/** Said as people say it, and never as a certainty. */
function chance(p) {
  if (p < 0.05) return "less than 1 in 20";
  if (p > 0.95) return "more than 19 in 20";
  const tenths = Math.min(9, Math.max(1, Math.round(p * 10)));
  return `about ${tenths} in 10`;
}

const statsOf = (totals) => {
  const n = totals.length;
  const mean = sum(totals) / (n || 1);
  const sd = n > 1 ? Math.sqrt(sum(totals, (x) => (x - mean) ** 2) / (n - 1)) : 0;
  return { n, mean, sd };
};

/** Categories named in the question, as the rows call them. */
function categoriesSaid(message, rows) {
  const said = new Set(tokens(plain(message)));
  const names = [...new Set(rows.map((x) => x.name))].filter((name) => {
    const words = tokens(name).filter((w) => w !== "and");
    return words.length && !/^(?:income|savings?|other|expenses?|transfer|investments?)$/i.test(name) && (words.every((w) => said.has(w)) || (words.length > 1 && said.has(words[0]) && words[0].length > 4));
  });
  return names;
}

export const firstMonth = (...lists) => lists.flat().reduce((a, x) => (!a || x.month < a ? x.month : a), "");
export const spanOf = (months) => (months.length === 1 ? monthName(months[0]) : `${monthName(months[0])} to ${monthName(months.at(-1))}`);
const TOO_NEW = (own) => `I need at least one whole month of ${own} money to work this out. Ask me again next month.`;

/**
 * What is likely to be spent, earned, saved or invested.
 * @param {string} message
 * @param {{ spent: object[], earned: object[], invested?: object[], today: string, money: (n: number) => string, unit: string,
 *   mine?: boolean, place?: string, single?: boolean }} given rows are { month, name, group?, amount, note? }
 * @returns {{ answer: string, speak: string }}
 */
export function lookAhead(message, { spent, earned, invested = [], today, money: exact, unit, mine = true, place = "", single = false, convert }) {
  const money = whole(exact);
  const text = plain(message);
  const who = mine ? "You" : "Your family";
  const own = mine ? "your" : "your family's";
  const first = firstMonth(spent, earned);
  const { months: base, named } = learning(message, today, first || "9999-99");
  if (!first || !base.length) return { answer: TOO_NEW(own), speak: TOO_NEW(own) };
  if (IF.test(text)) return whatIf(message, { spent, single, named, money, base, unit, who, place, convert });
  const when = horizon(message, today);
  const names = categoriesSaid(withoutUs(message), spent);
  const missing = notThere(withoutUs(message), names);
  if (missing && (SPEND.test(text) || WILL_BE.test(text))) return MISSING(missing, who, base);
  const about = names.length ? ` on ${listed(names.slice(0, 3).map(safe))}` : "";
  const spending = names.length ? spent.filter((x) => names.includes(x.name)) : spent;
  // Each kind of money has its own usual month: see usualMonth.js.
  const usual = new Map([[spent, usualOf(spent, base, { single, named })], [earned, usualOf(earned, base, { named })], [invested, usualOf(invested, base, { named })]]);
  if (names.length) usual.set(spending, usualOf(spending, base, { named }));
  const { once } = usual.get(spending);
  const perMonth = (rows, { months } = usual.get(rows)) => months.map((m) => sum(rows.filter((x) => x.month === m && !once.has(x)), (x) => x.amount));

  // What this month or year already holds is known; only what is left of it is worked out.
  const now = today.slice(0, 7);
  const length = new Date(Date.UTC(Number(now.slice(0, 4)), Number(now.slice(5)), 0)).getUTCDate();
  const leftOfMonth = (length - Number(today.slice(8))) / length;
  const known = (rows) => !when.sofar || when.rest ? 0 : sum(rows.filter((x) => (when.sofar === "year" ? x.month.slice(0, 4) === now.slice(0, 4) && x.month <= now : x.month === now)), (x) => x.amount);
  const ahead = when.sofar ? when.months.length - 1 + leftOfMonth : when.months.length;
  /** What is still to come: rent or a salary that is the same each month comes once, so when it is in, no more of it is expected. */
  const still = (rows, only = "") => {
    if (!when.sofar) return statsOf(perMonth(rows)).mean * ahead;
    return sum([...new Set(rows.map((x) => x.name))].filter((name) => !only || safe(name) === only), (name) => {
      const { months } = usual.get(rows), own = rows.filter((x) => x.name === name), each = perMonth(own, { months }), { n, mean, sd } = statsOf(each);
      const often = own.filter((x) => months.includes(x.month)).length / months.length, here = own.filter((x) => x.month === now), paid = sum(here, (x) => x.amount);
      // Paid once or twice a month, for the same each time. A small part of it so far means it is bought bit by bit.
      const steady = n >= 2 && often <= 2 && each.every((x) => x > 0) && sd <= mean * 0.1 && (!here.length || paid >= mean * 0.9 * Math.min(1, here.length / often));
      const left = steady ? Math.max(0, mean - paid) : mean * leftOfMonth;
      return left + mean * (when.months.length - 1);
    });
  };
  const look = (rows) => {
    const { n, mean, sd } = statsOf(perMonth(rows));
    const middle = known(rows) + still(rows);
    // How far months usually stray, and how sure an average of only a few months can be.
    const wide = n >= 3 ? 1.28 * sd * Math.sqrt(ahead + (ahead * ahead) / n) : 0;
    return { n, mean, middle, sd: n >= 3 ? wide / 1.28 : 0, low: Math.max(known(rows), middle - wide), high: middle + wide };
  };
  const [out, came, put] = [look(spending), look(earned), look(invested)];
  const net = (() => {
    const [came, went] = [usual.get(earned).months, usual.get(spent).months], both = { months: base.filter((m) => came.includes(m) && went.includes(m)) }, went1 = perMonth(spent, both);
    const months = perMonth(earned, both).map((x, i) => x - went1[i]);
    const { n, sd } = statsOf(months);
    const middle = known(earned) + still(earned) - known(spent) - still(spent);
    return { n, middle, sd: n >= 3 ? sd * Math.sqrt(ahead + (ahead * ahead) / n) : 0 };
  })();

  const wants = names.length ? { spend: true } : { spend: SPEND.test(text), earn: EARN.test(text), save: SAVE.test(text), invest: INVEST.test(text) };
  const all = !Object.values(wants).some(Boolean);
  const range = (x) => (x.high - x.low > x.middle * 0.02 && x.sd > 0 ? `, most likely between ${money(x.low)} and ${money(x.high)}` : "");
  const lines = [];
  const say = (verb, x, end = "") => lines.push(`${who} will probably ${verb} about **${money(x.middle)}**${end}${place} in ${when.name}${range(x)}.`);
  if (wants.spend || all) say("spend", out, about);
  if (wants.earn || all) came.middle > 0 ? say("earn", came) : lines.push(`There is no income in ${own} records to go by.`);
  if (wants.invest || (all && put.middle > 0)) put.middle > 0 ? say("invest", put) : lines.push(`There are no investments in ${own} records to go by.`);
  if (wants.invest && /\b(?:can|could|afford|able)\b/.test(text) && net.middle > 0) lines.unshift(`After spending, about **${money(net.middle / ahead)}** a month would be left that ${mine ? "you" : "your family"} could invest.`);
  if (wants.save && !wants.spend && !wants.earn && !wants.invest) {
    lines.push(net.middle >= 0 ? `${who} will probably have about **${money(net.middle)}** left to save${place} in ${when.name}, from ${money(came.middle)} earned and ${money(out.middle)} spent.` : `Nothing will probably be left to save in ${when.name}: about **${money(-net.middle)}** more is spent than comes in.`);
  } else if (wants.save || (all && came.middle > 0)) {
    lines.push(net.middle >= 0 ? `That leaves about **${money(net.middle)}** saved${wants.save && !wants.spend ? `${place} in ${when.name}` : ""}.` : `That is about **${money(-net.middle)}** more than comes in.`);
  }
  if (when.months.length > 1 && !when.sofar) {
    const only = wants.earn && !wants.spend && !wants.save && !wants.invest ? came : wants.invest && !wants.spend && !wants.save && !wants.earn ? put : null;
    if (only !== put || put.middle > 0) lines.push(only ? `That is about ${money(only.mean)} a month.` : `That is about ${money(out.mean)} a month spent${came.middle > 0 && !names.length ? ` and ${money(came.mean)} earned` : ""}.`);
  }

  // ---- How likely ----
  const over = text.match(/\b(?:over|above|more than|exceed\w*|beyond|cross)\b/), beneath = text.match(/\b(?:under|below|less than|within)\b/);
  const line = over || beneath ? amountsIn(text.slice((over || beneath).index))[0] : 0;
  const asksChance = /\b(?:probab\w*|chances?|odds|likel(?:y|ihood))\b/.test(text);
  if (line && out.sd > 0) {
    const target = wants.save ? net : wants.earn && !wants.spend ? came : out;
    const p = 1 - under((line - target.middle) / (target.sd || 1));
    lines.push(`The chance of ${target === net ? "saving" : target === came ? "earning" : "spending"} ${over ? "more" : "less"} than ${money(line)}${target === out ? about : ""} is **${chance(over ? p : 1 - p)}**.`);
  } else if (!names.length && net.sd > 0 && came.middle > 0 && (asksChance || all || wants.save)) {
    lines.push(`The chance of spending more than ${mine ? "you earn" : "comes in"} is **${chance(under(-net.middle / net.sd))}**.`);
  } else if (asksChance && out.n < 3) lines.push("I need at least three whole months before I can say how likely that is.");

  // ---- The picture ----
  const drawn = wants.earn && !wants.spend && !all ? earned : wants.invest && !wants.spend && !all ? invested : spending;
  const shown = base.slice(-8);
  const coming = when.sofar === "month" ? [] : when.months.filter((m) => m > now).slice(0, 12 - Math.min(shown.length, 6));
  const past = shown.slice(-Math.max(3, 12 - coming.length));
  const average = drawn === spending ? out : drawn === earned ? came : put;
  const bars = (rows, each) => [...past.map((m) => sum(rows.filter((x) => x.month === m), (x) => x.amount)), ...coming.map(() => each.mean)];
  const both = drawn === spending && !names.length && came.middle > 0;
  const chart = past.length + coming.length > 1 && sum(bars(drawn, average)) > 0
    ? `${xyChart({
      title: coming.length ? `So far, then expected from ${monthShort(coming[0])}` : "Month by month", years: [...past, ...coming].map(monthShort), yLabel: unit,
      series: [{ values: bars(drawn, average) }, ...(both ? [{ kind: "line", values: bars(earned, came) }] : [])],
    })}${both ? "\n\n_Bars show spending; the line shows income._" : ""}` : "";

  // ---- What it is made of ----
  let parts = "";
  if (drawn === spending && names.length !== 1) {
    const by = new Map(), { rows: counted, count } = usual.get(spending);
    for (const x of counted) by.set(safe(x.name), (by.get(safe(x.name)) || 0) + x.amount);
    const share = [...by].map(([name, amount]) => [name, (when.sofar ? known(spending.filter((x) => safe(x.name) === name)) + still(spending, name) : (amount / count) * ahead)]).filter(([, a]) => a > 0).sort((a, b) => b[1] - a[1]);
    const rest = sum(share.slice(6), ([, a]) => a);
    if (share.length > 1) parts = `### Where it will probably go\n${[...share.slice(0, 6), ...(rest > 0 ? [["Everything else", rest]] : [])].map(([name, a]) => `- **${name}:** ${money(a)}`).join("\n")}`;
  }
  const before = when.months.length === 1 && !when.sofar ? monthBack(when.months[0], 12) : "";
  const lastYear = before ? sum(drawn.filter((x) => x.month === before), (x) => x.amount) : 0;
  const oddOne = usual.get(drawn).odd;
  const notes = [
    `This is an estimate from ${base.length === 1 ? "one month" : `the average of ${base.length} months`}, ${spanOf(base)}${once.size ? `, leaving out ${listed([...once].slice(0, 3).map((x) => `${safe(x.note || x.name)} (${money(x.amount)})`))} as one-time` : ""}${oddOne ? `, and leaving out ${monthName(oddOne)}, which was unlike the rest` : ""}. ${mine ? "Your" : "The"} real figures may differ.`,
    lastYear > 0 ? `In ${monthName(before)} ${drawn === spending ? "the spending" : drawn === earned ? "the income" : "the investing"} was ${money(lastYear)}.` : "",
    base.length < 3 ? "With more months saved, it gets better." : "",
  ].filter(Boolean);
  return { answer: [lines.join("\n"), chart, parts, `_${notes.join(" ")}_`].filter(Boolean).join("\n\n"), speak: `${lines.join(" ").replace(/\*\*/g, "")} This is an estimate from ${base.length === 1 ? "one month" : `the last ${base.length} months`}.` };
}

/** What spending less on something would save, from what it usually costs. */
function whatIf(message, { spent, single, named, money, base, unit, who, place, convert }) {
  const text = plain(message);
  // "Dining" is what most people call the restaurants.
  const eats = !spent.some((x) => /dining/i.test(x.name)) && spent.find((x) => /restaurant/i.test(x.name))?.name;
  if (eats) message = message.replace(/\b(?:dining|eating)(?: out)?\b/i, eats);
  const names = categoriesSaid(withoutUs(message), spent);
  const missing = notThere(withoutUs(message), names);
  if (missing) return MISSING(missing, who, base);
  const { month: now, once, odd } = names.length ? usualOf(spent.filter((x) => names.includes(x.name)), base, { named }) : usualOf(spent, base, { single, named });
  const without = [...[...once].slice(0, 3).map((x) => safe(x.note || x.name)), ...(odd ? [monthName(odd)] : [])];
  const label = names.length ? listed(names.slice(0, 3).map(safe)) : "everything";
  const usual = `${who} spent about ${money(now)} a month on ${label}${place} in ${base.length === 1 ? monthName(base[0]) : `the ${base.length} months from ${spanOf(base)}`}${without.length ? `, without ${listed(without)}, which was not usual` : ""}.`;
  // An amount after "to" is what is left to spend; after "by" it is what comes off.
  const to = /\bto\s+\p{Sc}?\s?\d/u.test(text), amount = amountsIn(text).length ? amountSaid(message, unit, convert)?.monthly ?? 0 : 0;
  if (Number.isNaN(amount)) return OTHER_MONEY(unit);
  const off = /\b(?:stop|quit|drop|cancel|skip|give up)\b/.test(text) ? now : /\bhal(?:f|ve)\b/.test(text) ? now / 2 : percentIn(text) ? now * percentIn(text) : amount ? (to ? now - amount : amount) : 0;
  if (!(now > 0)) return { answer: `There is nothing for ${label} in these months to work that out from.`, speak: `There is nothing for ${label} to work that out from.` };
  if (!(off > 0)) return { answer: `${usual} By how much would you cut it? For example, “if I cut it by 20 percent”.`, speak: "By how much would you cut it?" };
  const saves = Math.min(off, now);
  const line = `That would save about **${money(saves)}** a month, or **${money(saves * 12)}** a year.`;
  const chart = xyChart({ title: "A month: now and after", years: ["Now", "After"], yLabel: unit, series: [{ values: [now, now - saves] }] });
  return { answer: `${line}\n${usual}\n\n${chart}`, speak: `${line.replace(/\*\*/g, "")} ${usual}` };
}

/** What was named to look at or cut, when none of it is in these months. "Spending" and "everything" name nothing. */
function notThere(message, names) {
  if (names.length) return "";
  const text = plain(message);
  const said = text.match(/\b(?:cut|trim|stop|quit|drop|cancel|skip|give up|halve|reduce)\w*(?: (?:back|down))?(?: on)? (?:my |our |the |all )?(.+?)(?= (?:by|in half|to|completely|entirely|this|next|each|every|a|how|what)\b|[,?.!]|$)/)?.[1]
    || text.match(/\b(?:spen[dt]|spending|cost|less) on (?:my |our |the )?(.+?)(?= (?:in|this|next|by|for|over|during|each|every|a)\b|[,?.!]|$)/)?.[1]
    || text.match(/\b(?:spen[dt]|send|give|pay|buy|use|eat|drink)\w* \d+(?:\.\d+)?\s*(?:%|percent) less (?:to (?:my |our |the )?)?(?!(?:than|next|this|each|every|per|in|a|an|on|from|for|by|over|overall|altogether|money|now|starting|until|till|and|so|what|how|would|will|could|can|i|we|if|when|during|all)\b)(\w+)/)?.[1] || "";
  const thing = said.replace(/^(?:spending(?: money)? on|buying|paying for|going to|having)\s+(?:my |our |the )?/, "").replace(/\d[\d.,]*\s*(?:%|percent)?/g, " ").replace(/\s+/g, " ").trim();
  return !thing || thing.length > 40 || /^(?:it|this|that|them|these|by|of|half|back|down|everything|all|spending|expenses?|costs?|bills?|budget|money|total|monthly|daily|things?|working|we|i|me|us|average|what|how|saving|investing|more|less|(?:monthly |total |overall )?(?:spending|expenses?|costs?))\b/.test(thing) ? "" : safe(thing);
}
const OTHER_MONEY = (unit) => ({ answer: `How much is that in ${unit}? Ask again with the amount in ${unit}.`, speak: `How much is that in ${unit}?` });
const MISSING = (thing, who, base) => { const words = `I found nothing called “${thing}” in what ${who === "You" ? "you" : "your family"} spent in ${base.length === 1 ? monthName(base[0]) : `the ${base.length} months from ${spanOf(base)}`}. It may be under another name. Ask for “my top 5 categories” to see the names.`; return { answer: words, speak: words }; };

/** A limit people would write down themselves: 437 is 440, and 45,160 is 45,000. */
function round(amount, how = Math.round) {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, amount))) - 1) * (amount >= 100 && String(Math.floor(amount))[0] < "3" ? 0.5 : 1);
  return Math.max(1, how(amount / Math.max(1, step)) * Math.max(1, step));
}

/**
 * A monthly budget from what was really spent. Needed costs keep their amount; the rest carries the saving.
 * @param {string} message may name months to learn from, a most to spend, or an amount or share to save
 * @returns {{ answer: string, speak: string, lines: Array<{ name: string, amount: number }> }}
 */
export function planBudget(message, { spent, earned, today, money: exact, unit, mine = true, place = "", single = false, convert }) {
  const money = whole(exact);
  const text = plain(message);
  const own = mine ? "your" : "your family's";
  const first = firstMonth(spent);
  const { months: base, named } = learning(message, today, first || "9999-99");
  const rows = spent.filter((x) => base.includes(x.month));
  if (!first || !base.length || !rows.length) return { answer: TOO_NEW(own), speak: TOO_NEW(own), lines: [] };
  const names = categoriesSaid(withoutUs(message), rows);
  const { once, odd, rows: counted, count } = usualOf(spent, base, { single, named });
  const by = new Map();
  for (const x of counted) {
    if (names.length && !names.includes(x.name)) continue;
    const at = by.get(x.name) || { name: x.name, needed: NEEDED.test(`${x.name} ${x.group || ""}`), now: 0 };
    at.now += x.amount / count;
    by.set(x.name, at);
  }
  const every = [...by.values()].filter((x) => x.now > 0).sort((a, b) => b.now - a.now);
  const spends = sum(every, (x) => x.now);
  const income = usualOf(earned, base, { named }).month;
  if (!(spends > 0)) return { answer: TOO_NEW(own), speak: TOO_NEW(own), lines: [] };

  // ---- What was asked for ----
  const share = percentIn(text), said = names.length || !amountsIn(text).length ? 0 : amountSaid(message, unit, convert)?.monthly ?? 0;
  if (Number.isNaN(said)) return { ...OTHER_MONEY(unit), lines: [] };
  const saving = SAVE.test(text);
  let cap = 0, wish = "";
  const less = share && !/\bincome\b|\bearn/.test(text) && /\b(?:less|lower|cut\w*|reduc\w*|decreas\w*|smaller|trim\w*)\b/.test(text);
  if (less) [cap, wish] = [spends * (1 - share), `${Math.round(share * 100)}% less than now`];
  else if (!names.length && said && said < spends && /\b(?:cut|trim|shave|lower|reduce)\b/.test(text) && !/\bsav(?:e|ing) \D{0,3}\d/.test(text)) [cap, wish] = [spends - said, `to spend ${money(said)} a month less than now`];
  else if (!names.length && saving && share && income > 0) [cap, wish] = [income * (1 - share), `to save ${Math.round(share * 100)}% of what comes in, ${money(income * share)} a month`];
  else if (!names.length && saving && said) [cap, wish] = [(income > 0 ? income : spends) - said, `to save ${money(said)} a month`];
  else if (said) [cap, wish] = [said, `to stay within ${money(said)} a month`];

  const needed = every.filter((x) => x.needed), free = every.filter((x) => !x.needed);
  for (const x of needed) x.plan = round(x.now, Math.ceil);
  const fixed = sum(needed, (x) => x.plan), loose = sum(free, (x) => x.now);
  // Without a goal, a tenth less on what can be changed is a start most people can keep.
  let part = 0.9, tight = "";
  if (wish) {
    part = loose > 0 ? Math.min(1, (cap - fixed) / loose) : 1;
    if (part < 0.5) {
      part = 0.5;
      tight = `**That goal is too tight for these months.** You asked ${wish.replace(/^(\d+% less)/, "for $1")}. The costs you need are ${money(fixed)} a month, so even half of everything else gives a budget of about {total}.`;
    }
  }
  for (const x of free) x.plan = round(x.now * part, part < 1 ? Math.floor : Math.ceil);
  // The total is what the lines add up to, here and on the card.
  const kept = every.slice(0, 40);
  for (const x of kept) x.plan = Math.max(1, x.plan);
  const total = sum(kept, (x) => x.plan);
  const left = spends - total;
  const months = `${base.length === 1 ? monthName(base[0]) : `the ${base.length} months from ${spanOf(base)}`}`;
  const year = /\byear\b|\b20\d\d\b/.test(text);

  const head = names.length
    ? `A good monthly budget for ${listed(names.slice(0, 3).map(safe))}${place} is **${money(total)}**. ${mine ? "You spent" : "Your family spent"} about ${money(spends)} a month in ${months}.`
    : `Here is a monthly budget${place} of **${money(total)}**${wish && !tight ? `, ${wish}` : ""}. ${mine ? "You spent" : "Your family spent"} about ${money(spends)} a month in ${months}.`;
  const out = [head];
  if (saving && said && income - spends >= said) out.push(`${mine ? "You already have" : "Your family already has"} about **${money(income - spends)}** a month left after spending, so this goal is met without cutting anything.`);
  if (tight) out.push(tight.replace("{total}", money(total)));
  const picture = kept.slice(0, 7);
  if (picture.length > 1) {
    out.push(xyChart({ title: "Each month: spent and budget", years: picture.map((x) => safe(x.name).slice(0, 14)), yLabel: unit, series: [{ values: picture.map((x) => x.now) }, { kind: "line", values: picture.map((x) => x.plan) }] }));
    out.push("_Bars show what was spent; the line shows the budget._");
  }
  const group = (title, list) => (list.length ? `### ${title}\n${list.map((x) => `- **${safe(x.name)}:** ${money(x.plan)}, from ${money(x.now)}`).join("\n")}` : "");
  out.push(group("Things you need", kept.filter((x) => x.needed)), group("Things you can change", kept.filter((x) => !x.needed)));
  const sums = [];
  if (left > spends * 0.005) sums.push(`It saves about **${money(left)}** a month, or **${money(left * 12)}** a year.`);
  if (income > 0 && !names.length) sums.push(income >= total ? `With ${money(income)} coming in, **${money(income - total)}** a month is left to save or invest.` : `That is still ${money(total - income)} a month more than the ${money(income)} coming in.`);
  if (year) sums.push(`Over a year the budget is **${money(total * 12)}**.`);
  out.push(sums.join(" "));
  if (once.size) out.push(`_Left out as one-time: ${listed([...once].slice(0, 3).map((x) => `${safe(x.note || x.name)}, ${money(x.amount)}`))}._`);
  if (odd) out.push(`_Left out as unlike the rest: ${monthName(odd)}._`);
  return {
    answer: out.filter(Boolean).join("\n\n"),
    speak: `${head.replace(/\*\*/g, "")} ${sums.join(" ").replace(/\*\*/g, "")}`.trim(),
    lines: kept.map((x) => ({ name: x.name, amount: x.plan, needed: x.needed })),
  };
}
