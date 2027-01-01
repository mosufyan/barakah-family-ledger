/**
 * The one amount a question is about, in the person's own money and for a month: "can I afford a car for 5 years at $450 a month",
 * "what if my rent goes up by 2k", "₹40,000 a month", "50 a week". A length of time, a count of rooms or a model year is not an amount.
 */
import { moneySaid } from "./moneySaid.js";
import { countsInDigits } from "./plainQuestion.js";
import { digitsFromSpokenNumbers } from "./writeParse.js";

const SCALE = { k: 1e3, thousand: 1e3, lakh: 1e5, lac: 1e5, million: 1e6, crore: 1e7 };
/** How many of these a month holds. */
const TIMES = { day: 365 / 12, week: 52 / 12, fortnight: 26 / 12, month: 1, quarter: 1 / 3, year: 1 / 12 };
const NAMED = { daily: "day", weekly: "week", fortnightly: "fortnight", monthly: "month", quarterly: "quarter", yearly: "year", annual: "year", annually: "year", mo: "month", pm: "month", wk: "week", pw: "week", yr: "year", pa: "year" };
const EACH = String.raw`(?:(?:a|an|per|each|every|\/)\s*(day|week|fortnight|month|quarter|year)\b|\/?\s*\b(daily|weekly|fortnightly|monthly|quarterly|yearly|annually|mo|pm|wk|pw|yr|pa)\b)`;
/** Right after the amount, with a word or two between: "1,800 dollars a month", "50 each a month", "1200 for rent a month". */
const AFTER = new RegExp(String.raw`^\s*(?:(?!and\b|or\b|but\b|with\b|plus\b|a\b|an\b|per\b|each\s+(?:day|week|month|year)|every\b)[\p{L}'’]+\.?\s+){0,3}?${EACH}`, "iu");
const BEFORE = /\b(daily|weekly|fortnightly|monthly|quarterly|yearly|annual)\s+(?:[\p{L}'’]+\s+){0,3}?(?:\p{Sc}\s*)?$/iu;
const ANYWHERE = new RegExp(String.raw`\b${EACH}`, "i");
const NUMBER = /(?<![\d.,\p{L}])(\p{Sc}\s*|rs\.?\s*)?(\d[\d,]*(?:\.\d+)?)(?:\s*(k|thousand|lakh|lac|million|crore)s?\b)?/giu;
const LONG = /^\s*[- ]?(?:days?|weeks?|months?|years?|yrs?|quarters?|hours?|minutes?)\b/i;
/** Words that may follow an amount. Any other word makes a small bare number a count: "2 bedroom", "3 classes". */
const NOT_COUNTED = /^\s*(?:$|[^\s\p{L}]|(?:a|an|per|each|every|for|in|on|of|to|at|from|and|or|but|is|was|too|more|less|extra|left|now|then|so|if|with|by|monthly|weekly|yearly|daily|rent|mortgage|emi|k|dollars?|rupees?|pounds?|euros?|bucks?|quid|dirhams?|riyals?|dinars?|francs?|taka|ringgit|usd|inr|gbp|eur|aed|sar|pkr|cad|aud)\b)/iu;

/**
 * @param {string} message
 * @param {string} own the money their figures are in
 * @param {(n: number, from: string, to: string) => number} [convert]
 * @returns {Array<{ amount: number, monthly: number, each: string, said: number, code: string, at: number, rank: number, year: boolean }>}
 *   `rank` says how sure it is money: 3 with "a month" beside it, 2 with a sign, a currency or "thousand", 1 bare, 0 a count. NaN when its money cannot be turned into theirs.
 */
export function amountsSaid(message, own, convert) {
  const text = digitsFromSpokenNumbers(countsInDigits(message || "")).replace(/\d+(?:\.\d+)?\s*(?:%|per\s?cent\b)/gi, (x) => " ".repeat(x.length));
  const found = [...text.matchAll(NUMBER)];
  // The digits are already written out here, so whose money a lakh is in comes from the words as they were said.
  const lakhs = /\b(?:lakhs?|lacs?|crores?)\b/i.test(message || "") ? moneySaid("1 lakh", own).code : "";
  const list = found.flatMap((m, i) => {
    const end = m.index + m[0].length, rest = text.slice(end, found[i + 1]?.index), lead = text.slice(i ? found[i - 1].index + found[i - 1][0].length : 0, m.index);
    if (!m[1] && !m[3] && /^\d{1,2}$/.test(m[2]) && LONG.test(rest)) return [];
    const said = Number(m[2].replace(/,/g, "")) * (SCALE[m[3]?.toLowerCase()] || 1);
    if (!(said > 0)) return [];
    const near = rest.match(AFTER) || `${lead}${m[1] || ""}`.match(BEFORE), word = (near?.[1] || near?.[2] || "").toLowerCase();
    const each = NAMED[word] || word;
    // Its own money only: another amount's sign further on is not this one's.
    const code = moneySaid(`${lead.slice(-6)}${m[0]}${rest.split(/\b(?:and|or|vs|versus)\b/i)[0].slice(0, 30)}`, own).code || (said >= 1e5 && lakhs) || own;
    const amount = code === own ? said : convert ? convert(said, code, own) : NaN;
    const year = !m[1] && !m[3] && !each && code === own && /^(?:19|20)\d\d$/.test(m[2]);
    const rank = each ? 3 : m[1] || m[3] || code !== own ? 2 : !NOT_COUNTED.test(rest) && said < 100 ? 0 : 1;
    return [{ amount, each, said, code, at: m.index, end, rank, year, lead, rest }];
  });
  const real = list.filter((x) => !x.year);
  const kept = real.some((x) => x.rank > 0) ? list.filter((x) => !x.year && x.rank > 0) : list.filter((x) => !x.year || !/\b(?:in|since|from|until|till|during|for|year)\s*$/i.test(x.lead));
  // "Every month, can I pay 500?" has one amount, so the time said anywhere is its own.
  const word = kept.length === 1 && !kept[0].each ? text.match(ANYWHERE) : null, spare = (word?.[1] || word?.[2] || "").toLowerCase();
  return kept.map(({ lead, rest, end: _end, ...x }) => {
    // "3 classes at 50 each a month" is 150 a month.
    const count = /^\s*(?:dollars?|rupees?|pounds?|euros?)?\s*each\b(?!\s+(?:day|week|month|year))/i.test(rest) ? list.find((y) => y.rank === 0 && y.at < x.at && /\bat\s*$/i.test(lead)) : null;
    const amount = x.amount * (count?.said || 1), each = x.each || NAMED[spare] || spare;
    return { ...x, amount, each, monthly: amount * (TIMES[each] || 1) };
  });
}

/** The surest amount. `many` when two are equally sure, so the person has to say which. */
export function amountSaid(message, own, convert) {
  const list = amountsSaid(message, own, convert), top = Math.max(...list.map((x) => x.rank)), best = list.filter((x) => x.rank === top);
  if (!best.length) return null;
  return { ...best[0], many: new Set(best.map((x) => x.monthly)).size > 1 };
}
