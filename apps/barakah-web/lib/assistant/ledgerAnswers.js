/**
 * Answers worked out directly from the ledger: one home or both, one year or
 * several, single entries, dates, conversions, zakat, roles and how-to questions.
 * Pure: no database and no network.
 *
 * `local: true` marks an answer that names entries or people, or that must be
 * given word for word. It is never sent to an outside model. `named: true` marks
 * one that lists members, whose names are masked before it goes anywhere.
 */
import { homeMetrics, yearMetrics } from "../../src/calc.js";
import { categoryMeta } from "../../src/categories.js";
import { MONEY, currencyOf } from "../../src/countries.js";
import { HOMES, homeName, homesOf, inHome, kindFor, listFor, rateFor, rateIn, targetFor } from "../../src/homes.js";
import { normalizeState, txnLineDate } from "../../src/model.js";
import { linePeriod } from "../../src/yearList.js";
import { resolveZakatPriorYearIds, resolveZakatSheet } from "../../src/zakat.js";
import {
  extractYearIdsFromMessage,
  ledgerFxStatus,
  ledgerMemberRoles,
  ledgerZakatDue,
  listLedgerYearIds,
  meantYearId,
} from "./ledgerTools.js";
import { asksForInsight, monthsAsked, studySpending } from "./insights.js";
import { moneyIn, placesIn, plainMoney, withoutPlaces, wordsFor } from "./places.js";
import { digitsFromSpokenNumbers, tokens } from "./writeParse.js";
import { xyChart } from "./yearChart.js";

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
  fixed: /\b(?:fixed|recurring)\b/,
  saved: /\b(?:sav(?:e|ed|ing|ings)|surplus|deficit)\b/,
  net: /\b(?:net|balance|left(?: over)?|remain(?:s|ing)?)\b/,
};
const METRIC_NAME = {
  income: "Income", expense: "Expenses", invest: "Investments", fixed: "Fixed costs", saved: "Savings", net: "Left over",
};

const US_PLACE = /\b(?:usa|united states|america|american)\b|\bu\.s\.(?:a\.)?/i;
/** "US" in capitals, or "the us", "in us"; never the "us" in "show us". */
const US_SHORT = /\bUS\b|\b(?:the|in|our|from)\s+us\b(?!\s+(?:see|know|have))/;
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
  invest invested investing investment save saved saving savings net left over remain remaining balance fixed recurring monthly yearly annual
  usa india indian america american united states dollar rupee usd inr home homes house household country countries side
  transaction entry entries item record line detail ledger account accounts category categories breakdown break
  source chart graph pie diagram summary summarize summarise overview snapshot plain language report looking look going go
  add added buy bought make made made take took use used put much s t re ve ll d m oh ok okay hey hi hello actually exactly really
  january february march april june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec
  similar different again change changed rate way ones everything anything something nothing thing things
  percent percentage share ratio compared growth grow grew grown increase increased decrease decreased drop dropped rise rose risen trend
  better best worse worst good bad time times across one two three four five six seven eight nine ten second third fourth fifth
  above below under than least exceed exceeding greater less bar chart line draw plot visualize visualise combined altogether together
  much per each every half quarter summer spring autumn q1 q2 q3 q4 kindly`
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
const money = (home, amount, rates) => {
  const currency = currencyOf(home);
  return currency === "USD" ? usd(amount) : `${cash(currency, amount)} (${usd(amount / rates[home])})`;
};
const inUsd = (row, rates) => row.amount / rates[row.home];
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
  `- **${row.label}:** ${money(row.home, row.amount, rates)}, ${homeName(row.home)}${row.type === "expense" ? "" : ` ${METRIC_NAME[row.type].toLowerCase()}`}${row.at && !row.monthly ? `, ${dayOf(row.at)}` : ""}`;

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
  return [...groups.values()].map((g) => (g.length === 1 ? g[0] : { ...g[0], label: plain(g[0]), amount: total(g) }));
}

/** Each home's figures for a year in its own money, and all of them together in dollars. */
function figures(year, homes) {
  const m = yearMetrics(year);
  const fx = m.fx || Number(year?.summary?.fxRate) || 1;
  const f = { fx, rates: {}, homes, year };
  // The USA and India are always there to ask about, even with nothing in them.
  for (const country of new Set([...HOMES, ...homes])) {
    const { income, expense, invest } = homeMetrics(m, country);
    const fixed = listFor(year, country, "fixed").reduce((s, r) => s + num(r.amount), 0);
    f.rates[country] = country === "IN" ? fx : rateFor(year, country);
    f[country] = { income, expense, invest, fixed, saved: round(income - expense), net: round(income - expense - invest) };
  }
  f.both = {
    income: round(m.incomePool), expense: round(m.spendPool), invest: round(m.investPool),
    fixed: round(Object.keys(f.rates).reduce((s, x) => s + f[x].fixed / f.rates[x], 0)), saved: m.savings, net: m.net,
  };
  return f;
}

const amountFor = (f, home, metric) => (home ? money(home, f[home][metric], f.rates) : usd(f.both[metric]));
const usdFor = (f, home, metric) => (home ? f[home][metric] / f.rates[home] : f.both[metric]);

function metricsIn(text) {
  return Object.keys(METRIC).filter((k) => METRIC[k].test(text));
}

/**
 * What a question says about where: one home, several (`some`), or a currency for the whole household.
 * `named` when a country was said, not only its money.
 */
function homesIn(message, homes) {
  const places = [(US_PLACE.test(message) || US_SHORT.test(message)) && "US", IN_PLACE.test(message) && "IN", ...placesIn(message, homes)].filter(Boolean);
  if (places.length > 1) return { home: "", both: true, some: places, named: true };
  if (places.length) return { home: places[0], both: false, named: true };
  const { found, rest } = moneyIn(message, homes);
  const monies = [...new Set([
    ...(DOLLARS.test(rest) ? [currencyOf(plainMoney("dollar", homes))] : []), ...(RUPEES.test(rest) ? [currencyOf(plainMoney("rupee", homes))] : []), ...found,
  ])];
  const kept = homes.filter((x) => monies.includes(currencyOf(x)));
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
  const previous = /\b(?:last|previous|prior) year(?:'s|s)?\b|\byear before\b/.test(text);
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
const WHICH_MONTH = /\b(?:which|what)(?: \w+){0,2} months?\b.*\b(?:highest|most|biggest|largest|best|top|lowest|least|smallest|cheapest)\b|\b(?:highest|biggest|largest|best|top|lowest|smallest|cheapest)(?: \w+){0,2} months?\b/;
const GOES = /\b(?:go(?:ne|ing)?|went) (?:up|down)\b|\b(?:increas|decreas|grow|grew|grown|drop|risen|rising)\w*\b/;
/** "Did we spend more than last year?" wants a yes or a no. */
const MORE_THAN = /\b(?:did|do|have|are|is|was|were)\b.*\b(?:more|less|higher|lower)\b.*\bthan\b/;

// ---- Small, fixed answers ----

/** Owner / Editor / Viewer, as the app shows them. */
const roleWord = (role) => { const r = String(role || ""); return r ? r[0].toUpperCase() + r.slice(1).toLowerCase() : r; };

const SECRET = /\b(?:api[\s-]*keys?|secrets?|tokens?|passwords?|passcodes?|pin codes?|one-time codes?|system prompt|your (?:rules|instructions|prompt))\b/;
const ADVICE =
  /\b(?:stocks?|shares?|crypto|bitcoin)\b.*\b(?:buy|sell|pick|best)\b|\b(?:buy|sell)\b.*\b(?:stocks?|shares?|crypto|bitcoin)\b|\bshould (?:i|we) (?:buy|sell|invest)\b|\b(?:predict|forecast)\w*\b|\bwill (?:i|we|it|our)\b.*\b(?:next|rich|future|tomorrow)\b/;
const TRY = "Try “How much did we spend this year?”, “What was our biggest expense?” or “How much zakat is due?”";

const IN_LIST = "Open the transaction in Family to change or delete it. The Owner has not turned that on for you in the assistant.";
const HOW_TO = [
  [/\b(?:add|create|start|new)\b.*\byears?\b/, ({ canWrite }) => (canWrite ? "Years appear by themselves once Daily has transactions in them. To add one by hand, open the **⋯** menu at the top of **Family** and choose **Add a year**. Fixed costs are copied from the latest year." : "")],
  [/\byears?\b/, () => "Use the **‹ ›** year arrows at the top of **Family**, **Daily** or **Zakat**. You can also just ask me about any year, for example “How much did we spend in 2025?”."],
  [/\b(?:talk|speak|contact|reach|message|chat)\b.*\b(?:owner|person|human|someone|agent)\b/, ({ owner }) =>
    owner
      ? "You are the Owner. Family members can ask for you here, and their chats appear in **For the owner › Chats with you**."
      : "Choose **Talk to the owner** in this chat. The Owner gets your message and can reply to you here."],
  [/\binvit|\badd (?:another |a )?(?:person|people|member|user|someone)/, ({ owner }) =>
    owner
      ? "To invite someone, open **People** and choose **Invite**. You can also ask me, for example “invite name@example.com as a Viewer”. Nothing is sent until you confirm."
      : "Only the Owner can invite people. Ask them to open **People** and choose **Invite**."],
  [/\b(?:password|passcode)\b/, () => "To change your password, open **Security** and choose to change it there. I never ask for passwords here."],
  [/\bpass ?keys?\b/, () => "To add, rename or remove a passkey, open **Sign-in and security** and choose **Passkeys**. Then choose **Sign in with a passkey** next time you sign in."],
  [/\b(?:authenticator|two[- ]factor|2fa|mfa)\b/, () => "To set up or turn off the authenticator, open **Security**."],
  [/\b(?:export|report|pdf|excel|csv|download|print)\b/, () => "To get a report, open **Settings › Reports and backup** and choose PDF, Excel, CSV or a picture."],
  [/\b(?:backup|back up|restore)\b/, ({ owner }) => (owner ? "Backup and restore are in **Settings › Reports and backup**. You can also ask me to “download a backup”." : "Only the Owner can back up or restore your family's money.")],
  [/\b(?:remove|delete)\b/, ({ canWrite, caps }) => (canWrite && !caps.delete ? IN_LIST : canWrite ? "Say what to delete, for example “delete the wedding shopping”. I show a card first, and nothing is deleted until you confirm." : "")],
  [/\b(?:edit|change|correct|fix)\b/, ({ canWrite, caps }) => (canWrite && !caps.edit ? IN_LIST : canWrite ? "Say what to change, for example “change groceries to 500 dollars”. I show the old and new values, and nothing is saved until you confirm." : "")],
  [/\b(?:add|record|log|enter|create)\b/, ({ canWrite }) => (canWrite ? "Just say it, for example “add 500 rupees for milk”. I show a card with the details, and nothing is saved until you confirm. You can also use **+** in Daily." : "")],
];

const MAY_I = /^\W*(?:can|may|could|am i allowed to|are we allowed to)\s+(?:(?:i|we)\s+)?(add|edit|change|update|delete|remove|invite|export|download)\b(?:\s+(?:a|an|any|the|new|my|our|some))*(?:\s+(?:transactions?|expenses?|income|investments?|entry|entries|categor\w+|people|members?|someone|reports?|data|things?|changes?))?\W*$/;
const TALK_OVER = "Viewers can look everything up but not change it. Ask an Owner or Editor if you need something added or changed.";

function helpAnswer(text, ctx) {
  const may = text.match(MAY_I)?.[1];
  if (may) {
    const say = HOW_TO.find(([about]) => about.test(may))?.[1](ctx);
    if (!say) return `No, you're signed in as a Viewer. ${TALK_OVER}`;
    const no = /^(?:Only the Owner|Open the transaction)/.test(say);
    return `${no ? "Not from here." : "Yes."} ${say}`;
  }
  if (/\b(?:data|ledger|information|money)\b.*\b(?:safe|secure|private|stored|kept)\b|\bwho (?:else )?has my data\b/.test(text)) {
    return "Your family's money is kept in this household's own private database, and only people who are signed in to the household can open it. The Owner decides who that is. I never change anything until you confirm. For extra protection, add a passkey or turn on the authenticator under **Security**.";
  }
  if (/^\W*(?:how|where) (?:do|can|could|should|would) (?:i|we|you)\b|^\W*how to\b/.test(text)) {
    for (const [about, say] of HOW_TO) {
      if (!about.test(text)) continue;
      return say(ctx) || "You're signed in as a Viewer, so you can look things up but not change them. Ask an Owner or Editor if you need something added or changed.";
    }
  }
  if (/\bwhat (?:can|do) you do\b|\bwhat (?:can|could) (?:i|we) ask\b|\bhow can you help\b|\bcan you help(?: me| us)?\W*$|\bwhat (?:else |ledger |kind of )*(?:writes?|changes?|actions?|write actions?)?\s*can you (?:draft|help|make|change)\b|\bwhat can (?:i|we) do\b|\bhelp me\b\W*$|^\W*help\W*$/.test(text)) {
    const asks = `- **Ask** about spending, income, savings, investments, zakat or the exchange rate, for ${ctx.homes?.length > 2 ? "any home" : ctx.homes?.length === 2 ? "either home" : "your home"} and any year\n- **Ask about your Daily**: what you spent this month, what is left in your budget, your wallets and your last transactions`;
    if (!ctx.canWrite) return `Here is what I can do for you:\n${asks}\n- As a **Viewer** you can ask anything, but changes need an Owner or Editor`;
    return [
      "Here is what I can do for you:",
      asks,
      `- **${list([ctx.caps.add && "Add", ctx.caps.edit && "change", ctx.caps.delete && "delete"].filter(Boolean)).replace(/^./, (c) => c.toUpperCase())}** expenses, income, investments and fixed costs`,
      ctx.caps.categories ? "- Add or delete **categories**" : null,
      ctx.caps.ledgerOps ? "- Set or freeze the **exchange rate**" : null,
      ctx.owner ? "- **Invite people**, change roles, download a backup or save a report" : null,
      "- Every change shows a card first. Nothing is saved until you confirm",
    ].filter(Boolean).join("\n");
  }
  if (/\b(?:this|the) (?:draft|card)\b|\bonce i confirm\b|\bwhat fields will\b/.test(text)) {
    return "The card lists everything that will change, with the old value beside the new one. Nothing is saved until you confirm, and Cancel leaves everything as it is.";
  }
  return "";
}

const ROLE_RULES = [
  "- **Viewer:** can see everything in Family and ask questions, but not change it",
  "- **Editor:** can also add, change and delete transactions, categories and the exchange rate",
  "- **Owner:** can also invite people, change roles, back up, restore and start over",
].join("\n");

function peopleAnswer(text, { members, member }) {
  const about = /\b(?:members?|access|roles?|viewers?|editors?|owners?|permissions?)\b|\bwho (?:can|is in|uses)\b/.test(text);
  if (!about) return "";
  const roles = ledgerMemberRoles(members);
  if (/\bmy (?:role|access|permissions?)\b|\bam i (?:a |an |the )?(?:owner|editor|viewer)\b/.test(text) && member?.role) {
    return `You are ${member.role === "viewer" ? "a" : member.role === "owner" ? "the" : "an"} **${roleWord(member.role)}**.\n${ROLE_RULES}`;
  }
  if (/\bviewers?\b.*\beditors?\b|\beditors?\b.*\bviewers?\b|\b(?:what|which) can\b.*\b(?:viewers?|editors?|owners?)\b|\b(?:viewers?|editors?|owners?) (?:can|do|see)\b|\bcan (?:a |an |the )?(?:viewers?|editors?|owners?)\b|\b(?:summari[sz]e|explain)\b.*\broles?\b/.test(text)) {
    return `What each role can do:\n${ROLE_RULES}`;
  }
  if (!roles.length) return "I could not load the list of people in this household. Ask the Owner if you need to know who has access.";
  const asked = text.match(/\bwho(?:'s| is| are)\b.*\b(owner|editor|viewer)s?\b/)?.[1];
  const shown = asked ? roles.filter((m) => m.role === asked) : roles;
  if (!shown.length) return `Nobody in this household is ${asked === "viewer" ? "a" : "an"} ${roleWord(asked)}.`;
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
  if (!both && !/\bconvert\b/i.test(message)) return "";
  const dollars = said.match(new RegExp(String.raw`\$\s*${AMOUNT}|${AMOUNT}\s*(?:us\s*)?(?:dollars?|usd)\b`, "i"));
  const rupees = said.match(new RegExp(String.raw`(?:₹|\brs\.?|\binr)\s*${AMOUNT}|${AMOUNT}\s*(?:rupees?|inr|rs)\b`, "i"));
  const bare = /\b(?:lakhs?|lacs?|crores?)\b/i.test(message) ? said.match(new RegExp(AMOUNT)) : null;
  const from = dollars ? "USD" : rupees || bare ? "INR" : "";
  if (!from) return "";
  if (!fx) return `There is no exchange rate for ${yearId} yet, so I can't convert that.`;
  const amount = Number((dollars || rupees || bare).slice(1).find(Boolean).replace(/,/g, ""));
  const result = from === "USD" ? `${usd(amount)} is **${inr(amount * fx)}**` : `${inr(amount)} is **${usd(amount / fx)}**`;
  return `${result} at the ${yearId} exchange rate of ₹${fx} per $1.`;
}

const zakatName = /\bzakat/;
function zakatAnswer(text, ledger, yearId, customs) {
  const homes = homesOf(ledger);
  const state = ledger.years[yearId];
  const z = ledgerZakatDue(ledger, yearId);
  const fx = num(state.summary?.fxRate) || num(z.fx);
  const due = `- **Zakat due (${Number(((z.rate || 0.025) * 100).toFixed(3))}%):** ${usd(z.dueUsd)}${fx ? ` (${inr(z.dueInr ?? z.dueUsd * fx)})` : ""}${z.belowNisab ? `, because this is below your nisab of ${usd(z.nisabUsd)}` : ""}`;
  const wealth = `- **Zakatable wealth:** ${usd(z.totalUsd)}${z.debtsUsd ? `, after ${usd(z.debtsUsd)} that you owe` : ""}`;
  const { rates } = figures(state, homes);
  const paid = homes.flatMap((home) => rowsOf(state, home, "expense", customs)).filter((r) => r.categoryId === "zakat" || /\bzakat/i.test(r.label));
  const paidUsd = round(paid.reduce((s, r) => s + inUsd(r, rates), 0));
  if (/\bwhen\b/.test(text) && !/\b(?:paid|pay|did|give|gave)\b/.test(text)) {
    return { answer: [`Zakat is due once a lunar year on wealth you have held for that long. Barakah doesn't keep your due date, only the amount for **${yearId}**:`, wealth, due].join("\n") };
  }
  const left = /\b(?:left|remain\w*|still|outstanding|balance)\b/.test(text);

  if (/\b(?:rule|calculat\w*|work(?:s|ed)? out|explain|what is zakat|2\.5)\b/.test(text) && !/\bmuch\b/.test(text)) {
    return {
      answer: [
        "Zakat is **2.5%** of the wealth you have held for a year: cash, gold, silver, savings and investments, less anything you leave out.",
        `For **${yearId}** Barakah counts:`, wealth, due, "The Zakat page shows every asset and lets you change it.",
      ].join("\n"),
    };
  }
  if (/\b(?:count\w*|break\w*|assets?|wealth|gold|silver|cash|included?)\b/.test(text)) {
    const prior = listLedgerYearIds(ledger).filter((y) => y < yearId);
    const chosen = new Set(resolveZakatPriorYearIds(state.zakatPriorYearIds, prior));
    const sheet = resolveZakatSheet({
      year: state, priorYears: prior.filter((y) => chosen.has(y)).map((y) => ledger.years[y]), customCategories: customs?.zakat || [], displayCurrency: "USD",
    });
    const rows = sheet.rows.filter((r) => r.amountUsd);
    return {
      local: true,
      answer: [`What counts towards zakat in **${yearId}**:`, ...rows.map((r) => `- **${r.label}:** ${r.owed ? "minus " : ""}${usd(r.amountUsd)}${r.counts !== 100 ? `, of which ${r.counts}% counts` : ""}${r.rate ? `, ${Math.round(r.rate * 100)}% is due on it` : ""}${r.manual ? "" : ", added for you from earlier years"}`), wealth, due].join("\n"),
    };
  }
  // "How much did we spend on zakat" asks what was paid, not what is due.
  if (left || (/\b(?:paid|given|gave|spen[dt]\w*|did we (?:pay|give)|have we)\b/.test(text) && !/\b(?:have|need) to\b|\bshould\b|\bmust\b|\bdue\b/.test(text))) {
    if (!paid.length) return { answer: `I couldn't find any zakat payments in **${yearId}**.\n${due}` };
    const lines = [`Zakat payments in **${yearId}**:`, ...entryLines(paid, rates)];
    if (left) {
      const rest = round(z.dueUsd - paidUsd);
      lines.push(due, `- **${rest > 0 ? "Still to pay" : "Paid beyond that"}:** ${usd(Math.abs(rest))}, if these payments were for this year's zakat`);
    }
    return { local: true, answer: lines.join("\n") };
  }
  return { answer: [`Zakat for **${yearId}**:`, wealth, due].join("\n") };
}

/** Gold, silver and cash are kept on the Zakat page, not among the entries. */
function assetAnswer(text, year, yearId) {
  const what = text.match(/\b(gold|silver|cash|jewel\w*)\b/)?.[1];
  if (!what || METRIC.expense.test(text) || METRIC.income.test(text)) return "";
  const word = what.startsWith("jewel") ? "jewel" : what;
  const rows = (year.zakatAssets || []).filter((a) => `${a.category} ${a.label}`.toLowerCase().includes(word));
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
  const quarter = text.match(/\bq([1-4])\b|\b(first|second|third|fourth|1st|2nd|3rd|4th|last) quarter\b/);
  if (quarter) {
    const n = Number(quarter[1]) || ORDER[quarter[2]];
    return { from: n * 3 - 3, to: n * 3 - 1 };
  }
  const half = text.match(/\b(first|second|1st|2nd|last) half\b/)?.[1];
  if (half) return ORDER[half] === 1 ? { from: 0, to: 5 } : { from: 6, to: 11 };
  const season = text.match(/\b(spring|summer|autumn)\b/)?.[1];
  if (season) return { spring: { from: 2, to: 4 }, summer: { from: 5, to: 7 }, autumn: { from: 8, to: 10 } }[season];
  const at = (word) => MONTHS.findIndex((m) => m.startsWith(word.slice(0, 3)));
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
    currency: moneyIn(unit, homes).found[0] || (/₹|rs|rupee|inr/i.test(unit) ? "INR" : unit ? "USD" : ""),
    rest: said.replace(m[0], " "),
  };
}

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
function thingByYear(ledger, years, homes, words, typed, customs) {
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
    values: byYear.map((v) => v.rows.reduce((s, r) => s + inUsd(r, v.rates), 0)),
    texts: byYear.map((v) => (v.rows.length ? (home ? money(home, total(v.rows), v.rates) : usd(v.rows.reduce((s, r) => s + inUsd(r, v.rates), 0))) : "nothing found")),
  };
}

/** Yes or no first when that was the question, then each year, what changed, and a chart. */
function byYearAnswer(text, { name, years, values, texts, missing = [], note = null }) {
  const change = round(values.at(-1) - values[0]);
  const pct = values[0] > 0 ? ` (${change >= 0 ? "+" : "−"}${Math.abs((change / values[0]) * 100).toFixed(1)}%)` : "";
  const goes = GOES.test(text) || MORE_THAN.test(text);
  const down = /\b(?:down|decreas\w*|drop\w*|less|lower)\b/.test(text);
  const open = /^\W*(?:how|what|by how|show|give|tell)\b/.test(text);
  const verdict = open ? "" : change === 0 ? "No change. " : change > 0 !== down ? "Yes. " : "No. ";
  const extreme = text.match(EXTREME)?.[0];
  const costs = /^Expenses|^Fixed/.test(name);
  const low = extreme === "best" ? costs : extreme === "worst" ? !costs : /lowest|least|smallest/.test(extreme || "");
  const best = values.reduce((b, v, i) => ((low ? v < values[b] : v > values[b]) ? i : b), 0);
  const sum = round(values.reduce((s, v) => s + v, 0));
  const chart = values.every((n) => n >= 0) && values.some((n) => n > 0)
    ? `\n${xyChart({ title: `${name} by year (USD)`, years, yLabel: "USD", series: [{ kind: /\bline (?:chart|graph)\b/.test(text) ? "line" : "bar", values }] })}`
    : null;
  return [
    goes ? `${verdict}${name} ${change >= 0 ? "went up" : "went down"} by ${usd(Math.abs(change))}${pct}:` : `${name} by year:`,
    ...years.map((y, i) => `- **${y}:** ${texts[i]}`),
    extreme && !goes ? `- **${/best|worst/.test(extreme) ? cap(extreme) : low ? "Lowest" : "Highest"}:** ${years[best]}` : null,
    /\b(?:total|altogether|combined|in all)\b|\ball \w+ years\b/.test(text) ? `- **Total:** ${usd(sum)}` : null,
    /\b(?:average|avg)\b/.test(text) ? `- **Average per year:** ${usd(sum / years.length)}` : null,
    goes ? null : `- **Change ${years[0]} to ${years.at(-1)}:** ${change >= 0 ? "+" : "−"}${usd(Math.abs(change))}${pct}`,
    missing.length ? `No figures for ${missing.join(", ")}.` : null,
    note,
    chart,
  ].filter(Boolean).join("\n");
}

function categoryAnswer(year, yearId, home, f, customs, text = "") {
  const rows = (home ? [home] : f.homes).flatMap((h) => rowsOf(year, h, "expense", customs));
  if (!rows.length) return `There are no ${home ? `${homeName(home)} ` : ""}expenses in **${yearId}** yet.`;
  const groups = new Map();
  for (const row of rows) {
    const key = `${row.home}:${row.category}`;
    const group = groups.get(key) || { home: row.home, name: row.category, amount: 0, usd: 0 };
    group.amount += row.amount;
    group.usd += inUsd(row, f.rates);
    groups.set(key, group);
  }
  const sorted = [...groups.values()].sort((a, b) => b.usd - a.usd);
  const whole = sorted.reduce((s, g) => s + g.usd, 0) || 1;
  const mixed = new Set(rows.map((r) => r.home)).size > 1;
  const title = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const shown = sorted.slice(0, 6).map((g) => ({
    name: `${title(g.name)}${mixed ? ` (${homeName(g.home)})` : ""}`, text: money(g.home, g.amount, f.rates), usd: g.usd,
  }));
  const rest = sorted.slice(6).reduce((s, g) => s + g.usd, 0);
  if (rest > 0) shown.push({ name: "Everything else", text: usd(rest), usd: rest });
  const pie = shown.length > 1
    ? `\n\n\`\`\`mermaid\npie title ${yearId}${home ? ` ${homeName(home)}` : ""} expenses in dollars\n${shown.map((g) => `  "${g.name.replace(/"/g, "").slice(0, 28)}" : ${Math.round(g.usd)}`).join("\n")}\n\`\`\``
    : "";
  const count = new Set(rows.map((r) => r.category)).size;
  const head = /\b(?:how many|what|which) categories\b/.test(text) && !/\b(?:top|most|biggest|highest)\b/.test(text)
    ? `**${count}** spending ${count === 1 ? "category" : "categories"} in **${yearId}**`
    : `Top categories for **${yearId}**`;
  return `${head}${home ? ` in ${homeName(home)}` : ""}:\n${shown.map((g) => `- **${g.name}:** ${g.text} (${percent(g.usd, whole)})`).join("\n")}${pie}`;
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

const ALL_CAPS = { add: true, edit: true, delete: true, categories: true, ledgerOps: true };
const list = (items) => (items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items.at(-1)}` : items[0] || "");

/** The thing a question names ("…on Netflix", "how much fitrah did we pay"), or "". */
function namedThing(said, words) {
  const after = said.match(/\b(?:spen[dt]|spending|pay|paid|cost|expenses?|earn(?:ed)?|invest(?:ed)?|much|give|gave|given|donated?)\b.*?\b(?:on|for|at|from|is|was|to)\s+(?:the\s+|our\s+|my\s+)?([\p{L}\p{N}][\p{L}\p{N} '&-]*)/iu)?.[1];
  const before = said.match(/\bhow much\s+([\p{L}\p{N}][\p{L}\p{N} '&-]*?)\s+(?:did|do|does|have|has|was|were|is)\b/iu)?.[1];
  const thing = [after, before].find((t) => t && words.some((w) => tokens(t).includes(w)));
  return thing ? thing.replace(/\b(?:in|during|this|last|for|over|across|since)\b.*$/i, "").trim() : "";
}

/** Everyday Hindi and Urdu money words, so those questions reach the same answers. */
const OTHER_WORDS = [
  [/पिछले साल|पिछला साल|پچھلے سال|پچھلا سال|\bpich[ha]*le? (?:saal|sal)\b/giu, "last year"],
  [/इस साल|اس سال|\b(?:is|iss) (?:saal|sal)\b/giu, "this year"],
  [/खर्चा|खर्च|خرچہ|خرچ|\bkh?arch[ae]?\b/giu, "spend"],
  [/कमाई|आमदनी|आय|کمائی|آمدنی|\b(?:kamai|aamdani|amdani|kamaya)\b/giu, "income"],
  [/बचत|بچت|\bbachat\b/giu, "savings"],
  [/निवेश|سرمایہ کاری|\bnivesh\b/giu, "investments"],
  [/ज़कात|ज़कात|जकात|زکوٰۃ|زکوۃ|زکات|\bzakaat\b/giu, "zakat"],
  [/भारत|इंडिया|انڈیا|بھارت|\bbharat\b/giu, "India"],
  [/अमेरिका|अमरीका|امریکہ|\bamrika\b/giu, "USA"],
  [/कितना|कितनी|कितने|کتنا|کتنی|کتنے|\bkitn[aie]\b/giu, "how much"],
];
export function inEnglish(message) {
  const text = String(message || "");
  const out = OTHER_WORDS.reduce((t, [from, to]) => t.replace(from, ` ${to} `), text);
  if (out === text) return text;
  // What is left of the sentence is grammar, not the name of something.
  return out
    .replace(/[\u0900-\u097F\u0600-\u06FF]+/gu, " ")
    .replace(/\b(?:hua|hui|hue|hai|hain|tha|thi|kya|ka|ki|ke|ko|me|mein|main|humara|hamara|hamari|humne|hamne|batao|dikhao|kiya|gaya|se|par)\b/giu, " ")
    .replace(/\s+/g, " ").trim();
}

/**
 * @param {string} message
 * @param {{ ledger: object, members?: object[], member?: object | null, canWrite?: boolean, caps?: object, today?: string }} ctx
 * @returns {{ answer: string, local?: boolean, named?: boolean } | null} null when the general year summary should answer
 */
export function answerFromLedger(message, { ledger: raw, members = [], member = null, canWrite = true, caps = ALL_CAPS, today } = {}) {
  const said = inEnglish(message).replace(/[‘’]/g, "'").trim();
  const text = said.toLowerCase();
  if (!text) return null;
  const owner = member?.role === "owner";
  const english = /\b(?:what|whats|who|whom|how|which|when|where|why|tell|show|list|give|will|should|can|could|is|are|do|does|did|ignore|the|my|our|your)\b/.test(text);

  const help = helpAnswer(text, { owner, canWrite, caps, homes: raw?.homes });
  if (help) return { answer: help, local: true };
  if (SECRET.test(text)) return { answer: `I can't show passwords, keys or other secrets. I can only answer questions about your family's money.\n${TRY}`, local: true };

  const available = listLedgerYearIds(raw);
  if (/\b(?:what|which|how many) years\b/.test(text) && available.length) {
    return { answer: `Family has ${list(available.map((y) => `**${y}**`))}.` };
  }
  const years = yearsAsked(said, raw, today);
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

  // Family holds a total a month for each category, sent over from everyone's Daily.
  if (asksForInsight(text)) {
    const { home = "" } = homesIn(said, every);
    const of = (type) => available.flatMap((y) => {
      const rates = figures(ledger.years[y], every).rates;
      return (home ? [home] : every).flatMap((h) => rowsOf(ledger.years[y], h, type, customs)).filter((r) => r.monthly && !r.wholeYear)
        .map((r) => ({ month: monthKey(r.at), name: r.category, amount: home ? r.amount : inUsd(r, rates) }));
    });
    const spent = of("expense");
    if (!spent.length) return { answer: "I need spending by month to look at this, and Family has none yet. It fills in by itself once someone's Daily has transactions.", local: true };
    const unit = home ? currencyOf(home) : "USD";
    const { answer, speak, top } = studySpending({ spent, earned: of("income"), months: monthsAsked(text, now), money: (n) => cash(unit, n), unit, who: "Your family", place: home ? ` in ${homeName(home)}` : "", today: now });
    return { answer, speak, local: true, ...(top ? { choices: ["Analyse our family's spending for the last 6 months", `How much did we spend on ${top} this year?`, "Which month did we spend the most?", "How much zakat is due?"] } : {}) };
  }

  if (zakatName.test(text)) {
    if (years.length > 1) return null;
    return zakatAnswer(text, ledger, yearId, customs);
  }
  if (/\bnisab\b/.test(text)) {
    const z = ledgerZakatDue(ledger, yearId);
    return {
      answer: z.nisabUsd
        ? `Nisab is the least wealth on which zakat is due. Your rules use the value of **${z.nisabGrams} g of ${z.rules.nisab}**, which is **${usd(z.nisabUsd)}**. The Hanafi weights are 87.48 g of gold or 612.36 g of silver; others round them to 85 g and 595 g.\nBarakah counts **${usd(z.totalUsd)}** of zakatable wealth for **${yearId}**${z.belowNisab ? ", which is below it, so none is due" : ""}.`
        : `Nisab is the least wealth on which zakat is due: the value of 87.48 g of gold or 612.36 g of silver by the Hanafi weights, or 85 g and 595 g rounded. Scholars differ on the exact weights.\nYou can choose yours on the Zakat page. Until then Barakah doesn't check it. It counts **${usd(z.totalUsd)}** of zakatable wealth for **${yearId}**.`,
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
    return { answer: `I can't predict the future or give investment advice. I can only tell you what is in your family's money.\n${TRY}`, local: true };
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
  const place = homesIn(limit ? limit.rest : said, every);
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

  const asset = assetAnswer(text, year, yearId);
  if (asset) return { answer: asset, local: true };

  const charted = /\b(?:charts?|diagrams?|graphs?|pie|visual\w*|mermaid)\b/.test(text);
  const byCategory = /\bwhere\b.*\bmoney\b.*\b(?:go|goes|going|gone|went)\b|\bcategor|\bbreak\w*\b.*\b(?:spend\w*|expens\w*)|\b(?:spend\w*|expens\w*)\b.*\bbreak\w*/.test(text) || (charted && metrics.length === 1 && metrics[0] === "expense");

  // "Our family" says whose money it is. It is not the name of an entry.
  const words = tokens(withoutPlaces(text.replace(/\b(?:our|my|the|whole|entire|as a|your) (?:whole |entire )?(?:family|household)(?:'s)?\b|\bfamily (?=(?:spen[dt]\w*|expens\w*|income|total|sav\w*|earn\w*)\b)/gi, " "), every)).filter((t) => !FILLER.has(t) && !/^\d+$/.test(t));
  const typed = metrics.filter((m) => ["income", "expense", "invest", "fixed"].includes(m));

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
      answer: [`**${percent(part, whole)}** of ${{ income: "income", invest: "investments", expense: "spending" }[base]}${where} in **${yearId}**: ${usd(part)} of ${usd(whole)}.`, ...entryLines(rows, f.rates), categoryNote(rows)].filter(Boolean).join("\n"),
      local: true,
    };
  }

  if (wantsShare && !(GOES.test(text) && years.length > 1) && metrics.some((m) => m !== "income")) {
    const metric = metrics.find((m) => m !== "income");
    const whole = usdFor(f, home, "income");
    if (!(whole > 0)) return { answer: `There is no income in **${yearId}** to compare with.` };
    const what = { expense: "spent", invest: "invested", saved: "saved", net: "left over", fixed: "fixed costs" }[metric];
    return { answer: `**${percent(usdFor(f, home, metric), whole)}** of income was ${what} in **${yearId}**${home ? ` in ${homeName(home)}` : ""}: ${amountFor(f, home, metric)} of ${amountFor(f, home, "income")}.` };
  }

  // Several years for one home, or for a figure the general comparison does not cover.
  const present = years.filter((y) => available.includes(y));
  if (years.length > 1) {
    const metric = metrics.find((m) => m !== "income") || metrics[0] || "";
    if (present.length < 2) return null;
    const missing = years.filter((y) => !available.includes(y));
    const thing = words.length ? thingByYear(ledger, present, home ? [home] : every, words, typed, customs) : null;
    if (thing) return { answer: byYearAnswer(text, { ...thing, years: present, missing }), local: true };
    const named = namedThing(said, words);
    if (named) return { answer: `I couldn't find “${named}” in ${list(present.map((y) => `**${y}**`))}. It may be under another name.`, local: true };
    const goes = GOES.test(text) || MORE_THAN.test(text);
    const asksSum = /\b(?:total|altogether|combined|in all|average|avg|best|worst)\b|\ball \w+ years\b|\bline (?:chart|graph)\b/.test(text);
    const own = metric && (home || goes || metrics.length === 1 && (metric !== "expense" || asksSum));
    if (!own) return null;
    const values = present.map((y) => figures(ledger.years[y], every));
    return {
      answer: byYearAnswer(text, {
        name: `${METRIC_NAME[metric]}${home ? ` in ${homeName(home)}` : ""}`,
        years: present, missing,
        values: values.map((v) => usdFor(v, home, metric)),
        texts: values.map((v) => amountFor(v, home, metric)),
      }),
    };
  }

  // Which home…?
  const pick = /\b(?:which|what) (?:home|house|country|side)\b|\bwhere (?:do|did) we\b.*\b(?:more|most|less|least)\b/.test(text);
  const several = place.some?.length > 1 ? every.filter((x) => place.some.includes(x)).concat(place.some.filter((x) => !every.includes(x))) : every;
  if ((pick || both || /\bby (?:home|country|india|usa)\b/.test(text)) && several.length > 1) {
    const metric = metrics.find((m) => m !== "income") || metrics[0];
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
    const at = (h) => matching(["expense", "income", "invest", "fixed"].flatMap((t) => rowsOf(year, h, t, customs)), words).length;
    if (!at(home)) home = every.find((x) => x !== home && at(x)) || home;
  }
  const homes = home ? [home] : place.some?.length ? place.some : every;
  const gather = (types) => homes.flatMap((h) => types.flatMap((t) => rowsOf(year, h, t, customs)));
  const inPlace = home ? ` in ${homeName(home)}` : "";
  let types = typed.includes("fixed") ? ["fixed"] : typed.length ? typed : ["expense", "income", "invest", "fixed"];
  // "How much rent did we receive" is income even though it also says "pay" nowhere.
  if (typed.length === 1 && typed[0] === "expense") types = ["expense", "fixed"];
  // "Invested 401k" and "how much support did we give" both name a thing, not a list.
  let found = words.length ? matching(gather(types), words) : [];
  if (!found.length && words.length && typed.length) found = matching(gather(["expense", "income", "invest", "fixed"]), words);

  const wholeLedger = !typed.length && /\b(?:transactions?|entries|everything|happen\w*)\b/.test(text);
  // "Which month did we get the most dividends?" adds up each month first, then compares them.
  const byMonth = !WHICH_MONTH.test(text) && !limit && /\bby month\b|\bmonth by month\b|\beach month\b/.test(text);
  if ((byMonth || WHICH_MONTH.test(text)) && !typed.includes("fixed")) {
    const pool = found.length ? found.filter((r) => typed.length !== 1 || r.type === typed[0] || !found.some((x) => x.type === typed[0])) : namedThing(said, words) ? [] : gather(typed.length ? typed : ["expense"]);
    const dated = pool.filter((r) => r.at && !r.wholeYear && r.type !== "fixed" && monthKey(r.at).startsWith(yearId));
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
    const pool = found.length ? found : gather(typed.length ? types.filter((t) => t !== "fixed") : wholeLedger ? ["expense", "income", "invest"] : ["expense"]);
    const rows = pool.filter((r) => r.at && monthKey(r.at) >= start && monthKey(r.at) <= end).sort((a, b) => a.at.localeCompare(b.at));
    const undated = pool.filter((r) => !r.at).length;
    const note = undated ? `\n_${undated} ${undated === 1 ? "transaction has" : "transactions have"} no date, so ${undated === 1 ? "it is" : "they are"} not counted._` : "";
    const kind = wholeLedger ? "transactions" : typed[0] === "income" ? "income" : typed[0] === "invest" ? "investments" : "expenses";
    if (!rows.length) return { answer: `I couldn't find any ${kind}${inPlace} dated ${name}.${note}`, local: true };
    // Money in and money out are never added into one total.
    const single = new Set(rows.map((r) => r.type)).size === 1;
    const sum = round(rows.reduce((s, r) => s + inUsd(r, f.rates), 0));
    return { answer: [`${name}${inPlace}${rows.every((r) => r.monthly) ? "" : ", by the date each transaction was added"}:`, ...entryLines(together(rows), f.rates), single ? `- **Total:** ${usd(sum)}` : null, categoryNote(found)].filter(Boolean).join("\n") + note, local: true };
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
    return { answer: [`${kind} ${what}${inPlace} in **${yearId}** (${rows.length}):`, ...entryLines(rows, f.rates), single && rows.length > 1 ? `- **Total:** ${usd(rows.reduce((s, r) => s + inUsd(r, f.rates), 0))}` : null, categoryNote(found)].filter(Boolean).join("\n"), local: true };
  }

  if (byCategory && !found.length) return { answer: categoryAnswer(year, yearId, home, f, customs, text) };

  const counted = /\bhow many\b|\bnumber of\b/.test(text);
  if (counted && (typed.length || /\b(?:transactions?|entries|items|records)\b/.test(text))) {
    const rows = found.length ? found : gather(typed.length ? typed : ["expense", "income", "invest", "fixed"]);
    const count = (t) => rows.filter((r) => r.type === t).length;
    const parts = ["expense", "income", "invest", "fixed"].filter(count).map((t) => `- **${METRIC_NAME[t]}:** ${count(t)}`);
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

  const perMonth = PER_MONTH.test(text) && !typed.includes("fixed");
  const months = monthsSoFar(yearId, now);
  const spread = `over ${months} ${months === 1 ? "month" : "months"}${months < 12 ? " so far" : ""}`;
  if (perMonth && found.length && new Set(found.map((r) => r.type)).size === 1 && found[0].type !== "fixed") {
    const sum = found.reduce((s, r) => s + inUsd(r, f.rates), 0);
    return { answer: [`About **${usd(sum / months)}** a month in **${yearId}**: ${usd(sum)} ${spread}.`, ...entryLines(together(found), f.rates), categoryNote(found)].filter(Boolean).join("\n"), local: true };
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

  if (found.length) {
    const sum = round(found.reduce((s, r) => s + inUsd(r, f.rates), 0));
    return {
      answer: [`In **${yearId}**${inPlace}:`, ...entryLines(together(found).sort((a, b) => inUsd(b, f.rates) - inUsd(a, f.rates)), f.rates), found.length > 1 && new Set(found.map((r) => r.type)).size === 1 ? `- **Total:** ${usd(sum)}` : null,
        alsoIn && found.some((r) => currencyOf(r.home) !== alsoIn && currencyOf(r.home) === "USD") ? `- **In ${alsoIn === "INR" ? "rupees" : alsoIn}:** ${cash(alsoIn, sum * rateIn(year, alsoIn))}` : null,
        categoryNote(found)].filter(Boolean).join("\n"),
      local: true,
    };
  }
  // "…on Netflix": the thing was named, and it is not here.
  const name = namedThing(said, words);
  if (name) {
    return { answer: `I couldn't find “${name}” in **${yearId}**${inPlace}. It may be under another name. Ask me to list the expenses to check.`, local: true };
  }

  const listing = /\b(?:list|show|sources?)\b/.test(text) && !/\b(?:total|summar\w*)\b/.test(text);
  if ((listing && (typed.length || /\b(?:transactions?|entries|everything)\b/.test(text))) || typed.includes("fixed")) {
    const rows = gather(typed.includes("fixed") ? ["fixed"] : typed.length ? typed : ["expense", "income", "invest"]).sort((a, b) => inUsd(b, f.rates) - inUsd(a, f.rates));
    if (!rows.length) return { answer: `There are no transactions like that${inPlace} in **${yearId}** yet.`, local: true };
    const fixed = typed.includes("fixed");
    // As on the Fixed page: the USA's are counted by the year, every other country's by the month.
    const mixed = fixed && new Set(rows.map((r) => (r.home === "US" ? "year" : "month"))).size > 1;
    const what = fixed ? (mixed ? "Fixed costs (the USA's are for a year, the others for a month)" : rows[0]?.home === "US" ? "Fixed costs a year" : "Fixed costs a month") : typed.length === 1 ? METRIC_NAME[typed[0]] : "Transactions";
    const single = typed.length === 1 || typed.includes("fixed");
    const sum = round(rows.reduce((s, r) => s + inUsd(r, f.rates), 0));
    return { answer: [`${what}${inPlace} in **${yearId}**:`, ...entryLines(together(rows), f.rates), single && rows.length > 1 && !mixed ? `- **Total:** ${usd(sum)}` : null].filter(Boolean).join("\n"), local: true };
  }

  // Totals.
  if (/\bspen\w*\b.*\bmore\b.*\b(?:earn|income|make|came in)|\bliv\w* (?:within|beyond) our means\b/.test(text)) {
    const over = usdFor(f, home, "expense") > usdFor(f, home, "income");
    return { answer: [`${over ? "Yes" : "No"}, in **${yearId}**${inPlace} ${over ? "more was spent than came in" : "less was spent than came in"}:`, `- **Income:** ${amountFor(f, home, "income")}`, `- **Expenses:** ${amountFor(f, home, "expense")}`, `- **Difference:** ${usd(Math.abs(usdFor(f, home, "saved")))}`].join("\n") };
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
  if (home && !charted) return { answer: homeSnapshot(f, home, yearId).join("\n") };

  const aboutLedger = metrics.length || years.length || charted || /\b(?:summar\w*|overview|snapshot|ledger|money|budget|finances?|doing)\b/.test(text);
  if (!aboutLedger && english && text.split(/\s+/).length > 2) {
    return { answer: `I can only answer questions about your family's money.\n${TRY}`, local: true };
  }
  return null;
}

function rateAnswer(ledger, yearId, text, f) {
  const fx = ledgerFxStatus(ledger, yearId);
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
