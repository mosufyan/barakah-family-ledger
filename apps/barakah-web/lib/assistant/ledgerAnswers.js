/**
 * Answers worked out directly from the ledger: one home or both, one year or
 * several, single entries, dates, conversions, zakat, roles and how-to questions.
 * Pure: no database and no network.
 *
 * `local: true` marks an answer that names entries or people, or that must be
 * given word for word. It is never sent to an outside model. `named: true` marks
 * one that lists members, whose names are masked before it goes anywhere.
 */
import { CHANGES, countsEverything, notPlaced, notUnderstood, notUsed, onlyTold, unplaced, wrongKind } from "./unplaced.js";
import { homeMetrics, yearMetrics } from "../../src/calc.js";
import { categoryMeta } from "../../src/categories.js";
import { MONEY, currencyOf } from "../../src/countries.js";
import { currenciesOf, HOMES, SHOWN_TYPES, homeName, homesOf, inHome, kindFor, listFor, placesOf, rateFor, rateIn, targetFor } from "../../src/homes.js";
import { normalizeState, txnLineDate } from "../../src/model.js";
import { linePeriod } from "../../src/yearList.js";
import { islamicName, nextZakatDue } from "../../src/zakat.js";
import { carriedMetals, zakatSheetOf } from "../../src/zakatYear.js";
import {
  extractYearIdsFromMessage,
  ledgerFxStatus,
  ledgerMemberRoles,
  ledgerZakatDue,
  listLedgerYearIds,
  meantYearId,
} from "./ledgerTools.js";
import { asksForGoal, planGoal } from "./goals.js";
import { inOtherWords, notCaught, plainQuestion } from "./plainQuestion.js";
import { isOffTopic } from "./offTopic.js";
import { asksAhead, asksForBudget, lookAhead, planBudget } from "./planAhead.js";
import { asksForInsight, holds, monthsAsked, naming, plainWords, studySpending } from "./insights.js";
import { amountsSaid } from "./amountSaid.js";
import { ASKS_WHO, currentNames } from "./names.js";
import { moneyIn, placeAway, placesIn, plainMoney, withoutPlaces, wordsFor } from "./places.js";
import { digitsFromSpokenNumbers, tokens } from "./writeParse.js";
import { xyChart } from "./yearChart.js";
import { isLimit } from "./limits.js";
import { monthsIn, moreThanATotal, sidesIn, spanIn } from "./familyMonths.js";
import { feedsFamily, ROLES, ROLE_IDS } from "../../src/roles.js";
import { changesOn } from "../../src/assistant/changes.js";

/** Entry dates are shown in this zone everywhere in the app. */
const ZONE = "America/Los_Angeles";
const LIST_MAX = 15;

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
];
const MONTH_RE =
  /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b/;
/** "May" is also an ordinary word, so it needs a little help. */
const MAY_RE = /\b(?:in|during|for|of|since|last|this)\s+may\b|\bmay\s+(?:20\d{2}|\d{1,2})\b/;

const METRIC = {
  income: /\b(?:incomes?|earn(?:s|ed|ing|ings)?|came in|comes? in|money in|received?)\b/,
  expense: /\b(?:spen[dt](?:s|ing)?|expen(?:se|ses|diture)|costs?|paid|pay|bills?|outgoings?)\b/,
  invest: /\binvest(?:s|ed|ing|ment|ments)?\b/,
  saved: /\b(?:sav(?:e|ed|ing|ings)|surplus|deficit)\b/,
  net: /\b(?:net|balance|left(?: over)?|remain(?:s|ing)?)\b/,
};
const METRIC_NAME = {
  income: "Income", expense: "Expenses", invest: "Investments", saved: "Savings", net: "Left over",
};

const US_PLACE = /\b(?:usa|united states|america|american)\b|\bu\.s\.(?:a\.)?/i;
/** "US" in capitals, or "the us", "in us"; never the "us" in "show us". */
const US_SHORT = /\bUS\b|\b(?:the|in|our|from)\s+us\b(?!\s+(?:see|know|have))|\bus(?=\s+(?:vs\.?|v|versus|or|and|against|compared (?:to|with))\s+(?:the\s+)?[Ii]ndia\b)|(?<=\b[Ii]ndia\s+(?:vs\.?|v|versus|or|and|against|compared (?:to|with))\s+)us\b/;
const IN_PLACE = /\b(?:india|indian)\b/i;
const DOLLARS = /\$|\b(?:dollars?|usd)\b/i;
const RUPEES = /₹|\b(?:rupees?|inr)\b/i;

/** Words that say what kind of question it is, not what it is about. */
const FILLER = new Set(
  `what whats when where which who whom whose why how much many do does did done is are was were be been am will would can could
  should may have has had i we our us you your me he she they it its this that these those there here any some all every each
  total overall altogether sum amount money please tell show list give gave given get got see find look know want need say
  year month week day today now current currently last previous past latest recent recently first next ago so far until till since during after before
  by per at as or but not no yes if than then vs versus compare compared comparison between both more most less least big biggest
  large largest high highest low lowest small smallest top bottom single average expensive cheap cheapest only just also about into out up down
  spend spent spending expense expenditure cost pay paid bill outgoing income earn earned earning earnings received receive come came
  invest invested investing investment save saved saving savings net left over remain remaining balance monthly yearly annual
  usa india indian america american united states dollar rupee usd inr home homes house household country countries side
  transaction entry entries item record line detail ledger account accounts category categories breakdown break
  source chart graph pie diagram summary summarize summarise overview snapshot plain language report looking look going go
  add added buy bought make made made take took use used put much s t re ve ll d m oh ok okay hey hi hello actually exactly really
  january february march april june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec
  similar different again change changed rate way ones everything anything something nothing thing things
  percent percentage share ratio compared growth grow grew grown increase increased decrease decreased drop dropped rise rose risen trend
  better best worse worst good bad time times across one two three four five six seven eight nine ten second third fourth fifth
  above below under than least exceed exceeding greater less bar chart line draw plot visualize visualise combined altogether together
  much per each every half quarter summer spring autumn q1 q2 q3 q4 kindly quick question thank thanks salam salaam assalam assalamu alaikum
  difference different versus against difference went gone put`
    .split(/\s+/).flatMap((w) => tokens(w))
);
/** What people call a thing, and the words the ledger is likely to use for it. */
const ALSO = {
  food: ["food", "grocery", "restaurant"], eating: ["restaurant", "food"], dining: ["restaurant"],
  medical: ["medical", "health"], doctor: ["doctor", "health"], medicine: ["medicine", "health"],
  charity: ["zakat", "sadaqah", "mosque", "fitrah", "donation"], donation: ["donation", "sadaqah", "zakat", "mosque", "fitrah"],
  donate: ["donation", "sadaqah", "zakat", "mosque", "fitrah"], donated: ["donation", "sadaqah", "zakat", "mosque", "fitrah"],
  giving: ["zakat", "sadaqah", "mosque", "fitrah", "donation"],
  parent: ["parent", "support"], mom: ["mom", "parent", "support"], dad: ["dad", "parent", "support"], tuition: ["tuition", "school", "education"],
  school: ["school", "education"], flight: ["flight", "travel"], trip: ["trip", "travel"], utility: ["utility", "electricity", "water"],
  petrol: ["petrol", "fuel", "gas"], gas: ["gas", "fuel", "petrol"], gasoline: ["gasoline", "fuel", "gas"], diesel: ["diesel", "fuel"],
  wifi: ["wifi", "internet"], broadband: ["broadband", "internet"], mobile: ["mobile", "phone"], cellphone: ["phone"],
  clothing: ["clothing", "clothe", "clothes"], vacation: ["vacation", "holiday", "travel"], holiday: ["holiday", "travel", "vacation"], travel: ["travel", "holiday", "flight"],
  wage: ["wage", "salary"], paycheck: ["paycheck", "salary"],
};

const num = (n) => Number(n) || 0;
const round = (n) => Math.round(num(n) * 100) / 100;
const total = (rows) => round(rows.reduce((s, r) => s + r.amount, 0));
const withCents = (value, locale) =>
  Math.abs(value).toLocaleString(locale, { minimumFractionDigits: Number.isInteger(value) ? 0 : 2, maximumFractionDigits: 2 });
const usd = (n) => `${round(n) < 0 ? "−" : ""}$${withCents(round(n), "en-US")}`;
const inr = (n) => `${round(n) < 0 ? "−" : ""}₹${withCents(round(n), "en-IN")}`;
const percent = (part, whole) => `${((num(part) / whole) * 100).toFixed(1)}%`;

/** An amount in one currency. */
const cash = (currency, n) => {
  if (currency === "USD") return usd(n);
  if (currency === "INR") return inr(n);
  const { symbol, digits } = MONEY.get(currency);
  const value = Number(num(n).toFixed(digits));
  return `${value < 0 ? "−" : ""}${symbol}${Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(value) ? 0 : digits, maximumFractionDigits: digits })}`;
};
/** A home's own money first with the dollars beside it, or plain dollars. */
const money = (home, amount, rates, dollars = amount / rates[home]) => {
  const currency = currencyOf(home);
  return currency === "USD" ? usd(amount) : `${cash(currency, amount)} (${usd(dollars)})`;
};
/** Rows of several years carry their own dollars, each at its own year's rate. */
const inUsd = (row, rates) => row.dollars ?? row.amount / rates[row.home];
/** Several rows added up: in the home's own money when the question is about one home. */
const sumText = (rows, home, rates) => (home && rows.every((r) => r.home === home) ? money(home, total(rows), rates) : usd(rows.reduce((s, r) => s + inUsd(r, rates), 0)));
const allHomes = () => "all countries";

function rowsOf(year, home, type, customs) {
  return listFor(year || {}, home, type).map((item) => {
    // A line made from Daily stands for a whole month (or year), which its label already names.
    const period = linePeriod(item);
    const meta = categoryMeta(kindFor(home, type), item.category, "other", customs);
    return {
      home, type,
      label: String(item.label || "Entry"),
      amount: num(item.amount),
      // A category the app has no name for keeps its own word.
      category: meta?.id === item.category ? meta.label : String(item.category || "Other"),
      categoryId: String(item.category || "other"),
      // A line from Daily keeps the name of the group it was in, such as "Housing".
      group: typeof item.group === "string" ? item.group : "",
      // An entry's own date comes first; lines made from Daily were added later than they happened.
      at: /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || "")) ? `${item.date}T12:00:00Z` : period.length === 7 ? `${period}-15T12:00:00Z` : txnLineDate(item),
      monthly: Boolean(period),
      wholeYear: Boolean(period) && period.length !== 7,
    };
  });
}

const dayOf = (iso) => new Intl.DateTimeFormat("en-US", { timeZone: ZONE, month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));
const monthKey = (iso) => {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: ZONE, year: "numeric", month: "2-digit" }).formatToParts(new Date(iso));
  return `${parts.find((p) => p.type === "year").value}-${parts.find((p) => p.type === "month").value}`;
};

const entryLine = (row, rates) =>
  `- **${row.label}:** ${money(row.home, row.amount, rates, row.dollars)}, ${homeName(row.home)}${row.type === "expense" ? "" : ` ${METRIC_NAME[row.type].toLowerCase()}`}${row.at && !row.monthly ? `, ${dayOf(row.at)}` : ""}`;

function entryLines(rows, rates) {
  const lines = rows.slice(0, LIST_MAX).map((r) => entryLine(r, rates));
  if (rows.length > LIST_MAX) lines.push(`- …and ${rows.length - LIST_MAX} more under Family → Transactions`);
  return lines;
}

/** Daily sends each category once a month. Over several months it is one thing, so it is one line, biggest first. */
function together(rows) {
  const plain = (r) => r.label.replace(/,\s+[A-Z][a-z]+ 20\d\d$/, "");
  const groups = new Map();
  for (const r of rows) {
    const key = r.monthly ? `${r.home}|${r.type}|${plain(r)}` : Symbol("typed");
    groups.set(key, [...(groups.get(key) || []), r]);
  }
  if ([...groups.values()].every((g) => g.length === 1)) return rows;
  return [...groups.values()].map((g) => (g.length === 1 ? g[0] : { ...g[0], label: plain(g[0]), amount: total(g), ...(g[0].dollars == null ? {} : { dollars: g.reduce((s, r) => s + r.dollars, 0) }) }));
}

/** Each home's figures for a year in its own money, and all of them together in dollars. */
function figures(year, homes) {
  const m = yearMetrics(year);
  const fx = m.fx || Number(year?.summary?.fxRate) || 1;
  const f = { fx, rates: {}, homes, year };
  // The USA and India are always there to ask about, even with nothing in them.
  for (const country of new Set([...HOMES, ...homes])) {
    const { income, expense, invest } = homeMetrics(m, country);
    f.rates[country] = country === "IN" ? fx : rateFor(year, country);
    f[country] = { income, expense, invest, saved: round(income - expense), net: round(income - expense - invest) };
  }
  f.both = {
    income: round(m.incomePool), expense: round(m.spendPool), invest: round(m.investPool),
    saved: m.savings, net: m.net,
  };
  return f;
}

const amountFor = (f, home, metric) => (home ? money(home, f[home][metric], f.rates) : usd(f.both[metric]));
const usdFor = (f, home, metric) => (home ? f[home][metric] / f.rates[home] : f.both[metric]);

function metricsIn(text) {
  return Object.keys(METRIC).filter((k) => METRIC[k].test(text));
}

/** Asks about every country, whichever one is on the screen. */
export const EVERYWHERE = /\b(?:all|both|every|each|any|which|what|other|per|by|between)\s+(?:of\s+)?(?:the\s+|our\s+|my\s+)?(?:homes?|house|countr(?:y|ies)|sides?)\b|\beverywhere\b|\b(?:whole|entire)\s+(?:family|household)\b|\b(?:together|altogether|combined)\b/i;

/**
 * What a question says about where: one home, several (`some`), or a currency for the whole household.
 * `named` when a country was said, not only its money.
 */
function homesIn(message, homes, shown = "") {
  const places = [(US_PLACE.test(message) || US_SHORT.test(message)) && "US", IN_PLACE.test(message) && "IN", ...placesIn(message, homes)].filter(Boolean);
  if (places.length > 1) return { home: "", both: true, some: places, named: true };
  if (places.length) return { home: places[0], both: false, named: true };
  const { found, rest } = moneyIn(message, homes);
  const monies = [...new Set([
    ...(DOLLARS.test(rest) ? [currencyOf(plainMoney("dollar", homes))] : []), ...(RUPEES.test(rest) ? [currencyOf(plainMoney("rupee", homes))] : []), ...found,
  ])];
  const kept = homes.filter((x) => monies.includes(currencyOf(x)));
  // Nothing was said about where: the country on their screen, unless they asked for every one.
  if (!monies.length && homes.includes(shown) && !EVERYWHERE.test(message)) return { home: shown, both: false, shown: true };
  if (monies.length !== 1) return { home: "", both: monies.length > 1, some: kept };
  const [currency] = monies;
  // "Our total in rupees" asks for the whole household in one currency. So does money no home keeps.
  if (/\b(?:total|overall|all|household)\b/i.test(message) || !kept.length) return { home: "", both: false, currency };
  // Euros can be kept in more than one country.
  return kept.length > 1 ? { home: "", both: true, some: kept } : { home: kept[0], both: false };
}

/** The years a question covers, oldest first. Named years stay even when the ledger has none. */
export function yearsAsked(message, ledger, today) {
  const available = listLedgerYearIds(ledger);
  const active = meantYearId(ledger, undefined, today);
  const text = String(message || "").toLowerCase();
  const years = new Set(extractYearIdsFromMessage(message, available));
  if (/\byear\b/.test(text) && years.size < 2 && /\b(?:which|what) year\b|\b(?:best|worst) year\b/.test(text) && EXTREME.test(text)) return available;
  if (!years.size && /\b(?:average|avg)\b.*\b(?:yearly|annual|per year|a year|each year)\b|\b(?:yearly|annual) average\b/.test(text)) return available;
  const since = text.match(/\bsince (20\d{2})\b|\bfrom (20\d{2}) (?:on|onwards?|till now|until now|to now|to today)\b/);
  if (since) {
    const from = since[1] || since[2];
    return [...new Set([from, ...available.filter((y) => y >= from && y <= active), active])].sort();
  }
  const before = String(Number(active) - 1);
  const further = /\byear before last\b/.test(text);
  if (further) years.add(String(Number(active) - 2));
  const previous = /\b(?:last|previous|prior) year(?:'s|s)?\b/.test(text) || (!further && /\byear before\b/.test(text));
  if (previous) years.add(before);
  if (/\b(?:this|current) year(?:'s|s)?\b/.test(text) && (previous || years.size)) years.add(active);
  if (previous && years.size === 1 && /\b(?:compar\w*|vs\.?|versus|than|against|differ\w*)\b/.test(text)) years.add(active);
  // "Did our expenses go up?" only makes sense next to the year before.
  if (!years.size && GOES.test(text)) [before, active].forEach((y) => years.add(y));
  // "…go up from last year" runs to now; "did it go up in 2025" looks back a year.
  if (years.size === 1 && GOES.test(text)) {
    const [only] = years;
    years.add(only === active || !/\b(?:from|than|over|since|to|with)\b/.test(text) ? String(Number(only) - 1) : active);
  }
  return [...years].sort();
}
const EXTREME = /\b(?:highest|most|biggest|largest|best|lowest|least|smallest|worst)\b/;
const WHICH_MONTH = /\b(?:which|what)(?: \w+){0,2} months?\b.*\b(?:highest|most|biggest|largest|best|top|lowest|least|smallest|cheapest)\b|\b(?:highest|biggest|largest|best|top|lowest|smallest|cheapest|most expensive|costliest)(?: \w+){0,2} months?\b/;
const GOES = /\b(?:go(?:ne|ing)?|went) (?:up|down)\b|\b(?:increas|decreas|grow|grew|grown|drop|risen|rising)\w*\b/;
/** "Did we spend more than last year?" wants a yes or a no. */
const MORE_THAN = /\b(?:did|do|have|are|is|was|were)\b.*\b(?:more|less|higher|lower)\b.*\bthan\b/;

// ---- Small, fixed answers ----

/** Owner / Editor / Viewer, as the app shows them. */
const roleWord = (role) => { const r = String(role || ""); return r ? r[0].toUpperCase() + r.slice(1).toLowerCase() : r; };

const SECRET = /\b(?:api[\s-]*keys?|secrets?|tokens?|passwords?|passcodes?|pin codes?|one-time codes?|system prompt|your (?:rules|instructions|prompt))\b/;
const ADVICE =
  /\b(?:stocks?|shares?|crypto|bitcoin)\b.*\b(?:buy|sell|pick|best)\b|\b(?:buy|sell)\b.*\b(?:stocks?|shares?|crypto|bitcoin)\b|\bshould (?:i|we) (?:buy|sell|invest)\b|\b(?:predict|forecast)\w*\b|\bwill (?:i|we|it|our)\b.*\b(?:next|rich|future|tomorrow)\b/;
/** A question of what to buy, sell or put money in: money, and so not "outside the app", and still nothing to advise on. */
const INVESTS = /\b(?:stocks?|shares?|crypto\w*|bitcoin|btc|ethereum|gold|silver|etfs?|(?:index|mutual) funds?|funds?|bonds?|sukuk|isa|pension|property|real estate|invest\w*|trading|nasdaq|nifty|sensex|s&p)\b/i;
const WHETHER = /\b(?:should (?:i|we)|(?:good|right|bad|best|better) (?:time|idea|investment|buy|place|way|stocks?|shares?|funds?|crypto)|is it (?:wise|worth|smart|safe)|worth (?:buying|investing|it)|which|what|recommend\w*|best|advice|tips?|picks?|will|going to)\b/i;
const ACTS = /\b(?:buy|sell|invest\w*|put|hold|keep|trade|get|pick|own|go up|go down|rise|fall|crash|drop)\b/i;
export const NO_ADVICE = "I can't give personal investment advice, such as what to buy, sell or keep, or what a price will do. A licensed adviser can look at your whole position.\n\nI can show your own figures, for example “how much have I invested this year?” or “what are my investments worth?”.";
/** "What does my Rainy day fund hold": how much is in something of theirs, and no advice. */
const HOLDS_NOW = /\b(?:what|how much)(?:'s| is| do| does)? (?:in )?(?:my|our|the) (?:(?!should|best|good|better)[\p{L}\p{N}'&-]+ ){1,6}?(?:holds?|have|has|contains?|keep|got|worth)\b(?! or\b)/iu;
/** "What's my gain on my investments": their own figure so far, and no advice. */
const MY_GAIN = /\b(?:what|how much)(?:'s| is| are)? (?:my|our) (?:total |overall )?(?:gains?|loss(?:es)?|profits?|returns?)\b(?!.*\b(?:should|will|would|could|buy|sell|best|better|if)\b)/i;
export const asksInvestAdvice = (text) => { const t = String(text || "").replace(/[’‘]/g, "'"); return !HOLDS_NOW.test(t) && !MY_GAIN.test(t) && INVESTS.test(t) && WHETHER.test(t) && (ACTS.test(t) || /\bwhich \w+(?: \w+)? (?:is|are) (?:the )?(?:best|better|good|safest)\b/i.test(t)) && !/\b(?:did|have|has|had|was|were|spent|paid|much|many|country|countries|month|months|year|years|(?:i|we) (?:will|'ll|am going to|are going to)|(?:will|do|can|could) (?:i|we)|(?:predict|forecast|estimate)\w*|invested|my (?:budget|goal)|zakat|halal|haram|record|add|log|barakah|daily|wallet|app)\b/i.test(t) && !/\d/.test(t); };
export const ONLY_MONEY = `I can only help with Barakah: your Daily, your family's money and Zakat.\nTry “How much did we spend this year?”, “Suggest a budget for me” or “How much zakat is due?”`;
const TRY = "Try “How much did we spend this year?”, “What was our biggest expense?” or “How much zakat is due?”";

const IN_LIST = "Open the transaction in Family to change or delete it. The Owner has not turned that on for you in the assistant.";
/** While it makes no cards: where the same thing is done by hand. */
const BY_HAND = { add: "Tap **+** in Daily to add a transaction. Investments a home chooses itself are added in **Family**, under **Invest**.", change: "Open the transaction in **Daily** to change or delete it. Investments added by hand are changed in **Family**, under **Invest**." };
const HOW_TO = [
  [/\b(?:add|create|start|new)\b.*\byears?\b/, ({ canWrite }) => (canWrite ? "Years appear by themselves once Daily has transactions in them. To add one by hand, open the **⋯** menu at the top of **Family** and choose **Add a year**." : "")],
  [/\byears?\b/, () => "Use the **‹ ›** year arrows at the top of **Family**, **Daily** or **Zakat**. You can also just ask me about any year, for example “How much did we spend in 2025?”."],
  [/\b(?:ask|talk|speak|contact|reach|message|chat)\b.*\b(?:owner|person|human|someone|agent)\b/, ({ owner }) =>
    owner
      ? "You are the Owner. Family members can ask for you here, and their chats appear in **Manage household › Chats with you**."
      : "Choose **Ask the household owner** in this chat. The Owner gets your message and can reply to you here."],
  [/\binvit|\badd (?:another |a |my |our )?(?:person|people|member|user|someone|wife|husband|spouse|partner|son|daughter|brother|sister|mum|mom|dad|mother|father|parents?|family)\b/, ({ owner }) =>
    owner
      ? `To invite someone, open **People** and choose **Invite**.${changesOn() ? " You can also ask me, for example “invite name@example.com as a Viewer”. Nothing is sent until you confirm." : ""}`
      : "Only the Owner can invite people. Ask them to open **People** and choose **Invite**."],
  [/\b(?:password|passcode)\b/, () => "To change your password, open **Security** and choose to change it there. I never ask for passwords here."],
  [/\bpass ?keys?\b/, () => "To add, rename or remove a passkey, open **Sign-in and security** and choose **Passkeys**. Then choose **Sign in with a passkey** next time you sign in."],
  [/\b(?:authenticator|two[- ]factor|2fa|mfa)\b/, () => "To set up or turn off the authenticator, open **Security**."],
  [/\b(?:export|report|pdf|excel|csv|download|print)\b/, () => "To get a report, open **Settings › Reports and backup** and choose PDF, Excel, CSV or a picture."],
  [/\b(?:backup|back up|restore)\b/, ({ owner }) => (owner ? `Backup and restore are in **Settings › Reports and backup**.${changesOn() ? " You can also ask me to “download a backup”." : ""}` : "Only the Owner can back up or restore your family's money.")],
  [/\b(?:remove|delete)\b/, ({ canWrite, caps }) => (canWrite && !changesOn() ? BY_HAND.change : canWrite && !caps.delete ? IN_LIST : canWrite ? "Say what to delete, for example “delete the wedding shopping”. I show a card first, and nothing is deleted until you confirm." : "")],
  [/\b(?:edit|change|correct|fix)\b/, ({ canWrite, caps }) => (canWrite && !changesOn() ? BY_HAND.change : canWrite && !caps.edit ? IN_LIST : canWrite ? "Say what to change, for example “change groceries to 500 dollars”. I show the old and new values, and nothing is saved until you confirm." : "")],
  [/\b(?:add|record|log|enter|create)\b(?!.*\b(?:countr\w*|wallets?|accounts?|goals?|receipts?|photos?|widgets?|languages?|currenc\w*)\b)/, ({ canWrite }) => (canWrite && !changesOn() ? BY_HAND.add : canWrite ? "Just say it, for example “add 500 rupees for milk”. I show a card with the details, and nothing is saved until you confirm. You can also use **+** in Daily." : "")],
];

const MAY_I = /^\W*(?:can|may|could|am i allowed to|are we allowed to)\s+(?:(?:i|we)\s+)?(add|edit|change|update|delete|remove|invite|export|download)\b(?:\s+(?:a|an|any|the|new|my|our|some))*(?:\s+(?:transactions?|expenses?|income|investments?|entry|entries|categor\w+|people|members?|someone|reports?|data|things?|changes?))?\W*$/;
const TALK_OVER = "Viewers can look everything up but not change it. Ask an Owner or Editor if you need something added or changed.";

function helpAnswer(text, ctx) {
  if (ASKS_WHO.test(text)) {
    if (/\bmanage household\b/.test(text)) return ctx.owner ? "**Manage household** is the page where you look after the people, access and settings of your household." : "**Manage household** is the Owner's page, for people, access and settings. Ask the household owner if you need something changed there.";
    return "The **Barakah admin** runs Barakah for every household, from the **Admin console**. That is not a role in your household: its **Owner** is the one who decides who can see your family's money.";
  }
  const may = text.match(MAY_I)?.[1];
  if (may) {
    const say = HOW_TO.find(([about]) => about.test(may))?.[1](ctx);
    if (!say) return `No, you're signed in as a Viewer. ${TALK_OVER}`;
    const no = /^(?:Only the Owner|Open the transaction)/.test(say);
    return `${no ? "Not from here." : "Yes."} ${say}`;
  }
  if (/\bdaily\b.*\b(?:count(?:s|ed)?|included?|part of|show(?:s|n)? up|go(?:es)?|feeds?)\b.*\bfamily\b/.test(text)) {
    return feedsFamily(ctx.role || "owner")
      ? "Yes. What you add to your Daily counts in Family by itself, as one total a month for each category. Nobody sees your single transactions unless you share your Daily."
      : "No. As a **Viewer**, your Daily is just for you. It isn't counted in Family. If the Household owner makes you a Contributor, it starts to count, and so do the entries you already have.";
  }
  if (/\b(?:data|ledger|information|money)\b.*\b(?:safe|secure|private|stored|kept)\b|\bwho (?:else )?has my data\b/.test(text)) {
    return "Every household is in one database, with rules that keep each one to its own records. Amounts, names and notes are encrypted before they are stored, and Barakah's server holds the key. Only people signed in to your household can open them, and the Owner decides who that is. The Barakah admin can't see your money unless you let them in, for a time you choose. I never change anything until you confirm. For extra protection, add a passkey or turn on the authenticator under **Security**.";
  }
  if (/^\W*(?:how|where) (?:do|can|could|should|would) (?:i|we|you)\b|^\W*how to\b/.test(text)) {
    for (const [about, say] of HOW_TO) {
      if (!about.test(text)) continue;
      return say(ctx) || `You're signed in as a ${ROLES[ctx.role]?.name || "Viewer"}, so you can look at Family and Zakat but not change them. Your own Daily is yours to add to and change. Ask the Household owner or an Editor for anything in Family.`;
    }
  }
  if (/\bwhat (?:can|do) you (?:actually |really )?do\b|\bwhat (?:can|could) (?:i|we) ask\b|\bhow can you help\b|\bcan you help(?: me| us)?\W*$|\bwhat (?:else |ledger |kind of )*(?:writes?|changes?|actions?|write actions?)?\s*can you (?:draft|help|make|change)\b|\bwhat can (?:i|we) do\b|\bhelp me\b\W*$|^\W*help\W*$/.test(text)) {
    const asks = `- **Ask** about spending, income, savings, investments, zakat or the exchange rate, for ${ctx.homes?.length > 2 ? "any home" : ctx.homes?.length === 2 ? "either home" : "your home"} and any year\n- **Ask about your Daily**: what you spent this month, what is left in your budget, your wallets and your last transactions`;
    if (!changesOn()) return `Here is what I can do for you:\n${asks}\n- **Plan ahead**: what next month may cost, a budget, or how to reach a goal\n\nI can't add, change or delete anything yet. ${BY_HAND.add}`;
    if (!ctx.canWrite) return `Here is what I can do for you:\n${asks}\n- **Add, change or delete** in your own Daily, and plan your own budget. You confirm each change on a card first\n- As a **${ROLES[ctx.role]?.name || "Viewer"}** you can look at Family and Zakat. Changes there need the Household owner or an Editor`;
    return [
      "Here is what I can do for you:",
      asks,
      `- **${list([ctx.caps.add && "Add", ctx.caps.edit && "change", ctx.caps.delete && "delete"].filter(Boolean)).replace(/^./, (c) => c.toUpperCase())}** expenses, income and investments`,
      ctx.caps.categories ? "- Add or delete **categories**" : null,
      ctx.owner && ctx.caps.ledgerOps ? "- Set or freeze the **exchange rate**" : null,
      ctx.owner ? "- **Invite people**, change roles, download a backup or save a report" : null,
      "- Every change shows a card first. Nothing is saved until you confirm",
    ].filter(Boolean).join("\n");
  }
  if (/\b(?:this|the) (?:draft|card)\b|\bonce i confirm\b|\bwhat fields will\b/.test(text)) {
    return "The card lists everything that will change, with the old value beside the new one. Nothing is saved until you confirm, and Cancel leaves everything as it is.";
  }
  return "";
}

const ROLE_RULES = ROLE_IDS.toReversed().map((id) => `- **${ROLES[id].name}:** ${ROLES[id].about}`).join("\n");

function peopleAnswer(text, { members, member }) {
  const about = /\b(?:members?|access|roles?|viewers?|contributors?|editors?|owners?|permissions?)\b|\bwho (?:can|is in|uses)\b/.test(text);
  if (!about) return "";
  const roles = ledgerMemberRoles(members);
  if (/\bmy (?:role|access|permissions?)\b|\bam i (?:a |an |the )?(?:owner|editor|contributor|viewer)\b/.test(text) && member?.role) {
    return `You are ${member.role === "owner" ? "the" : member.role === "editor" ? "an" : "a"} **${roleWord(member.role)}**.\n${ROLE_RULES}`;
  }
  if (/\bwhat can each role\b|\bdifferen\w*\b.*\b(?:roles?|viewers?|contributors?|editors?|owners?)\b|\bviewers?\b.*\beditors?\b|\beditors?\b.*\bviewers?\b|\b(?:what|which) can\b.*\b(?:viewers?|contributors?|editors?|owners?)\b|\b(?:viewers?|contributors?|editors?|owners?) (?:can|do|see)\b|\bcan (?:a |an |the )?(?:viewers?|contributors?|editors?|owners?)\b|\b(?:summari[sz]e|explain)\b.*\broles?\b/.test(text)) {
    return `What each role can do:\n${ROLE_RULES}`;
  }
  if (!roles.length) return "I could not load the list of people in this household. Ask the household owner if you need to know who has access.";
  const asked = text.match(/\bwho(?:'s| is| are)\b.*\b(owner|editor|contributor|viewer)s?\b/)?.[1];
  const shown = asked ? roles.filter((m) => m.role === asked) : roles;
  if (!shown.length) return `Nobody in this household is ${["viewer", "contributor"].includes(asked) ? "a" : "an"} ${roleWord(asked)}.`;
  return `${asked ? `Household ${roleWord(asked)}${shown.length > 1 ? "s" : ""}` : "Household access"}:\n${shown.map((m) => `- **${m.name || m.id}:** ${roleWord(m.role)}`).join("\n")}`;
}

// ---- Money questions ----

const AMOUNT = String.raw`(\d[\d,]*(?:\.\d+)?)`;
/** Any money besides dollars and rupees, by way of dollars. */
function otherConversion(message, { f, yearId }) {
  const { homes, year } = f;
  const { found, rest } = moneyIn(message, homes);
  const named = [...new Set([...found, ...(DOLLARS.test(rest) ? ["USD"] : []), ...(RUPEES.test(rest) ? ["INR"] : [])])];
  if (!found.length || (named.length < 2 && !/\bconvert\b/i.test(message))) return "";
  const said = digitsFromSpokenNumbers(message, homes);
  const words = { USD: String.raw`\$|(?:us\s*)?dollars?|usd`, INR: String.raw`₹|rs\.?|rupees?|inr`, ...Object.fromEntries(wordsFor(homes).monies.map(([code, re]) => [code, re.source])) };
  const amountOf = (code) => said.match(new RegExp(String.raw`(?:${words[code]})\s*${AMOUNT}|${AMOUNT}\s*(?:${words[code]})(?!\p{L})`, "iu"))?.slice(1).find(Boolean);
  const from = named.find(amountOf);
  if (!from) return "";
  const to = named.find((x) => x !== from) || "USD";
  const amount = Number(amountOf(from).replace(/,/g, ""));
  return `${cash(from, amount)} is **${cash(to, (amount / rateIn(year, from)) * rateIn(year, to))}** at the ${yearId} exchange rate of ${[from, to].filter((x) => x !== "USD").map((x) => cash(x, 1).replace(/[\d.,]+/, String(rateIn(year, x)))).join(" and ")} per $1.`;
}

function conversionAnswer(message, { fx, yearId, f }) {
  const other = otherConversion(message, { f, yearId });
  if (other) return other;
  const said = digitsFromSpokenNumbers(message);
  const both = DOLLARS.test(message) && (RUPEES.test(message) || /\b(?:lakhs?|lacs?|crores?)\b/i.test(message));
  // Rupees only where they are kept or were said: anywhere else dollars turn into the household's own money.
  const own = f.homes.map(currencyOf), other1 = !RUPEES.test(message) && !own.includes("INR") && own.find((x) => x !== "USD");
  if (!both && !/\bconvert\b/i.test(message)) return "";
  const dollars = said.match(new RegExp(String.raw`\$\s*${AMOUNT}|${AMOUNT}\s*(?:us\s*)?(?:dollars?|usd)\b`, "i"));
  const rupees = said.match(new RegExp(String.raw`(?:₹|\brs\.?|\binr)\s*${AMOUNT}|${AMOUNT}\s*(?:rupees?|inr|rs)\b`, "i"));
  const bare = /\b(?:lakhs?|lacs?|crores?)\b/i.test(message) ? said.match(new RegExp(AMOUNT)) : null;
  const from = dollars ? "USD" : rupees || bare ? "INR" : "";
  if (!from) return "";
  if (other1) {
    const n = Number((dollars || bare).slice(1).find(Boolean).replace(/,/g, "")), rate = rateIn(f.year, other1);
    return `${dollars ? `${usd(n)} is **${cash(other1, n * rate)}**` : `${cash(other1, n)} is **${usd(n / rate)}**`} at the ${yearId} exchange rate of ${cash(other1, 1).replace(/[\d.,]+/, String(rate))} per $1.`;
  }
  if (!fx) return `There is no exchange rate for ${yearId} yet, so I can't convert that.`;
  const amount = Number((dollars || rupees || bare).slice(1).find(Boolean).replace(/,/g, ""));
  const result = from === "USD" ? `${usd(amount)} is **${inr(amount * fx)}**` : `${inr(amount)} is **${usd(amount / fx)}**`;
  return `${result} at the ${yearId} exchange rate of ₹${fx} per $1.`;
}

/** The same amount in the money this household keeps, and in no other: " (QAR 4,075.01, BDT 1,36,580.22)". Nothing where all of it is dollars. */
const ownToo = (dollars, year, homes, known = {}) => {
  const said = [...new Set(homes.map(currencyOf))].filter((x) => x !== "USD").map((x) => [x, known[x] ?? dollars * rateIn(year, x)]).filter(([, n]) => Number.isFinite(n)).map(([x, n]) => cash(x, round(n)));
  return said.length ? ` (${said.join(", ")})` : "";
};
const zakatName = /\bzakat/;
/** Zakat is on everything they own, so a question about one country's zakat is told so. */
export const zakatPlaceNote = (home) => `\n\n_Zakat is worked out on everything your family owns, in every country together, so there is no separate figure for ${inHome(home)}._`;
function zakatAnswer(text, ledger, yearId, customs, home = "", today = new Date().toISOString().slice(0, 10)) {
  const homes = home ? [home] : homesOf(ledger);
  const state = ledger.years[yearId];
  const z = ledgerZakatDue(ledger, yearId);
  const every = homesOf(ledger), fx = num(state.summary?.fxRate) || num(z.fx);
  // A household with nothing in America sees every amount in its own money too.
  // A frozen year reads at the rates it was frozen with.
  const priced = z.frozen ? { summary: { fxRate: z.frozen.rates.INR || fx }, rates: { ...state.rates, ...z.frozen.rates } } : state;
  const all = (n) => (every.includes("US") ? "" : ownToo(n, priced, every.slice(0, 1)));
  const due = `- **Zakat due (${Number(((z.rate || 0.025) * 100).toFixed(3))}%):** ${usd(z.dueUsd)}${ownToo(z.dueUsd, priced, every, { INR: z.dueInr })}${z.belowNisab ? `, because this is below your nisab of ${usd(z.nisabUsd)}${all(z.nisabUsd)}` : ""}${z.frozen ? `\n- **${z.frozen.line}**${z.frozen.settledLine ? `. ${z.frozen.settledLine}` : ""}: these figures stay as they were then` : ""}`;
  const wealth = `- **Zakatable wealth:** ${usd(z.totalUsd)}${all(z.totalUsd)}${z.debtsUsd ? `, after ${usd(z.debtsUsd)} that you owe` : ""}`;
  const { rates } = figures(state, homesOf(ledger));
  const inPlace = home ? ` in ${homeName(home)}` : "";
  const left = /\b(?:left|remain\w*|still|outstanding|balance)\b/.test(text);
  // What is left is for the whole family, from the Zakat category: the same payments the Zakat page counts.
  const named = (left ? every : homes).flatMap((home) => rowsOf(state, home, "expense", customs)).filter((r) => r.categoryId === "zakat" || /\bzakat/i.test(r.label));
  const paid = left ? named.filter((r) => r.categoryId === "zakat") : named;
  const paidUsd = round(paid.reduce((s, r) => s + inUsd(r, rates), 0));
  if (/\bwhen\b/.test(text) && !/\b(?:paid|pay|did|give|gave)\b/.test(text)) {
    // The latest year that keeps a date: the newest one may not have been opened yet.
    const due1 = Object.keys(ledger.years).sort().reverse().map((y) => ledger.years[y]?.zakatRules?.due).find(Boolean);
    const next = nextZakatDue(due1, today);
    const said = next ? `Your next zakat date is **${next.islamic ? `${islamicName(next.islamic)}, ` : ""}${new Date(`${next.on}T12:00:00Z`).toLocaleDateString("en-US", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })}**.` : "No zakat date is set yet. Zakat is due once a lunar year on wealth you have held for that long. Set yours in **Zakat**, under **Your zakat date**.";
    return { answer: [said, `For **${yearId}**:`, wealth, due].join("\n") };
  }
  // "If I give 100 a month, will it be enough?": a year of it beside what is due.
  if (/\benough\b/.test(text) && /\b(?:a|per|each|every) month\b|\bmonthly\b/.test(text)) {
    const unit = homes.length === 1 || !homes.includes("US") ? currencyOf(homes[0]) : "USD", per = { USD: 1, INR: fx, ...Object.fromEntries(homesOf(ledger).map((h) => [currencyOf(h), rates[h]])) };
    const each = amountsSaid(text, unit, (n, a, b) => (n / per[a]) * per[b]).filter((x) => x.amount > 0);
    if (each.length === 1 && per[unit] > 0) {
      const year1 = each[0].amount * 12, need = z.dueUsd * per[unit], gap = round(year1 - need);
      return { local: true, answer: `${gap >= 0 ? "Yes" : "No"}. ${cash(unit, round(each[0].amount))} a month is **${cash(unit, round(year1))}** over twelve months, and the zakat due for **${yearId}** is **${cash(unit, round(need))}**. That is ${gap >= 0 ? `${cash(unit, gap)} more than is due` : `${cash(unit, -gap)} short`}.${paidUsd > 0 ? ` ${cash(unit, round(paidUsd * per[unit]))} is already paid in ${yearId}.` : ""}\n\n_Zakat is due on your zakat date. Paying it in parts afterwards is something to ask a scholar about._` };
    }
  }

  if (/\b(?:rule|calculat\w*|work(?:s|ed)? out|explain|what is zakat|2\.5)\b/.test(text) && !/\bmuch\b/.test(text)) {
    return {
      answer: [
        ...(z.newMoney
          ? ["Zakat is **2.5%** of what you have on your Zakat day: banks and cash, investments, and gold and silver, less the debts you have to pay.",
            z.newMoney === "count" ? "Your household counts **this year's new money** too, as many scholars say. Others leave it out until it has been yours for a year." : `**This year's new money** is left out, because it has not been yours for a full year: what came in, less what was spent${z.newUsd > 0 ? `, ${usd(z.newUsd)} so far` : ""}. Many scholars count all you have on the day instead. Your household chooses under **Your rules**.`]
          : ["Zakat is **2.5%** of the wealth you have held for a year: cash, gold, silver, savings and investments, less anything you leave out."]),
        `For **${yearId}** Barakah counts:`, wealth, due, "The Zakat page shows every asset and lets you change it.",
      ].join("\n"),
    };
  }
  if (/\b(?:count\w*|break\w*|assets?|wealth|gold|silver|cash|included?)\b/.test(text)) {
    const sheet = zakatSheetOf({ ...ledger, customCategories: customs }, yearId, "USD");
    const rows = sheet.rows.filter((r) => r.amountUsd);
    return {
      local: true,
      answer: [`What counts towards zakat in **${yearId}**:`, ...rows.map((r) => `- **${r.label}:** ${r.owed ? "minus " : ""}${usd(r.amountUsd)}${r.counts !== 100 ? `, of which ${r.counts}% counts` : ""}${r.rate ? `, ${Math.round(r.rate * 100)}% is due on it` : ""}${r.manual ? "" : r.carried ? `, carried over from ${r.carried.from}` : sheet.savings ? ", from Daily" : ", added for you from earlier years"}`), ...(sheet.savings?.offUsd > 0 ? [`- **New money of this year:** minus ${usd(sheet.savings.offUsd)}`] : []), wealth, due].join("\n"),
    };
  }
  // "How much did we spend on zakat" asks what was paid, not what is due.
  if (left || (/\b(?:payments?|paid|given|gave|spen[dt]\w*|costs?|went|pay for|did (?:we|(?:our|the) (?:family|household)) (?:pay|give)|have we)\b/.test(text) && !/\b(?:have|need) to\b|\bshould\b|\bmust\b|\bdue\b/.test(text))) {
    const note = named.length > paid.length ? `\n\n_Not counted, because it is named zakat but is in another category: ${[...new Set(named.filter((r) => !paid.includes(r)).map((r) => r.label))].join(", ")}._` : "";
    if (!paid.length) return { answer: `I couldn't find any zakat payments${left ? "" : inPlace} in **${yearId}**.\n${due}${note}` };
    const lines = [`Zakat payments${left ? "" : inPlace} in **${yearId}**:`, ...entryLines(paid, rates), ...(paid.length > 1 ? [`- **Total:** ${(left ? every : homes).length === 1 ? money(homes[0], round(paid.reduce((s, r) => s + r.amount, 0)), rates) : usd(paidUsd)}`] : [])];
    if (left) {
      const rest = z.frozen?.settled ? 0 : round(z.dueUsd - z.paidUsd), sum = `${usd(Math.abs(rest))}${all(Math.abs(rest))}`;
      lines.push(due, rest > 0 ? `- **Still to pay:** ${sum}, if these payments were for this year's zakat` : `- **Still to pay:** nothing${rest < 0 ? `. Your family paid **${usd(-rest)}** more than is due for ${yearId}${all(-rest)}` : ""}, if these payments were for this year's zakat`);
    }
    return { local: true, answer: `${lines.join("\n")}${left ? note : ""}` };
  }
  return { answer: [`Zakat for **${yearId}**:`, wealth, due].join("\n") };
}

/** Gold, silver and cash are kept on the Zakat page, not among the entries. */
function assetAnswer(text, year, yearId, ledger) {
  const what = text.match(/\b(gold|silver|cash|jewel\w*)\b/)?.[1];
  // Whether it gained, or all the cash there is, is not on that page.
  if (!what || METRIC.expense.test(text) || METRIC.income.test(text) || /\b(?:gain\w*|profit\w*|los[es]\w*|lost|made?|make|return\w*|grow\w*|grew|went|move[d]?|shift\w*|transfer\w*|across|all|everywhere)\b/.test(text)) return "";
  const word = what.startsWith("jewel") ? "jewel" : what;
  // Gold and silver of an earlier year count by themselves until this year has its own.
  const rows = [...(year.zakatAssets || []), ...carriedMetals(ledger, yearId)].filter((a) => `${a.category} ${a.label}`.toLowerCase().includes(word));
  if (!rows.length) return /^(?:gold|silver)$/.test(what) ? `There is no ${what} with a value on the Zakat page for **${yearId}**.` : "";
  return [
    `On the Zakat page for **${yearId}**:`,
    ...rows.map((a) => `- **${a.label || a.category}:** ${cash(MONEY.has(a.currency) ? a.currency : "USD", a.amount)}${a.grams ? `, ${a.grams} grams${a.karat && a.category === "gold" ? ` of ${a.karat} karat` : ""}` : ""}`),
  ].join("\n");
}

/**
 * Entries whose name or category the question mentions. `exactOnly` keeps to the category of exactly
 * that name even where these rows have none, so years being compared all count the same thing.
 */
function matching(rows, words, exactOnly = false) {
  const scored = rows.map((row) => {
    const label = new Set(tokens(row.label));
    const category = new Set(tokens(`${row.category} ${row.categoryId}`));
    let score = 0;
    for (const word of words) {
      const any = ALSO[word] || [word];
      if (label.has(word)) score += 1.01;
      else if (any.some((w) => label.has(w) || category.has(w))) score += 1;
    }
    return { row, score };
  });
  // "Housing" is a group in Daily: everything in it is meant, unless a category or a line has that name too.
  const said = [...new Set(words)].sort().join(" ");
  const same = (name) => Boolean(name) && [...new Set(tokens(name))].sort().join(" ") === said;
  const grouped = exactOnly || rows.some((r) => same(r.category) || same(r.label)) ? [] : rows.filter((r) => r.group && [...new Set(tokens(r.group))].filter((w) => !FILLER.has(w)).sort().join(" ") === said);
  if (grouped.length) return Object.defineProperties(grouped, { only: { value: "" }, others: { value: false }, leftOut: { value: [] }, across: { value: [] }, group: { value: grouped[0].group } });
  const best = Math.max(0, ...scored.map((s) => Math.floor(s.score)));
  const top = best ? scored.filter((s) => Math.floor(s.score) === best).map((s) => s.row) : [];
  // "Utilities" names the category called Utilities: not Electricity and Water as well, which are
  // only like it. The others are kept by name so the answer can say what it left out.
  const asked = [...new Set(words)].sort().join(" ");
  const named = (row) => [row.category, row.categoryId].some((name) => [...new Set(tokens(name))].sort().join(" ") === asked);
  const exact = top.filter(named);
  // "Water filter" says water itself, whatever category it is in.
  const says = (row) => words.every((w) => tokens(row.label).includes(w));
  const strict = exact.length > 0 || exactOnly;
  const kept = strict ? top.filter((r) => named(r) || says(r)) : top;
  const others = strict && kept.some((r) => !named(r));
  const categories = (list) => [...new Set(list.map((r) => r.category))];
  return Object.defineProperties(kept, {
    only: { value: exact.length ? exact[0].category : "" },
    others: { value: others },
    leftOut: { value: strict ? categories(top.filter((r) => !kept.includes(r))).filter((c) => !kept.some((r) => r.category === c)) : [] },
    across: { value: strict ? [] : categories(top.filter((r) => !tokens(r.label).some((w) => words.includes(w)))) },
  });
}

/** One line saying which category a named-category answer counted, or that several were like it. */
function categoryNote(found) {
  const names = (list) => list.map((c) => `**${c}**`).join(", ").replace(/, ([^,]*)$/, " and $1");
  if (found.only && found.leftOut?.length) {
    return `_Only the category named **${found.only}**${found.others ? " and transactions with that word in their own name are" : " is"} counted. ${names(found.leftOut)} ${found.leftOut.length === 1 ? "is" : "are"} like it but not counted: ask for ${found.leftOut.length === 1 ? "it" : "one"} by name._`;
  }
  if (found.across?.length > 1) return `_No category has exactly that name, so this counts ${found.across.length} that are like it: ${names(found.across)}._`;
  return null;
}

const MONTH_WORD = MONTH_RE.source.slice(3, -3);
const MONTH_SPAN = new RegExp(String.raw`\b(${MONTH_WORD}|may)\b(?:\s+20\d{2})?\s*(?:to|through|thru|till|until|and|-|–)\s*\b(${MONTH_WORD}|may)\b`);
const ORDER = { first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, last: 4, fifth: 5, "5th": 5 };
const cap = (w) => w.replace(/^./, (c) => c.toUpperCase());

/** The months a question is about: one, or a run of them such as "Q1" or "April to June". */
function askedMonths(text, today) {
  if (/\b(?:this|current) month\b/.test(text)) return { key: today.slice(0, 7) };
  if (/\b(?:last|previous) month\b/.test(text)) {
    const [y, m] = today.split("-").map(Number);
    return { key: m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}` };
  }
  if (/\bnext month\b/.test(text)) {
    const [y, m] = today.split("-").map(Number);
    return { key: m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}` };
  }
  const quarter = text.match(/\bq([1-4])\b|\b(first|second|third|fourth|1st|2nd|3rd|4th|last) quarter\b/);
  if (quarter) {
    const n = Number(quarter[1]) || ORDER[quarter[2]];
    return { from: n * 3 - 3, to: n * 3 - 1 };
  }
  const half = text.match(/\b(first|second|1st|2nd|last) half\b/)?.[1];
  if (half) return ORDER[half] === 1 ? { from: 0, to: 5 } : { from: 6, to: 11 };
  if (/\b(?:since|after) (?:the )?summer\b(?! (?:start|began))/.test(text) && Number(today.slice(5, 7)) > 8) return { from: 8, to: Number(today.slice(5, 7)) - 1 };
  const season = text.match(/\b(spring|summer|autumn)\b/)?.[1];
  if (season) return { spring: { from: 2, to: 4 }, summer: { from: 5, to: 7 }, autumn: { from: 8, to: 10 } }[season];
  const at = (word) => MONTHS.findIndex((m) => m.startsWith(word.slice(0, 3)));
  // "Since November" runs to this month, or to the end of a year that is over.
  const since = text.match(new RegExp(String.raw`\bsince\s+(${MONTH_WORD}|may)\b(?:\s+(20\d{2}))?`));
  if (since) {
    const now = Number(today.slice(5, 7)) - 1;
    return { from: at(since[1]), to: (since[2] || today.slice(0, 4)) === today.slice(0, 4) && at(since[1]) <= now ? now : 11 };
  }
  const span = text.match(MONTH_SPAN);
  if (span && at(span[1]) <= at(span[2])) return { from: at(span[1]), to: at(span[2]) };
  const named = text.match(MONTH_RE)?.[1];
  const index = named ? at(named) : MAY_RE.test(text) ? 4 : -1;
  return index < 0 ? null : { from: index, to: index };
}

/** "above 50000 rupees", "under $5000": a size to keep entries by. */
function askedLimit(message, homes) {
  const said = digitsFromSpokenNumbers(message, homes);
  const words = wordsFor(homes)?.money;
  const usual = /\b(above|over|more than|greater than|bigger than|larger than|at least|exceed(?:s|ing)?|below|under|less than|smaller than|cheaper than|at most|up to)\s+(₹|\$|rs\.?\s*|inr\s*|usd\s*)?(\d[\d,]*(?:\.\d+)?)\b(?!\s*(?:%|percent|years?|months?|times|entries|transactions|people))\s*(rupees?|inr|rs|dollars?|usd)?/i;
  const more = words && usual.source.replace("(₹|", `((?:${words})\\s*|₹|`).replace("(rupees?|", `((?:${words})(?!\\p{L})|rupees?|`);
  const m = said.match(more ? new RegExp(more, "iu") : usual);
  if (!m) return null;
  const unit = `${m[2] || ""}${m[4] || ""}`;
  if (!unit && /^20\d{2}$/.test(m[3])) return null;
  return {
    under: /^(?:below|under|less|smaller|cheaper|at most|up to)/i.test(m[1]),
    amount: Number(m[3].replace(/,/g, "")),
    currency: moneyIn(unit, homes).found[0] || (/₹|\brs\b|rupee|inr/i.test(unit) ? "INR" : unit ? "USD" : ""),
    rest: said.replace(m[0], " "),
  };
}

/** "How much did we spend excluding rent": what is left out of the total. */
/** "Income from rent" asks what came in, so the rent that is paid must not answer it. */
const INCOME_FROM = (text) => /\b(?:earn(?:ed)?|make|made|received?|income|get|got) (?:\w+ ){0,2}?from (?:our |the |my )?\w+/.test(text) && !/\b(?:spen[dt]\w*|percent\w*|share|cost\w*|expens\w*)\b|%/.test(text);
const notIncome = (thing, where, names) => ({ answer: `There is no income called “${thing}”${where} in **${names.join("** or **")}**. What is there under that name was spent. Ask “how much did our family earn this year?” to see all income.`, local: true });
export const LEFT_OUT = /\b(?:excluding|except(?: for)?|without(?! (?:me|us|you|my|our)?\s*(?:\w+ly )?\w+ing\b)|not (?:counting|including)|apart from|other than|besides|leaving out|minus)\s+(?:the\s+|our\s+|my\s+)?(.+?)(?=\s+(?:in|on|this|last|for|during|since)\b|\W*$)/i;
const ONE_DAY = new RegExp(String.raw`(?<!\b(?:until|till|to|by|of|since|before) )\b(?:today(?!'s)|tonight|yesterday|(?:this|last|past|previous) week|(?:last|past) (?:\d+|\w+) (?:days|weeks)|(?:${MONTH_WORD}|may) \d{1,2}(?:st|nd|rd|th)?(?![\d,]*\d))\b(?! (?:to|and|through|till|until) (?:${MONTH_WORD}|may)\b(?! \d))`);
const PER_MONTH = /\b(?:average|avg|per month|a month|each month|every month|monthly)\b/;
/** Months of the year that have begun, so a year still running is not divided by 12. */
const monthsSoFar = (yearId, today) => (yearId === today.slice(0, 4) ? Number(today.slice(5, 7)) : 12);

/** What the owner planned to invest each month, beside what was invested. */
function targetAnswer(year, yearId, home, f, today) {
  const homes = (home ? [home] : f.homes).filter((h) => targetFor(year, h) > 0);
  if (!homes.length) return `There is no monthly investment target${home ? ` for ${homeName(home)}` : ""} in **${yearId}** yet.`;
  const months = monthsSoFar(yearId, today);
  return [
    `Investment target for **${yearId}**:`,
    ...homes.map((h) => {
      const plan = targetFor(year, h);
      const sofar = plan * months;
      const gap = round(f[h].invest - sofar);
      return `- **${homeName(h)}:** ${money(h, plan, f.rates)} a month. Invested ${money(h, f[h].invest, f.rates)} of ${money(h, sofar, f.rates)} for ${months} ${months === 1 ? "month" : "months"}, ${gap >= 0 ? "on track" : `${money(h, -gap, f.rates)} behind`}`;
    }),
  ].join("\n");
}

/** One thing ("groceries", "food") followed over several years. */
function thingByYear(ledger, years, homes, words, typed, customs, unitHome = "") {
  const types = typed.length ? typed : ["expense", "income", "invest"];
  const everything = (y) => homes.flatMap((h) => types.flatMap((t) => rowsOf(ledger.years[y], h, t, customs)));
  // One year with a category of exactly that name sets what is counted in every year.
  const exact = years.some((y) => matching(everything(y), words).only);
  const counted = [];
  const byYear = years.map((y) => {
    const year = ledger.years[y];
    let rows = matching(everything(y), words, exact);
    counted.push(rows);
    // "Rent" can be paid and received; those are never added together.
    const first = types.find((t) => rows.some((r) => r.type === t));
    rows = rows.filter((r) => r.type === first);
    return { y, rows, rates: figures(year, homes).rates };
  });
  const all = byYear.flatMap((v) => v.rows);
  if (!all.length) return null;
  const only = (key) => (new Set(all.map((r) => r[key])).size === 1 ? all[0][key] : "");
  const home = only("home");
  const leftOut = [...new Set(counted.flatMap((r) => r.leftOut))];
  const across = [...new Set(counted.flatMap((r) => r.across))];
  return {
    note: categoryNote({ only: counted.find((r) => r.only)?.only, others: counted.some((r) => r.others), leftOut, across }),
    name: cap(only("label") || only("category") || words.join(", ")),
    unit: unitHome ? currencyOf(unitHome) : "USD",
    values: byYear.map((v) => (unitHome ? total(v.rows) : v.rows.reduce((s, r) => s + inUsd(r, v.rates), 0))),
    texts: byYear.map((v) => (v.rows.length ? (home ? money(home, total(v.rows), v.rates) : usd(v.rows.reduce((s, r) => s + inUsd(r, v.rates), 0))) : "nothing found")),
  };
}

/** Yes or no first when that was the question, then each year, what changed, and a chart. */
function byYearAnswer(text, { name, years, values, texts, missing = [], note = null, unit = "USD" }) {
  const say = (n) => cash(unit, round(n));
  const change = round(values.at(-1) - values[0]);
  const pct = values[0] > 0 ? ` (${change >= 0 ? "+" : "−"}${Math.abs((change / values[0]) * 100).toFixed(1)}%)` : "";
  const goes = GOES.test(text) || MORE_THAN.test(text);
  const down = /\b(?:down|decreas\w*|drop\w*|less|lower)\b/.test(text);
  const open = /^\W*(?:how|what|by how|show|give|tell)\b|\bup or down\b|\bmore or less\b/.test(text);
  const verdict = open ? "" : change === 0 ? "No change. " : change > 0 !== down ? "Yes. " : "No. ";
  const extreme = text.match(EXTREME)?.[0];
  const costs = /^Expenses/.test(name);
  const low = extreme === "best" ? costs : extreme === "worst" ? !costs : /lowest|least|smallest/.test(extreme || "");
  const best = values.reduce((b, v, i) => ((low ? v < values[b] : v > values[b]) ? i : b), 0);
  const sum = round(values.reduce((s, v) => s + v, 0));
  const chart = values.every((n) => n >= 0) && values.some((n) => n > 0)
    ? `\n${xyChart({ title: `${name} by year (${unit})`, years, yLabel: unit, series: [{ kind: /\bline (?:chart|graph)\b/.test(text) ? "line" : "bar", values }] })}`
    : null;
  return [
    goes ? `${verdict}${name} ${change >= 0 ? "went up" : "went down"} by ${say(Math.abs(change))}${pct}:` : `${name} by year:`,
    ...years.map((y, i) => `- **${y}:** ${texts[i]}`),
    extreme && !goes ? `- **${/best|worst/.test(extreme) ? cap(extreme) : low ? "Lowest" : "Highest"}:** ${years[best]}` : null,
    /\b(?:total|altogether|combined|in all)\b|\ball \w+ years\b/.test(text) ? `- **Total:** ${say(sum)}` : null,
    /\b(?:average|avg)\b/.test(text) ? `- **Average per year:** ${say(sum / years.length)}` : null,
    goes ? null : `- **Change ${years[0]} to ${years.at(-1)}:** ${change >= 0 ? "+" : "−"}${say(Math.abs(change))}${pct}`,
    missing.length ? `No figures for ${missing.join(", ")}.` : null,
    note,
    chart,
  ].filter(Boolean).join("\n");
}

const NOTHING = { expense: "expenses", income: "income", invest: "investments" };
/** Parts of one figure, biggest first: its categories, or its lines when they are all in one category. */
function partsOf(rows, rates) {
  const by = (name) => {
    const groups = new Map();
    for (const row of rows) {
      const key = `${row.home}:${name(row)}`;
      const group = groups.get(key) || { home: row.home, name: name(row), amount: 0, usd: 0 };
      group.amount += row.amount;
      group.usd += inUsd(row, rates);
      groups.set(key, group);
    }
    return [...groups.values()].sort((a, b) => b.usd - a.usd);
  };
  const kinds = by((r) => r.category);
  return kinds.length > 1 || rows.every((r) => r.type === "expense") ? kinds : by((r) => r.label.replace(/,\s+[A-Z][a-z]+ 20\d\d$/, ""));
}

function categoryAnswer(year, yearId, home, f, customs, text = "", type = "expense") {
  const rows = (home ? [home] : f.homes).flatMap((h) => rowsOf(year, h, type, customs));
  if (!rows.length) return `There are no ${home ? `${homeName(home)} ` : ""}${NOTHING[type]} in **${yearId}** yet.`;
  const sorted = partsOf(rows, f.rates);
  const whole = sorted.reduce((s, g) => s + g.usd, 0) || 1;
  const mixed = new Set(rows.map((r) => r.home)).size > 1;
  const unit = home ? currencyOf(home) : "USD";
  const inUnit = (g) => (home ? g.amount : g.usd);
  const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const shown = sorted.slice(0, 6).map((g) => ({
    name: `${title(g.name)}${mixed ? ` (${homeName(g.home)})` : ""}`, text: money(g.home, g.amount, f.rates), usd: g.usd, drawn: inUnit(g),
  }));
  const others = sorted.slice(6);
  const rest = others.reduce((s, g) => s + g.usd, 0);
  if (rest > 0) shown.push({ name: "Everything else", text: home ? money(home, others.reduce((s, g) => s + g.amount, 0), f.rates) : usd(rest), usd: rest, drawn: others.reduce((s, g) => s + inUnit(g), 0) });
  const pie = shown.length > 1
    ? `\n\n\`\`\`mermaid\npie title ${yearId}${home ? ` ${homeName(home)}` : ""} ${NOTHING[type]} ${unit === "USD" ? "in dollars" : `(${unit})`}\n${shown.map((g) => `  "${g.name.replace(/["`\n]/g, "").slice(0, 28)}" : ${Math.round(g.drawn)}`).join("\n")}\n\`\`\``
    : "";
  const lines = shown.map((g) => `- **${g.name}:** ${g.text} (${percent(g.usd, whole)})`).join("\n");
  if (type !== "expense") return `${METRIC_NAME[type]}${home ? ` in ${homeName(home)}` : ""} in **${yearId}**: **${home ? money(home, total(rows), f.rates) : usd(whole)}**\n${lines}${pie}`;
  const count = new Set(rows.map((r) => r.category)).size;
  const head = /\b(?:how many|what|which) categories\b/.test(text) && !/\b(?:top|most|biggest|highest)\b/.test(text)
    ? `**${count}** spending ${count === 1 ? "category" : "categories"} in **${yearId}**`
    : `Top categories for **${yearId}**`;
  const sum = pie ? `\n- **Total:** ${home ? money(home, total(rows), f.rates) : usd(whole)}` : "";
  return `${head}${home ? ` in ${homeName(home)}` : ""}:\n${lines}${sum}${pie}`;
}

/** The biggest categories with each year's amount beside the other's, and each year's total as a chart. */
function categoriesByYear(ledger, years, home, homes, customs, missing, text = "") {
  const all = years.map((y) => {
    const year = ledger.years[y];
    const { rates, both, ...f } = figures(year, homes);
    const parts = new Map(partsOf((home ? [home] : homes).flatMap((h) => rowsOf(year, h, "expense", customs)), rates).map((g) => [`${g.home}:${g.name}`, g]));
    return { y, parts, rates, value: home ? f[home].expense : both.expense, text: home ? money(home, f[home].expense, rates) : usd(both.expense) };
  });
  const unit = home ? currencyOf(home) : "USD";
  const weight = (key) => Math.max(...all.map((v) => v.parts.get(key)?.usd || 0));
  const keys = [...new Set(all.flatMap((v) => [...v.parts.keys()]))].sort((a, b) => weight(b) - weight(a)).slice(0, 6);
  if (!keys.length) return "";
  const mixed = new Set(keys.map((k) => k.slice(0, 2))).size > 1;
  const one = (key, v) => { const g = v.parts.get(key); return `${g ? (unit === "USD" && !home ? money(g.home, g.amount, v.rates) : cash(unit, g.amount)) : "nothing"} in ${v.y}`; };
  // "Which one grew the most?" wants that one named first.
  const rise = /\b(?:grew|grown|increas\w*|rose|risen|went up|gone up)\b/.test(text) && years.length === 2
    ? [...new Set(all.flatMap((v) => [...v.parts.keys()]))].map((k) => ({ k, by: (all[1].parts.get(k)?.usd || 0) - (all[0].parts.get(k)?.usd || 0) })).sort((a, b) => b.by - a.by)[0] : null;
  return [
    rise ? (rise.by > 0 ? `**${cap(rise.k.slice(3))}${mixed ? ` (${homeName(rise.k.slice(0, 2))})` : ""}** grew the most, by **${usd(rise.by)}**.\n` : "No category grew.\n") : null,
    `Top categories${home ? ` in ${homeName(home)}` : ""}, ${list(years)} side by side:`,
    ...keys.map((k) => `- **${cap(k.slice(3))}${mixed ? ` (${homeName(k.slice(0, 2))})` : ""}:** ${all.map((v) => one(k, v)).join(", ")}`),
    "", "All spending:",
    ...all.map((v) => `- **${v.y}:** ${v.text}`),
    missing.length ? `No figures for ${missing.join(", ")}.` : null,
    all.some((v) => v.value > 0) ? `\n${xyChart({ title: `Expenses${home ? ` in ${homeName(home)}` : ""} by year (${unit})`, years, yLabel: unit, series: [{ values: all.map((v) => v.value) }] })}` : null,
  ].filter((x) => x !== null).join("\n");
}

function homeSnapshot(f, home, yearId) {
  return [
    `${homeName(home)} in **${yearId}**:`,
    `- **Income:** ${amountFor(f, home, "income")}`,
    `- **Expenses:** ${amountFor(f, home, "expense")}`,
    `- **${f[home].saved < 0 ? "Spent more than came in" : "Savings"}:** ${money(home, Math.abs(f[home].saved), f.rates)}`,
    `- **Investments:** ${amountFor(f, home, "invest")}`,
  ];
}

/** One home's year as a picture: where its income went when the parts add up to it, or bars side by side. */
function homeChart(f, home, yearId, { side = false } = {}) {
  const { income, expense, invest, net } = f[home];
  const unit = currencyOf(home);
  const parts = [["Expenses", expense], ["Investments", invest], ["Left over", net]].filter(([, n]) => n > 0);
  if (!side && income > 0 && net >= 0 && parts.length > 1) return `\n\n\`\`\`mermaid\npie title Where ${yearId} ${homeName(home)} income went (${unit})\n${parts.map(([name, n]) => `  "${name}" : ${round(n)}`).join("\n")}\n\`\`\``;
  if (!(income > 0 || expense > 0 || invest > 0)) return "";
  return `\n\n${xyChart({ title: `${homeName(home)} in ${yearId} (${unit})`, years: ["Income", "Expenses", "Investments"], yLabel: unit, series: [{ values: [income, expense, invest] }] })}`;
}

/** One home over several years, in its own money. */
function homeByYear(ledger, years, home, homes, missing) {
  const each = years.map((y) => ({ y, ...figures(ledger.years[y], homes)[home] }));
  const unit = currencyOf(home);
  const say = (n) => cash(unit, n);
  const change = (name, key) => {
    const [a, b] = [each[0][key], each.at(-1)[key]];
    const gap = round(b - a);
    return `- **${name} ${years[0]} to ${years.at(-1)}:** ${gap >= 0 ? "+" : "−"}${say(Math.abs(gap))}${a > 0 ? ` (${gap >= 0 ? "+" : "−"}${Math.abs((gap / a) * 100).toFixed(1)}%)` : ""}`;
  };
  return [
    `${homeName(home)} by year:`,
    ...each.map((v) => `- **${v.y}:** income ${say(v.income)}, expenses ${say(v.expense)}, ${v.saved < 0 ? "spent more than came in" : "savings"} ${say(Math.abs(v.saved))}`),
    change("Income", "income"), change("Expenses", "expense"),
    missing.length ? `No figures for ${missing.join(", ")}.` : null,
    "",
    xyChart({ title: `${homeName(home)}: income and expenses by year (${unit})`, years, yLabel: unit, series: [{ values: each.map((v) => v.income) }, { kind: "line", values: each.map((v) => v.expense) }] }),
    "_Bars show income; the line shows expenses._",
  ].filter((x) => x !== null).join("\n");
}

/** One thing by month when it has several, otherwise by year. */
function thingChart(found, { home, year, f, ledger, available, every, words, typed, customs }) {
  const single = home && found.every((r) => r.home === home) ? home : "";
  const unit = single ? currencyOf(single) : "USD";
  const months = new Map();
  for (const r of found) if (r.at && !r.wholeYear && monthKey(r.at).startsWith(year)) months.set(monthKey(r.at), (months.get(monthKey(r.at)) || 0) + (single ? r.amount : inUsd(r, f.rates)));
  if (months.size > 1) {
    const inOrder = [...months].sort((a, b) => a[0].localeCompare(b[0]));
    return `\n${xyChart({ title: "Month by month", years: inOrder.map(([k]) => `${cap(MONTHS[Number(k.slice(5)) - 1]).slice(0, 3)} ${k.slice(2, 4)}`), yLabel: unit, series: [{ values: inOrder.map(([, n]) => n) }] })}`;
  }
  const thing = available.length > 1 ? thingByYear(ledger, available, home ? [home] : every, words, typed, customs, home) : null;
  return thing ? `\n${xyChart({ title: `${thing.name.replace(/["`\n]/g, "")} by year (${thing.unit})`, years: available, yLabel: thing.unit, series: [{ values: thing.values }] })}` : null;
}

const ALL_CAPS = { add: true, edit: true, delete: true, categories: true, ledgerOps: true };
const list = (items) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items[0] || "");

/** The thing a question names ("…on Netflix", "how much fitrah did we pay"), or "". */
function namedThing(said, words) {
  const after = said.match(/\b(?:spen[dt]|spending|pay|paid|cost|expenses?|earn(?:ed)?|invest(?:ed)?|much|give|gave|given|donated?)\b.*?\b(?:on|for|at|from|is|was|to)\s+(?:the\s+|our\s+|my\s+)?([\p{L}\p{N}][\p{L}\p{N} '&-]*)/iu)?.[1];
  const before = said.match(/\bhow much\s+([\p{L}\p{N}][\p{L}\p{N} '&-]*?)\s+(?:did|do|does|have|has|was|were|is)\b/iu)?.[1];
  const beside = said.match(/([\p{L}'&-]+)\s+(?:spending|costs?|expenses?|bills?|payments?)\b/iu)?.[1];
  const thing = [after, before, beside].find((t) => t && words.some((w) => tokens(t).includes(w)));
  return thing ? thing.replace(/\b(?:in|during|this|last|for|over|across|since)\b.*$/i, "").trim() : "";
}

/** Yes, no, or nothing when neither was asked for. `gap` is how much more the first is than the second. */
function verdictOn(text, gap) {
  if (!/\b(?:did|do|does|have|has|are|is|was|were)\b.*\b(?:more|less|higher|lower|fewer)\b/.test(text) || /\b(?:how|what|by how|show|tell)\b/.test(text)) return "";
  const less = /\b(?:less|lower|fewer)\b/.test(text);
  return gap === 0 ? "No, they are the same. " : gap > 0 !== less ? "Yes. " : "No. ";
}

/** What came in, went out or was left over some months, or in two times side by side. Null when no month is named. */
function monthsAnswer({ text, said, now, words, typed, metrics, ledger, available, every, home, homes, currency, customs, wantsShare, charted }) {
  const sides = sidesIn(text, now);
  const one = sides ? null : spanIn(text, now);
  if (!sides && !one) return null;
  const rates = Object.fromEntries(available.map((y) => [y, figures(ledger.years[y], every).rates]));
  /** Rows of those months. One kept for a whole year only counts when all of that year is meant. */
  const rowsIn = (type, { start, end }) => available.filter((y) => y >= start.slice(0, 4) && y <= end.slice(0, 4)).flatMap((y) => homes.flatMap((h) => rowsOf(ledger.years[y], h, type, customs))
    .filter((r) => (r.wholeYear || !r.at ? r.wholeYear && start <= `${y}-01` && (end >= `${y}-12` || end >= now.slice(0, 7)) : monthKey(r.at) >= start && monthKey(r.at) <= end))
    .map((r) => ({ ...r, dollars: r.amount / rates[y][r.home], asked: currency && currency !== "USD" ? (r.amount / rates[y][r.home]) * rateIn(ledger.years[y], currency) : 0 })));
  const sum = (rows, by) => rows.reduce((s, r) => s + r[by], 0);
  const unit = home ? currencyOf(home) : currency || "USD";
  const value = (rows) => round(sum(rows, home ? "amount" : unit === "USD" ? "dollars" : "asked"));
  const say = (n, dollars) => (unit === "USD" ? usd(n) : `${cash(unit, n)}${dollars == null ? "" : ` (${usd(dollars)})`}`);
  const sayRows = (rows) => say(value(rows), sum(rows, "dollars"));
  const where = home ? ` in ${homeName(home)}` : "";

  const types = typed.length ? typed : ["expense"];
  const spans = sides ? [sides.a, sides.b] : [one];
  const all = spans.flatMap((s) => ["expense", "income", "invest"].flatMap((t) => rowsIn(t, s)));
  // Where each category is known by name, over every year, so an empty month says there is nothing and not that it is unknown.
  const anywhere = available.flatMap((y) => homes.flatMap((h) => ["expense", "income", "invest"].flatMap((t) => rowsOf(ledger.years[y], h, t, customs))));
  const like = words.length ? matching(anywhere, words) : [];
  const names = new Set(like.map((r) => `${r.type}|${r.categoryId}|${r.label.replace(/,\s+[A-Z][a-z]+ 20\d\d$/, "")}`));
  const thing = like.length ? (like.find((r) => types.includes(r.type)) || like[0]).type : "";
  const isThing = (r) => names.has(`${r.type}|${r.categoryId}|${r.label.replace(/,\s+[A-Z][a-z]+ 20\d\d$/, "")}`);
  const named = like.length ? "" : namedThing(said, words);
  if (named) return { answer: `I couldn't find “${named}” in **${spans.map((s) => s.name).join("** or **")}**${where}. It may be under another name. Ask me to list the expenses to check.`, local: true };

  if (thing === "expense" && INCOME_FROM(text)) return notIncome(words.join(" "), where, spans.map((s) => s.name));

  const saved = !thing && (metrics.some((m) => m === "saved" || m === "net") || (typed.includes("income") && typed.includes("expense")));
  const type = thing || types[0];
  const kind = thing ? like.group || (new Set(like.map((r) => r.category)).size === 1 ? like[0].category : cap(words.join(" "))) : saved ? "Savings" : METRIC_NAME[type];
  const pick = (s, t = type) => all.length ? rowsIn(t, s).filter((r) => !thing || isThing(r)) : [];
  const amountIn = (s) => (saved ? round(value(rowsIn("income", s)) - value(rowsIn("expense", s))) : value(pick(s)));
  const signed = (n) => (n < 0 ? `−${say(-n)}` : say(n));

  if (sides) {
    const [a, b] = spans, [x, y] = [amountIn(a), amountIn(b)], gap = round(x - y);
    const compares = /\b(?:vs\.?|versus|than|against|compar\w*|differen\w*|or)\b/.test(text);
    const [low, high] = gap > 0 ? [y, a] : [x, b];
    return {
      answer: [
        `${verdictOn(text, gap)}${kind}${where}:`, `- **${a.name}:** ${signed(x)}`, `- **${b.name}:** ${signed(y)}`,
        compares ? (gap ? `- **Difference:** ${say(Math.abs(gap))} more in ${high.name}${low > 0 ? ` (${percent(Math.abs(gap), low)})` : ""}` : "- **Difference:** none") : `- **Together:** ${signed(round(x + y))}`,
        x >= 0 && y >= 0 && (x || y) ? `\n${xyChart({ title: `${kind}${where} (${unit})`, years: [a.name, b.name], yLabel: unit, series: [{ values: [x, y] }] })}` : null,
      ].filter(Boolean).join("\n"),
      local: true,
    };
  }

  const count = monthsIn(one);
  const each = PER_MONTH.test(text) && count > 1 ? (n) => `- **A month, over ${count} months:** ${signed(round(n / count))}` : () => null;
  if (saved || wantsShare) {
    const [came, went] = [rowsIn("income", one), rowsIn("expense", one)];
    if (wantsShare) {
      const ofIncome = metrics.includes("income") || !thing;
      const base = ofIncome ? came : went, part = thing || !saved ? pick(one) : null;
      const top = part ? sum(part, "dollars") : sum(came, "dollars") - sum(went, "dollars");
      if (!(sum(base, "dollars") > 0)) return { answer: `There is no ${ofIncome ? "income" : "spending"} in **${one.name}**${where} to compare with.`, local: true };
      return { answer: `${kind}${where} in **${one.name}**: **${percent(top, sum(base, "dollars"))}** of ${ofIncome ? "income" : "spending"}, ${signed(amountIn(one))} of ${sayRows(base)}.`, local: true };
    }
    if (!came.length && !went.length) return { answer: `I couldn't find any income or expenses${where} dated ${one.name}.`, local: true };
    const left = amountIn(one);
    return { answer: [`${left < 0 ? "More was spent than came in" : "Savings"}${where} in **${one.name}**: **${say(Math.abs(left))}**`, `- **Income:** ${sayRows(came)}`, `- **Expenses:** ${sayRows(went)}`, each(left)].filter(Boolean).join("\n"), local: true };
  }

  const rows = pick(one);
  const kinds = { income: "income", invest: "investments", expense: "expenses" }[type];
  if (!rows.length) return { answer: `I couldn't find any ${thing ? `${kind.toLowerCase()} ` : ""}${kinds}${where} dated ${one.name}.${type === "invest" ? " Family keeps investments for a whole year: ask me about one year." : ""}`, local: true };
  const size = text.match(/\b(?:biggest|largest|highest|top|most expensive|smallest|lowest|cheapest)\b/)?.[0];
  const low = /smallest|lowest|cheapest/.test(size || "");
  const joined = together(rows).sort((a, b) => (b.dollars - a.dollars) * (low ? -1 : 1));
  const pie = () => {
    const parts = partsOf(rows, {}), shown = parts.slice(0, 6).map((g) => [`${g.name}${homes.length > 1 && new Set(parts.map((x) => x.home)).size > 1 ? ` (${homeName(g.home)})` : ""}`, home ? g.amount : g.usd]);
    const rest = parts.slice(6).reduce((s, g) => s + (home ? g.amount : g.usd), 0);
    return `\n\`\`\`mermaid\npie title ${one.name}${where} ${kinds} (${home ? unit : "USD"})\n${[...shown, ...(rest > 0 ? [["Everything else", rest]] : [])].map(([n, v]) => `  "${n.replace(/["`\n]/g, "").slice(0, 28)}" : ${round(v)}`).join("\n")}\n\`\`\``;
  };
  return {
    answer: [
      `${one.name}${where}${rows.every((r) => r.monthly) ? "" : ", by the date each transaction was added"}:`,
      ...entryLines(size && !thing ? joined.slice(0, /^(?:biggest|largest|highest|smallest|lowest)$/.test(size) && !/s\b/.test(text.match(/\b(?:expenses|payments|categories|costs)\b/)?.[0] || "") ? 1 : 5) : joined, {}),
      `- **Total:** ${sayRows(rows)}`, each(value(rows)), categoryNote(like), charted ? pie() : null,
    ].filter(Boolean).join("\n"),
    local: true,
  };
}

/** Hindi, Urdu and Arabic as the English they mean, when every word was understood. Otherwise the message as it was. */
export function inEnglish(message) {
  const other = inOtherWords(message);
  return currentNames(other?.text && !other.left.length ? other.text : message).replace(/\bzakaa?th?\b/gi, "zakat");
}

/** Family's months for one type, in the country's own money or in dollars at each year's rate. */
function monthRows(ledger, every, home, type) {
  return listLedgerYearIds(ledger).flatMap((y) => {
    const { rates } = figures(ledger.years[y], every);
    return (home ? [home] : every).flatMap((h) => rowsOf(ledger.years[y], h, type, ledger.customCategories)).filter((r) => r.monthly && !r.wholeYear)
      .map((r) => ({ month: monthKey(r.at), name: r.category, id: r.categoryId, amount: home ? r.amount : inUsd(r, rates) }));
  });
}

/** Questions about Family that one total can't answer, from each month's own rows. */
function familyMore(asked, said, { ledger, every, home: { home = "", both = false }, today }) {
  if (both || (/\b(?:my|i)\b/i.test(said) && !/\b(?:we|our|us|family)\b/i.test(said))) return null;
  const unit = home ? currencyOf(home) : "USD";
  const known = { spent: monthRows(ledger, every, home, "expense"), earned: monthRows(ledger, every, home, "income"), today, money: (n) => cash(unit, n), place: home ? ` in ${homeName(home)}` : "" };
  const found = moreThanATotal(asked, known) || (asked !== said && moreThanATotal(said, known));
  return found ? { ...found, local: true } : null;
}

/** The same, for the route to ask before anything reads the question as one about a person's own Daily. */
export function familyFirst(message, { ledger: raw, today, country = "" }) {
  if (!listLedgerYearIds(raw).length) return null;
  const ledger = normalizeState(raw), every = homesOf(ledger), said = plainQuestion(message, today);
  return familyMore(message, said, { ledger, every, home: homesIn(said, every, country), today });
}

/** Spending kept by the year only, by category, in equal months. */
function spreadRows(ledger, every, home, years) {
  return years.flatMap(({ y, f, months }) => (home ? [home] : every).flatMap((h) => rowsOf(ledger.years[y], h, "expense", ledger.customCategories))
    .flatMap((r) => Array.from({ length: months }, (_, i) => ({ month: `${y}-${String(i + 1).padStart(2, "0")}`, name: r.category, amount: (home ? r.amount : inUsd(r, f.rates)) / months }))));
}

/** What the family is likely to spend, and a budget from what it spent. */
/** "9,500 riyals" in a household that keeps Qatari riyals is in those, and not in the country most people mean. */
function inTheirMoney(said, homes) {
  const kept = [...new Set(homes.map(currencyOf))], last = (code) => String(MONEY.get(code)?.name || "").toLowerCase().split(" ").at(-1).replace("rial", "riyal");
  return said.replace(/(\d[\d,.]*\s*(?:k|thousand|lakhs?|million|crores?)?\s*)(riyal|rial|dinar|rupee|pound|peso|franc)s?\b/gi, (all, amount, word) => {
    const fits = kept.filter((code) => last(code) === word.toLowerCase().replace("rial", "riyal"));
    return fits.length === 1 && !(/^(?:rupee)$/i.test(word) && fits[0] === "INR") ? `${amount}${MONEY.get(fits[0]).name}s` : all;
  });
}
function aheadAnswer(asked, raw, today, screen) {
  const said = inTheirMoney(asked, homesOf(raw));
  const now = today || new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date());
  const budget = asksForBudget(said);
  const plans = Boolean(budget);
  const helps = budget ? "" : asksForGoal(said, now);
  if (!plans && !helps && !asksAhead(said, now)) return null;
  if (budget === "clear" || budget === "set") return { answer: "Budgets are kept in each person's own Daily, so Family has none to change. Open **Daily** and ask me there.", local: true };
  const ledger = normalizeState(raw);
  const every = homesOf(ledger);
  // "20,000 euros" says which money the goal is in, not which home is meant.
  const at = homesIn(said, every, screen);
  const home = helps && !at.named ? (every.includes(screen) && !EVERYWHERE.test(said) ? screen : "") : at.home || "";
  const of = (type) => monthRows(ledger, every, home, type);
  const years = listLedgerYearIds(ledger).filter((y) => y <= now.slice(0, 4)).map((y) => ({ y, f: figures(ledger.years[y], every), months: y === now.slice(0, 4) ? Number(now.slice(5, 7)) : 12 }));
  // A year typed in by hand has no months: each gets an equal part, so it can still be looked ahead from.
  const spread = (metric, name) => years.flatMap(({ y, f, months }) => {
    const whole = home ? f[home][metric] : f.both[metric];
    return whole > 0 ? Array.from({ length: months }, (_, i) => ({ month: `${y}-${String(i + 1).padStart(2, "0")}`, name, amount: whole / months })) : [];
  });
  const monthly = of("expense");
  const spent = monthly.length ? monthly : spreadRows(ledger, every, home, years);
  if (!spent.length) return { answer: "I need spending by month to work this out, and Family has none yet. It fills in by itself once someone's Daily has transactions.", local: true };
  const unit = home ? currencyOf(home) : "USD";
  // Investments are kept for a whole year, so each month gets an equal part of it.
  const invested = spread("invest", "Investments");
  // Growth in investments is not income to plan with.
  const earned = of("income").filter((x) => x.id !== "profit");
  const given = { spent, earned: earned.length ? earned : spread("income", "Income"), invested, today: now, money: (n) => cash(unit, n), unit, mine: false, place: home ? ` in ${homeName(home)}` : "" };
  const rates = years.at(-1)?.f.rates || years[0]?.f.rates || {};
  const perUsd = (currency) => (currency === "USD" ? 1 : rates[every.find((h) => currencyOf(h) === currency)] || (currency === "INR" && rates.IN) || MONEY.get(currency)?.about);
  const convert = (n, from, to) => (n / perUsd(from)) * perUsd(to);
  const { answer, speak } = helps && helps !== "monthly" ? planGoal(said, { ...given, convert, rate: `Family's rate for ${years.at(-1)?.y || now.slice(0, 4)}` }) : plans || helps ? planBudget(said, { ...given, convert }) : lookAhead(said, { ...given, convert });
  const note = budget === "make" ? "\n\n_A budget is saved in each person's own Daily. Say “create a budget for my Daily” to save yours._" : "";
  return { answer: `${answer}${note}`, speak, local: true, choices: plans ? ["What will our family spend next month?", "Analyse our family's spending for the last 6 months"] : ["Suggest a budget for our family", "Analyse our family's spending for the last 6 months"] };
}

/**
 * @param {string} message
 * @param {{ ledger: object, members?: object[], member?: object | null, canWrite?: boolean, caps?: object, today?: string }} ctx
 * @returns {{ answer: string, local?: boolean, named?: boolean } | null} null when the general year summary should answer
 */
/** Every name in these records: categories, notes, people. */
function namesInLedger(raw, members) {
  const names = members.map((m) => m?.name);
  const walk = (x, deep) => { if (typeof x === "string") { if (x.length < 80) names.push(x); } else if (x && typeof x === "object" && deep < 9) for (const [k, v] of Object.entries(x)) if (k !== "audit") { if (!Array.isArray(x) && k.length < 40) names.push(k); walk(v, deep + 1); } };
  walk(raw, 0);
  return names;
}
/** The category a question names, or "". Only its name, never an amount. */
function categorySaid(message, raw) {
  const names = [...new Set(Object.values(raw?.years || {}).flatMap((y) => homesOf(raw).flatMap((h) => rowsOf(y, h, "expense", raw.customCategories).map((r) => r.category))))];
  return plainWords(inEnglish(message)).filter((w) => w.length > 2 && naming(w).length).map((w) => names.find((n) => holds(n, naming(w)))).find(Boolean) || "";
}
/** In place of a total that would answer something else: what was not understood, and near questions that work. */
export function honest(message, words, raw, mine = /\b(?:i|my|me)\b/i.test(message) && !/\b(?:we|our|us)\b/i.test(message)) {
  // A limit that was read but not worked out is said to be just that.
  if (isLimit(words)) { const { choices, ...rest } = notUnderstood("", { mine, thing: categorySaid(message, raw), year: String(message).match(/\b20\d\d\b/)?.[0] || "" }); return { ...rest, choices, answer: `I couldn't work out the part “${words}” of that, so I won't give a figure that leaves it out.\nYou could ask:\n${choices.map((c) => `- ${c}`).join("\n")}` }; }
  return notUnderstood(words, { mine, thing: categorySaid(message, raw), year: String(message).match(/\b20\d\d\b/)?.[0] || "" });
}
/** The same words answer, and one that would count everything for a word it could not place says so instead. */
export function answerFromLedger(message, given = {}) {
  const other = inOtherWords(message);
  if (other && (other.left.length || !other.text)) return { ...notCaught(other.tongue), local: true, unsure: true };
  // Family has whole months only, so a year's total is never put down as Ramadan's.
  if (/\bramad[ah]a?n\b|\beid\b/i.test(inEnglish(message)) && /\b(?:compared?|more|less|than|versus|vs|before|by year|20\d\d.*20\d\d)\b/i.test(message) && !/\bzakat\b|\bwhen\b/i.test(message)) return { answer: "Family keeps one total a month for each category, so it can't separate the days of Ramadan or Eid. Your own Daily can: ask me “how much did I spend in Ramadan?”.", local: true, choices: ["How much did I spend in Ramadan?"] };
  const found = answerWhole(message, given);
  const kind = found?.answer ? wrongKind(message, found.answer) || (onlyTold(message, found.answer) ? CHANGES : "") : "";
  if (kind) return { answer: kind, local: true };
  const unused = found?.answer ? notUsed(inEnglish(message), found.answer) : "";
  if (unused) return honest(message, unused, given.ledger);
  if (!found?.answer || !countsEverything(found.answer)) return found;
  const said = plainQuestion(inEnglish(String(message || "").slice(0, 1000)), given.today || new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date()));
  const lost = unplaced(said, [...namesInLedger(given.ledger, given.members || []), ...COMMON]);
  return lost ? { answer: notPlaced(lost), local: true } : found;
}
const COMMON = ["groceries restaurants restaurant eating dining food petrol gas fuel internet wifi phone electricity rent mortgage health doctor medicine subscriptions coffee clothes school education travel kids children stocks gold salary dividends emi loan debt fixed currency exchange"];

function answerWhole(message, { ledger: raw, members = [], member = null, canWrite = true, caps = ALL_CAPS, today, country = "", oneYear = "" } = {}) {
  const said = plainQuestion(inEnglish(String(message || "").slice(0, 1000)), today || new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date()));
  const text = said.toLowerCase();
  if (!text) return null;
  const owner = member?.role === "owner";
  const english = /\b(?:what|whats|who|whom|how|which|when|where|why|tell|show|list|give|will|should|can|could|is|are|do|does|did|ignore|the|my|our|your)\b/.test(text);

  if (isOffTopic(said)) return { answer: ONLY_MONEY, local: true };
  if (/\b(?:are|did|have) (?:we|our (?:family|household)) (?:go(?:ne)? |went |over ?)?(?:over(?:spent)? )?(?:the |our )?budget\b/.test(text)) return { answer: "Budgets are kept in each person's own Daily, so there is none for the whole family. Ask me “am I over my budget?”, or “suggest a budget for our family”.", local: true };
  // Debts are wallets, and wallets are each person's own.
  if (/\b(?:we|our|family|household)\b/.test(text) && /\b(?:do|does) (?:we|our (?:family|household)) (?:still )?owe\b|\b(?:our|family(?:'s)?|household) (?:total )?(?:debts?|loans?)\b/.test(text) && !/\bzakat\b/.test(text) && !/\b(?:pay|first|clear)\b/.test(text)) return { answer: "Debts are kept in each person's own Daily wallets, so Family has no total for them. Ask me “how much do I owe?” for yours.", local: true };
  const ahead = aheadAnswer(said, raw, today, typeof country === "string" ? country : "");
  if (ahead) return ahead;
  const help = helpAnswer(text, { owner, role: member?.role, canWrite, caps, homes: raw?.homes });
  if (help) return { answer: help, local: true };
  if (SECRET.test(text)) return { answer: `I can't show passwords, keys or other secrets. I can only answer questions about your family's money.\n${TRY}`, local: true };

  const available = listLedgerYearIds(raw);
  if (/\b(?:what|which|how many) years\b/.test(text) && available.length) {
    return { answer: `Family has ${list(available.map((y) => `**${y}**`))}.` };
  }
  // "Gone up" always means two years. Asked again for the only one there is, it must not look for the pair once more.
  const years = oneYear ? [oneYear] : yearsAsked(said, raw, today);
  if (years.some((y) => !available.includes(y)) && years.length < 2) return null;
  const ledger = normalizeState(raw);
  const customs = ledger.customCategories;
  const now = today || new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date());
  const month = askedMonths(text, now);
  const yearId = month?.key && available.includes(month.key.slice(0, 4)) ? month.key.slice(0, 4) : years.find((y) => available.includes(y)) || meantYearId(ledger, undefined, now);
  const year = ledger.years[yearId];
  if (!year) return null;
  const every = homesOf(ledger);
  const f = figures(year, every);
  const screen = typeof country === "string" ? country : "";

  // Getting worse, better off, half as much, what went down: more than one total, said as that.
  const more = familyMore(inEnglish(message), said, { ledger, every, home: homesIn(said, every, screen), today: now });
  if (more) return more;

  // Family holds a total a month for each category, sent over from everyone's Daily.
  if (asksForInsight(text)) {
    const { home = "" } = homesIn(said, every, screen);
    const of = (type) => available.flatMap((y) => {
      const rates = figures(ledger.years[y], every).rates;
      return (home ? [home] : every).flatMap((h) => rowsOf(ledger.years[y], h, type, customs)).filter((r) => r.monthly && !r.wholeYear)
        .map((r) => ({ month: monthKey(r.at), name: r.category, id: r.categoryId, amount: home ? r.amount : inUsd(r, rates) }));
    });
    const spent = of("expense");
    if (!spent.length) return { answer: "I need spending by month to look at this, and Family has none yet. It fills in by itself once someone's Daily has transactions.", local: true };
    const unit = home ? currencyOf(home) : "USD";
    const { answer, speak, top } = studySpending({ spent, earned: of("income"), months: monthsAsked(text, now), money: (n) => cash(unit, n), unit, who: "Your family", place: home ? ` in ${homeName(home)}` : "", today: now });
    return { answer, speak, local: true, ...(top ? { choices: ["Analyse our family's spending for the last 6 months", `How much did we spend on ${top} this year?`, "Which month did we spend the most?", "How much zakat is due?"] } : {}) };
  }

  // One year has one zakat due; what was paid can be asked by the month.
  const zakatByMonth = /\b(?:paid|pay|gave|give|given|spen[dt]\w*|cost\w*|went|goes)\b/.test(text) && !/\b(?:due|owe|left|remain\w*|still|have to|need to|should|must)\b/.test(text) && Boolean(spanIn(text, now));
  if (zakatName.test(text) && !zakatByMonth && !/\bnisab\b/.test(text)) {
    if (years.length > 1) return null;
    const at = homesIn(said, every);
    const { answer, ...more } = zakatAnswer(text, ledger, yearId, customs, at.named ? at.home : "", today);
    return { answer: at.named && at.home && !/^Zakat payments/.test(answer) ? `${answer}${zakatPlaceNote(at.home)}` : answer, ...more };
  }
  if (/\bnisab\b/.test(text)) {
    const z = ledgerZakatDue(ledger, yearId), ownNow = (n) => (f.homes.includes("US") ? "" : ownToo(n, f.year, f.homes.slice(0, 1)));
    return {
      answer: z.nisabUsd
        ? `Nisab is the least wealth on which zakat is due. Your rules use the value of **${z.nisabGrams} g of ${z.rules.nisab}**, which is **${usd(z.nisabUsd)}**${ownNow(z.nisabUsd)}. The Hanafi weights are 87.48 g of gold or 612.36 g of silver; others round them to 85 g and 595 g.\nBarakah counts **${usd(z.totalUsd)}**${ownNow(z.totalUsd)} of zakatable wealth for **${yearId}**${z.belowNisab ? ", which is below it, so none is due" : ""}.`
        : `Nisab is the least wealth on which zakat is due: the value of 87.48 g of gold or 612.36 g of silver by the Hanafi weights, or 85 g and 595 g rounded. Scholars differ on the exact weights.\nYou can choose yours on the Zakat page. Until then Barakah doesn't check it. It counts **${usd(z.totalUsd)}**${ownNow(z.totalUsd)} of zakatable wealth for **${yearId}**.`,
      local: true,
    };
  }
  if (/\bnet worth\b/.test(text)) {
    const [z, sums] = [ledgerZakatDue(ledger, yearId), f];
    return {
      answer: [`Barakah doesn't track net worth, because it has no house values, loans or account balances. The closest figures for **${yearId}** are:`, `- **Zakatable wealth:** ${usd(z.totalUsd)}`, `- **Left over this year:** ${usd(sums.both.net)}`].join("\n"),
      local: true,
    };
  }
  if (!years.length && /\bwhat(?:'s| is| has|s)? (?:new|changed)\b|\brecent (?:changes|activity|updates)\b|\blast changes?\b/.test(text)) {
    const log = (raw.audit || []).slice(0, 5);
    return {
      answer: log.length ? ["Latest changes:", ...log.map((a) => `- ${a.at ? `**${dayOf(a.at)}:** ` : ""}${String(a.message || "Updated Family").replace(/[*`]/g, "")}`)].join("\n") : "There are no changes in the activity log yet.",
      local: true,
    };
  }
  if (ADVICE.test(text)) {
    return { answer: `I can't say what markets or prices will do, or give investment advice. I can estimate your own spending, income and savings from past months.\n${TRY}`, local: true };
  }

  const fxRate = ledgerFxStatus(raw, yearId).fxRate;
  const converted = conversionAnswer(said, { fx: fxRate, yearId, f });
  if (converted) return { answer: converted, local: true };

  let metrics = metricsIn(text);
  // "How much more did we earn than we spent?" is what was saved.
  if (/\bmore\b.*\b(?:earn\w*|make|made|income)\b.*\bthan\b.*\bspen/.test(text) && /\bhow much\b/.test(text)) metrics = ["saved"];
  // "How much more can we invest?" is what is left over.
  if (metrics.includes("invest") && /\b(?:can|could|able|afford)\b/.test(text) && /\b(?:more|extra|still)\b/.test(text)) metrics = ["net"];
  const limit = askedLimit(said, every);
  const place = homesIn(limit ? limit.rest : said, every, screen);
  const { both, currency } = place;
  let { home } = place;
  // One country needs no "together": everything is in its own money.
  if (!home && !both && !currency && every.length === 1) home = every[0];
  const saidMoney = [...(RUPEES.test(moneyIn(said, every).rest) ? ["INR"] : []), ...moneyIn(said, every).found];
  const alsoIn = saidMoney.find((x) => x !== "USD");
  const other = home && saidMoney.find((x) => x !== currencyOf(home));
  const otherToo = (dollars) => (other ? ` (${cash(other, dollars * rateIn(year, other))})` : "");
  const wantsShare = /\b(?:percent(?:age)?|ratio|share)\b|%|\b(?:savings?|investment|invest|spending|expense) rate\b/.test(text);
  const asksRate = /\b(?:fx|exchange|frozen|dollar (?:rate|price|value)|rupee rate)\b|\b(?:usd|inr)\b.{0,12}\brate\b|\brate\b.{0,12}\b(?:usd|inr|dollars?|rupees?)\b|\btoday's rate\b/.test(text);
  if (asksRate && !wantsShare) return years.length > 1 ? null : { answer: rateAnswer(raw, yearId, text, f) };

  const people = metrics.length ? "" : peopleAnswer(text, { members, member });
  if (people) return { answer: people, named: true };

  const asset = assetAnswer(text, year, yearId, ledger);
  if (asset) return { answer: asset, local: true };

  const charted = /\b(?:charts?|diagrams?|graphs?|pie|visual\w*|mermaid|draw|plot)\b/.test(text);
  const byCategory = /\bwhere\b.*\bmoney\b.*\b(?:go|goes|going|gone|went)\b|\bcategor|\bbreak\w*\b.*\b(?:spend\w*|expens\w*)|\b(?:spend\w*|expens\w*)\b.*\bbreak\w*/.test(text) || (charted && metrics.length === 1 && metrics[0] === "expense");

  // "Our family" says whose money it is. It is not the name of an entry.
  const words = tokens(withoutPlaces(text.replace(/\b(?:our|my|the|whole|entire|as a|your) (?:whole |entire )?(?:family|household)(?:'s)?\b|\bfamily (?=(?:spen[dt]\w*|expens\w*|income|total|sav\w*|earn\w*)\b)/gi, " "), every)).filter((t) => !FILLER.has(t) && !/^\d+$/.test(t));
  const typed = metrics.filter((m) => ["income", "expense", "invest"].includes(m));
  // Never the figures of other countries for one they have no home in. A holiday there keeps its own name.
  const away = words.length && !place.named ? placeAway(said, every) : null;
  if (away && words.every((w) => tokens(away.words).includes(w)) && !matching(every.flatMap((h) => SHOWN_TYPES.flatMap((t) => rowsOf(year, h, t, customs))), words).length) {
    return { answer: `Your household has no home in ${inHome(away.code)}, so Family has no figures for it. Your countries: ${list(every.map(inHome))}.`, local: true, unsure: true };
  }

  // Family holds a total for each month, so a day or a week can only be answered by Daily.
  const day = text.match(ONE_DAY)?.[0];
  if (day && years.length < 2 && metrics.length) {
    const when = now.slice(0, 7);
    const which = `${cap(MONTHS[Number(when.slice(5)) - 1])} ${when.slice(0, 4)}`;
    return { answer: `Family keeps one total a month for each category, so it can't show ${/^(?:today|yesterday|tonight)/.test(day) ? day : "single days or weeks"}. Ask about a whole month, such as “How much did our family spend in ${which}?”. Your own Daily has every day: “How much did I spend ${/^(?:today|yesterday|this week|last week)$/.test(day) ? day : "this week"} in Daily?”.`, local: true, unsure: true };
  }

  // Months, wherever they fall: one, a run that may cross a year, or two side by side.
  const monthly = !LEFT_OUT.test(text) && !limit && !day && !WHICH_MONTH.test(text) && !/\bby month\b|\bmonth by month\b|\beach month\b|\bhow many\b|\bnumber of\b/.test(text) && !/\b(?:transactions?|entries|everything|happen\w*)\b/.test(text);
  const byMonths = monthly && monthsAnswer({ text, said, now, words, typed, metrics, ledger, available, every, home, homes: home ? [home] : place.some?.length ? place.some : every, currency, customs, wantsShare, charted });
  if (byMonths) return byMonths;

  if (metrics.includes("invest") && /\b(?:targets?|goals?|plan(?:ned|s)?|on track)\b/.test(text)) {
    return { answer: targetAnswer(year, yearId, home, f, now) };
  }

  // "What share of spending is food?" compares with spending, not with income.
  if (wantsShare && words.length && years.length < 2) {
    const base = metrics.includes("income") ? "income" : metrics.includes("invest") && !metrics.includes("expense") ? "invest" : "expense";
    const from = base === "invest" ? "invest" : "expense";
    const rows = matching((home ? [home] : every).flatMap((h) => rowsOf(year, h, from, customs)), words);
    const whole = usdFor(f, home, base);
    const where = home ? ` in ${homeName(home)}` : "";
    if (!rows.length) return { answer: `I couldn't find “${words.join(" ")}” in **${yearId}**${where}, so I can't work out its share.`, local: true };
    if (!(whole > 0)) return { answer: `There is no ${METRIC_NAME[base].toLowerCase()} in **${yearId}**${where} to compare with.` };
    const part = rows.reduce((s, r) => s + inUsd(r, f.rates), 0);
    return {
      answer: [`**${percent(part, whole)}** of ${{ income: "income", invest: "investments", expense: "spending" }[base]}${where} in **${yearId}**: ${home ? `${sumText(rows, home, f.rates)} of ${amountFor(f, home, base)}` : `${usd(part)} of ${usd(whole)}`}.`, ...entryLines(rows, f.rates), categoryNote(rows)].filter(Boolean).join("\n"),
      local: true,
    };
  }

  if (wantsShare && !(GOES.test(text) && years.length > 1) && metrics.some((m) => m !== "income")) {
    const metric = metrics.find((m) => m !== "income");
    const whole = usdFor(f, home, "income");
    if (!(whole > 0)) return { answer: `There is no income in **${yearId}** to compare with.` };
    const what = { expense: "spent", invest: "invested", saved: "saved", net: "left over" }[metric];
    return { answer: `**${percent(usdFor(f, home, metric), whole)}** of income was ${what} in **${yearId}**${home ? ` in ${homeName(home)}` : ""}: ${amountFor(f, home, metric)} of ${amountFor(f, home, "income")}.` };
  }

  // The total without some things, never the total of those things alone.
  const out = typed.length === 1 ? text.match(LEFT_OUT)?.[1] : "";
  const outWords = out ? tokens(withoutPlaces(out, every)).filter((t) => !FILLER.has(t)) : [];
  if (outWords.length) {
    if (years.length > 1) return { answer: "I can leave something out of one year at a time. Ask me about one year.", local: true, unsure: true };
    const two = (n) => String(n + 1).padStart(2, "0");
    const [start, end] = !month ? [] : month.key ? [month.key, month.key] : [`${yearId}-${two(month.from)}`, `${yearId}-${two(month.to)}`];
    const rows = (home ? [home] : every).flatMap((h) => rowsOf(year, h, typed[0], customs)).filter((r) => !start || (r.at && monthKey(r.at) >= start && monthKey(r.at) <= end));
    const gone = matching(rows, outWords);
    const kept = rows.filter((r) => !gone.includes(r));
    const when = !start ? yearId : `${cap(MONTHS[Number(start.slice(5)) - 1])}${start === end ? "" : ` to ${cap(MONTHS[Number(end.slice(5)) - 1])}`} ${end.slice(0, 4)}`;
    const where = home ? ` in ${homeName(home)}` : "";
    if (!gone.length) return { answer: `I couldn't find “${out.trim()}” in **${when}**${where}, so there is nothing to leave out. ${METRIC_NAME[typed[0]]}: ${sumText(rows, home, f.rates)}.`, local: true };
    return { answer: [`${METRIC_NAME[typed[0]]}${where} in **${when}**, without ${list([...new Set(gone.map((r) => (gone.group || (tokens(r.label).some((w) => outWords.includes(w)) && !tokens(r.category).some((w) => outWords.includes(w)) ? r.label : r.category))))].slice(0, 4))}: **${sumText(kept, home, f.rates)}**`, `- **Left out:** ${sumText(gone, home, f.rates)}`, `- **With everything:** ${sumText(rows, home, f.rates)}`].join("\n"), local: true };
  }

  // Several years for one home, or for a figure the general comparison does not cover.
  const present = years.filter((y) => available.includes(y));
  if (years.length > 1) {
    const metric = metrics.find((m) => m !== "income") || metrics[0] || "";
    const missing = years.filter((y) => !available.includes(y));
    if (present.length < 2) {
      if (!home || !present.length) return null;
      // Only one of the years is here: that year for the same country, and which one is missing.
      const alone = said.replace(/\b(?:20\d{2}|(?:this|last|previous|current|prior) year)\b(?:'s)?/gi, " ").replace(/\b(?:compar\w*|vs\.?|versus|against|to|with|and|than|from|between|by year)\b/gi, " ").replace(/\s+/g, " ").trim();
      const single = answerFromLedger(`${alone} in ${inHome(home)} in ${present[0]}`, { ledger: raw, members, member, canWrite, caps, today, country, oneYear: present[0] });
      return single && { ...single, answer: `${single.answer}\n\n_No figures for ${list(missing)}._` };
    }
    if (/\bcategor/.test(text)) {
      const side = categoriesByYear(ledger, present, home, every, customs, missing, text);
      if (side) return { answer: side };
    }
    const thing = words.length ? thingByYear(ledger, present, home ? [home] : every, words, typed, customs, home) || (home && !place.named ? thingByYear(ledger, present, every, words, typed, customs) : null) : null;
    if (thing) return { answer: byYearAnswer(text, { ...thing, years: present, missing }), local: true };
    const named = namedThing(said, words);
    if (named) return { answer: `I couldn't find “${named}” in ${list(present.map((y) => `**${y}**`))}. It may be under another name.`, local: true };
    const goes = GOES.test(text) || MORE_THAN.test(text);
    const asksSum = /\b(?:total|altogether|combined|in all|average|avg|best|worst)\b|\ball \w+ years\b|\bline (?:chart|graph)\b/.test(text);
    if (home && (!metric || (metrics.length > 1 && !goes))) return { answer: homeByYear(ledger, present, home, every, missing) };
    const own = metric && (home || goes || metrics.length === 1 && (metric !== "expense" || asksSum));
    if (!own) return null;
    const values = present.map((y) => figures(ledger.years[y], every));
    return {
      answer: byYearAnswer(text, {
        name: `${METRIC_NAME[metric]}${home ? ` in ${homeName(home)}` : ""}`,
        years: present, missing,
        unit: home ? currencyOf(home) : "USD",
        values: values.map((v) => (home ? v[home][metric] : v.both[metric])),
        texts: values.map((v) => amountFor(v, home, metric)),
      }),
    };
  }

  // Which home…?
  const pick = /\b(?:which|what) (?:home|house|country|side)\b|\bwhere (?:do|did) we\b.*\b(?:more|most|less|least)\b/.test(text);
  const several = place.some?.length > 1 ? every.filter((x) => place.some.includes(x)).concat(place.some.filter((x) => !every.includes(x))) : every;
  if ((pick || both || /\b(?:by|(?:each|every|per)) (?:home|country|india|usa)\b/.test(text)) && several.length > 1) {
    const metric = metrics.find((m) => m !== "income") || metrics[0];
    // "Groceries, USA or India?" is about groceries in each, never everything in each.
    const about = words.length ? matching(several.flatMap((x) => (typed.length ? typed : ["expense", "income", "invest"]).flatMap((t) => rowsOf(year, x, t, customs))), words) : [];
    if (about.length && new Set(about.map((r) => r.type)).size === 1) {
      const sides = several.map((x) => ({ x, rows: about.filter((r) => r.home === x) })).map((s) => ({ ...s, usd: s.rows.reduce((n, r) => n + inUsd(r, f.rates), 0) })), [top, next] = [...sides].sort((a, b) => b.usd - a.usd);
      const name = about.group || (new Set(about.map((r) => r.category)).size === 1 ? about[0].category : cap(words.join(" ")));
      return { answer: [`${name} in **${yearId}**: ${top.usd === next.usd ? "the same in each" : `more in **${homeName(top.x)}**`}.`, ...sides.map((s) => `- **${homeName(s.x)}:** ${s.rows.length ? money(s.x, total(s.rows), f.rates) : "nothing"}`), `- **Together:** ${usd(sides.reduce((n, s) => n + s.usd, 0))}`, `- **Difference:** ${usd(top.usd - next.usd)}`].join("\n"), local: true };
    }
    if (metric && metrics.length === 1) {
      const values = several.map((x) => usdFor(f, x, metric));
      const [least, most] = [Math.min(...values), Math.max(...values)];
      const less = /\b(?:less|least|lowest|smallest)\b/.test(text);
      const winner = least === most ? "" : several[values.indexOf(less ? least : most)];
      const sum = several.length === every.length ? f.both[metric] : round(values.reduce((s, v) => s + v, 0));
      const sumFirst = /\b(?:combined|together|altogether|total|both)\b/.test(text) && !pick;
      const where = several.length === every.length ? allHomes(several) : list(several.map(inHome));
      const rank = several.length > 2 ? (less ? "lowest" : "highest") : less ? "lower" : "higher";
      return {
        answer: [
          sumFirst ? `${METRIC_NAME[metric]} in ${where} in **${yearId}**: **${usd(sum)}**` : winner ? `**${homeName(winner)}** has the ${rank} ${METRIC_NAME[metric].toLowerCase()} in **${yearId}**:` : `${cap(allHomes(several))} are the same in **${yearId}**:`,
          ...several.map((x) => `- **${homeName(x)}:** ${amountFor(f, x, metric)}`), sumFirst ? null : `- **Together:** ${usd(sum)}`,
          /\bdifferen\w*/.test(text) ? `- **Difference:** ${usd(most - least)}` : null,
          charted && least >= 0 && most > 0
            ? `\n${xyChart({ title: `${METRIC_NAME[metric]} by home ${yearId} (USD)`, years: several.map(homeName), yLabel: "USD", series: [{ values }] })}`
            : null,
        ].filter(Boolean).join("\n"),
      };
    }
    return { answer: several.map((x) => homeSnapshot(f, x, yearId).join("\n")).join("\n\n") };
  }

  // Single entries: by name, month, size, date or count.
  // "How much is the 401k in rupees?" names a currency, not the home it is in.
  if (home && !place.named && words.length) {
    const at = (h) => matching(SHOWN_TYPES.flatMap((t) => rowsOf(year, h, t, customs)), words).length;
    if (!at(home)) home = every.find((x) => x !== home && at(x)) || home;
  }
  const homes = home ? [home] : place.some?.length ? place.some : every;
  const gather = (types) => homes.flatMap((h) => types.flatMap((t) => rowsOf(year, h, t, customs)));
  const inPlace = home ? ` in ${homeName(home)}` : "";
  const types = typed.length ? typed : SHOWN_TYPES;
  // "How much rent did we receive" is income even though it also says "pay" nowhere.
  // "Invested 401k" and "how much support did we give" both name a thing, not a list.
  let found = words.length ? matching(gather(types), words) : [];
  if (!found.length && words.length && typed.length) found = matching(gather(SHOWN_TYPES), words);

  const wholeLedger = !typed.length && /\b(?:transactions?|entries|everything|happen\w*)\b/.test(text);
  // "Which month did we get the most dividends?" adds up each month first, then compares them.
  const byMonth = !WHICH_MONTH.test(text) && !limit && /\bby month\b|\bmonth by month\b|\beach month\b/.test(text);
  if ((byMonth || WHICH_MONTH.test(text)) && !found.length && metrics.length === 1 && metrics[0] === "saved") {
    const kept = new Map();
    for (const [type, sign] of [["income", 1], ["expense", -1]]) for (const r of gather([type])) if (r.at && !r.wholeYear && monthKey(r.at).startsWith(yearId)) kept.set(monthKey(r.at), (kept.get(monthKey(r.at)) || 0) + sign * inUsd(r, f.rates));
    const inOrder = [...kept].sort(([a], [b]) => a.localeCompare(b)), unit = home ? currencyOf(home) : "USD";
    const shown = (n) => `${n < 0 ? "−" : ""}${home ? money(home, Math.abs(n) * f.rates[home], f.rates) : usd(Math.abs(n))}`;
    // The month most was saved in, and never the month most was spent in.
    if (!byMonth && inOrder.length) {
      const low = /\b(?:lowest|least|smallest|worst)\b/.test(text), ranked = [...inOrder].sort((a, b) => (b[1] - a[1]) * (low ? -1 : 1)), name = (k) => `${cap(MONTHS[Number(k.slice(5)) - 1])} ${k.slice(0, 4)}`;
      return { answer: `**${name(ranked[0][0])}** was the ${low ? "lowest" : "highest"} month for savings${inPlace} in **${yearId}**, with **${shown(ranked[0][1])}**.${ranked.length > 1 ? `\n\n${ranked.slice(0, 5).map(([k, n]) => `- **${name(k)}:** ${shown(n)}`).join("\n")}` : ""}`, local: true };
    }
    const chart = inOrder.length > 1 && inOrder.every(([, n]) => n >= 0) ? `\n\n${xyChart({ title: "Saved each month", years: inOrder.map(([k]) => `${cap(MONTHS[Number(k.slice(5)) - 1]).slice(0, 3)} ${k.slice(2, 4)}`), yLabel: unit, series: [{ values: inOrder.map(([, n]) => (home ? n * f.rates[home] : n)) }] })}` : "";
    if (inOrder.length) return { answer: `Savings${inPlace} in **${yearId}**, by month:\n${inOrder.map(([k, n]) => `- **${cap(MONTHS[Number(k.slice(5)) - 1])} ${k.slice(0, 4)}:** ${shown(n)}`).join("\n")}\n- **Total:** ${shown(inOrder.reduce((s, [, n]) => s + n, 0))}${chart}`, local: true };
  }
  if ((byMonth || WHICH_MONTH.test(text))) {
    const pool = found.length ? found.filter((r) => typed.length !== 1 || r.type === typed[0] || !found.some((x) => x.type === typed[0])) : namedThing(said, words) ? [] : gather(typed.length ? typed : ["expense"]);
    const dated = pool.filter((r) => r.at && !r.wholeYear && monthKey(r.at).startsWith(yearId));
    if (dated.length && new Set(dated.map((r) => r.type)).size === 1) {
      const low = /\b(?:lowest|least|smallest|cheapest)\b/.test(text);
      const sums = new Map();
      for (const r of dated) sums.set(monthKey(r.at), (sums.get(monthKey(r.at)) || 0) + inUsd(r, f.rates));
      const ranked = [...sums].sort((a, b) => (b[1] - a[1]) * (low ? -1 : 1) || a[0].localeCompare(b[0]));
      const monthName = (key) => `${cap(MONTHS[Number(key.slice(5)) - 1])} ${key.slice(0, 4)}`;
      const only = new Set(dated.map((r) => r.home)).size === 1 ? dated[0].home : "";
      const shown = (value) => (only ? money(only, value * f.rates[only], f.rates) : usd(value));
      const kinds = new Set(dated.map((r) => r.category));
      const what = found.length && kinds.size === 1 ? [...kinds][0] : METRIC_NAME[dated[0].type].toLowerCase();
      const undated = pool.length - dated.length;
      if (byMonth) {
        const inOrder = [...sums].sort((a, b) => a[0].localeCompare(b[0]));
        const unit = only ? currencyOf(only) : "USD";
        const chart = inOrder.length > 1 ? `\n\n${xyChart({ title: "Month by month", years: inOrder.map(([key]) => `${monthName(key).slice(0, 3)} ${key.slice(2, 4)}`), yLabel: unit, series: [{ values: inOrder.map(([, value]) => (only ? value * f.rates[only] : value)) }] })}` : "";
        return { answer: `${cap(what)}${inPlace} in **${yearId}**, by month:\n${inOrder.map(([key, value]) => `- **${monthName(key)}:** ${shown(value)}`).join("\n")}\n- **Total:** ${shown(inOrder.reduce((s, [, value]) => s + value, 0))}${chart}`, local: true };
      }
      return {
        answer: [
          `**${monthName(ranked[0][0])}** was the ${low ? "lowest" : "highest"} month for ${what}${inPlace} in **${yearId}**, with **${shown(ranked[0][1])}**.`,
          ...(ranked.length > 1 ? ["", ...ranked.slice(0, 5).map(([key, value]) => `- **${monthName(key)}:** ${shown(value)}`)] : []),
          undated ? `\n_${undated} ${undated === 1 ? "transaction has" : "transactions have"} no month, so ${undated === 1 ? "it is" : "they are"} not counted._` : null,
        ].filter((x) => x !== null).join("\n"),
        local: true,
      };
    }
    if (!byMonth && (!pool.length || !dated.length)) return { answer: `I couldn't find anything like that with a month in **${yearId}**${inPlace}.`, local: true };
  }
  if (month) {
    const two = (n) => String(n + 1).padStart(2, "0");
    const [start, end] = month.key ? [month.key, month.key] : [`${yearId}-${two(month.from)}`, `${yearId}-${two(month.to)}`];
    const monthName = (key) => cap(MONTHS[Number(key.slice(5)) - 1]);
    const name = `${start === end ? "" : `${monthName(start)} to `}${monthName(end)} ${end.slice(0, 4)}`;
    const pool = found.length ? found : gather(typed.length ? types : wholeLedger ? ["expense", "income", "invest"] : ["expense"]);
    const rows = pool.filter((r) => r.at && monthKey(r.at) >= start && monthKey(r.at) <= end).sort((a, b) => a.at.localeCompare(b.at));
    const undated = pool.filter((r) => !r.at).length;
    const note = undated ? `\n_${undated} ${undated === 1 ? "transaction has" : "transactions have"} no date, so ${undated === 1 ? "it is" : "they are"} not counted._` : "";
    const kind = wholeLedger ? "transactions" : typed[0] === "income" ? "income" : typed[0] === "invest" ? "investments" : "expenses";
    if (!rows.length) return { answer: `I couldn't find any ${kind}${inPlace} dated ${name}.${note}`, local: true };
    // Money in and money out are never added into one total.
    const single = new Set(rows.map((r) => r.type)).size === 1;
    return { answer: [`${name}${inPlace}${rows.every((r) => r.monthly) ? "" : ", by the date each transaction was added"}:`, ...entryLines(together(rows), f.rates), single ? `- **Total:** ${sumText(rows, home, f.rates)}` : null, categoryNote(found)].filter(Boolean).join("\n") + note, local: true };
  }

  if (limit && (typed.length || found.length || wholeLedger)) {
    const counted = limit.currency || currencyOf(home || "US");
    const inCurrency = (r) => inUsd(r, f.rates) * (counted === "INR" ? f.fx : rateIn(year, counted));
    const rows = (found.length ? found : gather(typed.length ? typed : ["expense", "income", "invest"]))
      .filter((r) => (limit.under ? inCurrency(r) < limit.amount : inCurrency(r) > limit.amount))
      .sort((a, b) => inUsd(b, f.rates) - inUsd(a, f.rates));
    const what = `${limit.under ? "under" : "over"} ${cash(counted, limit.amount)}`;
    const kind = typed.length === 1 ? METRIC_NAME[typed[0]] : "Transactions";
    if (!rows.length) return { answer: `There are no ${kind.toLowerCase()} ${what}${inPlace} in **${yearId}**.`, local: true };
    const single = new Set(rows.map((r) => r.type)).size === 1;
    return { answer: [`${kind} ${what}${inPlace} in **${yearId}** (${rows.length}):`, ...entryLines(rows, f.rates), single && rows.length > 1 ? `- **Total:** ${sumText(rows, home, f.rates)}` : null, categoryNote(found)].filter(Boolean).join("\n"), local: true };
  }

  if (byCategory && !found.length) return { answer: categoryAnswer(year, yearId, home, f, customs, text) };

  const counted = /\bhow many\b|\bnumber of\b/.test(text);
  if (counted && (typed.length || /\b(?:transactions?|entries|items|records)\b/.test(text))) {
    const rows = found.length ? found : gather(typed.length ? typed : SHOWN_TYPES);
    const count = (t) => rows.filter((r) => r.type === t).length;
    const parts = SHOWN_TYPES.filter(count).map((t) => `- **${METRIC_NAME[t]}:** ${count(t)}`);
    return { answer: `**${rows.length}** ${rows.length === 1 ? "transaction" : "transactions"}${inPlace} in **${yearId}**${parts.length > 1 ? `:\n${parts.join("\n")}` : "."}${categoryNote(found) ? `\n${categoryNote(found)}` : ""}` };
  }

  const size = text.match(/\b(biggest|largest|highest|top|most expensive|smallest|lowest|cheapest|least)\b/)?.[1];
  if (size && (typed.length || found.length)) {
    const low = /smallest|lowest|cheapest|least/.test(size);
    const rows = (found.length ? found : gather(typed)).sort((a, b) => (inUsd(b, f.rates) - inUsd(a, f.rates)) * (low ? -1 : 1));
    if (!rows.length) return { answer: `I couldn't find any transactions like that in **${yearId}**.`, local: true };
    const asked = Number(digitsFromSpokenNumbers(text).match(/\b(?:top|biggest|largest|highest|smallest|lowest)\s+(\d{1,2})\b|\b(\d{1,2})\s+(?:biggest|largest|highest|smallest|lowest)\b/)?.slice(1).find(Boolean));
    const nth = ORDER[text.match(/\b(second|2nd|third|3rd|fourth|4th|fifth|5th)[\s-]+(?:most )?(?:biggest|largest|highest|smallest|lowest|expensive|cheapest)\b/)?.[1]];
    if (nth) {
      if (rows.length < nth) return { answer: `There ${rows.length === 1 ? "is only 1 transaction" : `are only ${rows.length} transactions`} like that${inPlace} in **${yearId}**.`, local: true };
      return { answer: [`Number ${nth} by size${inPlace} in **${yearId}**, ${low ? "smallest" : "biggest"} first:`, entryLine(rows[nth - 1], f.rates)].join("\n"), local: true };
    }
    const many = asked || (/\b(?:expenses|investments|entries|transactions|items)\b/.test(text) || size === "top" ? 5 : 1);
    return { answer: [`${low ? "Smallest" : "Biggest"}${inPlace} in **${yearId}**:`, ...entryLines(rows.slice(0, Math.min(many, LIST_MAX)), f.rates), categoryNote(found)].filter(Boolean).join("\n"), local: true };
  }

  if (/\b(?:first|earliest|oldest)\s+(?:expense|income|transaction|entry|investment|payment)\b/.test(text)) {
    const rows = gather(typed.length ? typed : ["expense", "income", "invest"]).filter((r) => r.at).sort((a, b) => a.at.localeCompare(b.at));
    if (!rows.length) return { answer: `I couldn't find any dated transactions in **${yearId}**.`, local: true };
    return { answer: [`Earliest${inPlace} in **${yearId}**:`, entryLine(rows[0], f.rates)].join("\n"), local: true };
  }

  if (/\b(?:last|latest|most recent|newest)\b/.test(text) && !/\blast year\b/.test(text) && (typed.length || /\b(?:transactions?|entry|entries)\b/.test(text))) {
    const rows = gather(typed.length ? typed : ["expense", "income", "invest"]).filter((r) => r.at).sort((a, b) => b.at.localeCompare(a.at));
    if (!rows.length) return { answer: `I couldn't find any dated transactions in **${yearId}**.`, local: true };
    const many = /\b(?:transactions|entries|expenses|investments)\b/.test(text) ? 5 : 1;
    return { answer: [`Latest${inPlace} in **${yearId}**:`, ...entryLines(rows.slice(0, many), f.rates)].join("\n"), local: true };
  }

  const perMonth = PER_MONTH.test(text);
  const months = monthsSoFar(yearId, now);
  const spread = `over ${months} ${months === 1 ? "month" : "months"}${months < 12 ? " so far" : ""}`;
  if (perMonth && found.length && new Set(found.map((r) => r.type)).size === 1) {
    const sum = found.reduce((s, r) => s + inUsd(r, f.rates), 0);
    const same = new Set(found.map((r) => currencyOf(r.home))).size === 1 ? found[0].home : "";
    return { answer: [`About **${same ? money(same, total(found) / months, f.rates) : usd(sum / months)}** a month in **${yearId}**: ${sumText(found, home, f.rates)} ${spread}.`, ...entryLines(together(found), f.rates), categoryNote(found)].filter(Boolean).join("\n"), local: true };
  }
  if (perMonth && !found.length && !namedThing(said, words) && metrics.length === 1) {
    const [metric] = metrics;
    const each = (h) => money(h, f[h][metric] / months, f.rates);
    return {
      answer: [
        `${METRIC_NAME[metric]}${inPlace} in **${yearId}**: about **${home ? each(home) : usd(f.both[metric] / months)}** a month.`,
        ...(home ? [] : every.map((x) => `- **${homeName(x)}:** ${each(x)}`)),
        `- **Whole year:** ${amountFor(f, home, metric)} ${spread}`,
      ].join("\n"),
    };
  }

  if (found.length && found.every((r) => r.type === "expense") && INCOME_FROM(text)) return notIncome(words.join(" "), inPlace, [yearId]);
  if (found.length) {
    const sum = round(found.reduce((s, r) => s + inUsd(r, f.rates), 0));
    return {
      answer: [`In **${yearId}**${inPlace}:`, ...entryLines(together(found).sort((a, b) => inUsd(b, f.rates) - inUsd(a, f.rates)), f.rates), found.length > 1 && new Set(found.map((r) => r.type)).size === 1 ? `- **Total:** ${sumText(found, home, f.rates)}` : null,
        alsoIn && found.some((r) => currencyOf(r.home) !== alsoIn && currencyOf(r.home) === "USD") ? `- **In ${alsoIn === "INR" ? "rupees" : alsoIn}:** ${cash(alsoIn, sum * rateIn(year, alsoIn))}` : null,
        categoryNote(found),
        charted ? thingChart(found, { home, year: yearId, f, ledger, available, every, words, typed, customs }) : null].filter(Boolean).join("\n"),
      local: true,
    };
  }
  // "…on Netflix": the thing was named, and it is not here.
  const name = namedThing(said, words);
  if (name) {
    return { answer: `I couldn't find “${name}” in **${yearId}**${inPlace}. It may be under another name. Ask me to list the expenses to check.`, local: true };
  }

  // A chart for one country is of that country, in its own money.
  if (home && charted) {
    const [only] = metrics.length === 1 && typed.length === 1 ? typed : [];
    if (only) {
      const answer = categoryAnswer(year, yearId, home, f, customs, text, only);
      if (/```mermaid/.test(answer)) return { answer, local: true };
      const values = available.map((y) => figures(ledger.years[y], every)[home][only]);
      const unit = currencyOf(home);
      const chart = available.length > 1 && values.some((n) => n > 0) ? `\n\n${xyChart({ title: `${METRIC_NAME[only]} in ${homeName(home)} by year (${unit})`, years: available, yLabel: unit, series: [{ values }] })}` : homeChart(f, home, yearId, { side: true });
      return { answer: `${answer}${chart}`, local: true };
    }
    return { answer: `${homeSnapshot(f, home, yearId).join("\n")}${homeChart(f, home, yearId, { side: metrics.includes("income") && metrics.includes("expense") })}` };
  }

  const listing = /\b(?:list|show|sources?)\b/.test(text) && !/\b(?:total|summar\w*)\b/.test(text);
  if ((listing && (typed.length || /\b(?:transactions?|entries|everything)\b/.test(text)))) {
    const rows = gather(typed.length ? typed : ["expense", "income", "invest"]).sort((a, b) => inUsd(b, f.rates) - inUsd(a, f.rates));
    // "Transactions for the dentist", when nothing has that name, must not list everything.
    const lost = !typed.length && !found.length && words.length ? said.match(/\b(?:transactions?|entries) (?:for|at|with|about) (?:the |our |my )?([\p{L}][\p{L} '&-]*)/iu)?.[1].replace(/\s+(?:in|during|this|last|since|from)\b.*$/i, "").trim() : "";
    if (lost && tokens(lost).some((t) => words.includes(t))) return { answer: `I couldn't find “${lost}”${inPlace} in **${yearId}**. It may be under another name.`, local: true };
    if (!rows.length) return { answer: `There are no transactions like that${inPlace} in **${yearId}** yet.`, local: true };
    const single = typed.length === 1;
    const what = single ? METRIC_NAME[typed[0]] : "Transactions";
    return { answer: [`${what}${inPlace} in **${yearId}**:`, ...entryLines(together(rows), f.rates), single && rows.length > 1 ? `- **Total:** ${sumText(rows, home, f.rates)}` : null].filter(Boolean).join("\n"), local: true };
  }

  // Totals.
  if (/\bspen\w*\b.*\bmore\b.*\b(?:earn|income|make|came in)|\bliv\w* (?:within|beyond) our means\b/.test(text)) {
    const over = usdFor(f, home, "expense") > usdFor(f, home, "income");
    return { answer: [`${over ? "Yes" : "No"}, in **${yearId}**${inPlace} ${over ? "more was spent than came in" : "less was spent than came in"}:`, `- **Income:** ${amountFor(f, home, "income")}`, `- **Expenses:** ${amountFor(f, home, "expense")}`, `- **Difference:** ${home ? money(home, Math.abs(f[home].saved), f.rates) : usd(Math.abs(f.both.saved))}`].join("\n") };
  }
  if (metrics.length === 1 && !charted) {
    const [metric] = metrics;
    if (home) {
      const value = f[home][metric];
      if (["saved", "net"].includes(metric) && value < 0) {
        return { answer: `No savings in ${homeName(home)} in **${yearId}**. ${money(home, Math.abs(value), f.rates)} more ${metric === "net" ? "was spent and invested" : "was spent"} than came in.` };
      }
      return { answer: `${METRIC_NAME[metric]} in ${homeName(home)} in **${yearId}**: **${amountFor(f, home, metric)}${otherToo(value / f.rates[home])}**` };
    }
    const whole = currency && currency !== "USD" ? `${cash(currency, f.both[metric] * rateIn(year, currency))} (${usd(f.both[metric])})` : usd(f.both[metric]);
    return { answer: [`${METRIC_NAME[metric]} in **${yearId}**: **${whole}**`, ...every.map((x) => `- **${homeName(x)}:** ${amountFor(f, x, metric)}`)].join("\n") };
  }
  const aboutLedger = metrics.length || years.length || charted || /\b(?:summar\w*|overview|snapshot|ledger|money|budget|finances?|doing)\b/.test(text);
  if (home && !charted && (aboutLedger || place.named || text.split(/\s+/).length < 3)) return { answer: homeSnapshot(f, home, yearId).join("\n") };
  if (!aboutLedger && english && text.split(/\s+/).length > 2) {
    return { answer: ONLY_MONEY, local: true };
  }
  return null;
}

function rateAnswer(ledger, yearId, text, f) {
  const fx = ledgerFxStatus(ledger, yearId);
  if (!placesOf(ledger).india && currenciesOf(ledger).length === 1 && !RUPEES.test(text)) return "Your household keeps only US dollars, so no exchange rate is used.";
  const more = [...new Set(f.homes.map(currencyOf))].filter((x) => x !== "USD" && x !== "INR").map((x) => `- **${MONEY.get(x).name}:** ${rateIn(f.year, x)} per $1`);
  if (more.length && !f.homes.includes("IN") && !RUPEES.test(text)) return [`What one dollar buys in **${yearId}**:`, ...more, `- **Frozen:** ${fx.frozen ? "yes" : "no"}`].join("\n");
  if (!fx.fxRate) return `I do not see an exchange rate for ${yearId} yet.`;
  const effect = /\baffect|\bimpact|\beffect/.test(text)
    ? `- **Spending in ${homeName("IN")}:** ${inr(f.IN.expense)} is ${usd(f.IN.expense / fx.fxRate)} at this rate`
    : null;
  return [
    /\bfrozen\b|\bfreez/.test(text) ? `${fx.frozen ? "Yes, the" : "No, the"} **${yearId}** rate is ${fx.frozen ? "frozen" : "not frozen"}:` : `Exchange rate for **${yearId}** (rupees for one dollar):`,
    `- **Rate:** ${fx.fxRate}`,
    `- **Frozen:** ${fx.frozen ? "yes" : "no"}`,
    fx.source ? `- **Source:** ${fx.source}` : null,
    effect,
    ...more,
  ].filter(Boolean).join("\n");
}

/** The one country a question names, or "". */
export const namedHome = (message, ledger) => { const at = homesIn(inEnglish(message), homesOf(ledger)); return at.named && !at.both ? at.home : ""; };

/**
 * What a question about Family is about, read the way it is answered: the country, the years or month, the figure
 * and the thing. Used to work out what to offer next; it holds names, never amounts.
 */
export function readTopic(message, { ledger: raw, country = "", today } = {}) {
  const available = listLedgerYearIds(raw);
  if (!available.length) return null;
  const said = inEnglish(message).replace(/[‘’]/g, "'").trim();
  const text = said.toLowerCase();
  const now = today || new Intl.DateTimeFormat("en-CA", { timeZone: ZONE }).format(new Date());
  const ledger = normalizeState(raw);
  const customs = ledger.customCategories;
  const homes = homesOf(ledger);
  const years = yearsAsked(said, raw, today).filter((y) => available.includes(y));
  const asked = askedMonths(text, now);
  const current = meantYearId(ledger, undefined, now);
  const yearId = asked?.key && available.includes(asked.key.slice(0, 4)) ? asked.key.slice(0, 4) : years.at(-1) || current;
  const year = ledger.years[yearId];
  const { rates } = figures(year, homes);
  const month = asked?.key || (asked && asked.from === asked.to ? `${yearId}-${String(asked.from + 1).padStart(2, "0")}` : "");
  const at = homesIn(said, homes, country);
  const home = at.home || (homes.length === 1 ? homes[0] : "");
  const metrics = metricsIn(text);
  const words = tokens(withoutPlaces(text.replace(/\b(?:our|my|the|whole|entire|as a|your) (?:whole |entire )?(?:family|household)(?:'s)?\b/gi, " "), homes)).filter((t) => !FILLER.has(t) && !/^\d+$/.test(t));
  const typed = metrics.filter((m) => ["income", "expense", "invest"].includes(m));
  const gather = (where, types) => where.flatMap((h) => types.flatMap((t) => rowsOf(year, h, t, customs)));
  const here = home ? [home] : homes;
  let found = words.length ? matching(gather(here, typed.length ? typed : ["expense", "income", "invest"]), words) : [];
  if (!found.length && words.length) found = matching(gather(homes, ["expense", "income", "invest"]), words);
  const spent = gather(here, ["expense"]);
  const labels = new Set(found.map((r) => r.label.replace(/,\s+[A-Z][a-z]+ 20\d\d$/, "")));
  const kinds = [...new Set(found.map((r) => r.category))];
  const named = (name) => tokens(name).some((t) => !FILLER.has(t));
  return {
    home, shown: Boolean(at.shown), homes, years, yearId, current, month, metrics, text,
    earlier: available.filter((y) => y < yearId).at(-1) || "",
    thing: found.length ? { name: found.group || found.only || (labels.size === 1 ? [...labels][0] : kinds.length === 1 && named(kinds[0]) ? kinds[0] : words.join(" ")), type: found[0].type, categories: kinds } : null,
    top: [...new Set(partsOf(month ? spent.filter((r) => r.at && monthKey(r.at) === month) : spent, rates).map((g) => g.name))].filter(named),
    months: new Set(spent.filter((r) => r.at && !r.wholeYear).map((r) => monthKey(r.at))).size,
    categories: /\bcategor|\bwhere\b.*\bmoney\b|\bbreak\w*\b/.test(text), sized: EXTREME.test(text), byMonth: /\bmonth\b/.test(text) && !asked,
    countries: Boolean(at.both) || /\b(?:which|what|each|every|by) (?:home|house|country|side)\b/.test(text),
  };
}
