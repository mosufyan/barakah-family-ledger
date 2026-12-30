/**
 * What someone says about their own Daily, turned into a question or a change.
 * Pure text work on their own book: no network, so none of it reaches an AI service.
 */
import {
  cents, categoryOf, countriesOf, countryOf, dailySums, groupOf, moneyText, openCategories, openWallets, titleOf, TYPES, usualCategory, usualWallet, walletOf,
} from "../../src/daily/book.js";
import { COUNTRIES, countryName, MONEY } from "../../src/countries.js";
import { addDays, daysBetween, makeDay, monthHolding, monthLength, movePeriod, partsOf, validDay, weekday } from "../../src/daily/day.js";
import { spanName } from "../../src/daily/report.js";
import { OTHER_NAMES } from "./places.js";
import { asksForInsight, monthBack, monthsAsked, studyDaily } from "./insights.js";
import { isTypo } from "./typo.js";
import { xyChart } from "./yearChart.js";
import { cleanLabel, countryFromCurrency, digitsFromSpokenNumbers, parseWriteRequest, tokens, withoutCourtesies } from "./writeParse.js";

const NAMED = /\bdaily\b(?!\s+(?:limit|quota|allowance|minutes|questions?)\b)/i;
const LEDGER = /\b(?:ledger|barakah|family|zakat|household|fixed|invest\w*|members?|categor(?:y|ies)|exports?|backups?|exchange rate|nisab|editor|viewer|owner)\b/i;
const MONEY_WORDS = /\b(?:spen[dt]|spending|earn(?:ed)?|income|balances?|wallets?|net worth|worth|budget|left|saved?|savings|transactions?|entries|recent|last|latest|biggest|largest|cost|paid)\b/i;
const MOVE = /^(?:move|transfer|shift)\b/i;
export const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const WEEKDAYS = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const MONTH = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const monthOf = (word) => MONTHS.findIndex((m) => m.startsWith(word.toLowerCase().slice(0, 3))) + 1;

/** Everyday words for the categories a new Daily starts with. */
const MEANS = {
  groceries: "grocery supermarket vegetable fruit milk walmart costco kroger", restaurant: "restaurant lunch dinner breakfast brunch pizza biryani takeaway takeout doordash zomato swiggy",
  coffee: "coffee tea chai starbucks", snacks: "snack dessert icecream", fuel: "fuel petrol gas gasoline diesel", taxi: "taxi uber lyft cab ola auto", transit: "bus train metro subway",
  parking: "parking toll", flight: "flight airline airfare", rent: "rent mortgage", electricity: "electricity electric", internet: "internet wifi broadband", phone: "phone mobile recharge",
  insurance: "insurance", clothes: "clothe clothing shirt shoe dress", health: "doctor medicine pharmacy hospital dentist", baby: "baby diaper", education: "school tuition course book",
  haircut: "haircut barber salon", subscriptions: "subscription netflix spotify", cinema: "cinema movie", sports: "gym sport", charity: "charity donation sadaqah", zakat: "zakat", gifts: "gift",
  salary: "salary paycheck wage", bonus: "bonus", cashback: "cashback", interest: "interest", dividends: "dividend", refund: "refund",
};

export const DAILY_HELP =
  "I can look after your own Daily. Try “add 12 dollars for coffee to Daily”, “how much did I spend on groceries this month in Daily”, “what is left in my Daily budget” or “delete my last Daily transaction”.";

const ONLY_TRANSACTIONS = "In Daily I can add, change, move and delete transactions. For wallets, categories and the budget, open Daily.";

/** Is this about their own Daily? Said by name, picked by the live call, or asked while Daily is open. */
export function aboutDaily(message, { place = "", said = "" } = {}) {
  const text = String(message || "");
  if (NAMED.test(text) || said === "daily") return true;
  // Countries are put side by side, and a year shown by month, only for the whole family.
  if (place !== "daily" || LEDGER.test(text) || /\b(?:which|what) country\b|\b(?:our|we)\b.*\bby month\b/i.test(text)) return false;
  const plain = withoutCourtesies(text);
  if (!plain) return MONEY_WORDS.test(text);
  return MOVE.test(plain) || ["add", "edit", "delete"].includes(parseWriteRequest(text)?.action);
}

/** Words for the household's side: its totals, zakat, fixed costs, people and settings. */
const FAMILYS = /\b(?:family|household|everyone|every ?body|all of us|zakat|nisab|fixed|exchange|rates?|ledger|barakah|members?|roles?|invit\w*|exports?|backups?|reports?|access|password|passkey|editor|viewer|owner|app|screen|page)\b/i;
const WE = /\b(?:we|we've|our|ours|us)\b/;
const SPENDS = /\b(?:spen[dt]\w*|earn\w*|income|paid|pay|bought|buy|cost|expens\w*|sav(?:e|ed|ing|ings)|dividends?|salary|receiv\w*|get|got|made?)\b|\bhow much money\b|\b(?:summar\w*|overview)\b.*\b(?:month|week|today|yesterday)\b/i;
/**
 * Whose money a question asked anywhere else is about. "I" and "my" mean this person's own Daily, where every
 * transaction is kept. "only" is what Family cannot answer, because it holds a month's total for each category.
 * @returns {"" | "mine" | "only" | "either"}
 */
export function whoseMoney(message) {
  const text = String(message || "").replace(/[‘’]/g, "'");
  if (FAMILYS.test(text) || !(MONEY_WORDS.test(text) || SPENDS.test(text))) return "";
  if (/\b(?:i|i'm|i've|i'd|my|mine|me)\b/i.test(text.replace(/\b(?:show|tell|give|let|help|for) me\b/gi, " ")) && !WE.test(text)) return "mine";
  if (WE.test(text)) return "";
  if (/\b(?:budget|wallets?|yesterday|this week|last week|days?|(?:last|latest|recent|newest)\s+(?:\d+\s+)?(?:transactions?|purchases?|entries))\b/i.test(text)) return "only";
  return "either";
}

const withoutName = (text) =>
  text.replace(/\b(?:(?:to|in|into|from|on|under|for|of|inside)\s+)?(?:(?:my|the|our)\s+)?(?:barakah(?:'s)?\s+)?(?:own\s+)?daily\b(?:\s+(?:app|page|book|tracker|tab|one))?(?:'s)?/gi, " ").replace(/\s+/g, " ").trim();
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** One of the person's own countries in the words, and the words without it. */
export function takeCountry(text, book, lead = "in|for|from|of|at") {
  for (const code of countriesOf(book)) {
    const names = [COUNTRIES.get(code)?.name, countryName(code)].filter(Boolean).map(escaped).concat(OTHER_NAMES[code] ?? []).join("|");
    const match = text.match(new RegExp(`\\b(?:${lead})\\s+(?:the\\s+|my\\s+)?(?:${names})(?![\\w])(?:'s)?`, "i")) || (lead.includes("of") && text.match(new RegExp(`\\b(?:my\\s+)?(?:${names})(?![\\w])(?:'s)?`, code === "US" ? "" : "i")));
    if (match) return { country: code, rest: text.replace(match[0], " ").replace(/\s+/g, " ").trim() };
  }
  return { country: "", rest: text };
}

/** Money other than dollars and rupees that one of their wallets keeps, and the words without its name. */
function takeMoney(text, book) {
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
  if ((m = text.match(/\b(\d{1,3})\s+days?\s+ago\b/i))) return cut(m, addDays(today, -Number(m[1])));
  if ((m = text.match(new RegExp(`${lead}\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH}\\b(?:,?\\s+(20\\d\\d)\\b)?`, "i")))) return cut(m, near(monthOf(m[2]), +m[1], m[3])) ?? { day: "", rest: text };
  if ((m = text.match(new RegExp(`${lead}\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(20\\d\\d)\\b)?`, "i")))) return cut(m, near(monthOf(m[1]), +m[2], m[3])) ?? { day: "", rest: text };
  if ((m = text.match(new RegExp(`\\b(?:on|last|this)\\s+(${WEEKDAYS.join("|")})\\b`, "i")))) {
    const back = (weekday(today) - 1 - WEEKDAYS.indexOf(m[1].toLowerCase()) + 7) % 7;
    return cut(m, addDays(today, -(back || (/^last/i.test(m[0]) ? 7 : 0))));
  }
  return { day: "", rest: text };
}

/** The time a question is about, with its name. This month when none was said. */
export function takeSpan(text, book, today) {
  const [year] = partsOf(today);
  const whole = (y) => ({ start: makeDay(y, 1, 1), end: makeDay(y, 12, 31) });
  const here = monthHolding(today, book.budget.startDay);
  const give = (match, span, name) => ({ span, name, rest: match ? text.replace(match[0], " ") : text });
  let m;
  if ((m = text.match(/\b(?:in\s+|over\s+)?(?:the\s+)?(?:last|past)\s+(\d{1,3})\s+(days?|weeks?|months?)\b/i))) {
    const [n, unit] = [Math.max(1, Number(m[1])), m[2].toLowerCase()];
    const start = unit.startsWith("month") ? movePeriod(here, 1 - n).start : addDays(today, 1 - n * (unit.startsWith("week") ? 7 : 1));
    return give(m, { start, end: today }, `in the last ${n} ${n === 1 ? unit.replace(/s$/, "") : `${unit.replace(/s$/, "")}s`}`);
  }
  // Whole years, with this one: the same years Family means by it.
  if ((m = text.match(/\b(?:in\s+|over\s+)?(?:the\s+)?(?:last|past)\s+(\d{1,2})\s+years\b/i)) && Number(m[1]) > 1) return give(m, { start: makeDay(year + 1 - Number(m[1]), 1, 1), end: today }, `in the last ${Number(m[1])} years`);
  if ((m = text.match(/\b(?:in\s+|for\s+)?(?:this|current)\s+month\b(?:'s)?/i))) return give(m, here, "this month");
  if ((m = text.match(/\b(?:in\s+|for\s+)?(?:the\s+)?(?:last|previous)\s+month\b(?:'s)?/i))) return give(m, movePeriod(here, -1), "last month");
  const sunday = addDays(today, 1 - weekday(today));
  if ((m = text.match(/\b(?:in\s+|for\s+)?this\s+week\b(?:'s)?/i))) return give(m, { start: sunday, end: addDays(sunday, 6) }, "this week");
  if ((m = text.match(/\b(?:in\s+|for\s+)?(?:the\s+)?(?:last|previous)\s+week\b(?:'s)?/i))) return give(m, { start: addDays(sunday, -7), end: addDays(sunday, -1) }, "last week");
  if ((m = text.match(/\b(?:in\s+|for\s+)?this\s+year\b(?:'s)?/i))) return give(m, whole(year), "this year");
  if ((m = text.match(/\b(?:in\s+|for\s+)?(?:the\s+)?(?:last|previous)\s+year\b(?:'s)?/i))) return give(m, whole(year - 1), "last year");
  if ((m = text.match(/\b(?:all time|ever|so far|in total|altogether|since the (?:start|beginning))\b/i))) return give(m, { start: "1900-01-01", end: today }, "so far");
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
  return { span: here, name: "this month", rest: text, assumed: true };
}

const COUNTS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
/** "The last two years" is "the last 2 years". Only a number beside a time or a list, so names keep their words. */
const countedInDigits = (text) => text.replace(new RegExp(`\\b(last|past|previous|latest|recent)\\s+(${COUNTS.join("|")}|couple(?:\\s+of)?)(?=\\s+(?:days|weeks|months|years|transactions|purchases|expenses|entries)\\b)`, "gi"),
  (_, word, n) => `${word} ${COUNTS.indexOf(n.toLowerCase()) + 1 || 2}`);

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
  if (!months) {
    if (said.length > 1) years = said;
    else if (compares && last("year") > 1) years = Array.from({ length: Math.min(10, last("year")) }, (_, n) => year - n);
    else if (compares && (names("year") || (said.length === 1 && said[0] !== year && /\bthis year\b/i.test(text)))) years = [year, said[0] ?? year - 1];
    else if (each) years = [...new Set(book.entries.filter((e) => e.date <= today).map((e) => Number(e.date.slice(0, 4))))].sort().slice(-5);
  }
  const back = compares && !years.length ? Math.min(12, last("month")) || (names("month") ? 2 : 0) : 0;
  const rest = text.replace(SIDES, " ").replace(/\byear (?:by|over|on|after|to) year\b|\b(?:each|every) year\b/gi, " ")
    .replace(/\b(?:(?:in|for|over|between|from|during|of|with|to|and)\s+)*(?:the\s+)?(?:(?:last|past|previous)\s+\d{1,2}\s+(?:years|months)|(?:this|last|previous|current)\s+(?:year|month)|20\d\d)\b(?:'s)?/gi, " ")
    .replace(/(?:\s+(?:with|to|and|in|over|between|from))+(?=\W*$)/i, "").replace(/\s+/g, " ").trim();
  if (years.length > 1) {
    return { of: "year", rest, sides: years.sort((a, b) => a - b).map((y) => {
      const end = makeDay(y, 12, 31);
      return { name: y === year && today < end ? `${y} so far` : String(y), span: { start: makeDay(y, 1, 1), end: end < today ? end : today } };
    }) };
  }
  if (back > 1) {
    return { of: "month", rest, sides: Array.from({ length: back }, (_, n) => movePeriod(here, n + 1 - back)).map((span) => (
      { name: span.end > today ? `${spanName(span)} so far` : spanName(span), span: { start: span.start, end: span.end < today ? span.end : today } })) };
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

/** By name, then as they filed the same thing before, then by what the word means. */
function chooseCategory(book, type, { category, note }) {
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
  }
  return usualCategory(book, type);
}

const ask = (message, spoken) => ({ kind: "ask", message, spoken: spoken || message });
const say = (message, spoken) => ({ kind: "answer", message, spoken });
const capital = (text) => text.charAt(0).toUpperCase() + text.slice(1);

export function describeDaily(book, entry) {
  const wallet = walletOf(book, entry.wallet);
  return `${titleOf(book, entry)}, ${moneyText(wallet?.currency ?? book.settings.currency, entry.amount)}, ${spanName({ start: entry.date, end: entry.date })}`;
}

function findEntries(book, said) {
  let list = [...book.entries];
  // The day and amount come first: "the 65 dollar groceries" is the one noted "Costco", not another one named Groceries.
  if (said.day) list = list.filter((e) => e.date === said.day);
  if (said.year) list = list.filter((e) => e.date.startsWith(said.year));
  if (said.current != null) list = list.filter((e) => cents(e.amount) === cents(said.current));
  if (said.type) list = list.filter((e) => e.type === said.type);
  const want = tokens(said.description);
  if (want.length) {
    const has = list.map((entry) => ({ entry, title: tokens(titleOf(book, entry)), all: tokens(`${entry.note} ${categoryOf(book, entry.category)?.name ?? ""} ${walletOf(book, entry.wallet)?.name ?? ""}`) }));
    const exact = has.filter((x) => x.title.join(" ") === want.join(" "));
    const partial = has.filter((x) => want.every((t) => x.all.includes(t)));
    const near = () => has.filter((x) => want.every((t) => x.all.some((word) => word === t || isTypo(t, word))));
    list = (exact.length ? exact : partial.length ? partial : near()).map((x) => x.entry);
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

function readChange(text, { book, today, fields, country: shown = "", pick = true }) {
  const spoken = digitsFromSpokenNumbers(withoutCourtesies(text));
  const moving = MOVE.test(spoken);
  const place = countriesOf(book).length > 1 ? takeCountry(spoken, book, "in") : { country: "", rest: spoken };
  const { money: other, rest: plain } = takeMoney(place.rest, book);
  const when = takeDay(plain, today);
  const usual = usualWallet(book, place.country || shown) ?? usualWallet(book);

  if (moving) {
    const to = takeWallet(when.rest, book, "to|into|in");
    const from = takeWallet(to.rest, book, "from|out of");
    const parsed = parseWriteRequest(`add ${from.rest.replace(MOVE, " ")}`);
    if (!(parsed?.amount > 0)) return ask("How much should I move, and to which wallet? For example: “move 200 from Bank to Savings in Daily”.");
    if (!to.wallet) return ask(`Which wallet should it go to? You have ${openWallets(book).map((w) => w.name).join(", ")}.`, "Which wallet should it go to? The names are on the screen.");
    const source = from.wallet || (usual?.id === to.wallet.id ? openWallets(book).find((w) => w.id !== to.wallet.id) : usual);
    if (!source || source.id === to.wallet.id) return ask("Which wallet should it come from?");
    return { kind: "change", action: "add", entry: { type: "transfer", amount: cents(parsed.amount), wallet: source.id, to: to.wallet.id, category: usualCategory(book, "transfer"), date: when.day || today, note: "" } };
  }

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
    // The wallet's name goes first, so it does not end up in the description.
    const inWallet = takeWallet(when.rest, book, "from|with|using|via|through|by|in|into|on|to|out of");
    const said = { ...(parseWriteRequest(inWallet.rest) || heard) };
    for (const [ours, theirs] of [["amount", "amount"], ["description", "description"], ["category", "category"]]) if (fields?.[theirs] != null && fields[theirs] !== "") said[ours] = fields[theirs];
    const amount = Number(said.amount);
    if (!(amount > 0)) return ask("How much was it? For example: “add 12 dollars for coffee to Daily”.");
    const open = openWallets(book).filter((w) => !place.country || countryOf(w) === place.country);
    let currency = other || { usa: "USD", india: "INR" }[countryFromCurrency(spoken) || fields?.country] || "";
    // "Dollars" in Canada, or from someone who keeps no American ones, means Canadian ones.
    if (currency && !other) {
      const kind = currency === "USD" ? /Dollar$/ : /Rupee$/;
      currency = [usual, ...(open.some((w) => w.currency === currency) ? [] : open)].find((w) => w && kind.test(MONEY.get(w.currency)?.name))?.currency ?? currency;
    }
    const wallet = inWallet.wallet || (!currency || usual?.currency === currency ? usual : open.find((w) => w.currency === currency && w.kind === "spending") || open.find((w) => w.currency === currency));
    if (!wallet || (currency && wallet.currency !== currency)) {
      const money = { INR: "rupees", USD: "dollars" }[currency] ?? `${MONEY.get(currency).name}s`;
      return say(inWallet.wallet ? `${inWallet.wallet.name} does not keep ${money}. Name another wallet, or say the amount in its own money.` : `None of your Daily wallets keeps ${money}. Add one in Daily, under Wallets, then ask me again.`, `None of those wallets keeps ${money}.`);
    }
    const kind = type || "expense";
    const words = cleanLabel(String(said.description || ""));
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
  const said = { description, day: newDay ? "" : when.day, current: fields?.current_amount ?? target.current_amount ?? null, latest: Boolean(target.latest || fields?.latest), year: String(fields?.year || target.year || ""), type };
  if (newDay && target.amount != null) said.current = null;
  const verb = action === "edit" ? "change" : "delete";
  const recent = findEntries(book, {}).filter((e) => e.date <= today);
  if (!said.description && !said.latest && said.current == null && !said.day && !said.year) {
    if (!recent.length) return say(`There is nothing in your Daily to ${verb} yet.`, "There is nothing in Daily yet.");
    const { lines, choices } = pickFrom(book, action, recent.slice(0, 5), today, pick);
    return { ...ask(`Which Daily transaction should I ${verb}? Tell me its name, or say “my last one”. Your latest:\n${lines}`, "Which one? Ask for its name, or they can say my last one."), choices };
  }
  const found = findEntries(book, said);
  if (!found.length) {
    const { lines, choices } = pickFrom(book, action, recent.slice(0, 4), today, pick);
    return { ...ask(`I couldn't find ${description ? `“${description}”` : "that transaction"} in your Daily.${lines ? ` Is it one of your latest?\n${lines}` : ""}`, "I could not find that one in Daily. Ask for its name, amount or day."), choices, none: true };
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
const SAVES = /\b(?:did|have|do) i (?:\w+ )?sav(?:e|ed)\b|\bmy savings\b/i;

/** What they own altogether. */
export const WORTH = /\bnet\s*worth\b|\bhow much (?:am i|are we) worth\b|\b(?:my|our) (?:total )?worth\b|\bhow much money (?:do|have) (?:i|we)(?: have| got)?(?: (?:in total|altogether|overall|now|today|in all))*\W*$/i;

function readQuestion(asked, { book: whole, today, rate, country: shown = "", widened = false }) {
  const everywhere = /\b(?:all|both|every) (?:of )?(?:my |the )?countr(?:y|ies)\b|\beverywhere\b/i;
  const several = countriesOf(whole).length > 1;
  const named = several ? takeCountry(asked.replace(everywhere, " "), whole) : { country: "", rest: asked };
  const country = everywhere.test(asked) ? "" : named.country || shown;
  // "In rupees" (or dollars) is the money to answer in, when the book uses it somewhere.
  const inMoney = named.rest.match(/\bin\s+(rupees?|inr|(?:us\s+)?dollars?|usd)\b/i);
  const wanted = inMoney ? (/rup|inr/i.test(inMoney[1]) ? "INR" : "USD") : "";
  const uses = wanted && (whole.settings.currency === wanted || whole.wallets.some((w) => w.currency === wanted));
  const text = countedInDigits(uses ? named.rest.replace(inMoney[0], " ") : named.rest);
  const sums = dailySums(uses ? { ...whole, settings: { ...whole.settings, currency: wanted } } : whole, rate, today, several ? country : "");
  const { book } = sums;
  const place = sums.country ? ` in ${countryName(sums.country)}` : "";
  const money = (amount) => moneyText(sums.currency, cents(amount));
  const onScreen = "The answer from their Daily is on the screen.";
  const answer = (message) => say(message, onScreen);

  if (asksForInsight(text)) {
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

  // Two months side by side: "compare November and December".
  // A month said without its year is the latest one there has been, or in the year said once for both.
  const [thisYear, thisMonth] = today.split("-").map(Number);
  const dated = [...text.matchAll(new RegExp(`\\b(${MONTHS.join("|")})\\b(?:,?\\s+(20\\d\\d)\\b)?`, "gi"))].map((m) => ({ month: MONTHS.indexOf(m[1].toLowerCase()) + 1, year: Number(m[2]) || 0 }));
  const onlyYear = new Set(dated.map((x) => x.year).filter(Boolean)).size === 1 && dated.at(-1).year;
  const months = [...new Map(dated.map(({ month, year }) => ({ month, year: year || onlyYear || (month > thisMonth ? thisYear - 1 : thisYear) })).map((x) => [`${x.year}-${x.month}`, x])).values()];
  if (months.length === 2 && /\b(?:compare|versus|vs\.?|against|than|and)\b/i.test(text)) {
    const sides = [...months].sort((a, b) => a.year - b.year || a.month - b.month).map(({ month, year }) => {
      const span = takeSpan(`in ${MONTHS[month - 1]} ${year}`, book, today);
      const { income: earned, expenses } = sums.totals(sums.entriesIn(span.span));
      return { month, year, name: `${capital(MONTHS[month - 1])} ${year}`, earned, expenses };
    });
    const [a, b] = sides;
    const earning = /\b(?:earn(?:ed)?|income|salary)\b/i.test(text);
    const [x, y] = earning ? [a.earned, b.earned] : [a.expenses, b.expenses];
    const gap = y - x;
    const verb = earning ? "earned" : "spent";
    // "Did I spend more in November than October?" wants a yes or a no first.
    const than = text.match(/^\W*(?:did|have|do|was|is)\b.*\b(more|less|higher|lower)\b/i);
    const ahead = a === sides.find((x) => x.month === months[0].month && x.year === months[0].year) ? x - y : y - x;
    const yes = than ? `${(/more|higher/i.test(than[1]) ? ahead > 0 : ahead < 0) ? "Yes" : "No"}. ` : "";
    return answer(`${yes}You ${verb} **${money(x)}** in ${a.name} and **${money(y)}** in ${b.name}${place}: ${gap === 0 ? "the same" : `${money(Math.abs(gap))} ${gap > 0 ? "more" : "less"} in ${b.name}`}.`);
  }

  if (WORTH.test(text) || /\b(?:balances?|wallets?|accounts?)\b/i.test(text)) {
    const all = sums.balances();
    // The person chooses which wallets count. The others are said apart and never added in.
    const line = (w) => `- **${w.name.replace(/\*/g, "")}:** ${moneyText(w.currency, cents(all.get(w.id) || 0))}`;
    const [counted, left] = [book.wallets.filter((w) => w.inNetWorth && (!w.archived || cents(all.get(w.id) || 0))), openWallets(book).filter((w) => !w.inNetWorth)];
    const outside = left.filter((w) => w.kind !== "other").reduce((sum, w) => sum + sums.convert(all.get(w.id) || 0, w.currency, sums.currency), 0);
    const apart = left.length ? `\n\nNot counted in net worth${Math.abs(outside) > 0.004 ? `, ${money(outside)} in all` : ""}:\n${left.map(line).join("\n")}` : "";
    return answer(`Your net worth${place} is **${money(sums.netWorth())}** today${left.length ? `, from the ${counted.length === 1 ? "wallet" : `${counted.length} wallets`} you count in it` : ""}:\n${counted.map(line).join("\n")}${apart}`);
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
    return answer(`Your Daily budget ${name}: **${money(now.left)}** left after fixed costs and savings${now.daysLeft > 0 ? `, or ${money(now.perDay)} a day` : ""}.\n${lines.slice(0, 8).map((x) => `- ${categoryOf(book, x.category)?.name ?? "Other"}: ${money(x.spent)} of ${money(x.planned)}, ${x.left < 0 ? `**${money(-x.left)} over**` : `${money(x.left)} left`}`).join("\n")}`);
  }

  const list = sums.entriesIn(span);
  // What it is about: "on groceries", "for the car", or a category's name anywhere.
  const words = tokens(rest);
  const says = (type) => ofType(book, type).some((c) => tokens(c.name).length > 0 && !/^(?:income|savings|other)$/i.test(c.name) && tokens(c.name).every((t) => words.includes(t)));
  const income = EARNS.test(rest) || (!/\b(?:spen[dt]\w*|paid|expens\w*|bought)\b/i.test(rest) && says("income") && !says("expense"));
  const kind = income ? "income" : "expense";
  const after = cleanLabel(rest.match(/\b(?:on|for|at)\s+(?!me\b)(.+)$/i)?.[1] || "").replace(/[?.!]+$/, "").trim();
  const inside = (label) => tokens(label).length > 0 && tokens(label).every((t) => words.includes(t));
  const category = namedCategory(book, after, ofType(book, kind)) || ofType(book, kind).filter((c) => inside(c.name) && !/^(?:income|savings|other)$/i.test(c.name)).sort((a, b) => b.name.length - a.name.length)[0];
  const group = !category && book.groups.find((g) => g.type === kind && g.type !== "income" && inside(g.name));
  const noted = !category && !group && tokens(after).length ? tokens(after) : null;
  const about = category || group || noted;
  const picked = list.filter((e) => (!about ? true : category ? e.category === category.id : group ? groupOf(book, e.category)?.id === group.id : noted.every((t) => tokens(e.note).includes(t))));
  const label = category?.name || group?.name || `“${after}”`;

  // Years or months side by side: "compare the last two years", "did I spend more this month than last month?"
  if (beside) {
    const only = about || income || /\b(?:spen[dt]\w*|paid|expens\w*|bought|cost)\b/i.test(rest);
    const fits = (e) => e.type === kind && (!about || (category ? e.category === category.id : group ? groupOf(book, e.category)?.id === group.id : noted.every((t) => tokens(e.note).includes(t))));
    const sides = beside.sides.map((side) => {
      const inside = sums.entriesIn(side.span);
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
    const topic = about ? label : income ? "What you earned" : only ? "What you spent" : "Your money";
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
      title: about ? label.replace(/["“”`\n]/g, "").slice(0, 40) : only ? topic : "Earned and spent", yLabel: sums.currency, years: sides.map((x) => (beside.of === "year" ? x.name.replace(/ so far$/, "") : `${capital(MONTHS[Number(x.span.end.slice(5, 7)) - 1]).slice(0, 3)} ${x.span.end.slice(2, 4)}`)),
      series: only ? [{ values: sides.map((x) => cents(x.sum)) }] : [{ values: sides.map((x) => cents(x.earned)) }, { kind: "line", values: sides.map((x) => cents(x.expenses)) }],
    });
    return { ...answer(`${yes}${topic} in Daily${place}:\n${sides.map(line).join("\n")}\n\n${end}\n\n${chart}${only ? "" : "\n\nBars show what you earned; the line shows what you spent."}`), years };
  }

  // "Which month did I get the highest dividends?" and "what do I spend a month?" look at whole months.
  const extreme = rest.match(/\b(highest|most|biggest|largest|best|top|lowest|least|smallest|cheapest)\b/i)?.[1];
  const whichMonth = extreme && /\b(?:which|what)\b(?:\s+\w+){0,2}\s+months?\b|\bmonths?\b.*\b(?:highest|most|biggest|largest|best|lowest|least|smallest)\b|\b(?:highest|biggest|largest|best|lowest|smallest)\s+(?:\w+\s+){0,2}months?\b/i.test(asked);
  const aMonth = !whichMonth && /\baverage\b|\b(?:a|per|each|every) month\b|\bmonthly\b/i.test(asked);
  if (whichMonth || aMonth) {
    const looked = takeSpan(text, book, today);
    const year = looked.assumed || looked.span.start.slice(0, 7) === looked.span.end.slice(0, 7) ? { ...takeSpan("this year", book, today) } : looked;
    const fits = (e) => e.type === kind && e.date <= today && (!about || (category ? e.category === category.id : group ? groupOf(book, e.category)?.id === group.id : noted.every((t) => tokens(e.note).includes(t))));
    const totals = new Map();
    // Months with nothing in them count from the first one Daily was used in.
    const from = book.entries.reduce((first, e) => (e.date < first ? e.date : first), today).slice(0, 7);
    for (let m = year.span.start.slice(0, 7) > from ? year.span.start.slice(0, 7) : from; m <= today.slice(0, 7) && m <= year.span.end.slice(0, 7); m = monthBack(m, -1)) totals.set(m, 0);
    for (const e of sums.entriesIn({ start: year.span.start, end: year.span.end < today ? year.span.end : today }).filter(fits)) totals.set(e.date.slice(0, 7), (totals.get(e.date.slice(0, 7)) || 0) + sums.worth(e));
    const named = about ? label.replace(/^\p{Lu}(?=\p{Ll})/u, (c) => c.toLowerCase()) : kind === "income" ? "income" : "spending";
    const found = [...totals].filter(([, n]) => n > 0);
    if (!found.length) return answer(`There is nothing for ${about ? label : "that"} in your Daily ${year.name}${place}.`);
    const month = (m) => `${capital(MONTHS[Number(m.slice(5)) - 1])} ${m.slice(0, 4)}`;
    const chart = totals.size > 1 ? `\n\n${xyChart({ title: "Month by month", years: [...totals.keys()].map((m) => `${capital(MONTHS[Number(m.slice(5)) - 1]).slice(0, 3)} ${m.slice(2, 4)}`), yLabel: sums.currency, series: [{ values: [...totals.values()] }] })}` : "";
    if (aMonth) {
      const all = [...totals.values()].reduce((a, b) => a + b, 0);
      return answer(`You ${income ? "earned" : "spent"} about **${money(all / totals.size)}** a month${about ? ` ${income ? "from" : "on"} ${label}` : ""} in Daily ${year.name}${place}: ${money(all)} over ${totals.size} month${totals.size === 1 ? "" : "s"}.${chart}`);
    }
    const low = /lowest|least|smallest|cheapest/i.test(extreme);
    const best = found.reduce((a, b) => ((low ? b[1] < a[1] : b[1] > a[1]) ? b : a));
    const ties = found.filter(([, n]) => cents(n) === cents(best[1])).map(([m]) => month(m));
    return answer(`Your ${low ? "lowest" : "highest"} ${named} ${year.name}${place} was in **${ties.slice(0, 3).join(" and ")}**: **${money(best[1])}**.${chart}`);
  }

  if (/\b(?:last|latest|recent|newest)\b/i.test(rest) || /\b(?:show|list)\b.*\b(?:transactions?|entries|expenses)\b/i.test(rest)) {
    const from = about ? book.entries.filter((e) => category ? e.category === category.id : picked.includes(e)) : book.entries;
    const said = /\b(?:last|latest|recent|newest)\b/i.test(rest);
    const only = /\b(?:purchases?|expenses?|spending)\b/i.test(rest) ? "expense" : /\bincome\b/i.test(rest) ? "income" : "";
    const within = (e) => (!only || e.type === only) && (spanAssumed || said || (e.date >= span.start && e.date <= span.end));
    if (!spanAssumed && !said && !from.some(within)) return answer(`There is nothing in your Daily ${name}.`);
    const recent = from.filter(within).map((e, n) => [e, n]).filter(([e]) => e.date <= today).sort(([a, i], [b, k]) => (a.date < b.date ? 1 : a.date > b.date ? -1 : k - i)).slice(0, Math.min(DETAILS_MAX, Number(digitsFromSpokenNumbers(rest).match(/\b(\d{1,2})\b/)?.[1]) || 6)).map(([e]) => e);
    return answer(recent.length ? `${spanAssumed || said ? `Your latest in Daily${place}` : `In your Daily ${name}`}:\n${recent.map((e) => `- ${describeDaily(book, e)}${e.type === "expense" ? "" : ` (${TYPES[e.type].toLowerCase()})`}`).join("\n")}` : `There is nothing in your Daily${place} yet.`);
  }
  if (/\b(?:biggest|largest|most expensive|highest)\b/i.test(rest)) {
    const top = picked.filter((e) => e.type === "expense").sort((a, b) => sums.worth(b) - sums.worth(a)).slice(0, 5);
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
  const heading = SAVES.test(rest) ? `You saved **${money(earned - expenses)}** in Daily ${name}: earned ${money(earned)}, spent ${money(expenses)}.` : income ? `You earned **${money(earned)}** in Daily ${name}.` : `You spent **${money(expenses)}** in Daily ${name}.`;
  // As the app counts it: what is left is income less spending. Money moved into savings or investing wallets is still yours.
  const aside = saved > 0 ? ` ${money(saved)} of that went into savings and investment wallets.` : "";
  const others = SAVES.test(rest) ? aside : income ? `Spent ${money(expenses)}, **${money(earned - expenses)}** left.${aside}` : earned ? `Earned ${money(earned)}, **${money(earned - expenses)}** left.${aside}` : saved ? `Saved ${money(saved)}.` : "";
  return answer(`${`${heading} ${others}`.trim()}\n${slices.slice(0, 5).map((s) => `- ${s.name}: ${money(s.amount)}`).join("\n")}${pie(income ? "Where your Daily income came from" : "Where your Daily money went", slices)}`);
}

const DETAILS_MAX = 30;
const plainWords = (text) => String(text).replace(/[*_`\n]/g, " ").replace(/\s+/g, " ").trim();

/**
 * The single transactions behind a total, newest first; or every category when nothing was named.
 * `year` is for a question about Family, where no time means the whole year.
 * @returns {null | { kind: "answer", message: string, spoken: string, named?: true }} null when nothing in this book fits
 */
export function readDetails(asked, { book: whole, today, rate, country: shown = "", year = "" }) {
  const several = countriesOf(whole).length > 1;
  const named = several ? takeCountry(asked, whole) : { country: "", rest: asked };
  const sums = dailySums(whole, rate, today, several ? named.country || shown : "");
  const { book } = sums;
  let when = takeSpan(named.rest, book, today);
  if (when.assumed && year) when = takeSpan(`in ${year}`, book, today);
  const rest = when.assumed || year ? takeSpan(named.rest, book, today).rest : when.rest;
  const kind = /\b(?:earn(?:ed)?|income|salary|receive[d]?|get paid|got paid)\b/i.test(rest) ? "income" : "expense";
  const words = tokens(rest);
  const inside = (label) => tokens(label).length > 0 && tokens(label).every((t) => words.includes(t));
  const longest = (list) => list.filter((x) => inside(x.name) && !/^(?:income|savings|other|expenses?)$/i.test(x.name)).sort((a, b) => b.name.length - a.name.length)[0];
  const after = cleanLabel(rest.match(/\b(?:on|for|at|from)\s+(?!me\b)(.+)$/i)?.[1] || "").replace(/[?.!]+$/, "").replace(/^(?:the|my|our)\s+/i, "").trim();
  const category = namedCategory(book, after, ofType(book, kind)) || longest(ofType(book, kind));
  const group = !category && longest(book.groups.filter((g) => g.type === kind));
  const noted = !category && !group && tokens(after).length ? tokens(after) : null;
  const fits = (e) => (category ? e.category === category.id : group ? groupOf(book, e.category)?.id === group.id : !noted || noted.every((t) => tokens(e.note).includes(t)));
  const list = sums.entriesIn(when.span).filter((e) => e.type === kind && fits(e)).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  if (!list.length) return null;
  const money = (amount) => moneyText(sums.currency, cents(amount));
  const total = list.reduce((sum, e) => sum + sums.worth(e), 0);
  const place = sums.country ? ` in ${countryName(sums.country)}` : "";
  const onScreen = "The breakdown from their Daily is on the screen.";
  if (!category && !group && !noted) {
    const parts = sums.slices(list, kind).flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount);
    return say(`Your Daily ${kind === "income" ? "income" : "spending"} ${when.name}${place}, by category:\n${parts.map((p) => `- **${plainWords(p.name)}:** ${money(p.amount)}`).join("\n")}\n- **Total:** ${money(total)}`, onScreen);
  }
  const label = plainWords(category?.name || group?.name || `“${after}”`);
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
export function readDaily(message, given) {
  const text = withoutName(String(message || ""));
  const writing = given.fields?.action || withoutCourtesies(text);
  const change = writing ? readChange(text, given) : null;
  return change || readQuestion(text, given) || say(DAILY_HELP, "Tell them a few things they can ask about their Daily.");
}
