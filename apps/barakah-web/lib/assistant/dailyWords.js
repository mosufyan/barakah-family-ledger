/**
 * What someone says about their own Daily, turned into a question or a change.
 * Pure text work on their own book: no network, so none of it reaches an AI service.
 */
import { moneySaid } from "./moneySaid.js";
import { countsEverything, notPlaced, unplaced, wrongKind } from "./unplaced.js";
import { countsBy, GROWS,
  cents, categoryOf, countriesOf, countryOf, dailySums, groupOf, moneyText, openCategories, openWallets, titleOf, TYPES, usualCategory, usualWallet, walletOf,
} from "../../src/daily/book.js";
import { COUNTRIES, countryName, MONEY } from "../../src/countries.js";
import { addDays, daysBetween, makeDay, monthHolding, monthLength, movePeriod, partsOf, validDay, weekday } from "../../src/daily/day.js";
import { spanName } from "../../src/daily/report.js";
import { OTHER_NAMES } from "./places.js";
import { inHome } from "../../src/homes.js";
import { LEFT_OUT } from "./ledgerAnswers.js";
import { asksForInsight, monthBack, monthsAsked, studyDaily } from "./insights.js";
import { budgetMoved, amountsIn, asksAhead, asksForBudget, limitFor, lookAhead, planBudget } from "./planAhead.js";
import { asksForGoal, planGoal } from "./goals.js";
import { usualMonth } from "./usualMonth.js";
import { readOwn } from "./dailyAsks.js";
import { readMore } from "./dailyMore.js";
import { readMove, startsMove } from "./dailyMoves.js";
import { isLoan, paysWith, walletAfter } from "./walletSaid.js";
import { isTypo } from "./typo.js";
import { xyChart } from "./yearChart.js";
import { cleanLabel, countryFromCurrency, digitsFromSpokenNumbers, parseWriteRequest, severalAdds, tokens, withoutCourtesies } from "./writeParse.js";

export const ONE_AT_A_TIME = "I can add one transaction at a time, so nothing gets mixed up. Which one first?";
const NAMED = /\bdaily\b(?!\s+(?:limit|quota|allowance|minutes|questions?)\b)/i;
const LEDGER = /\b(?:ledger|barakah|family|zakat|household|fixed|invest\w*|members?|categor(?:y|ies)|exports?|backups?|exchange rate|nisab|editor|contributor|viewer|owner)\b/i;
const MONEY_WORDS = /\b(?:spen[dt]|spending|earn(?:ed)?|income|balances?|wallets?|net worth|worth|budget|left|saved?|savings|transactions?|entries|recent|last|latest|biggest|largest|cost|paid|g(?:a|i)ven?|donated?|top (?:\d+ )?categor(?:y|ies))\b/i;
const MOVE = /^(?:move|transfer|shift)\b/i;
export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const monthOf = (word) => MONTHS.findIndex((m) => m.startsWith(word.toLowerCase().slice(0, 3))) + 1;

/** Countries, and words for kinds of money, that a question may use though no record has them. */
const ALSO_KNOWN = ["debt debts loan loans owe owed owing stock stocks gold crypto cash card mine currency currencies eating dining eat ate food subscriptions safe"];
/** Everyday words for the categories a new Daily starts with. */
export const MEANS = {
  groceries: "grocery supermarket vegetable fruit milk walmart costco kroger", restaurant: "restaurant lunch dinner breakfast brunch pizza biryani takeaway takeout doordash zomato swiggy",
  coffee: "coffee tea chai starbucks", snacks: "snack dessert icecream", fuel: "fuel petrol gas gasoline diesel", taxi: "taxi uber lyft cab ola auto", transit: "bus train metro subway",
  parking: "parking toll", flight: "flight airline airfare", rent: "rent mortgage", electricity: "electricity electric", internet: "internet wifi broadband", phone: "phone mobile recharge",
  insurance: "insurance", clothes: "clothe clothing shirt shoe dress", health: "doctor medicine pharmacy hospital dentist", baby: "baby diaper", education: "school tuition course book",
  haircut: "haircut barber salon", subscriptions: "subscription netflix spotify", cinema: "cinema movie", sports: "gym sport", charity: "charity donation sadaqah", zakat: "zakat", gifts: "gift",
  salary: "salary paycheck wage", bonus: "bonus", cashback: "cashback", interest: "interest", dividends: "dividend", refund: "refund",
};

const EVERYDAY_THINGS = new Set(Object.values(MEANS).join(" ").split(" ").concat("shopping", "food", "hotel", "toy", "bill", "fee", "ticket", "meal", "maid", "laundry", "furniture", "book"));
const NOT_BOUGHT = /[?%]|\b(?:how|what|when|where|which|who|why|is|are|was|were|do|does|did|can|could|should|would|will|show|list|tell|give|compare|vs|versus|if|or|than|then|over|under|above|below|between|more|less|too|much|top|biggest|last|past|next|every|each|per|months?|years?|weeks?|days?|times|percent|litres?|liters?|kg|km|miles|people|persons?|kids|children|rooms?|budgets?|limit|goals?|total|average|usually|normally|about|rate|zakat|price|family|20\d\d)\b/i;
/**
 * Something bought or earned, said with no verb: "20 lunch usa", "taxi 18 and parking 6", "rent received 25000 india".
 * Comes back as the request it is, or "" when it is anything else.
 */
export function boughtSaid(message) {
  const whole = String(message || "").trim().replace(/[\s.!]+$/, ""), several = whole.replace(/^(?:please\s+)?(?:add|record|log|note)\s+/i, "");
  // "Add taxi 18 and parking 6" is two things too. One alone is read as it always was.
  const text = several !== whole && /\d\D*(?:,|\band\b|\bplus\b)\s*\p{L}\D*\d/iu.test(several) && !/\b(?:for|to|daily|family)\b/i.test(several) ? several : whole, day = text.replace(/\b(?:last (?:night|sunday|monday|tuesday|wednesday|thursday|friday|saturday)|(?:day|days|week|weeks) ago)\b/gi, " ");
  if (parseWriteRequest(text)?.action || startsMove(text) || /^(?:i|we|please|just|paid|spent|bought|got|earned|received|sent|put|save[d]?|ok|yes|no|not|that|this|it|set|make|cut|suggest|plan)\b/i.test(text) || NOT_BOUGHT.test(day) || text.split(/\s+/).length > 12 || !/\d/.test(text)) return "";
  const parts = text.split(/\s*(?:,\s*(?:and\s+)?|\s+and\s+|\s+plus\s+|\s\+\s)\s*(?=\p{L}|\p{Sc}?\d)/u);
  const money = /(?:\p{Sc}\s?|\brs\.?\s?)?(?<![\p{L}\d-])\d[\d,]*(?:\.\d+)?\s?(?:k\b|lakhs?\b)?(?:\s?(?:rupees?|rs|inr|dollars?|bucks|usd|dirhams?|aed|pounds?|euros?|riyals?)\b)?(?!(?:st|nd|rd|th)\b)/iu;
  const read = parts.map((part) => {
    const m = part.match(money);
    if (!m) return null;
    const thing = `${part.slice(0, m.index)} ${part.slice(m.index + m[0].length)}`.replace(/^\s*(?:for|on)\s+/i, "").replace(/\s+/g, " ").trim(), words = tokens(thing);
    const came = /\b(?:received|salary|paycheck|bonus|refund|cashback|dividends?)\b/i.test(thing);
    // The thing comes first or straight after the amount; "Dubai 20" is no purchase.
    if (!words.length || !(came || text !== whole || words.slice(0, 2).some((w) => EVERYDAY_THINGS.has(w)))) return null;
    return { came, line: `${m[0].trim()} for ${thing.replace(/^(?:for|on)\s+/i, "")}` };
  });
  if (read.some((x) => !x)) return "";
  return read.length > 1 ? `add ${read.map((x) => x.line).join(" and ")}` : read[0].came ? `add income ${read[0].line}` : `add ${read[0].line}`;
}

export const DAILY_HELP =
  "I can look after your own Daily. Try “add 12 dollars for coffee to Daily”, “how much did I spend on groceries this month in Daily”, “what will I spend next month”, “create a budget for me” or “delete my last Daily transaction”.";

const ONLY_TRANSACTIONS = "In Daily I can add, change, move and delete transactions, and make or change your budget. For wallets and categories, open Daily.";

/** Is this about their own Daily? Said by name, picked by the live call, or asked while Daily is open. */
export function aboutDaily(message, { place = "", said = "" } = {}) {
  const text = String(message || "");
  if (NAMED.test(text) || said === "daily") return true;
  // Only wallets hold money that can be moved.
  if (/^(?:please\s+)?(?:move|transfer)\s+(?:\p{Sc}|rs\.?)?\s?\d.*\bfrom\b.*\b(?:to|into)\b/iu.test(text) && !LEDGER.test(text)) return true;
  // Countries are put side by side, and a year shown by month, only for the whole family.
  if (place !== "daily" || LEDGER.test(text) || /\b(?:which|what) country\b|\b(?:our|we)\b.*\bby month\b/i.test(text)) return false;
  const plain = withoutCourtesies(text);
  if (!plain) return MONEY_WORDS.test(text);
  return MOVE.test(plain) || ["add", "edit", "delete"].includes(parseWriteRequest(text)?.action);
}

/** Words for the household's side: its totals, zakat, fixed costs, people and settings. */
const FAMILYS = /\b(?:family|household|everyone|every ?body|all of us|zakat|nisab|fixed|exchange|rates?|ledger|barakah|members?|roles?|invit\w*|exports?|backups?|reports?|access|password|passkey|editor|contributor|viewer|owner|app|screen|page)\b/i;
const WE = /\b(?:we|we've|our|ours|us)\b/;
const SPENDS = /\bmoney (?:go(?:es)?|went|going)\b|\b(?:chart|graph|average|bills?|invest\w*|percent\w*)\b|\b(?:highest|lowest|cheapest|best|worst|most expensive)\b.*\bmonth\b|\b(?:spen[dt]\w*|earn\w*|income|paid|pay|bought|buy|cost|expens\w*|sav(?:e|ed|ing|ings)|g(?:a|i)ven?|donat\w*|dividends?|salary|receiv\w*|get|got|made?)\b|\bhow much money\b|\b(?:summar\w*|overview)\b.*\b(?:month|week|today|yesterday)\b/i;
/**
 * Whose money a question asked anywhere else is about. "I" and "my" mean this person's own Daily, where every
 * transaction is kept. "only" is what Family cannot answer, because it holds a month's total for each category.
 * @returns {"" | "mine" | "only" | "either"}
 */
export function whoseMoney(message) {
  const text = String(message || "").replace(/[‘’]/g, "'");
  // What I paid in zakat, and my own savings rate, are in my Daily. What is due is worked out for the household.
  const mine = text.replace(/\bsavings? rate\b/gi, "savings");
  const plain = /\b(?:spen[dt]\w*|pa(?:y|id)|cost|g[ia]ven?|donat\w*)\b/i.test(text) && !/\b(?:due|owe|should|must|need|have to|left|still|calculat\w*)\b/i.test(text) ? mine.replace(/\bzakat\b/gi, " ") : mine;
  if (FAMILYS.test(plain) || !(MONEY_WORDS.test(text) || SPENDS.test(text))) return "";
  if (/\b(?:i|i'm|i've|i'd|my|mine|me)\b/i.test(text.replace(/\b(?:show|tell|give|let|help|for) me\b/gi, " ")) && !WE.test(text)) return "mine";
  if (WE.test(text)) return "";
  if (/\b(?:top \d+ (?:expenses?|purchases?|transactions?)|summar\w* (?:of |for )?(?:my )?(?:this|last) (?:month|week)|budget|wallets?|yesterday|this week|last week|days?|(?:last|latest|recent|newest)\s+(?:\d+\s+)?(?:transactions?|purchases?|entries))\b/i.test(text)) return "only";
  return "either";
}

const withoutName = (text) =>
  text.replace(/\b(?:(?:to|in|into|from|on|under|for|of|inside)\s+)?(?:(?:my|the|our)\s+)?(?:barakah(?:'s)?\s+)?(?:own\s+)?daily\b(?:\s+(?:app|page|book|tracker|tab|one))?(?:'s)?/gi, " ").replace(/^\s*[:,]\s*/, "").replace(/\s+/g, " ").trim();
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** "us" alone is usually the people asking, so only "US" in capitals, or a longer name, is the country. */
const meansPlace = (m) => !/\bus(?:'s)?$/i.test(m[0].trim()) || /\bUS\b/.test(m[0]);
/** Where a ticket or a parcel goes is not where it was paid. */
const GOES_TO = "to|from|for|of|via|towards?|flights?|flying|trips?|visas?|tickets?|travel|holiday|hotels?|visit(?:ing)?|call(?:s|ing)?";

/**
 * A country said on its own in something to add, such as "rent received india" and "20 lunch usa".
 * `away` is one of the usual few that none of their wallets is in.
 */
export function bareCountry(text, book) {
  const own = countriesOf(book), few = ["US", "IN", "GB", "AE", "SA"];
  for (const code of [...own, ...few.filter((c) => !own.includes(c))]) {
    const names = [COUNTRIES.get(code)?.name, countryName(code)].filter(Boolean).map(escaped).concat(OTHER_NAMES[code] ?? []).join("|");
    // Far from home, only at the end, where it can be nothing else.
    const match = [...text.matchAll(new RegExp(`(?<![\\p{L}\\p{N}-])(?<!\\b(?:${GOES_TO})\\s+(?:the\\s+)?)(?:in\\s+)?(?:the\\s+)?(?:${names}${code === "US" ? "|usa" : ""})(?![\\p{L}\\p{N}'’-])${own.includes(code) ? "" : "(?=[\\s.!]*$)"}`, "giu"))].find(meansPlace);
    if (match) return { country: own.includes(code) ? code : "", away: own.includes(code) ? "" : code, said: match[0], rest: text.replace(match[0], " ").replace(/\s+/g, " ").trim() };
  }
  return { country: "", away: "", said: "", rest: text };
}

/** One of the person's own countries in the words, and the words without it. */
export function takeCountry(text, book, lead = "in|for|from|of|at") {
  for (const code of countriesOf(book)) {
    const names = [COUNTRIES.get(code)?.name, countryName(code)].filter(Boolean).map(escaped).concat(OTHER_NAMES[code] ?? []).join("|");
    const match = text.match(new RegExp(`\\b(?:${lead})\\s+(?:the\\s+|my\\s+)?(?:${names})(?![\\w])(?:'s)?`, "i")) || (lead.includes("of") && [...text.matchAll(new RegExp(`\\b(?:my\\s+)?(?:${names}${code === "US" ? "|usa" : ""})(?![\\w])(?:'s)?`, "gi"))].find(meansPlace));
    if (match) return { country: code, rest: text.replace(match[0], " ").replace(/\s+/g, " ").trim() };
  }
  return { country: "", rest: text };
}

/** Money other than dollars and rupees that one of their wallets keeps, and the words without its name. */
export function takeMoney(text, book) {
  for (const money of new Set(openWallets(book).map((w) => w.currency))) {
    if (money === "USD" || money === "INR") continue;
    const name = MONEY.get(money).name.toLowerCase();
    // "Dollars" alone could be American ones, so those need their country: "Canadian dollars".
    const short = /(?:dollar|rupee)$/.test(name) ? "" : `|${escaped(name.split(" ").at(-1))}`;
    const match = text.match(new RegExp(`(?<![a-z])(?:${escaped(name)}|${money}${short})(?:s|es)?(?![a-z])`, "i"));
    if (match) return { money, rest: text.replace(match[0], " ").replace(/\s+/g, " ") };
  }
  return { money: "", rest: text };
}

/** Money beside a number that none of their wallets keeps, such as "20 euros": never read as their usual money. */
function otherMoney(text, book) {
  const kept = new Set(openWallets(book).map((w) => w.currency));
  // "Riyals", however it is spelled, are the ones this household keeps: Qatar's in Qatar, Oman's in Oman.
  if (/\b(?:rials?|riyals?|reals?)\b/i.test(text) && !/\b(?:omani?|saudi|qatari?|yemeni?|irani?)\b/i.test(text) && ["QAR", "SAR", "OMR"].some((x) => kept.has(x))) return "";
  for (const [code, { name, symbol }] of MONEY) {
    if (code === "USD" || code === "INR" || kept.has(code)) continue;
    const plain = name.toLowerCase();
    const short = /(?:dollar|rupee)$/.test(plain) ? "" : `|${escaped(plain.split(" ").at(-1))}`;
    const sign = /^\p{Sc}$/u.test(symbol.trim()) && !["$", "₹"].includes(symbol.trim()) && [...MONEY.values()].filter((x) => x.symbol.trim() === symbol.trim()).length === 1 ? escaped(symbol.trim()) : "";
    // "25k all in" and "2 try" are words: such codes count only in capitals.
    if ((code === "ALL" || code === "TRY" || code === "TOP" || code === "MOP") && !new RegExp(`\\b${code}\\b`).test(text) && !new RegExp(`\\b${escaped(plain.split(" ").at(-1))}`, "i").test(text)) continue;
    if (new RegExp(`\\d\\s*(?:(?:${escaped(plain)}|${code}${short})(?:s|es)?(?![\\p{L}])(?!\\s+of\\b)${sign ? `|${sign}` : ""})${sign ? `|${sign}\\s*\\d` : ""}|\\b${code}\\s*\\d`, "iu").test(text)) {
      // Several countries have pounds, dinars and francs: the word alone means the usual ones, as everywhere else here.
      const usual = moneySaid(text, "").code;
      return usual && usual !== "USD" && usual !== "INR" && !kept.has(usual) ? usual : code;
    }
  }
  return "";
}

/** The day in the words, and the words without it. */
export function takeDay(text, today) {
  const cut = (match, day) => (day ? { day, rest: text.replace(match[0], " ") } : null);
  const [year] = partsOf(today);
  const near = (month, day, given) => {
    if (given) return validDay(Number(given), month, day);
    const now = validDay(year, month, day);
    // A date well ahead of today, with no year, was last year's.
    return now && daysBetween(today, now) > 31 ? validDay(year - 1, month, day) : now;
  };
  let m;
  const lead = String.raw`(?:\b(?:on|for|dated?|from|to|as of)\s+)?(?:the\s+)?`;
  if ((m = text.match(new RegExp(`${lead}\\b(\\d{4})-(\\d{2})-(\\d{2})\\b`, "i")))) return cut(m, validDay(+m[1], +m[2], +m[3])) ?? { day: "", rest: text };
  if ((m = text.match(/\b(?:the\s+)?day before yesterday\b/i))) return cut(m, addDays(today, -2));
  if ((m = text.match(new RegExp(`${lead}\\byesterday\\b(?:'s)?`, "i")))) return cut(m, addDays(today, -1));
  if ((m = text.match(new RegExp(`${lead}\\b(?:today|tonight|this morning)\\b(?:'s)?`, "i")))) return cut(m, today);
  if ((m = text.match(new RegExp(`${lead}\\btomorrow\\b`, "i")))) return cut(m, addDays(today, 1));
  if ((m = text.match(/\b(\d{1,3}|two|three|four|five|six|seven|eight|nine|ten)\s+days?\s+ago\b/i))) return cut(m, addDays(today, -(Number(m[1]) || COUNTS.indexOf(m[1].toLowerCase()) + 1)));
  if ((m = text.match(new RegExp(`${lead}\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b(?:,?\\s+(20\\d\\d)\\b)?`, "i")))) return cut(m, near(monthOf(m[2]), +m[1], m[3])) ?? { day: "", rest: text };
  if ((m = text.match(new RegExp(`${lead}\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d\\d)\\b)?`, "i")))) return cut(m, near(monthOf(m[1]), +m[2], m[3])) ?? { day: "", rest: text };
  // "On the 27th" is the latest one there has been.
  if ((m = text.match(new RegExp(`\\b(?:on|from|for|of|dated)\\s+the\\s+(\\d{1,2})(?:st|nd|rd|th)\\b(?!\\s+(?:of\\s+)?(?:${MONTH}|quarter|half|month|week|year|day|birthday|time|floor|instal))`, "i")))) {
    for (let back = 0; back < 3; back += 1) {
      const at = new Date(Date.UTC(year, partsOf(today)[1] - 1 - back, 1)), day = validDay(at.getUTCFullYear(), at.getUTCMonth() + 1, Number(m[1]));
      if (day && day <= today) return cut(m, day);
    }
  }
  if ((m = text.match(new RegExp(`\\b(?:on|last|this)\\s+(${WEEKDAYS.join("|")})\\b`, "i")))) {
    const back = (weekday(today) - 1 - WEEKDAYS.indexOf(m[1].toLowerCase()) + 7) % 7;
    return cut(m, addDays(today, -(back || (/^last/i.test(m[0]) ? 7 : 0))));
  }
  return { day: "", rest: text };
}

/**
 * The day of something to add, where one day is meant and never a stretch: "from Monday", "Friday night", "last night",
 * "two days ago". A question about "from Monday" is about all the days since, so this is for changes only.
 */
export function takeChangeDay(text, today) {
  const found = takeDay(text, today);
  if (found.day) return found;
  const night = text.match(/\b(?:last night|yesterday (?:morning|afternoon|evening|night))\b/i);
  if (night) return { day: addDays(today, -1), rest: text.replace(night[0], " ") };
  const named = text.match(new RegExp(`(?<!\\b(?:next|coming|every|each|this|last|after|before|until|till)\\s)(?:\\b(?:on|from|for)\\s+)?\\b(${WEEKDAYS.join("|")})\\b(?:'s)?(?!\\.\\w|s\\b)(?:\\s+(?:morning|afternoon|evening|night))?`, "i"));
  if (!named) return found;
  return { day: addDays(today, -((weekday(today) - 1 - WEEKDAYS.indexOf(named[1].toLowerCase()) + 7) % 7)), rest: text.replace(named[0], " ") };
}

const ONE_DAY = String.raw`(?:20\d\d-\d\d-\d\d|${MONTH.replace("(", "(?:")}\s+\d{1,2}(?:st|nd|rd|th)?(?![\d:])(?:,?\s+20\d\d)?|\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?${MONTH.replace("(", "(?:")}(?:,?\s+20\d\d)?)`;
const UNTIL = String.raw`\s*(?:to|till|until|through|thru|and|-|–)\s*`;
/** "December 1 to December 5", "1 to 5 December", "October to December", "since November". Null when no such run of days was said. */
function takeRange(text, today) {
  const [year, thisMonth] = partsOf(today);
  const cut = (m, start, end) => {
    if (!start || !end) return null;
    if (start > end) return null;
    return { span: { start, end }, name: `from ${spanName({ start, end: start })} to ${spanName({ start: end, end })}`, rest: text.replace(m[0], " ") };
  };
  const day = (said) => takeDay(said, today).day;
  const lead = String.raw`\b(?:(?:from|between|in|for|during)\s+)?`;
  let m = text.match(new RegExp(`${lead}(${ONE_DAY})${UNTIL}(${ONE_DAY})\\b`, "i"));
  if (m) return cut(m, day(m[1]), day(m[2]));
  m = text.match(new RegExp(`${lead}${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?${UNTIL}(\\d{1,2})(?:st|nd|rd|th)?(?![\\d.,]*\\d)(?:,?\\s+(20\\d\\d))?\\b`, "i"));
  if (m) return cut(m, day(`${m[1]} ${m[2]} ${m[4] || ""}`), day(`${m[1]} ${m[3]} ${m[4] || ""}`));
  m = text.match(new RegExp(`${lead}(\\d{1,2})(?:st|nd|rd|th)?${UNTIL}(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b(?:\\s+(20\\d\\d))?`, "i"));
  if (m) return cut(m, day(`${m[3]} ${m[1]} ${m[4] || ""}`), day(`${m[3]} ${m[2]} ${m[4] || ""}`));
  m = text.match(new RegExp(`\\bsince\\s+(?:the\\s+)?(${ONE_DAY}|yesterday|last month|last year|this month|20\\d\\d|${MONTH}(?:\\s+(20\\d\\d))?)\\b`, "i"));
  if (m) {
    const month = m[2] ? monthOf(m[2]) : 0;
    const start = month ? makeDay(m[3] ? Number(m[3]) : month > thisMonth ? year - 1 : year, month, 1)
      : /^20\d\d$/.test(m[1]) ? makeDay(Number(m[1]), 1, 1) : /^last year$/i.test(m[1]) ? makeDay(year - 1, 1, 1)
        : /^last month$/i.test(m[1]) ? movePeriod(monthHolding(today, 1), -1).start : /^this month$/i.test(m[1]) ? monthHolding(today, 1).start : day(m[1]);
    return start && start <= today ? { span: { start, end: makeDay(year + 1, 12, 31) }, name: `since ${spanName({ start, end: start })}`, rest: text.replace(m[0], " ") } : null;
  }
  // Before, after and until: what has been, when nothing in it is about later. A month named after "before" or "after" is not in it.
  m = /\b(?:will|would|save|need|afford|reach|goal|budget|by|have to|should|due|if)\b/i.test(text) ? null : text.match(new RegExp(`\\b(before|after|until|till|up to)\\s+(?:the\\s+end\\s+of\\s+)?${MONTH}(?:\\s+(20\\d\\d|this year|last year))?\\b(?!\\s+\\d)`, "i"));
  if (m) {
    const month = monthOf(m[2]), y = /^20/.test(m[3] || "") ? Number(m[3]) : /^last/i.test(m[3] || "") ? year - 1 : month > thisMonth && !m[3] ? year - 1 : year, whole = { start: makeDay(y, month, 1), end: makeDay(y, month, monthLength(y, month)) };
    const word = m[1].toLowerCase(), found = word === "after" ? cut(m, addDays(whole.end, 1), today) : cut(m, makeDay(y, 1, 1), word === "before" ? addDays(whole.start, -1) : whole.end);
    if (found) return found;
  }
  // "In November and December" stays two months side by side; "to" and "through" make one stretch of them.
  m = text.match(new RegExp(`${lead}${MONTH}(?:\\s+(20\\d\\d))?\\s*(?:to|till|until|through|thru|-|–)\\s*${MONTH}(?:\\s+(20\\d\\d))?\\b(?!\\s+\\d)`, "i"));
  if (m) {
    const [from, to] = [monthOf(m[1]), monthOf(m[3])];
    const last = Number(m[4]) || (to > thisMonth && !(from <= thisMonth && from <= to) ? year - 1 : year);
    const first = Number(m[2]) || (from > to ? last - 1 : last);
    const span = { start: makeDay(first, from, 1), end: makeDay(last, to, monthLength(last, to)) };
    return span.start <= span.end ? { span, name: `from ${spanName({ start: span.start, end: makeDay(first, from, monthLength(first, from)) })} to ${spanName({ start: makeDay(last, to, 1), end: span.end })}`, rest: text.replace(m[0], " ") } : null;
  }
  return null;
}

/** The time a question is about, with its name. This month when none was said. */
export function takeSpan(asked, book, today) {
  // "The biggest purchases of the year" are this year's.
  const text = /\b(?:biggest|largest|highest|top|most expensive|priciest|dearest)\b/i.test(asked) ? asked.replace(/(?<!\b(?:day|days|week|weeks|month|months|quarter|half|end|start|beginning|rest|part) )\bof the year\b(?=\W*$)/i, "this year") : asked;
  const [year] = partsOf(today);
  const whole = (y) => ({ start: makeDay(y, 1, 1), end: makeDay(y, 12, 31) });
  const here = monthHolding(today, book.budget.startDay);
  const ranged = takeRange(text, today);
  if (ranged) return ranged;
  const give = (match, span, name) => ({ span, name, rest: match ? text.replace(match[0], " ") : text });
  let m;
  if ((m = text.match(/\b(?:in\s+|over\s+)?(?:the\s+)?(?:last|past)\s+(\d{1,3})\s+(days?|weeks?|months?)\b/i))) {
    const [n, unit] = [Math.max(1, Number(m[1])), m[2].toLowerCase()];
    // The last months are the finished ones. The running month counts from its last day on.
    const done = today >= here.end ? 0 : -1, start = unit.startsWith("month") ? movePeriod(here, done + 1 - n).start : addDays(today, 1 - n * (unit.startsWith("week") ? 7 : 1));
    return give(m, { start, end: unit.startsWith("month") ? (done ? movePeriod(here, done) : here).end : today }, `in the last ${n} ${n === 1 ? unit.replace(/s$/, "") : `${unit.replace(/s$/, "")}s`}`);
  }
  // Whole years, with this one: the same years Family means by it.
  if ((m = text.match(/\b(?:in\s+|over\s+)?(?:the\s+)?(?:last|past)\s+(\d{1,2})\s+years\b/i)) && Number(m[1]) > 1) return give(m, { start: makeDay(year + 1 - Number(m[1]), 1, 1), end: makeDay(year, 12, 31) }, `in the last ${Number(m[1])} years`);
  if ((m = text.match(/\b(?:in\s+|for\s+)?(?:this|current)\s+month\b(?:'s)?/i))) return give(m, here, "this month");
  if ((m = text.match(/\b(?:in\s+|for\s+)?(?:the\s+)?(?:last|previous)\s+month\b(?:'s)?/i))) return give(m, movePeriod(here, -1), "last month");
  if ((m = text.match(/\b(?:in\s+|for\s+)?next\s+month\b(?:'s)?/i))) return give(m, movePeriod(here, 1), "next month");
  const sunday = addDays(today, 1 - weekday(today));
  if ((m = text.match(/\b(?:in\s+|for\s+)?this\s+week\b(?:'s)?/i))) return give(m, { start: sunday, end: addDays(sunday, 6) }, "this week");
  if ((m = text.match(/\b(?:in\s+|for\s+)?(?:the\s+)?(?:last|previous)\s+week\b(?:'s)?/i))) return give(m, { start: addDays(sunday, -7), end: addDays(sunday, -1) }, "last week");
  if ((m = text.match(/\b(?:in\s+|for\s+)?this\s+year\b(?:'s)?/i))) return give(m, whole(year), "this year");
  if ((m = text.match(/\b(?:in\s+|for\s+)?(?:the\s+)?(?:last|previous)\s+year\b(?:'s)?/i))) return give(m, whole(year - 1), "last year");
  if ((m = text.match(/\b(?:all time|ever|so far|in total|altogether|since the (?:start|beginning))\b/i))) return give(m, { start: "1900-01-01", end: makeDay(year + 1, 12, 31) }, "so far");
  const dayGiven = takeDay(text, today);
  if (dayGiven.day) {
    const name = dayGiven.day === today ? "today" : dayGiven.day === addDays(today, -1) ? "yesterday" : `on ${spanName({ start: dayGiven.day, end: dayGiven.day })}`;
    return { span: { start: dayGiven.day, end: dayGiven.day }, name, rest: dayGiven.rest };
  }
  // "may" alone is usually not the month.
  if ((m = text.match(new RegExp(`\\b(?:in|for|during|of)\\s+${MONTH}\\b(?:\\s+(20\\d\\d)\\b)?`, "i")))) {
    const month = monthOf(m[1]);
    const y = m[2] ? Number(m[2]) : month > partsOf(today)[1] ? year - 1 : year;
    const span = { start: makeDay(y, month, 1), end: makeDay(y, month, monthLength(y, month)) };
    return give(m, span, `in ${spanName(span)}`);
  }
  if ((m = text.match(/\b(?:in|for|during|of)\s+(20\d\d)\b/i))) return give(m, whole(Number(m[1])), `in ${m[1]}`);
  // "Rent november": a month at the end needs no "in". "May" alone is also an ordinary word.
  if ((m = text.match(new RegExp(`\\b(?!may\\b(?!\\s+20))${MONTH}(?:,?\\s+(20\\d\\d))?(?=[\\s?.!]*$)`, "i")))) {
    const month = monthOf(m[1]), y = m[2] ? Number(m[2]) : month > partsOf(today)[1] ? year - 1 : year, span = { start: makeDay(y, month, 1), end: makeDay(y, month, monthLength(y, month)) };
    return give(m, span, `in ${spanName(span)}`);
  }
  // "Top 5 categories 2026" and "2025 rent": a year on its own is still when it was, unless it is an amount.
  if ((m = text.match(/(?<![\d.,\p{Sc}]\s?)(?<!\b(?:over|under|above|below|than|spend|save|earn|to|of|by|for|at)\s)\b(20[0-4]\d)\b(?=[\s?.!]*$)|(?<=^\W*(?:(?:my|our|the|show|me)\s+)*)(20[0-4]\d)\b(?=\s+\p{L})(?!\s+(?:dollars?|rupees?|bucks|usd|inr|on|for)\b)/iu))) return give(m, whole(Number(m[1] || m[2])), `in ${m[1] || m[2]}`);
  return { span: here, name: "this month", rest: text, assumed: true };
}

const COUNTS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** "The last two years" is "the last 2 years". Only a number beside a time or a list, so names keep their words. */
const countedInDigits = (text) => text.replace(new RegExp(`\\b(last|past|previous|latest|recent)\\s+(${COUNTS.join("|")}|couple(?:\\s+of)?)(?=\\s+(?:days|weeks|months|years|transactions|purchases|expenses|entries)\\b)`, "gi"),
  (_, word, n) => `${word} ${COUNTS.indexOf(n.toLowerCase()) + 1 || 2}`);

/** "April and July", never "food and drinks from January to June". */
const TWO_MONTHS = new RegExp(`\\b(?:${MONTHS.join("|")})(?:,?\\s+20\\d\\d)?\\s+and\\s+(?:in\\s+)?(?:${MONTHS.join("|")})\\b`, "i");
const SIDES = /\b(?:compar(?:e[ds]?|ing|ison)|versus|vs\.?|against|than|difference|side by side)\b/gi;

/**
 * The years or months a question sets side by side, oldest first: "compare the last 2 years",
 * "did I spend more this month than last month?", "2025 vs 2026".
 * @returns {null | { of: "year" | "month", sides: { name: string, span: { start: string, end: string } }[], rest: string }}
 */
export function takeSides(text, book, today) {
  const [year] = partsOf(today);
  const here = monthHolding(today, book.budget.startDay);
  const compares = text.search(SIDES) >= 0;
  const months = new RegExp(`\\b(?:in|for|during|of)\\s+${MONTH}\\b`, "i").test(text);
  const said = [...new Set([...text.matchAll(/\b20\d\d\b/g)].map((m) => Number(m[0])))];
  const last = (unit) => Number(text.match(new RegExp(`\\b(?:last|past|previous)\\s+(\\d{1,2})\\s+${unit}s\\b`, "i"))?.[1]) || 0;
  const names = (unit) => new RegExp(`\\b(?:last|previous)\\s+${unit}\\b`, "i").test(text);
  const each = /\byear (?:by|over|on|after|to) year\b|\b(?:each|every) year\b/i.test(text);
  let years = [];
  const RANGE = new RegExp(`\\b(?:from )?(${MONTHS.join("|")}) (20\\d\\d) to (${MONTHS.join("|")}) (20\\d\\d)\\b`, "gi"), ranges = [...text.matchAll(RANGE)];
  // One stretch, "from April 2025 to April 2026", is that stretch and not two years side by side.
  if (!months && ranges.length !== 2 && !(ranges.length === 1 && !compares)) {
    if (said.length > 1) years = said;
    else if (compares && last("year") > 1) years = Array.from({ length: Math.min(10, last("year")) }, (_, n) => year - n);
    else if (compares && (names("year") || (said.length === 1 && said[0] !== year && /\bthis year\b/i.test(text)))) years = [year, said[0] ?? year - 1];
    else if (each) years = [...new Set(book.entries.filter((e) => countsBy(e, today)).map((e) => Number(e.date.slice(0, 4))))].sort().slice(-5);
  }
  const back = compares && !years.length ? Math.min(12, last("month")) || (names("month") ? 2 : 0) : 0;
  const rest = text.replace(SIDES, " ").replace(/\byear (?:by|over|on|after|to) year\b|\b(?:each|every) year\b/gi, " ")
    .replace(/\b(?:(?:in|for|over|between|from|during|of|with|to|and)\s+)*(?:the\s+)?(?:(?:last|past|previous)\s+\d{1,2}\s+(?:years|months)|(?:this|last|previous|current)\s+(?:year|month)|20\d\d)\b(?:'s)?/gi, " ")
    .replace(/(?:\s+(?:with|to|and|in|over|between|from))+(?=\W*$)/i, "").replace(/\s+/g, " ").trim();
  if (years.length > 1) {
    return { of: "year", rest, sides: years.sort((a, b) => a - b).map((y) => {
      const end = makeDay(y, 12, 31);
      return { name: y === year && today < end ? `${y} so far` : String(y), span: { start: makeDay(y, 1, 1), end } };
    }) };
  }
  if (back > 1) {
    return { of: "month", rest, sides: Array.from({ length: back }, (_, n) => movePeriod(here, n + 1 - back)).map((span) => (
      { name: span.end > today ? `${spanName(span)} so far` : spanName(span), span })) };
  }
  // Two spans of months: "this quarter with last quarter" is read as "from October 2026 to December 2026 ... from July 2026 to September 2026".
  if (compares && ranges.length === 2) {
    const of = (name) => MONTHS.indexOf(name.toLowerCase()) + 1;
    const sides = ranges.map(([, a, y1, b, y2]) => {
      const span = { start: makeDay(Number(y1), of(a), 1), end: makeDay(Number(y2), of(b), monthLength(Number(y2), of(b))) };
      return { name: `${capital(a.toLowerCase())}${y1 === y2 ? "" : ` ${y1}`} to ${capital(b.toLowerCase())} ${y2}${span.end > today ? " so far" : ""}`, span };
    }).sort((x, y) => (x.span.start < y.span.start ? -1 : 1));
    return { of: "span", sides, rest: text.replace(RANGE, " ").replace(SIDES, " ").replace(/(?:\s+(?:with|to|and|in))+(?=\W*$)/i, "").replace(/\s+/g, " ").trim() };
  }
  return null;
}

/** A wallet named after a word such as "from", longest name first. */
/** A wallet named in a question about what it holds, such as "how much is in Travel card?". Not one about spending from it. */
export function walletAskedAbout(text, book) {
  const said = String(text || "");
  if (/\b(?:spen[dt]|spending|earn(?:ed)?|income|paid|pay|bought|transactions?|entries|last|latest|recent|biggest|largest|add|move|transfer|delete|change)\b/i.test(said)) return null;
  return [...openWallets(book)].filter((w) => w.name.trim().length > 2).sort((a, b) => b.name.length - a.name.length)
    .find((w) => new RegExp(`(?<![\\p{L}\\p{N}])${escaped(w.name.trim()).replace(/\s+/g, "\\s+")}(?![\\p{L}\\p{N}])`, "iu").test(said)) || null;
}

function takeWallet(text, book, words) {
  for (const wallet of [...openWallets(book)].filter((w) => w.name.trim()).sort((a, b) => b.name.length - a.name.length)) {
    const m = text.match(new RegExp(`(?<![\\p{L}\\p{N}])(?:${words})\\s+(?:my\\s+|the\\s+)?${escaped(wallet.name.trim()).replace(/\s+/g, "\\s+")}(?![\\p{L}\\p{N}])(?:\\s+(?:wallet|account|card)\\b)?`, "iu"));
    if (m) return { wallet, rest: text.replace(m[0], " ") };
  }
  return { wallet: null, rest: text };
}

const FLOW = { expense: "expense", income: "income", transfer: "savings" };
const ofType = (book, type) => openCategories(book).filter((c) => book.groups.find((g) => g.id === c.group)?.type === FLOW[type]);

function namedCategory(book, name, list = openCategories(book)) {
  const want = tokens(name);
  if (!want.length) return null;
  return list.find((c) => tokens(c.name).join(" ") === want.join(" ")) || list.find((c) => want.every((t) => tokens(c.name).includes(t))) || null;
}

/** Every category of one kind, the ones put away too: what was filed under them still counts. The ones in use come first. */
const everOfType = (book, type) => [...book.categories].filter((c) => book.groups.find((g) => g.id === c.group)?.type === FLOW[type]).sort((a, b) => Boolean(a.removed) - Boolean(b.removed));
/** Words too plain to name anything by themselves. */
const PLAIN = /^(?:income|savings?|other|expenses?|everything|else|transactions?|spend(?:ing)?|money|wallets?|accounts?)$/i;
const joined = (name) => tokens(name).join(" ");
const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]);

/** One name: exactly a category, exactly a group, then part of a group's name, then part of a category's. */
function namedOne(book, name, type) {
  const want = tokens(name);
  if (!want.length || PLAIN.test(name.trim())) return null;
  const list = everOfType(book, type);
  const groups = type === "income" ? [] : book.groups.filter((g) => g.type === FLOW[type]);
  const part = (x) => want.every((t) => tokens(x.name).includes(t));
  const category = (c) => c && { label: c.name, category: c, fits: (e) => list.some((x) => x.id === e.category && joined(x.name) === joined(c.name)) };
  const group = (g) => g && { label: g.name, group: g, fits: (e) => groupOf(book, e.category)?.id === g.id };
  return category(list.find((c) => joined(c.name) === want.join(" "))) || group(groups.find((g) => joined(g.name) === want.join(" ")))
    || group(groups.find(part)) || category(list.find(part)) || null;
}

/**
 * What a question is about: a category, a group, several of them, words in a note, one wallet, or all but something.
 * @returns {{ about: boolean, noted: string[] | null, category?: object, label: string, fits: (e: object) => boolean }}
 */
function whatAbout(book, said, kind, lead = "on|for|at") {
  const paid = kind === "expense" ? takeWallet(said, book, "from|with|using|out of|through|paid by|by") : { wallet: null, rest: said };
  const left = paid.rest.match(LEFT_OUT);
  const rest = left ? paid.rest.replace(left[0], " ") : paid.rest;
  const words = tokens(rest);
  const after = cleanLabel(rest.match(new RegExp(`\\b(?:${lead})\\s+(?!me\\b)(.+)$`, "i"))?.[1] || "").replace(/[?.!]+$/, "").replace(/^(?:the|my|our)\s+/i, "").trim();
  const inside = (x) => tokens(x.name).length > 0 && !PLAIN.test(x.name) && tokens(x.name).every((t) => words.includes(t));
  const longest = (list) => list.filter(inside).sort((a, b) => b.name.length - a.name.length)[0];
  const pieces = (name) => name.split(/\s*(?:,|&|\band\b|\bplus\b)\s*/i).map((x) => x.trim()).filter(Boolean);
  const several = (name) => {
    // "Doctors and medicine" are both Health, unless their notes say either word.
    const byMeaning = (x) => { const w = tokens(x), c = w.length && !book.entries.some((e) => w.every((t) => tokens(e.note).includes(t))) && everOfType(book, kind).find((o) => MEANS[o.id]?.split(" ").includes(w.join(" "))); return c ? namedOne(book, c.name, kind) : null; };
    const parts = pieces(name).map((x) => namedOne(book, x, kind) || byMeaning(x) || { label: `“${x}”`, words: tokens(x), fits: (e) => tokens(x).length > 0 && tokens(x).every((t) => tokens(e.note).includes(t)) });
    return parts.length > 1 && parts.some((x) => !x.words) ? { label: listed([...new Set(parts.map((x) => x.label))]), fits: (e) => parts.some((x) => x.fits(e)) } : null;
  };
  const whole = after && [...everOfType(book, kind), ...book.groups].some((x) => joined(x.name) === joined(after));
  const named = (!whole && several(after)) || namedOne(book, after, kind) || (() => {
    const c = longest(everOfType(book, kind));
    const g = !c && kind !== "income" && (longest(book.groups.filter((x) => x.type === FLOW[kind])) || (!after && book.groups.find((x) => x.type === FLOW[kind] && !PLAIN.test(tokens(x.name)[0] || "other") && words.includes(tokens(x.name)[0]))));
    return c || g ? namedOne(book, (c || g).name, kind) : null;
  })();
  // "Petrol" is Fuel, unless they keep notes that say petrol.
  const meant = !named && tokens(after).length && !book.entries.some((e) => tokens(after).every((t) => tokens(e.note).includes(t)))
    ? everOfType(book, kind).find((c) => (/\b(?:eat(?:ing)?|dining) out\b/i.test(after) ? c.id === "restaurant" : MEANS[c.id]?.split(" ").includes(tokens(after).join(" ")))) : null;
  if (meant && tokens(meant.name).join(" ") !== tokens(after).join(" ")) return whatAbout(book, `on ${meant.name}`, kind, "on");
  const noted = !named && tokens(after).length && !tokens(after).every((t) => PLAIN.test(t)) ? tokens(after) : null;
  const gone = left ? several(left[1]) || namedOne(book, left[1], kind) || { label: `“${left[1].trim()}”`, fits: (e) => tokens(left[1]).length > 0 && tokens(left[1]).every((t) => tokens(e.note).includes(t)) } : null;
  const main = named?.fits || (noted ? (e) => noted.every((t) => tokens(e.note).includes(t)) : () => true);
  const base = named?.label || (noted ? `“${after}”` : "everything");
  const more = `${paid.wallet ? `${named || noted ? "" : " paid"} from ${paid.wallet.name}` : ""}${gone ? ` except ${gone.label}` : ""}`;
  return {
    about: Boolean(named || noted || paid.wallet || gone), noted: paid.wallet || gone ? null : noted, category: named?.category, group: named?.group, label: `${base}${more}`,
    fits: (e) => main(e) && (!paid.wallet || e.wallet === paid.wallet.id) && !gone?.fits(e),
  };
}

/** Whether these words are a category, a group or an everyday word for one: "groceries", "petrol", never a wallet of their own. */
export function namesSpending(book, words) {
  const said = tokens(words), names = [...openCategories(book), ...book.groups].filter((x) => !PLAIN.test(x.name)).map((x) => joined(x.name));
  return said.length > 0 && (names.includes(said.join(" ")) || said.some((t) => names.includes(t) || Object.values(MEANS).some((x) => x.split(" ").includes(t))));
}

/** The money an amount was said in, as one of their wallets keeps it, or "". */
export function moneyNamed(spoken, { other = "", usual, open, country = "" }) {
  const currency = other || { usa: "USD", india: "INR" }[countryFromCurrency(spoken) || country] || "";
  if (!currency || other) return currency;
  // "Dollars" in Canada, or from someone who keeps no American ones, means Canadian ones.
  const kind = currency === "USD" ? /Dollar$/ : /Rupee$/;
  return [usual, ...(open.some((w) => w.currency === currency) ? [] : open)].find((w) => w && kind.test(MONEY.get(w.currency)?.name))?.currency ?? currency;
}

/** By name, then as they filed the same thing before, then by what the word means. */
export function chooseCategory(book, type, { category, note }) {
  const list = ofType(book, type);
  const named = namedCategory(book, category, list) || namedCategory(book, note, list);
  if (named) return named.id;
  const words = tokens(note);
  if (words.length) {
    const same = book.entries.filter((e) => e.type === type && e.note && tokens(e.note).join(" ") === words.join(" ") && list.some((c) => c.id === e.category));
    if (same.length) return same.reduce((a, b) => (b.date >= a.date ? b : a)).category;
    const inside = list.find((c) => tokens(c.name).length && tokens(c.name).every((t) => words.includes(t)));
    if (inside) return inside.id;
    const meant = list.find((c) => MEANS[c.id]?.split(" ").some((t) => words.includes(t)));
    if (meant) return meant.id;
    const home = /\b(?:ammu|abbu|ammi|abbi|abbajan|mum|mom|mama|papa|baba|mother|father|dad|parents?)\b/i.test(note) && list.find((c) => /\bparents?\b/i.test(c.name));
    if (home) return home.id;
  }
  return usualCategory(book, type);
}

/** "Bank interest" and "dividends" come in: only a category of income has that name. What a loan or a card charges goes out. */
function onlyIncome(book, words) {
  const said = tokens(words);
  if (!said.length || /\b(?:loan|card|mortgage|debt|credit|late|paid)\b/i.test(words)) return false;
  const names = (type) => ofType(book, type).some((c) => !PLAIN.test(c.name) && tokens(c.name).length > 0 && tokens(c.name).every((t) => said.includes(t)));
  return names("income") && !names("expense");
}

const ask = (message, spoken) => ({ kind: "ask", message, spoken: spoken || message });
const say = (message, spoken) => ({ kind: "answer", message, spoken });
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export function describeDaily(book, entry) {
  const wallet = walletOf(book, entry.wallet);
  return `${titleOf(book, entry)}, ${moneyText(wallet?.currency ?? book.settings.currency, entry.amount)}, ${spanName({ start: entry.date, end: entry.date })}`;
}

function findEntries(book, said, today) {
  // "My last transaction" has happened. One planned for next week has not.
  let list = said.latest && !said.day ? book.entries.filter((e) => e.date <= today) : [...book.entries];
  // The day and amount come first: "the 65 dollar groceries" is the one noted "Costco", not another one named Groceries.
  if (said.day) list = list.filter((e) => e.date === said.day);
  if (said.span) list = list.filter((e) => e.date >= said.span.start && e.date <= said.span.end);
  if (said.year) list = list.filter((e) => e.date.startsWith(said.year));
  if (said.current != null) list = list.filter((e) => cents(e.amount) === cents(said.current));
  if (said.type) list = list.filter((e) => e.type === said.type);
  const want = tokens(said.description);
  if (want.length) {
    const has = list.map((entry) => ({ entry, title: tokens(titleOf(book, entry)), all: tokens(`${entry.note} ${categoryOf(book, entry.category)?.name ?? ""} ${walletOf(book, entry.wallet)?.name ?? ""}`) }));
    const exact = has.filter((x) => x.title.join(" ") === want.join(" "));
    const partial = has.filter((x) => want.every((t) => x.all.includes(t)));
    const near = () => has.filter((x) => want.every((t) => x.all.some((word) => word === t || isTypo(t, word))));
    // "That Lulu shop on the 12th" is the one noted "Lulu".
    const said = want.filter((t) => !/^(?:shops?|stores?|thing|one|bill|entry|payment)$/.test(t)), kindly = () => (said.length && said.length < want.length ? has.filter((x) => said.every((t) => x.all.includes(t))) : []);
    list = (exact.length ? exact : partial.length ? partial : near().length ? near() : kindly()).map((x) => x.entry);
  }
  // Later in the book is later added, for two on one day.
  list = list.map((entry, n) => ({ entry, n })).sort((a, b) => (a.entry.date < b.entry.date ? 1 : a.entry.date > b.entry.date ? -1 : b.n - a.n)).map((x) => x.entry);
  // The same thing entered twice cannot be told apart in words, so the later one is meant.
  const same = (e) => `${titleOf(book, e)}|${e.amount}|${e.date}|${e.wallet}|${e.type}`;
  return said.latest || (list.length > 1 && new Set(list.map(same)).size === 1) ? list.slice(0, 1) : list;
}

/** The transactions to pick from, and the same as buttons: each one alone names its transaction. */
function pickFrom(book, action, list, today, check = true) {
  const some = list.slice(0, 6);
  const verb = action === "edit" ? "Change" : "Delete";
  return {
    lines: `${some.map((e) => `- ${describeDaily(book, e)}`).join("\n")}${list.length > 6 ? `\n…and ${list.length - 6} more.` : ""}`,
    // Only words that really lead back to that one transaction.
    choices: !check ? [] : some.slice(0, 4).map((e) => [`${verb} ${titleOf(book, e).replace(/[“”"\s]+/g, " ").trim().slice(0, 60)}, ${moneyText(walletOf(book, e.wallet)?.currency ?? book.settings.currency, e.amount)} from ${spanName({ start: e.date, end: e.date })} in Daily`, e.id])
      .filter(([text, id]) => readChange(withoutName(text), { book, today, pick: false })?.id === id).map(([text]) => text),
  };
}

/** The month a transaction to change or delete is in: "from December", "last month's". A month alone never ends a name such as "May Company". */
function monthMeant(text, today) {
  const [year, now] = partsOf(today), at = (y, m) => ({ start: makeDay(y, m, 1), end: makeDay(y, m, monthLength(y, m)) });
  let m = text.match(/\b(?:(?:from|in|for|of|during)\s+)?(this|last)\s+month(?:['’]s)?(?!\s+bill\b)/i);
  if (m) return { span: /this/i.test(m[1]) ? at(year, now) : now === 1 ? at(year - 1, 12) : at(year, now - 1), rest: text.replace(m[0], " ") };
  m = text.match(new RegExp(`\\b(?:from|in|for|of|during)\\s+${MONTH}(?:,?\\s+(20\\d\\d))?(?:['’]s)?\\b(?!\\s+\\d)`, "i")) || text.match(new RegExp(`(?<=^\\w+\\s+(?:the\\s+|my\\s+)?)${MONTH}(?:,?\\s+(20\\d\\d))?(?:['’]s)?(?=\\s+\\p{L})`, "iu")) || text.match(new RegExp(`(?<=\\p{L}\\s+)${MONTH}(?:,?\\s+(20\\d\\d))?(?=[\\s.!]*$)`, "iu"));
  if (!m) return null;
  const month = monthOf(m[1]);
  return { span: at(Number(m[2]) || (month > now ? year - 1 : year), month), rest: text.replace(m[0], " ") };
}

/** "Delete everything from November": never done in one go. */
export const ALL_OF = /^(?:delete|remove|erase|clear|wipe|get rid of)\s+(?:out\s+)?(?:(?:all|every(?:thing)?|each)\b(?=.*\b(?:of|in|from|transactions?|entr(?:y|ies)|expenses?|spending|income|purchases?)\b|\s*$)|(?:the )?(?:whole|entire)\b)(?!.*\b(?:budgets?|categor\w+|wallets?|accounts?|members?|chats?|messages?|history|questions?|goals?|assets?)\b)/i;

/** The country a change is in, once a wallet such as "India cash" has been set aside. */
function placedOnce(spoken, book) {
  if (countriesOf(book).length > 1) {
    const led = takeCountry(spoken, book, "in");
    if (led.country && takeCountry(hideWallets(spoken, book), book, "in").country) return { place: led };
  }
  const bare = bareCountry(countriesOf(book).length > 1 ? hideWallets(spoken, book) : spoken, book);
  if (!bare.said) return { place: { country: "", rest: spoken } };
  return { place: { country: countriesOf(book).length > 1 ? bare.country : "", away: bare.away, rest: bare.away ? spoken : spoken.replace(bare.said, " ").replace(/\s+/g, " ").trim() } };
}
/** Their wallets' names, blanked, so "India cash" is not read as the country. */
const hideWallets = (text, book) => [...openWallets(book)].sort((a, b) => b.name.length - a.name.length).reduce((all, w) => (w.name.trim() ? all.replace(new RegExp(`(?<![\\p{L}\\p{N}])(?:${escaped(w.name.trim())}|${escaped(w.name.trim().split(/\s+/).reverse().join(" "))})(?![\\p{L}\\p{N}])`, "giu"), (x) => "\u2007".repeat(x.length)) : all), text);

/** The wallet something was paid from or came into, by its name or part of it. Several when more than one fits. */
function walletUsed(text, book, { country, income }) {
  const whole = takeWallet(text, book, "from|with|using|via|through|by|in|into|on|to|out of");
  const able = openWallets(book).filter((w) => (income ? !isLoan(w) : paysWith(w)));
  const fits = (phrase, after, lead) => (!/^(?:on|in|into|to|with)$/.test(lead) || !namesSpending(book, phrase)) && (lead !== "on" || /^\s*(?:$|[,.;]|for\b|at\b|on\b|wallet\b|card\b|account\b|\p{Sc}?\d)/u.test(after));
  const part = walletAfter(text, book, income ? "from|with|using|via|through|by|out of|on|in|into|to" : "from|with|using|via|through|by|out of|on", { list: able, country, only: fits });
  if (whole.wallet && !(part.phrase && tokens(part.phrase).length > tokens(whole.wallet.name).length)) return { ...whole, several: [] };
  if (part.phrase) return part;
  // "Tea india cash": a name of several words, said whole at the end.
  const ending = able.filter((w) => /\s/.test(w.name.trim())).sort((a, b) => b.name.length - a.name.length).map((w) => ({ w, m: text.match(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(w.name.trim()).replace(/\s+/g, "\\s+")}[\\s.!]*$`, "iu")) })).find((x) => x.m && x.m.index > 0);
  if (ending && cleanLabel(text.slice(0, ending.m.index).replace(/^\s*\S+/, " ").replace(/\d[\d.,]*/g, " "))) return { wallet: ending.w, several: [], phrase: ending.m[0].trim(), rest: text.slice(0, ending.m.index) };
  // "Lunch 20 amex": the wallet comes last, on its own.
  const last = walletAfter(text.replace(/\s+(\S+(?:\s+(?:card|account))?)[\s.!]*$/u, " ~ $1"), book, "~", { list: able, country, only: (phrase, after) => !after.trim() && !namesSpending(book, phrase) && !/^\d/.test(phrase) });
  return last.wallet && cleanLabel(last.rest.replace(/~/g, " ").replace(/^\S+/, " ").replace(/\d[\d.,]*/g, " ")) ? { ...last, rest: last.rest.replace(/~/g, " ") } : { wallet: null, several: [], phrase: "", rest: text };
}

function readChange(text, { book, today, fields, rate = null, country: shown = "", pick = true }) {
  const spoken = digitsFromSpokenNumbers(withoutCourtesies(text));
  if (ALL_OF.test(spoken)) return { ...say("I delete one transaction at a time, so nothing goes by mistake. Which one? Tell me its name, amount or day. To see them, ask “show my transactions in November”.", "Only one transaction can be deleted at a time. Ask which one."), next: ["Show my last Daily transactions"] };
  // Money going from one of their wallets to another is no expense, however it is said.
  const move = !fields?.action || (fields.action === "add" && !fields.type) ? readMove(text, { book, today, country: shown }) : null;
  if (move) return move;
  const said0 = placedOnce(spoken, book), usual0 = usualWallet(book, shown) ?? usualWallet(book);
  const place = said0.place;
  const { money: other, rest: plain } = takeMoney(place.rest, book);
  const when = (/^(?:please\s+)?(?:delete|remove|erase|edit|change|update|fix|correct|modify|get rid of)\b/i.test(plain) ? takeDay : takeChangeDay)(plain, today);
  // "Remove the Netflix entry from December": which of them is meant, never part of its name.
  const during = !when.day && /^(?:please\s+)?(?:delete|remove|erase|edit|change|update|fix|correct|modify|get rid of)\b/i.test(plain) ? monthMeant(when.rest, today) : null;
  if (during) when.rest = during.rest;
  const usual = place.country ? usualWallet(book, place.country) ?? usual0 : usual0;

  if (/^(?:add|create|make|new|set up|open)\s+(?:(?:a|an|the|my|new|another)\s+)*(?:wallet|account|category|group|section)\b/i.test(spoken)) return say(ONLY_TRANSACTIONS, ONLY_TRANSACTIONS);
  if (/^\w+\s+(?:(?:a|an|the|my|new|another)\s+)*(?:wallet|category|budget|group|section|bill|goal)\b(?!\s+(?:of|for|on)\b)/i.test(spoken) && !/\d/.test(spoken)) return say(ONLY_TRANSACTIONS, ONLY_TRANSACTIONS);
  // Saying what happened is asking to add it: "spent 20 dollars on groceries yesterday".
  const told = !/\?\s*$/.test(when.rest) && when.rest.trim().match(/^(?:i\s+|we\s+)?(?:just\s+)?(spent|paid|bought|earned|received|got paid)\b(.*\d.*)$/i);
  const heard = parseWriteRequest(told ? `add ${/^(?:earned|received|got paid)$/i.test(told[1]) ? "income" : "expense"}${told[2]}` : when.rest) || (fields?.action ? {} : null);
  if (!heard) return null;
  const action = fields?.action || heard.action;
  if (action === "add" && /(?:^|\s)[-−]\s?\p{Sc}?\s?\d/u.test(spoken)) return ask("Amounts are always more than zero. Money that came back to you is added as income. What should I add?", "Amounts are always more than zero. What should I add?");
  if (action === "other" || !["add", "edit", "delete"].includes(action)) return say(ONLY_TRANSACTIONS, ONLY_TRANSACTIONS);
  const type = { income: "income", expense: "expense" }[fields?.type || heard.type] || "";

  if (action === "add") {
    const several = severalAdds(spoken);
    if (several) return { ...say(ONE_AT_A_TIME, ONE_AT_A_TIME), next: several.map((x) => `${capital(x)} to Daily`) };
    // The wallet's name goes first, so it does not end up in the description.
    const inWallet = walletUsed(when.rest, book, { country: place.country, income: type === "income" });
    if (inWallet.several.length) {
      const again = (name) => `${capital(spoken.replace(inWallet.phrase, name).replace(/[\s.!]+$/, ""))} in Daily`;
      return { ...ask(`Which wallet: ${listed(inWallet.several.map((w) => w.name)).replace(/ and (?=[^,]*$)/, " or ")}?`, "Which wallet? The names are on the screen."), choices: inWallet.several.slice(0, 6).map((w) => again(w.name)), fill: again, among: inWallet.several.map((w) => w.id) };
    }
    const said = { ...(parseWriteRequest(inWallet.rest) || heard) };
    for (const [ours, theirs] of [["amount", "amount"], ["description", "description"], ["category", "category"]]) if (fields?.[theirs] != null && fields[theirs] !== "") said[ours] = fields[theirs];
    const amount = Number(said.amount);
    if (!(amount > 0)) return ask((spoken.match(/(?<![\p{L}\d.,])\d[\d,]*(?:\.\d+)?/gu) || []).length > 1 ? "How much was it in all? I see more than one number in that, and I add one payment at a time. For example: “add 150 for shirts”." : "How much was it? For example: “add 12 dollars for coffee to Daily”.");
    const open = openWallets(book).filter((w) => !place.country || countryOf(w) === place.country);
    const foreign = other || countryFromCurrency(spoken) ? "" : otherMoney(spoken, book);
    // "20 lunch uk", from someone with no wallet there: never put down as their usual money.
    if (place.away && !inWallet.wallet && !other && !countryFromCurrency(spoken)) return say(`None of your Daily wallets is in ${inHome(place.away)}. Add one in Daily, under Wallets, or say which wallet it was, such as “from ${usual?.name}”.`, "None of their wallets is in that country.");
    if (foreign && usual && rate?.[foreign] > 0 && rate[usual.currency] > 0) {
      const about = cents((amount / rate[foreign]) * rate[usual.currency]), label = cleanLabel(String(said.description || "")) || said.category || "";
      const income = type === "income" || onlyIncome(book, label) || /^\W*(?:(?:i|we)(?:'ve| have)? )?(?:just )?(?:got|received|earned)\b/i.test(spoken);
      return { ...say(`None of your Daily wallets keeps ${MONEY.get(foreign).name}s. Today that is about ${moneyText(usual.currency, about)}, so you can add it to ${usual.name} as that. Or add a wallet for it in Daily, under Wallets.`, "None of those wallets keeps that money. The same amount in their own money is on the screen."), next: [`Add ${about} ${usual.currency} ${income ? "income" : "expense"}${label ? ` for ${label}` : ""} ${income ? "in" : "from"} ${usual.name}${when.day && when.day !== today ? ` on ${when.day}` : ""} to Daily`] };
    }
    if (foreign) return say(`None of your Daily wallets keeps ${MONEY.get(foreign).name}s. Add one in Daily, under Wallets, then ask me again.`, "None of those wallets keeps that money.");
    const currency = moneyNamed(spoken, { other, usual, open, country: place.country ? "" : fields?.country });
    const wallet = inWallet.wallet || (!currency || usual?.currency === currency ? usual : open.find((w) => w.currency === currency && w.kind === "spending") || open.find((w) => w.currency === currency));
    if (!wallet || (currency && wallet.currency !== currency)) {
      const money = { INR: "rupees", USD: "dollars" }[currency] ?? `${MONEY.get(currency).name}s`;
      return say(inWallet.wallet ? `${inWallet.wallet.name} does not keep ${money}. Name another wallet, or say the amount in its own money.` : `None of your Daily wallets keeps ${money}. Add one in Daily, under Wallets, then ask me again.`, `None of those wallets keeps ${money}.`);
    }
    const words = cleanLabel(String(said.description || ""));
    const kind = type || (onlyIncome(book, `${words} ${said.category || ""}`) ? "income" : "expense");
    if (!words && !said.category && kind === "expense") return ask("What was it for?");
    const category = chooseCategory(book, kind, { category: said.category, note: words });
    // A note that only repeats the category's name says nothing new.
    const note = tokens(words).join(" ") === tokens(categoryOf(book, category)?.name).join(" ") ? "" : capital(words).slice(0, 200);
    return { kind: "change", action: "add", entry: { type: kind, amount: cents(amount), wallet: wallet.id, category, date: when.day || today, note } };
  }

  // "change the last coffee to 6 dollars": the day finds the entry, unless the date is what changes.
  const newDay = action === "edit" && /\bto\s+(?:the\s+)?(?:today|yesterday|tomorrow|day before|\d{4}-|\d{1,2}(?:st|nd|rd|th)?\s+(?:of\s+)?[a-z]|[a-z]+\s+\d{1,2}\b)/i.test(spoken) && when.day;
  const target = newDay ? parseWriteRequest(when.rest.replace(/\bdate\s+(?:of|for|on)\b/gi, " ")) || heard : heard;
  const description = cleanLabel(String(fields?.description || target.description || "").replace(/\bdate\b/gi, " "));
  const said = { description, day: newDay ? "" : when.day, current: fields?.current_amount ?? target.current_amount ?? null, latest: Boolean(target.latest || fields?.latest), year: during ? "" : String(fields?.year || target.year || ""), span: during?.span, type };
  if (newDay && target.amount != null) said.current = null;
  const verb = action === "edit" ? "change" : "delete";
  const recent = findEntries(book, {}, today).filter((e) => countsBy(e, today));
  if (!said.description && !said.latest && said.current == null && !said.day && !said.year && !said.span) {
    if (!recent.length) return say(`There is nothing in your Daily to ${verb} yet.`, "There is nothing in Daily yet.");
    const { lines, choices } = pickFrom(book, action, recent.slice(0, 5), today, pick);
    return { ...ask(`Which Daily transaction should I ${verb}? Tell me its name, or say “my last one”. Your latest:\n${lines}`, "Which one? Ask for its name, or they can say my last one."), choices };
  }
  const found = findEntries(book, said, today);
  if (!found.length) {
    // "Rename eating out to restaurants" is about a category, and those have their own place.
    if (action === "edit" && /^\W*rename\b/i.test(spoken)) return say(`I couldn't find a transaction called “${description}” in your Daily. If you mean the category, I can't change its name from here: open Daily, then **Categories**, choose it and type the new name. Your transactions stay in it.`, "A category is renamed in Daily itself, under Categories.");
    const { lines, choices } = pickFrom(book, action, recent.slice(0, 4), today, pick);
    return { ...ask(`I couldn't find ${description ? `“${description}”` : "that transaction"}${during ? ` in ${spanName(during.span)}` : ""} in your Daily.${lines ? ` Is it one of your latest?\n${lines}` : ""}`, "I could not find that one in Daily. Ask for its name, amount or day."), choices, none: true };
  }
  if (found.length > 1) {
    const { lines, choices } = pickFrom(book, action, found, today, pick);
    return { ...ask(`I found ${found.length} in your Daily that match. Which one? Tell me its amount or day.\n${lines}`, "Several match. Which amount or day?"), choices };
  }
  const entry = found[0];
  if (action === "delete") return { kind: "change", action, id: entry.id };
  const changes = {};
  const amount = fields?.amount ?? (newDay ? null : target.amount);
  if (amount > 0) changes.amount = cents(Number(amount));
  if (newDay) changes.date = when.day;
  const name = fields?.new_description || target.new_description;
  if (name) changes.note = capital(cleanLabel(name, { keepType: true })).slice(0, 200);
  const wanted = fields?.category || target.category;
  if (wanted) {
    const category = namedCategory(book, wanted, ofType(book, entry.type));
    if (!category) return say(`There is no “${wanted}” category for this kind of transaction in your Daily.`, "Daily has no category with that name.");
    changes.category = category.id;
  }
  return { kind: "change", action, id: entry.id, changes, openEditor: !Object.keys(changes).length };
}

function pie(title, slices) {
  if (slices.length < 2) return "";
  const rows = slices.slice(0, 6).map((s) => [s.name, s.amount]);
  const rest = slices.slice(6).reduce((sum, s) => sum + s.amount, 0);
  if (rest > 0) rows.push(["Everything else", rest]);
  const seen = new Map();
  for (const [name, amount] of rows) seen.set(name.replace(/["`\n]/g, " ").trim().slice(0, 28) || "Other", (seen.get(name) || 0) + amount);
  return `\n\n\`\`\`mermaid\npie title ${title}\n${[...seen].map(([name, amount]) => `  "${name}" : ${cents(amount)}`).join("\n")}\n\`\`\``;
}

const EARNS = /\b(?:earn(?:ed|ing|ings)?|income|salary|receive[d]?|get paid|got paid)\b/i;
/** Words the whole picture does answer. */
const READ = new RegExp(`^(?:${MONTHS.join("|")}|how|much|many|what|what's|where|when|which|show|tell|give|list|did|does|do|have|has|had|was|were|are|is|the|and|for|from|into|with|out|all|any|this|that|last|past|previous|current|next|month|months|monthly|year|years|yearly|week|weeks|weekly|day|days|daily|today|yesterday|since|between|until|till|till|over|during|through|half|first|second|quarter|before|after|ago|far|whole|entire|money|spen[dt]\\w*|expens\\w*|expenditure|cost\\w*|paid|pay|payments?|purchases?|receiv\\w*|manag\\w*|most|biggest|largest|top|main|visuali[sz]e|add|rank|every|draw|plot|bar|line|buy|bought|top|earn\\w*|income|made|make|sav\\w*|left|kept|keep|over|total|totals|sum|amount|altogether|everything|anything|summar\\w*|overview|report|chart|graph|pie|diagram|picture|breakdown|break|down|split|doing|look|like|please|thanks|thank|you|can|could|would|will|own|only|just|mine|myself|alone|been|get|got|going|gone|went|goes|come|came|coming|more|less|than|really|actually|exactly|roughly|about|around|usually|category|categories|transactions?|entries|wallets?|accounts?|account|book|i've|i'm|it's|not|personal|personally|now|ever|time|times|overall|in|of|on|my|me|our|we|us)$`);
const SAVES = /\b(?:did|have|do) i (?:\w+ )?(?:manage(?:d)? to )?sav(?:e|ed)\b|\bmy savings\b/i;

/** What they own altogether. */
export const WORTH = /\bnet\s*worth\b|\bhow much (?:am i|are we) worth\b|\b(?:my|our) (?:total )?worth\b|\bhow much money (?:do|have) (?:i|we)(?: have| got)?(?: (?:in total|altogether|overall|now|today|in all))*\W*$/i;

const EVERY_COUNTRY = /\b(?:(?:in|for|across)\s+)?(?:(?:all|both|every)\s+(?:of\s+)?(?:my\s+|the\s+)?countr(?:y|ies)|everywhere)\b/i;
const BOTH = /\b(?:income|earn\w*)\b.*\b(?:expens\w*|spen[dt]\w*)\b|\b(?:expens\w*|spen[dt]\w*)\b.*\b(?:income|earn\w*)\b/i;

/** Everyday words as the names this Daily uses: "petrol" is Fuel, when no category is called petrol. */
function plainName(book, text) {
  const list = everOfType(book, "expense");
  const all = tokens(text);
  if (list.some((c) => !PLAIN.test(c.name) && tokens(c.name).length && tokens(c.name).every((t) => all.includes(t)))) return text;
  const eats = list.find((x) => x.id === "restaurant");
  if (eats && /\b(?:eating|dining) out\b/i.test(text)) return text.replace(/\b(?:eating|dining) out\b/i, eats.name);
  for (const word of text.match(/\p{L}+/gu) || []) {
    const c = list.find((x) => MEANS[x.id]?.split(" ").includes(tokens(word).join(" ")));
    if (c) return text.replace(word, c.name);
  }
  return text;
}

/** "My petrol cost" is what was spent on petrol. */
const spentOn = (text) => text.replace(/\bmy ([\p{L} ]{3,20}?) (?:costs?|spending|expenses?)\b/iu, (all, what) => (/^(?:eating|dining) out$/i.test(what) || Object.values(MEANS).some((x) => x.split(" ").includes(tokens(what).join(" "))) ? `my spending on ${what}` : all));

function readQuestion(said, { book: whole, today, rate, country: shown = "", widened = false }) {
  const asked = spentOn(said);
  const everywhere = EVERY_COUNTRY;
  const several = countriesOf(whole).length > 1;
  const named = several ? takeCountry(asked.replace(everywhere, " "), whole) : { country: "", rest: asked };
  const country = everywhere.test(asked) ? "" : named.country || shown;
  // "In rupees" (or dollars) is the money to answer in, when the book uses it somewhere.
  const inMoney = named.rest.match(/\bin\s+(rupees?|inr|(?:us\s+)?dollars?|usd)\b/i);
  const wanted = inMoney ? (/rup|inr/i.test(inMoney[1]) ? "INR" : "USD") : "";
  const uses = wanted && (whole.settings.currency === wanted || whole.wallets.some((w) => w.currency === wanted));
  // What was given to charity is what went on the Giving group.
  const giving = whole.groups.find((g) => g.id === "giving")?.name;
  const text = countedInDigits(uses ? named.rest.replace(inMoney[0], " ") : named.rest)
    .replace(/\b(?:g[ia]ven?|donated?) (?:(?:to|in|for|as) )?(?:charity|charities|donations?)\b|\b(?:spen[dt]) on (?:charity|donations?)\b/i, (all) => (giving ? `spend on ${giving}` : all));
  const sums = dailySums(uses ? { ...whole, settings: { ...whole.settings, currency: wanted } } : whole, rate, today, several ? country : "");
  const { book } = sums;
  const place = sums.country ? ` in ${countryName(sums.country)}` : "";
  const money = (amount) => moneyText(sums.currency, cents(amount));
  const onScreen = "The answer from their Daily is on the screen.";
  const answer = (message) => say(message, onScreen);

  // What is still to come, and a budget from what has been: both from the months already kept.
  // Goals, long-term saving, an emergency fund, debts, investing more, and a check-up.
  const more = readMore(text, { book, sums, today, place, money, months: monthsOf(sums), answer, takeSpan, whatAbout, pie });
  if (more) return more;
  const helps = asksForGoal(text, today);
  if (helps) {
    const all = sums.balances();
    const held = { ready: 0, debts: [], growing: 0 };
    for (const w of book.wallets) {
      const has = sums.convert(all.get(w.id) || 0, w.currency, sums.currency);
      if (["spending", "cash", "savings"].includes(w.kind)) held.ready += has;
      else if (GROWS.includes(w.kind)) held.growing += has;
      else if (w.kind === "debt" && cents(has)) held.debts.push({ name: w.name, owed: Math.abs(has) });
    }
    const given = { ...monthsOf(sums), today, place, money, unit: sums.currency, single: true, convert: (n, from, to) => sums.convert(n, from, to) };
    const { answer: words, speak } = helps === "monthly" ? planBudget(text, given) : planGoal(text, { ...given, held });
    return { ...answer(words), speak, next: ["How am I doing with my money?", "How many months would my savings last?", "Analyse my last 3 months and show where I can save", "How can I invest more?"].filter((q) => asksForGoal(q, today) !== helps || !asksForGoal(q, today)).slice(0, 3) };
  }

  // What they own now, and what is usually left each month.
  const goal = /\bwhen (?:will|can|could|would) i (?:reach|have|get to|save|hit)\b/i.test(text) ? amountsIn(text)[0] : 0;
  const willHave = /\bhow much (?:money )?will i have\b|\bwhat will my (?:net worth|balance) be\b/i.test(text) && /\bnext year\b|\b(?:end|rest) of (?:the |this )?year\b|\bby 20\d\d\b/i.test(text);
  if (goal || willHave) {
    const all = monthsOf(sums), { left, months: base } = usualMonth({ ...all, today, single: true });
    if (base.length) {
      const now = sums.netWorth();
      const how = `_This is an estimate. It takes your net worth today, ${money(now)}, and the ${money(left)} a month left on average over the last ${base.length === 1 ? "month" : `${base.length} months`}. It leaves out any gain or loss on investments._`;
      if (goal && now >= goal) return answer(`You are already there: your net worth${place} is **${money(now)}** today.`);
      if (left <= 0) return answer(`At the moment more goes out than comes in, by ${money(-left)} a month, so your net worth${place} would not grow.\n\n${how}`);
      if (goal) {
        const count = Math.ceil((goal - now) / left), m = monthBack(today.slice(0, 7), -count);
        return answer(count > 600 ? `At ${money(left)} a month, ${money(goal)} is more than 50 years away.\n\n${how}` : `You would reach **${money(goal)}**${place} around **${capital(MONTHS[Number(m.slice(5)) - 1])} ${m.slice(0, 4)}**, in about ${count} month${count === 1 ? "" : "s"}.\n\n${how}`);
      }
      const until = Number(text.match(/\bby (20\d\d)\b/i)?.[1]) || Number(today.slice(0, 4)) + (/\bnext year\b/i.test(text) ? 1 : 0);
      const count = (until - Number(today.slice(0, 4))) * 12 + 12 - Number(today.slice(5, 7));
      if (count >= 0) return answer(`You would have about **${money(now + left * count)}**${place} by the end of ${until}.\n\n${how}`);
    }
  }

  // Two months side by side: "compare November and December".
  // A month said without its year is the latest one there has been, or in the year said once for both.
  const [thisYear, thisMonth] = today.split("-").map(Number);
  const dated = [...text.matchAll(new RegExp(`\\b(${MONTHS.join("|")})\\b(?:,?\\s+(20\\d\\d)\\b)?`, "gi"))].map((m) => ({ month: MONTHS.indexOf(m[1].toLowerCase()) + 1, year: Number(m[2]) || 0 }));
  const onlyYear = new Set(dated.map((x) => x.year).filter(Boolean)).size === 1 && dated.at(-1).year;
  const months = [...new Map(dated.map(({ month, year }) => ({ month, year: year || onlyYear || (month > thisMonth ? thisYear - 1 : thisYear) })).map((x) => [`${x.year}-${x.month}`, x])).values()];
  if (months.length === 2 && (text.search(SIDES) >= 0 || (TWO_MONTHS.test(text) && !asksForInsight(text))) && !asksForBudget(asked) && !asksAhead(asked, today)) {
    const earning = /\b(?:earn(?:ed)?|income|salary)\b/i.test(text);
    const saving = !earning && /\b(?:sav(?:e|ed|ing|ings)|left|kept|keep)\b/i.test(text);
    const kind = earning ? "income" : "expense";
    const rest = text.replace(new RegExp(`(?:\\b(?:in|for|between|from|during|of|than|with|to|and|against|versus)\\s+)*\\b(?:${MONTHS.join("|")})\\b(?:,?\\s+20\\d\\d\\b)?`, "gi"), " ").replace(SIDES, " ").replace(/\s+/g, " ").trim();
    const { about, label, fits } = whatAbout(book, rest, kind);
    const gained = (t) => t.income - t.expenses;
    const sides = [...months].sort((a, b) => a.year - b.year || a.month - b.month).map(({ month, year }) => {
      const { span } = takeSpan(`in ${MONTHS[month - 1]} ${year}`, book, today);
      return { month, year, name: `${capital(MONTHS[month - 1])} ${year}`, sum: saving ? gained(sums.totals(sums.entriesIn(span).filter(sums.hasCounted))) : sums.entriesIn(span).filter((e) => sums.hasCounted(e) && e.type === kind && fits(e)).reduce((total, e) => total + sums.worth(e), 0) };
    });
    const [a, b] = sides;
    const [x, y] = [a.sum, b.sum];
    const gap = y - x;
    const verb = earning ? "earned" : saving ? "saved" : "spent";
    const on = about && !saving ? ` ${earning ? "from" : "on"} ${label}` : "";
    // "Did I spend more in November than October?" wants a yes or a no first.
    const than = text.match(/^\W*(?:did|have|do|was|is)\b.*\b(more|less|higher|lower)\b/i);
    const ahead = a === sides.find((x) => x.month === months[0].month && x.year === months[0].year) ? x - y : y - x;
    const yes = than ? `${(/more|higher/i.test(than[1]) ? ahead > 0 : ahead < 0) ? "Yes" : "No"}. ` : "";
    const together = !than && text.search(SIDES) < 0 ? `, **${money(x + y)}** in all` : "";
    return answer(`${yes}You ${verb} **${money(x)}**${on} in ${a.name} and **${money(y)}** in ${b.name}${place}${together}: ${gap === 0 ? "the same" : `${money(Math.abs(gap))} ${gap > 0 ? "more" : "less"} in ${b.name}`}.${x >= 0 && y >= 0 && x + y > 0 ? `\n\n${xyChart({ title: about && !saving ? label.replace(/["“”`\n]/g, "").slice(0, 40) : capital(verb), yLabel: sums.currency, years: [a, b].map((s) => `${capital(MONTHS[s.month - 1]).slice(0, 3)} ${String(s.year).slice(2)}`), series: [{ values: [cents(x), cents(y)] }] })}` : ""}`);
  }

  const wish = asksForBudget(asked);
  if (wish === "suggest" || asksAhead(asked, today)) {
    const given = { ...monthsOf(sums), today, place, money, unit: sums.currency, single: true, convert: (n, from, to) => sums.convert(n, from, to) };
    const { answer: words, speak, lines } = wish === "suggest" ? planBudget(plainName(book, text), given) : lookAhead(plainName(book, text), given);
    const make = wish === "suggest" && lines.length ? [`Create a budget: ${asked.replace(/[?.!\s]+$/, "")}`] : [];
    return { ...answer(words), speak, next: [...make, ...(wish === "suggest" ? ["What will I spend next month?"] : ["Suggest a budget for me"]), "Analyse my last 3 months and show where I can save"] };
  }

  if (asksForInsight(text) && !(/\binvest(?:ments?|ing)\b/i.test(text) && !/\b(?:spen\w*|expens\w*|data|sav\w*)\b/i.test(text))) {
    const nameOfCategory = (id) => {
      const c = categoryOf(book, id);
      return { name: c?.name || "Other", group: groupOf(book, id)?.name || "" };
    };
    const { answer: words, speak, top } = studyDaily(text, { sums, book, today, place, money, nameOfCategory });
    return { ...answer(words), speak, ...(top ? { about: `How much did I spend on ${top}${place} in the last ${monthsAsked(text, today).length} months in Daily?`, next: [`How much did I spend on ${top} this month in Daily?`, "What is left in my Daily budget?", "Show my subscriptions this month in Daily", "Analyse my spending for the last 6 months"] } : {}) };
  }

  // One wallet by name: what it holds today, in its own money.
  // Looked for in what was asked, before a country's name is taken out: a wallet can be called "India savings bank".
  const one = walletAskedAbout(asked, whole) || walletAskedAbout(text, whole);
  // Asked what happened with it, not what is in it. Its balance would be a true answer to another question.
  if (one && /\b(?:g[ia]ve|given|paid|pay|spen[dt]|came|come|went|go|dropp?(?:ed)?|sent|send|moved?|took|take|bought|earned?)\b/i.test(asked) && !/\b(?:balance|left|hold|worth|have|got)\b/i.test(asked)) return answer(`I didn't understand what you want to know about **${one.name}**. I can tell you what is in it now or on a day that has gone, and what came into it or went out of it in a month.`);
  if (one) {
    const held = dailySums(whole, rate, today, "").balances().get(one.id) || 0;
    const about = one.currency === sums.currency ? "" : `, about ${money(sums.convert(held, one.currency, sums.currency))}`;
    return answer(`${one.name} holds **${moneyText(one.currency, cents(held))}** today${about}.`);
  }

  // One kind of wallet: "what is in my retirement accounts", "total savings".
  const kindAsked = !WORTH.test(text) && text.match(/\b(retirement|savings?|investing|investments?|children(?:'s)?|kids|cash|debts?|loans?)\b/i);
  if (kindAsked && /\b(?:total|balances?|accounts?|wallets?|hold|have|worth|how much (?:is|do|have))\b/i.test(text) && !/\b(?:spen[dt]|spending|paid|bought|saved?|invested|moved?|transfer(?:red)?|earn(?:ed)?)\b/i.test(text)) {
    const word = kindAsked[1].toLowerCase();
    const kind = /^retire/.test(word) ? "retirement" : /^saving/.test(word) ? "savings" : /^invest/.test(word) ? "investing" : /^(?:child|kids)/.test(word) ? "children" : /^cash/.test(word) ? "cash" : "debt";
    const held = openWallets(book).filter((w) => w.kind === kind);
    if (held.length) {
      const all = sums.balances();
      const total = held.reduce((sum, w) => sum + sums.convert(all.get(w.id) || 0, w.currency, sums.currency), 0);
      return answer(`Your ${kind === "investing" ? "investment" : kind} wallets${place} hold **${money(total)}** today:\n${held.map((w) => `- ${w.name}: **${moneyText(w.currency, cents(all.get(w.id) || 0))}**`).join("\n")}`);
    }
  }

  if (/^\W*(?:please )?remind me\b/i.test(text)) return say("I can't set reminders. For something that comes back, open Daily, add it once and choose how often it repeats. It is then added on its day.", "Reminders are not something I can set. A repeating transaction in Daily adds itself on its day.");
  if (/\bdaily\b.*\b(?:count(?:s|ed)?|included?|part of|show(?:s|n)? up|feeds?)\b.*\bfamily\b/i.test(said)) return null;
  // Each country on its own, in its own money.
  if (several && !sums.country && /\b(?:by|each|every|per) country\b|\bcountry by country\b/i.test(said)) {
    const { span, name } = takeSpan(text, book, today);
    const each = countriesOf(whole).map((code) => {
      const own = dailySums(whole, rate, today, code);
      const t = own.totals(own.entriesIn(span).filter(own.hasCounted));
      return { code, t, say: (n) => moneyText(own.currency, cents(n)), all: sums.convert(t.expenses, own.currency, sums.currency) };
    });
    const total = each.reduce((sum, x) => sum + x.all, 0);
    return answer(`Your Daily by country ${name}:\n${each.map((x) => `- **${countryName(x.code)}:** ${x.say(x.t.expenses)} spent, ${x.say(x.t.income)} earned`).join("\n")}\n- **Total spent:** ${money(total)}${total > 0 ? pie("Spending by country", each.filter((x) => x.all > 0).map((x) => ({ name: countryName(x.code), amount: x.all }))) : ""}`);
  }

  if (WORTH.test(text) || (/\b(?:balances?|wallets?|accounts?)\b/i.test(text) && !/\bhow much (?:did|have|do) i (?:spen[dt]|pay|paid|earn(?:ed)?)\b/i.test(text))) {
    const all = sums.balances();
    // A wallet they named that is not here must not be answered with all of them, as if that were its balance.
    const askedFor = (text.match(/\bbalance (?:of|in|on|for) (?:my |the |our )?(.+?)\W*$/i) || text.match(/^\W*(?:what(?:'s| is) )?(?:my |the |our )?(.+?) balance\W*$/i))?.[1] || "";
    const unknown = askedFor.replace(/\b(?:wallets?|accounts?|all|each|every|total|today|now|right|current|currently|overall|everything|daily|my|the|our|of|in|at|and|money|net worth|please|show|tell|me|bank|what|is|are|have|do|i|we|whats|combined|altogether|here|main)\b/gi, " ").replace(/[^\p{L}\p{N} ]/gu, " ").replace(/\s+/g, " ").trim();
    if (unknown && !WORTH.test(text) && openWallets(book).length) return answer(`You have no wallet called “${unknown.slice(0, 40)}”. Yours are:\n${openWallets(book).map((w) => `- **${w.name.replace(/\*/g, "")}:** ${moneyText(w.currency, cents(all.get(w.id) || 0))}`).join("\n")}`);
    // The person chooses which wallets count. The others are said apart and never added in.
    const line = (w) => `- **${w.name.replace(/\*/g, "")}:** ${moneyText(w.currency, cents(all.get(w.id) || 0))}`;
    const [counted, left] = [book.wallets.filter((w) => w.inNetWorth && (!w.archived || cents(all.get(w.id) || 0))), openWallets(book).filter((w) => !w.inNetWorth)];
    const outside = left.filter((w) => w.kind !== "other").reduce((sum, w) => sum + sums.convert(all.get(w.id) || 0, w.currency, sums.currency), 0);
    const apart = left.length ? `\n\nNot counted in net worth${Math.abs(outside) > 0.004 ? `, ${money(outside)} in all` : ""}:\n${left.map(line).join("\n")}` : "";
    const inOther = /\bin (?:indian )?rupees?\b/i.test(said) ? "INR" : /\bin (?:us )?dollars?\b/i.test(said) ? "USD" : "";
    const also = inOther && inOther !== sums.currency ? ` (about ${moneyText(inOther, cents(sums.convert(sums.netWorth(), sums.currency, inOther)))})` : "";
    return answer(`Your net worth${place} is **${money(sums.netWorth())}**${also} today${left.length ? `, from the ${counted.length === 1 ? "wallet" : `${counted.length} wallets`} you count in it` : ""}:\n${counted.map(line).join("\n")}${apart}`);
  }

  const beside = /\bbudget|\bplan(?:ned)?\b|\bleft\b/i.test(text) ? null : takeSides(text, book, today);
  const { span, name: when, rest, assumed: spanAssumed } = beside ? { span: beside.sides[0].span, name: "", rest: beside.rest } : takeSpan(text, book, today);
  const name = `${when}${place}`;
  const canSpend = /\bcan i (?:\w+ )?(?:spend|afford)\b/i.test(asked);
  if (canSpend || /\bbudget|\bplan(?:ned)?\b|\bleft\b/i.test(rest)) {
    // What can be spent today is a share of what the month has left.
    if (canSpend && span.start === span.end) return readQuestion("what is left this month", { book: whole, today, rate, country: shown });
    const now = sums.progress(span);
    const asksOver = /\bover\b|\bwithin\b|\bon track\b|\bexceed\w*/i.test(rest);
    const lines = now.sections.flatMap((s) => s.lines).sort((a, b) => a.left - b.left);
    // No amounts set for categories: Budget still shows what the month has left, income less spending.
    if (!lines.length) {
      const { income: earned, expenses } = sums.totals(sums.entriesIn(span));
      const left = earned - expenses;
      const each = now.daysLeft > 0 && left > 0 ? `, or ${money(left / now.daysLeft)} a day` : "";
      return answer(`${capital(name)} you have **${money(left)}** left to spend${each}: ${money(earned)} earned, ${money(expenses)} spent.${asksOver ? ` You are ${left < 0 ? "spending more than you earn" : "not over what you earn"}.` : ""} You have not set amounts for categories in Budget yet.`);
    }
    const asked1 = lines.find((x) => { const t = tokens(categoryOf(book, x.category)?.name); return t.length && t.every((w) => tokens(rest).includes(w)); });
    if (asked1) return answer(`${categoryOf(book, asked1.category).name} ${name}: ${asked1.left < 0 ? `**${money(-asked1.left)}** over your budget` : `**${money(asked1.left)}** left`}. You spent ${money(asked1.spent)} of ${money(asked1.planned)}.`);
    const over = lines.filter((x) => x.left < 0);
    if (asksOver) return answer(over.length ? `Yes, ${over.length === 1 ? "one category is" : `${over.length} categories are`} over budget ${name}:\n${over.map((x) => `- **${categoryOf(book, x.category)?.name ?? "Other"}:** ${money(-x.left)} over, ${money(x.spent)} spent of ${money(x.planned)}`).join("\n")}` : `No, every category is within its budget ${name}. You have **${money(now.left)}** left.`);
    // One country's budget has no income beside it, and a minus is no answer: what its categories add up to is.
    const planned = lines.reduce((n, x) => n + x.planned, 0), used = lines.reduce((n, x) => n + x.spent, 0), gap = planned - used;
    if (place || now.left < 0) return answer(`Your Daily budget ${name}: **${money(Math.abs(gap))} ${gap < 0 ? "over" : "left"}**, ${money(used)} spent of ${money(planned)}.\n${lines.slice(0, 8).map((x) => `- ${categoryOf(book, x.category)?.name ?? "Other"}: ${money(x.spent)} of ${money(x.planned)}, ${x.left < 0 ? `**${money(-x.left)} over**` : `${money(x.left)} left`}`).join("\n")}`);
    return answer(`Your Daily budget ${name}: **${money(now.left)}** left after fixed costs and savings${now.daysLeft > 0 ? `, or ${money(now.perDay)} a day` : ""}.\n${lines.slice(0, 8).map((x) => `- ${categoryOf(book, x.category)?.name ?? "Other"}: ${money(x.spent)} of ${money(x.planned)}, ${x.left < 0 ? `**${money(-x.left)} over**` : `${money(x.left)} left`}`).join("\n")}`);
  }

  // What still waits for its day is in no total, here as on Daily's own pages.
  const list = sums.entriesIn(span).filter(sums.hasCounted);
  // What it is about: "on groceries", "for the car", or a category's name anywhere.
  const words = tokens(rest);
  const says = (type) => everOfType(book, type).some((c) => tokens(c.name).length > 0 && !PLAIN.test(c.name) && tokens(c.name).every((t) => words.includes(t)));
  const income = EARNS.test(rest) || (!/\b(?:spen[dt]\w*|paid|expens\w*|bought)\b/i.test(rest) && says("income") && !says("expense"));
  const kind = income ? "income" : "expense";
  const { about, noted, label, fits: matches } = whatAbout(book, rest, kind);
  const picked = list.filter(matches);

  // Years or months side by side: "compare the last two years", "did I spend more this month than last month?"
  if (beside) {
    const only = about || (income && !BOTH.test(rest)) || (!BOTH.test(rest) && /\b(?:spen[dt]\w*|paid|expens\w*|bought|cost)\b/i.test(rest));
    const fits = (e) => e.type === kind && matches(e);
    const sides = beside.sides.map((side) => {
      const inside = sums.entriesIn(side.span).filter(sums.hasCounted);
      const { income: earned, expenses } = sums.totals(inside);
      return { ...side, used: inside.length > 0, earned, expenses, sum: inside.filter(fits).reduce((total, e) => total + sums.worth(e), 0) };
    });
    // The years, so whoever asked can turn to Family for the ones from before this Daily.
    const years = beside.of === "year" ? beside.sides.map((x) => x.span.start.slice(0, 4)) : undefined;
    const line = (x) => (only ? `- ${x.name}: **${money(x.sum)}**` : `- ${x.name}: ${money(x.earned)} earned, ${money(x.expenses)} spent, **${money(x.earned - x.expenses)}** left`);
    const used = sides.filter((x) => x.used);
    if (used.length < 2) {
      const empty = sides.filter((x) => !x.used).map((x) => x.name.replace(/ so far$/, ""));
      const list = empty.length > 1 ? `${empty.slice(0, -1).join(", ")} or ${empty.at(-1)}` : empty[0];
      return { ...answer(`There is nothing in your Daily${place} for ${list}${used.length ? ` to compare with:\n${line(used[0])}` : "."}`), years };
    }
    const topic = about ? label : income && only ? "What you earned" : only ? "What you spent" : "Your money";
    const [first, latest] = [sides[0], sides.at(-1)];
    const gap = cents(only ? latest.sum - first.sum : latest.expenses - first.expenses);
    const than = sides.length === 2 && text.match(/^\W*(?:did|have|do|was|is|am|are)\b(.*)\b(more|less|higher|lower)\b(.*?)\bthan\b/i);
    // "More last year than this year?" asks about the earlier one.
    const earlier = than && new RegExp(`\\blast ${beside.of}\\b|\\b${first.name}\\b`, "i").test(`${than[1]} ${than[3]}`);
    const ahead = earlier ? -gap : gap;
    const yes = !than ? "" : (/more|higher/i.test(than[2]) ? ahead > 0 : ahead < 0) ? "Yes. " : "No. ";
    const did = income ? "You earned" : "You spent";
    const end = gap === 0 ? `${did} the same in ${first.name} and ${latest.name}.` : `${did} ${money(Math.abs(gap))} ${gap > 0 ? "more" : "less"} in ${latest.name} than in ${first.name}.`;
    const chart = xyChart({
      title: about ? label.replace(/["“”`\n]/g, "").slice(0, 40) : only ? topic : "Earned and spent", yLabel: sums.currency, years: sides.map((x) => (beside.of !== "month" ? x.name.replace(/ so far$/, "") : `${capital(MONTHS[Number(x.span.end.slice(5, 7)) - 1]).slice(0, 3)} ${x.span.end.slice(2, 4)}`)),
      series: only ? [{ values: sides.map((x) => cents(x.sum)) }] : [{ values: sides.map((x) => cents(x.earned)) }, { kind: "line", values: sides.map((x) => cents(x.expenses)) }],
    });
    return { ...answer(`${yes}${topic} in Daily${place}:\n${sides.map(line).join("\n")}\n\n${end}\n\n${chart}${only ? "" : "\n\nBars show what you earned; the line shows what you spent."}`), years };
  }

  // The day the most went out, and what an ordinary day costs.
  if (/\b(?:most expensive|biggest|highest|costliest) (?:spending )?day\b/i.test(asked)) {
    const days = new Map();
    for (const e of list.filter((x) => x.type === "expense")) days.set(e.date, (days.get(e.date) || 0) + sums.worth(e));
    const best = [...days].sort((a, b) => b[1] - a[1])[0];
    if (!best) return answer(`You spent nothing in Daily ${name}.`);
    return answer(`Your most expensive day ${name} was **${spanName({ start: best[0], end: best[0] })}**, with **${money(best[1])}** spent:\n${list.filter((e) => e.type === "expense" && e.date === best[0]).sort((a, b) => sums.worth(b) - sums.worth(a)).slice(0, 6).map((e) => `- ${titleOf(book, e)}: ${money(sums.worth(e))}`).join("\n")}`);
  }
  if (/\b(?:average|usually|typically|normally)\b.*\b(?:daily|a day|per day|each day|every day)\b|\bdaily average\b|\bspend (?:a|per|each) day\b/i.test(asked) && !/\bmonth(?:ly)? average\b/i.test(asked)) {
    const first = book.entries.reduce((a, e) => (e.date < a ? e.date : a), today);
    const start = span.start > first ? span.start : first, end = span.end < today ? span.end : today;
    const days = Math.max(1, daysBetween(start, end) + 1);
    const spent = (kind === "expense" ? picked : list).filter((e) => e.type === "expense").reduce((sum, e) => sum + sums.worth(e), 0);
    return answer(`You spent about **${money(spent / days)}** a day${about && kind === "expense" ? ` on ${label}` : ""} in Daily ${name}: ${money(spent)} over ${days} day${days === 1 ? "" : "s"}.`);
  }
  if (/\bweek ?(?:ends?|days?)\b/i.test(asked)) {
    const [off, on] = [true, false].map((free) => list.filter((e) => e.type === "expense" && [0, 6].includes(weekday(e.date)) === free).reduce((sum, e) => sum + sums.worth(e), 0));
    return answer(`In Daily ${name} you spent **${money(off)}** on Saturdays and Sundays and **${money(on)}** on the other days.${off > 0 && on > 0 ? pie("Weekends and weekdays", [{ name: "Weekends", amount: off }, { name: "Weekdays", amount: on }]) : ""}`);
  }
  if (/\bpercent\w*|%|\b(?:share|portion|fraction|proportion) of\b|\b(?:savings?|saving) rate\b/i.test(asked)) {
    const { income: earned, expenses } = sums.totals(list);
    const ofIncome = /\bof\s+(?:my\s+|the\s+)?(?:total\s+)?(?:income|salary|earnings|what i earn)\b/i.test(rest);
    const words = rest.replace(/\b(?:percent(?:age)?|share|portion|fraction|proportion|total|spending|expenses?|income|salary|earnings|spend|spent|goes?|went|as|is|was|did|do|of|in|a|the|my|i|what|how|much|to|on|for|rate)\b|[%?]/gi, " ").replace(/\s+/g, " ").trim();
    const saves = /\bsav(?:e|ed|ing|ings)\b/i.test(words) || /\b(?:savings?|saving) rate\b/i.test(asked);
    if (/\binvest\w*\b/i.test(words) && earned > 0) {
      const grows = (id) => GROWS.includes(walletOf(book, id)?.kind);
      const put = list.filter((e) => e.type === "transfer").reduce((sum, e) => sum + (grows(e.to) ? sums.worth(e) : 0) - (grows(e.wallet) ? sums.worth(e) : 0), 0);
      return answer(`You invested **${((put / earned) * 100).toFixed(1)}%** of your income in Daily ${name}: ${money(put)} of ${money(earned)}.${put > 0 && put < earned ? pie("Share of your income", [{ name: "Invested", amount: put }, { name: "Everything else", amount: earned - put }]) : ""}`);
    }
    const part = saves ? null : whatAbout(book, `on ${words}`, "expense");
    if (saves || part.about) {
      const whole = saves || ofIncome ? earned : expenses;
      const amount = saves ? earned - expenses : list.filter((e) => e.type === "expense" && part.fits(e)).reduce((sum, e) => sum + sums.worth(e), 0);
      const base = saves || ofIncome ? "income" : "spending";
      if (!(whole > 0)) return answer(`There is nothing in your Daily ${name} to work that out from.`);
      if (saves && amount < 0) return answer(`You saved nothing in Daily ${name}: you spent ${money(-amount)} more than you earned.`);
      if (!saves && !(amount > 0)) return answer(`There is nothing for ${part.label} in your Daily ${name}.`);
      const what = saves ? "What you saved" : part.label;
      return answer(`${what} was **${((amount / whole) * 100).toFixed(1)}%** of your ${base} in Daily ${name}: ${money(amount)} of ${money(whole)}.${amount > 0 && amount < whole ? pie(`Share of your ${base}`, [{ name: saves ? "Saved" : part.label, amount }, { name: saves ? "Spent" : "Everything else", amount: whole - amount }]) : ""}`);
    }
  }

  // Money put into investments is moved, not spent, so it has its own total.
  if (/\binvest(?:ed|ing|ments?)?\b/i.test(rest) && !beside) {
    const put = monthsOf(sums).invested, inside = (m) => m >= span.start.slice(0, 7) && m <= span.end.slice(0, 7);
    const grows = (id) => GROWS.includes(walletOf(book, id)?.kind);
    const total = list.filter((e) => e.type === "transfer").reduce((sum, e) => sum + (grows(e.to) ? sums.worth(e) : 0) - (grows(e.wallet) ? sums.worth(e) : 0), 0);
    if (!cents(total)) return answer(`There is nothing invested in your Daily ${name}.`);
    const each = new Map();
    for (const x of put.filter((x) => inside(x.month))) each.set(x.month, (each.get(x.month) || 0) + x.amount);
    const months = [...each].sort(([a], [b]) => a.localeCompare(b));
    const chart = months.length > 1 && months.every(([, n]) => n >= 0) ? `\n\n${xyChart({ title: "Invested each month", years: months.map(([m]) => `${capital(MONTHS[Number(m.slice(5)) - 1]).slice(0, 3)} ${m.slice(2, 4)}`), yLabel: sums.currency, series: [{ values: months.map(([, n]) => cents(n)) }] })}` : "";
    return answer(total > 0 ? `You invested **${money(total)}** in Daily ${name}${months.length > 1 ? `, about ${money(total / months.length)} a month` : ""}.${chart}` : `You took **${money(-total)}** more out of investments than you put in, in Daily ${name}.`);
  }

  // "Which month did I get the highest dividends?" and "what do I spend a month?" look at whole months.
  const extreme = rest.match(/\b(highest|most|biggest|largest|best|top|lowest|least|smallest|cheapest)\b/i)?.[1];
  const whichMonth = extreme && /\b(?:which|what)\b(?:\s+\w+){0,2}\s+months?\b|\bmonths?\b.*\b(?:highest|most|biggest|largest|best|lowest|least|smallest)\b|\b(?:highest|biggest|largest|best|lowest|smallest|cheapest|most expensive)\s+(?:(?!(?:last|this|previous|past|current|in|for)\b)\w+\s+){0,2}months?\b/i.test(asked);
  const aMonth = !whichMonth && /\baverage\b|\b(?:a|per|each|every) month\b|\bmonthly\b|\bby month\b|\bmonth by month\b/i.test(asked);
  if (whichMonth || aMonth) {
    const looked = takeSpan(text, book, today);
    const year = looked.assumed || looked.span.start.slice(0, 7) === looked.span.end.slice(0, 7) ? { ...takeSpan("this year", book, today) } : looked;
    // What was saved in a month is what came in less what went out.
    const kept = SAVES.test(rest) && !about;
    const fits = (e) => (kept ? e.type === "income" || e.type === "expense" : e.type === kind) && sums.hasCounted(e) && matches(e);
    const totals = new Map();
    // Months with nothing in them count from the first one Daily was used in.
    const from = book.entries.reduce((first, e) => (e.date < first ? e.date : first), today).slice(0, 7);
    for (let m = year.span.start.slice(0, 7) > from ? year.span.start.slice(0, 7) : from; m <= today.slice(0, 7) && m <= year.span.end.slice(0, 7); m = monthBack(m, -1)) totals.set(m, 0);
    const passed = totals.size;
    for (const e of sums.entriesIn(year.span).filter(fits).sort((a, b) => a.date.localeCompare(b.date))) totals.set(e.date.slice(0, 7), (totals.get(e.date.slice(0, 7)) || 0) + (kept && e.type === "expense" ? -1 : 1) * sums.worth(e));
    const named = about ? label.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase()) : kept ? "saving" : kind === "income" ? "income" : "spending";
    const found = [...totals].filter(([, n]) => kept || n > 0);
    if (!found.length) return answer(`There is nothing for ${about ? label : "that"} in your Daily ${year.name}${place}.`);
    const month = (m) => `${capital(MONTHS[Number(m.slice(5)) - 1])} ${m.slice(0, 4)}`;
    const chart = totals.size > 1 ? `\n\n${xyChart({ title: "Month by month", years: [...totals.keys()].map((m) => `${capital(MONTHS[Number(m.slice(5)) - 1]).slice(0, 3)} ${m.slice(2, 4)}`), yLabel: sums.currency, series: [{ values: [...totals.values()].map((n) => Math.max(0, n)) }] })}` : "";
    if (aMonth) {
      const all = [...totals.values()].reduce((a, b) => a + b, 0);
      return answer(`You ${kept ? "saved" : income ? "earned" : "spent"} about **${money(all / (passed || totals.size))}** a month${about ? ` ${income ? "from" : "on"} ${label}` : ""} in Daily ${year.name}${place}: ${money(all)} over ${passed || totals.size} month${(passed || totals.size) === 1 ? "" : "s"}.${chart}`);
    }
    const low = /lowest|least|smallest|cheapest/i.test(extreme);
    const best = found.reduce((a, b) => ((low ? b[1] < a[1] : b[1] > a[1]) ? b : a));
    const ties = found.filter(([, n]) => cents(n) === cents(best[1])).map(([m]) => month(m));
    return answer(`Your ${low ? "lowest" : "highest"} ${named} ${year.name}${place} was in **${ties.slice(0, 3).join(" and ")}**: **${money(best[1])}**.${chart}`);
  }

  if (/\b(?:last|latest|recent|newest)\b/i.test(rest) || /\b(?:show|list)\b.*\b(?:transactions?|entries|expenses)\b/i.test(rest) && !/\b(?:biggest|largest|highest|most expensive|top)\b/i.test(rest)) {
    const from = about ? book.entries.filter(matches) : book.entries;
    const said = /\b(?:last|latest|recent|newest)\b/i.test(rest);
    const only = /\b(?:purchases?|expenses?|spending)\b/i.test(rest) ? "expense" : /\bincome\b/i.test(rest) ? "income" : "";
    const within = (e) => (!only || e.type === only) && (spanAssumed || said || (e.date >= span.start && e.date <= span.end));
    if (!spanAssumed && !said && !from.some(within)) return answer(`There is nothing in your Daily ${name}.`);
    const recent = from.filter(within).map((e, n) => [e, n]).filter(([e]) => sums.hasCounted(e)).sort(([a, i], [b, k]) => (a.date < b.date ? 1 : a.date > b.date ? -1 : k - i)).slice(0, Math.min(DETAILS_MAX, Number(digitsFromSpokenNumbers(rest).match(/\b(\d{1,2})\b/)?.[1]) || 6)).map(([e]) => e);
    return answer(recent.length ? `${spanAssumed || said ? `Your latest in Daily${place}` : `In your Daily ${name}`}:\n${recent.map((e) => `- ${describeDaily(book, e)}${e.type === "expense" ? "" : ` (${TYPES[e.type].toLowerCase()})`}`).join("\n")}` : `There is nothing ${about ? `for ${label} ` : ""}in your Daily${place}${about ? "" : " yet"}.`);
  }
  if (/\b(?:biggest|largest|most expensive|highest|top \d+)\b/i.test(rest)) {
    const top = picked.filter((e) => e.type === "expense").sort((a, b) => sums.worth(b) - sums.worth(a)).slice(0, Math.min(DETAILS_MAX, Number(rest.replace(/\b(?:two|three|four|five|six|seven|eight|nine|ten)\b/gi, (w) => ["two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"].indexOf(w.toLowerCase()) + 2).match(/\b(?:top|biggest|largest) (\d{1,2})\b|\b(\d{1,2}) (?:biggest|largest|most expensive|highest)\b/i)?.slice(1).find(Boolean)) || 5));
    return answer(top.length ? `Your biggest expenses in Daily ${name}:\n${top.map((e) => `- ${describeDaily(book, e)}`).join("\n")}` : `You spent nothing in Daily ${name}.`);
  }

  // A shop or a person named without a time, and not seen this month: the year may have it.
  if (noted && spanAssumed && !picked.some((e) => e.type === kind) && !widened) return readQuestion(`${asked.replace(/[?.!\s]+$/, "")} this year?`, { book: whole, today, rate, country: shown, widened: true });
  const total = picked.filter((e) => e.type === kind).reduce((sum, e) => sum + sums.worth(e), 0);
  const count = picked.filter((e) => e.type === kind).length;
  if (about) return answer(count ? `${income ? "You earned" : "You spent"} **${money(total)}** ${income ? "from" : "on"} ${label} in Daily ${name}, across ${count} transaction${count === 1 ? "" : "s"}.` : `There is nothing for ${label} in your Daily ${name}.`);
  if (!MONEY_WORDS.test(rest) && !SPENDS.test(rest) && !/\b(?:how|summar\w*|overview|total|month|doing)\b/i.test(text)) return null;

  const { income: earned, expenses } = sums.totals(list);
  const saved = list.reduce((sum, e) => sum + sums.saved(e), 0);
  if (!list.length) return answer(`There is nothing in your Daily ${name}.`);
  const slices = sums.slices(list, kind).flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount);
  const yes = /^\W*(?:do|did|am|have) i\b.*\bspen[dt]\w* more than i (?:earn\w*|make|made)\b/i.test(asked) ? (expenses > earned ? "Yes. " : "No. ") : "";
  const heading = yes + (SAVES.test(rest) ? `${expenses > earned ? `You spent **${money(expenses - earned)}** more than you earned` : `You saved **${money(earned - expenses)}**`} in Daily ${name}: earned ${money(earned)}, spent ${money(expenses)}.` : income ? `You earned **${money(earned)}** in Daily ${name}.` : `You spent **${money(expenses)}** in Daily ${name}.`);
  // As the app counts it: what is left is income less spending. Money moved into savings or investing wallets is still yours.
  const over = expenses > earned ? `**${money(expenses - earned)}** more than you earned.` : `**${money(earned - expenses)}** left.`;
  const aside = saved > 0 ? ` ${money(saved)} of that went into savings and investment wallets.` : "";
  const others = SAVES.test(rest) ? aside : income ? `Spent ${money(expenses)}, ${over}${aside}` : earned ? `Earned ${money(earned)}, ${expenses > earned ? `so ${over.replace(" more", " more was spent").replace(" you earned", " came in")}` : over}${aside}` : saved ? `Saved ${money(saved)}.` : "";
  // Words nothing above could use: the whole picture is shown, and it says so rather than pass for the answer.
  const unread = rest.toLowerCase().replace(/[^\p{L}\s']/gu, " ").split(/\s+/).filter((w) => w.length > 2 && !READ.test(w));
  const unsure = unread.length ? "I may not have understood all of that, so here is the whole picture. " : "";
  return answer(`${unsure}${`${heading} ${others}`.trim()}\n${slices.slice(0, 5).map((s) => `- ${s.name}: ${money(s.amount)}`).join("\n")}${pie(income ? "Where your Daily income came from" : "Where your Daily money went", slices)}`);
}

/** Every month's spending, income and investing. Growth written in for gold, funds or a business is not income to plan with. */
export function monthsOf(sums) {
  const { book } = sums;
  const rows = (type, worth, fits = () => true) => book.entries.filter((e) => e.type === type && sums.hasCounted(e) && fits(e)).map((e) => ({
    month: e.date.slice(0, 7), amount: worth(e), note: String(e.note || "").trim(),
    name: categoryOf(book, e.category)?.name || "Other", group: groupOf(book, e.category)?.name || "",
  }));
  const grows = (id) => GROWS.includes(walletOf(book, id)?.kind);
  return { spent: rows("expense", sums.worth), earned: rows("income", sums.worth, (e) => !grows(e.wallet)), invested: rows("transfer", (e) => (grows(e.to) ? sums.worth(e) : 0) - (grows(e.wallet) ? sums.worth(e) : 0)).filter((x) => x.amount) };
}

/** Making, changing or clearing the budget itself. Each one is a card first, like every other change. */
function readBudget(message, { book: whole, today, rate, country: shown = "" }) {
  const by = budgetMoved(message), kind = asksForBudget(message);
  if (!kind || kind === "suggest") return null;
  const homes = countriesOf(whole);
  const several = homes.length > 1;
  const named = several ? takeCountry(message.replace(EVERY_COUNTRY, " "), whole) : { country: "", rest: message };
  const meant = kind === "set" ? namedCategory(whole, plainName(whole, by?.name || limitFor(named.rest)), openCategories(whole))?.id : "", there = [...new Set(whole.budget.sections.filter((s) => s.country && s.lines.some((x) => x.category === meant)).map((s) => s.country))];
  // "Raise it by 20" needs a budget to raise. When only one country has one for it, that is the one meant.
  const country = named.country || (several ? shown || (by && there.length === 1 ? there[0] : "") : "");
  if (several && !country) return { ...ask("Each country has its own budget. Which one is this for?"), choices: homes.map((h) => `In ${inHome(h)}`) };
  const sums = dailySums(whole, rate, today, country);
  const { book } = sums;
  const money = (amount) => moneyText(sums.currency, cents(amount));
  const now = new Map(book.budget.sections.flatMap((s) => s.lines).map((x) => [x.category, x.amount]));
  const card = (action, lines) => ({ kind: "change", intent: { action, payload: { country, currency: sums.currency, lines } } });
  if (kind === "clear") return now.size ? card("daily_budget_clear", []) : say("You have no budget to clear.", "There is no budget to clear.");
  if (kind === "set") {
    const words = plainName(book, by?.name || limitFor(named.rest));
    const category = namedCategory(book, words, openCategories(book).filter((c) => groupOf(book, c.id)?.type === "expense"));
    if (!category) return say(`There is no “${words}” spending category in your Daily.`, "Daily has no category with that name.");
    if (by && !now.has(category.id)) return ask(`You have no budget for ${category.name} yet. How much a month should it be? For example “set ${category.name} budget to 100”.`);
    const amount = cents(by ? now.get(category.id) + by.change : amountsIn(named.rest).at(-1) || 0);
    if (!(amount > 0)) return ask(`How much a month should the budget for ${category.name} be?`);
    return card(now.has(category.id) ? "daily_budget_set" : "daily_budget_add", [{ category: category.id, amount }]);
  }
  const place = sums.country ? ` in ${countryName(sums.country)}` : "";
  const plan = planBudget(plainName(book, named.rest), { ...monthsOf(sums), today, place, money, unit: sums.currency, single: true, convert: (n, from, to) => sums.convert(n, from, to) });
  const lines = plan.lines.map((x) => ({ category: book.categories.find((c) => c.name === x.name && groupOf(book, c.id)?.type === "expense" && !c.removed)?.id, amount: cents(x.amount) })).filter((x) => x.category);
  if (!lines.length) return { ...say(plan.answer, plan.speak), speak: plan.speak };
  return { ...card(lines.some((x) => now.has(x.category)) ? "daily_budget_set" : "daily_budget_add", lines), message: plan.answer, speak: plan.speak };
}

/**
 * What to ask next about this Daily, nearest to the last question first. Each one was tried on the book, so it has an answer.
 * @returns {string[]}
 */
export function dailyQuestions(asked, known, { answer = "", category = "" } = {}) {
  const { book: whole, today, rate, country: shown = "" } = known;
  if (!whole?.wallets?.length) return [];
  const homes = countriesOf(whole);
  const several = homes.length > 1;
  const said = withoutName(String(asked || ""));
  const named = takeCountry(said.replace(EVERY_COUNTRY, " "), whole);
  const country = several && !EVERY_COUNTRY.test(said) ? named.country || shown : "";
  const sums = dailySums(whole, rate, today, country);
  const { book } = sums;
  const beside = takeSides(named.rest, book, today);
  const { span, name, rest } = beside ? { ...takeSpan("this month", book, today), rest: beside.rest } : takeSpan(named.rest, book, today);
  // Only a time that reads back as itself can go into the next question.
  const again = takeSpan(`x ${name}`, book, today);
  const same = !again.assumed && again.span.start === span.start && again.span.end === span.end;
  const when = same ? name : "this month";
  const income = EARNS.test(rest);
  const found = category ? { category: true, label: category } : whatAbout(book, rest, income ? "income" : "expense");
  const inside = sums.entriesIn(same ? span : takeSpan("this month", book, today).span);
  const tops = sums.slices(inside, "expense").flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount).map((p) => p.name).filter((n) => n !== found.label && !PLAIN.test(n));
  const low = (n) => plainWords(/^\p{Lu}\p{Ll}/u.test(n) ? n[0].toLowerCase() + n.slice(1) : n);
  const at = (code) => (several && code ? ` in ${inHome(code)}` : "");
  const where = at(sums.country);
  const elsewhere = sums.country && homes.find((h) => h !== sums.country);
  const it = found.category || found.group ? low(found.label) : "";
  const last = when === "last month" ? "this month" : "last month";
  const spent = (n) => n && `How much did I spend on ${low(n)} ${when}${where} in Daily?`;
  const biggest = `What were my biggest expenses ${when}${where} in Daily?`;
  const month = `Did I spend more this month than last month${where} in Daily?`;
  const left = `What is left in my Daily budget this month${where}?`;
  const analyse = `Analyse my last 3 months${where} and show where I can save`;
  const list = it && !income ? [
    `How much did I spend on ${it} ${last}${where} in Daily?`, `How much do I spend on ${it} a month${where} in Daily?`, spent(tops[0]), elsewhere && `How much did I spend on ${it} ${when}${at(elsewhere)} in Daily?`, left, spent(tops[1]), biggest,
  ] : /\bbudget|\bplan(?:ned)?\b|\bleft\b/i.test(rest) ? [spent(tops[0]), biggest, elsewhere && `What is left in my Daily budget this month${at(elsewhere)}?`, month, analyse]
    : WORTH.test(rest) || /\b(?:balances?|wallets?|accounts?)\b/i.test(rest) ? ["Show my last Daily transactions", `How much did I spend this month${where} in Daily?`, left, `How much did I earn this month${where} in Daily?`]
      : income ? [`How much did I earn ${last}${where} in Daily?`, elsewhere && `How much did I earn ${when}${at(elsewhere)} in Daily?`, `How much did I spend ${when}${where} in Daily?`, biggest, left]
        : [spent(tops[0]), /\b(?:biggest|largest)\b/i.test(rest) ? null : biggest, beside ? null : month, left, elsewhere && `How much did I spend ${when}${at(elsewhere)} in Daily?`, spent(tops[1]), analyse, `How much did I spend ${last}${where} in Daily?`, "Show my Daily wallets"];
  const seen = new Set([String(answer).trim(), sameWords(asked)]);
  return list.filter((q) => {
    if (!q || seen.has(sameWords(q))) return false;
    const got = readDaily(q, known);
    const text = got?.message?.trim() || "";
    if (got?.kind !== "answer" || !text || text === DAILY_HELP || seen.has(text) || /^There is (?:nothing|no )|^You (?:spent|earned) (?:nothing|\*\*[^\d*]*0(?:\.0+)?\*\*)|^“/.test(text)) return false;
    seen.add(text);
    return true;
  });
}
const sameWords = (text) => String(text || "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const DETAILS_MAX = 30;
const plainWords = (text) => String(text).replace(/[*_`\n]/g, " ").replace(/\s+/g, " ").trim();

/**
 * The single transactions behind a total, newest first; or every category when nothing was named.
 * `year` is for a question about Family, where no time means the whole year.
 * @returns {null | { kind: "answer", message: string, spoken: string, named?: true }} null when nothing in this book fits
 */
export function readDetails(asked, { book: whole, today, rate, country: shown = "", year = "" }) {
  const several = countriesOf(whole).length > 1;
  const named = takeCountry(asked.replace(EVERY_COUNTRY, " "), whole);
  const sums = dailySums(whole, rate, today, several && !EVERY_COUNTRY.test(asked) ? named.country || shown : "");
  const { book } = sums;
  let when = takeSpan(named.rest, book, today);
  if (when.assumed && year) when = takeSpan(`in ${year}`, book, today);
  const rest = when.assumed || year ? takeSpan(named.rest, book, today).rest : when.rest;
  const kind = /\b(?:earn(?:ed)?|income|salary|receive[d]?|get paid|got paid)\b/i.test(rest) ? "income" : "expense";
  const { about, label: name, fits, category, group } = whatAbout(book, rest, kind, "on|for|at|from");
  const list = sums.entriesIn(when.span).filter((e) => sums.hasCounted(e) && e.type === kind && fits(e)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  if (!list.length) return null;
  const money = (amount) => moneyText(sums.currency, cents(amount));
  const total = list.reduce((sum, e) => sum + sums.worth(e), 0);
  const place = sums.country ? ` in ${countryName(sums.country)}` : "";
  const onScreen = "The breakdown from their Daily is on the screen.";
  if (!about) {
    const parts = sums.slices(list, kind).flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount);
    return say(`Your Daily ${kind === "income" ? "income" : "spending"} ${when.name}${place}, by category:\n${parts.map((p) => `- **${plainWords(p.name)}:** ${money(p.amount)}`).join("\n")}\n- **Total:** ${money(total)}`, onScreen);
  }
  const label = plainWords(category?.name || group?.name || name);
  const lines = list.slice(0, DETAILS_MAX).map((e) => {
    const own = moneyText(walletOf(book, e.wallet)?.currency ?? sums.currency, e.amount);
    return `- **${plainWords(titleOf(book, e))}, ${spanName({ start: e.date, end: e.date })}:** ${own}`;
  });
  const more = list.length > DETAILS_MAX ? `\nThe newest ${DETAILS_MAX} of ${list.length} are listed. The total counts them all.` : "";
  return { ...say(`${label} ${when.name}${place}, ${list.length} transaction${list.length === 1 ? "" : "s"} in your Daily:\n${lines.join("\n")}\n- **Total:** ${money(total)}${more}`, onScreen), named: true };
}

/**
 * @param {string} message
 * @param {{ book: object, today: string, rate: number | Record<string, number>, country?: string, fields?: object | null }} given `country` is the one on their screen
 * @returns {{ kind: "answer" | "ask", message: string, spoken?: string } | { kind: "change", action: string, entry?: object, id?: string, changes?: object, openEditor?: boolean }}
 */
const namesHere = (book) => [...book.categories, ...book.groups, ...book.wallets].map((x) => x.name).concat(book.entries.map((e) => e.note), book.bills.map((b) => b.note), Object.values(MEANS), ALSO_KNOWN).filter(Boolean);

export function readDaily(message, given) {
  const found = readSaid(message, given);
  const other = found?.kind === "answer" ? wrongKind(message, found.message) : "";
  if (other) return say(other, other);
  if (found?.kind !== "answer" || !given.book || !countsEverything(found.message)) return found;
  const lost = unplaced(withoutName(String(message || "")), namesHere(given.book));
  return lost ? say(notPlaced(lost), `Say you could not find ${lost} in their Daily.`) : found;
}

function readSaid(message, given) {
  const text = withoutName(String(message || ""));
  // One debt, one goal, one what-if: worked out by itself, before anything that would add everything up.
  const own = given.fields?.action ? null : readOwn(text, { ...given, takeCountry, means: MEANS });
  if (own) return own;
  // Looking ahead is never a change, even when it starts with "suggest a budget".
  if (!given.fields?.action && (asksForGoal(text, given.today) || asksForBudget(text) === "suggest" || asksAhead(text, given.today))) return readQuestion(text, given) || say(DAILY_HELP, "Tell them a few things they can ask about their Daily.");
  if (!given.fields?.action && /^\W*(?:please )?(?:add|create|record|enter|log|set up|make|put)\b/i.test(text) && /\b(?:repeating|recurring|every (?:month|week|year|fortnight)|as an? (?:yearly|monthly|weekly|annual) (?:bill|payment|cost))\b/i.test(text) && !/\bbudget\b/i.test(text)) return say("I can add one payment at a time, not one that repeats. To make it repeat, open Daily, choose **+**, fill it in and choose how often it repeats. It is then added by itself each time.", "Tell them a repeating payment is set up in Daily, with plus, by choosing how often it repeats.");
  const budget = readBudget(text, given);
  if (budget) return budget;
  const writing = given.fields?.action || withoutCourtesies(text);
  const change = writing ? readChange(text, given) : null;
  return change || readQuestion(text, given) || say(DAILY_HELP, "Tell them a few things they can ask about their Daily.");
}
