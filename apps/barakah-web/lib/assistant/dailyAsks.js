/**
 * Questions about one thing of their own: one debt and when it ends, a wallet's goal, wealth some years ahead,
 * one more payment, one less subscription. Each is worked out from the person's own Daily with plain sums.
 * What cannot be known from it, such as a loan's interest rate, is said, never guessed.
 */
import { categoryOf, cents, countriesOf, dailySums, GROWS, moneyText, openWallets, walletOf } from "../../src/daily/book.js";
import { addDays } from "../../src/daily/day.js";
import { countryName } from "../../src/countries.js";
import { inHome } from "../../src/homes.js";
import { MONTH_NAMES, monthBack, monthName, NEEDED } from "./insights.js";
import { amountSaid, amountsSaid } from "./amountSaid.js";
import { plain } from "./planAhead.js";
import { typical, usualMonth } from "./usualMonth.js";
import { isTypo } from "./typo.js";
import { walletsIn, walletsNamed } from "./walletSaid.js";
import { tokens } from "./writeParse.js";

const N = String.raw`(?:\p{Sc}\s?)?\d[\d,.]*\s?(?:k|thousand|lakhs?|lacs?|million|crores?)?`;
const PER = String.raw`(?:a|per|each|every|\/)\s?(?:day|week|fortnight|month|year)|(?:daily|weekly|monthly|yearly|annually)`;
const has = (source, flags = "u") => new RegExp(source, flags);
const DEBT = /\b(?:loans?|debts?|mortgage|credit cards?|card|what (?:i|we) owe)\b/;
const CLEAR = String.raw`(?:clear(?:ed|ing)?|pay(?:ing)? (?:\w+ ){0,4}?(?:off|down|back)|paid (?:off|back)|settl(?:e|ed|ing)|finish(?:ed|ing)?|get(?:ting)? rid of|wip(?:e|ing) (?:out|off)|kill)`;
const KEEP = String.raw`(?:sav(?:e|ing|ings)|invest(?:ing|ments?)?|put(?:ting)? (?:it |money |more )?(?:in|into|aside|away|towards?)|build(?:ing)? up)`;
const OR = String.raw`(?:or|before|versus|vs\.?|rather than|instead of)`;
const STOP = String.raw`(?:drop(?:ped|ping)?|cancel(?:led|ling|ed)?|stop(?:ped|ping)?(?: paying(?: for)?)?|quit(?:ting)?|give up|gave up|giving up|got? rid of|get rid of|getting rid of|cut out|unsubscribe from|without)`;
const LOSE = String.raw`(?:stop(?:s|ped)?|quits?|los(?:e|es|t|ing)|leaves?|gives? up|ends?)`;
const EARNING = String.raw`(?:freelanc\w*|work(?:ing)?|jobs?|salary|income|pay|side (?:hustle|gig|job)|business|gig|contract|rent (?:income|received)|flat rent|tenants?)`;
const SMALL = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, fifteen: 15, twenty: 20 };
const YEARS = /\b(?:in|over|after|for|within|by)\s+(?:the\s+next\s+|about\s+)?(\d{1,2}|a|a couple of)\s*(?:years?|yrs?)\b|\b(\d{1,2})\s*(?:years?|yrs?)\s*(?:from now|time|later|ahead|down the (?:line|road))\b/;
const CARRY = /\b(?:carry|carries|carrying|keep|keeps|go|goes|continue|continues) (?:on|going)?\s*(?:like (?:this|that|now)|as (?:it is|we are|i am|now)|the same)\b|\bat this (?:rate|pace)\b/;

/** "A 25k car" with its amount written out. */
const spelled = (message) => String(message || "").replace(/(?<![\d.,\p{L}])(\d[\d,]*(?:\.\d+)?)\s?k\b/giu, (_, n) => String(Math.round(Number(n.replace(/,/g, "")) * 1000)));
/** In small letters, with number words as digits. */
const read = (message) => String(plain(spelled(message))).replace(new RegExp(`\\b(${Object.keys(SMALL).join("|")}) (?=(?:years?|yrs?|months?|weeks?)\\b)`, "g"), (_, n) => `${SMALL[n]} `).replace(/\byrs?\b/g, "years").replace(/\s+/g, " ").trim();

/** Which of these a question is, if any. `text` is what was typed. */
export function asksOwn(given) {
  const message = spelled(given);
  const raw = String(message || "").toLowerCase().replace(/[‘’]/g, "'"), t = read(message);
  const amount = /\d/.test(t), each = has(`\\d[\\d,.]*\\s?(?:k|thousand|lakhs?|\\p{L}+)?(?: \\p{L}+){0,3} (?:${PER})(?!\\p{L})|\\b(?:monthly|weekly|yearly)\\b.*\\d`).test(t);
  if (/\bzakat|\bbudgets?\b/.test(t) && !has(`\\b(?:what|how)\\b.*\\bif\\b.*\\bbudget\\b|\\bif (?:i|we)\\b.*\\bbudget\\b`).test(t)) return "";
  if (/\bbudget\b/.test(t)) return amount && /\b(?:add|raise|increase|put|give|take|cut|reduce|lower|drop|set|change|make)\b/.test(t) && !/\b(?:last|past|next) (?:\d+ )?months?\b/.test(t) ? "budget" : "";
  if (/\b(?:halal|haram|sharia\w*|shari'?ah?|islamically|permissible)\b/.test(t) && /\b(?:invest\w*|funds?|stocks?|shares?|portfolio|etfs?|gold|savings?)\b/.test(t)) return "halal";
  if (/^\W*(?:please )?(?:i (?:want|need|would like) to )?(?:add|set|create|make|start|new|open|have)\b (?:(?:me|us|up|a|an|new|my|our|another|savings?|saving)\s+)*(?:goal|target)\b/.test(t) && amount) return "newgoal";
  if (/^\W*(?:please )?(?:update|set|change|make|correct|fix|edit)\b.* (?:to|as|at|is) \D{0,4}\d[\d,.]*\s?(?:k|thousand|lakhs?)?(?: \p{L}+)?[\s.!]*$/u.test(t) || /\bis (?:now |currently )?worth \D{0,4}\d/.test(t)) return "value";
  // "Add 50 dollars loan interest" is something to add, whatever else is in it.
  if (/^\W*(?:please )?(?:(?:i|we) (?:just )?)?(?:add|record|log|enter|delete|remove|paid|spent|bought|got|received|earned)\b/.test(t) && !/\bif\b/.test(t)) return "";
  if (/\b(?:any(?:one|body| one)?|some(?:one|body)|who|people|friends?)\b.*\bowes? (?:us|me)\b|\b(?:owed|owing) to (?:us|me)\b|\b(?:am i|are we) owed\b|\b(?:money|what|how much) (?:have |did )?(?:i|we)(?:'ve| have)? (?:lent|loaned)\b/.test(t)) return "owedus";
  // "At 12% interest, paying $250 a month, how long?" is how long the debts take, not what the interest comes to.
  if (/\binterest\b/.test(t) && !(each && /\b(?:gone|how long|when|clear|pay off)\b/.test(t)) && !/\b(?:interest(?:ed)? in|earn\w*|savings? interest|interest rates?\b.*\b(?:next|predict|go))\b/.test(t) && (/\b(?:pay\w*|paid|charged?|costs?|costing)\b/.test(t) || DEBT.test(t))) return "interest";
  if (/^\W*(?:please )?(?:mark|set|record|show|make)\b.*\b(?:as )?(?:paid(?: off)?|settled|cleared|closed|done|finished|zero)\W*$/.test(t) && !/\bbills?\b/.test(t)) return "settled";
  const clears = has(`\\b${CLEAR}\\b`).test(t);
  if (clears && has(`\\b${OR}\\b`).test(t) && has(`\\b${KEEP}\\b|\\b(?:hajj|umrah|deposit|goal|emergency|retirement|pension)\\b`).test(t) && !/\bwhen\b|\bhow long\b/.test(t) && !each) return "order";
  if (clears && !amount && (/\b(?:right now|now|today|at once|straight away|in one go|immediately|outright|in full|all at once|this minute|with (?:what|the (?:cash|money)|our|my)\b.*|have enough|enough (?:money|cash)?)\b/.test(t)) && /\b(?:can|could|enough|able)\b/.test(t)) return "clearnow";
  if (/\b(?:extra|more|another|additional|on top|over(?:pay|payment))\b/.test(t) && each && /\b(?:pay\w*|put\w*|add\w*|throw\w*|overpay\w*|chuck\w*|loan|debts?|mortgage)\b/.test(t) && /\b(?:loans?|debts?|mortgage|card)\b/.test(t)) return "payoff";
  if (/\bhow much\b.*\b(?:left|remaining|still|owe|to go)\b/.test(t) && !amount && !/\b(?:did|was|were|total|altogether|in all)\b/.test(t) && (/\bowe\b/.test(t) || DEBT.test(t))) return "payoff?";
  if (!/\b(?:did|was|were)\b/.test(t) && (/\bwhen\b|\bhow long\b|\bhow many (?:months|years|payments)\b|\bwhat (?:date|month|year)\b/.test(t)) && (clears || /\b(?:gone|over|done|free of|paid|owe nothing|end|left on|to go)\b/.test(t))) return "payoff?";
  if (/\bif (?:i|we) (?:pay|paid|put)\b/.test(t) && each && !/\b(?:invest\w*|sav\w+|aside)\b/.test(t) && !/\bput\b.*\b(?:extra|more|another)\b/.test(t)) return "payoff?";
  if (/\bretir(?:e|ed|ing|ement)\b/.test(t) && !/\b(?:wallets?|accounts?|balance|spen[dt]|contribut\w*)\b/.test(t) && (/\bat (?:age )?\d\d\b|\bi(?:'m| am) \d\d\b|\bage\b|\b(?:how much|enough|what) .*\b(?:need|have|save|should)\b|\benough\b/.test(t))) return "retire";
  if (/\b(?:move|moved|moving|go|went|live|lived|living|relocate[d]?|settle[d]?|return(?:ed)?)\b.*\b(?:back|to|in|only)\b/.test(t) && /\b(?:what if|if (?:i|we)|suppose|would)\b/.test(t) && !amount) return "moveto";
  if (/\bafford\b/.test(t) && amount && !each && !/\b(?:rent|mortgage|emi|save|holiday every)\b/.test(t)) return "afford";
  if (has(`\\bif\\b.*\\b(?:i|we|\\p{L}+) (?:\\p{L}+ )?${LOSE}\\b.*\\b${EARNING}\\b`).test(t) && !/\bspen/.test(t) && !/\bif (?:i|we) (?:lose|lost) (?:my|our) (?:job|income|salary)\b/.test(t)) return "lose";
  if (/\bif\b.*\b(?:income|salary|pay|earnings?)\b.*\b(?:drop|fall|fell|go(?:es)? down|down|less|lower|cut)\w*\b/.test(t) && each) return "losen";
  if (has(`\\b(?:if|when|by|would|save)\\b.*\\b${STOP}\\b`).test(t) && !/%|\bpercent\b|\bhalf\b|\bby \D{0,3}\d/.test(t) && !amount && !DEBT.test(t)) return "stop";
  if (/\b(?:if|suppose|say|what would)\b.*\b(?:rise|rises|rose|risen|increase[sd]?|jump(?:s|ed)?|climb(?:s|ed)?|go(?:es)? up|went up|gets? \D{0,4}\d+ ?(?:%|percent) (?:dearer|more expensive)|up by)\b/.test(t) && amount && !/\b(?:income|salary|pay rise|wages?|earnings?|budget|invest\w*|stocks?|markets?)\b/.test(t)) return "dearer";
  if (/\bif (?:i|we) (?:\p{L}+ )?(?:send|sent|give|gave|gift|pay|paid|spend|spent|lend|lent|donate[d]?|support(?:ed)?|start(?:ed)? (?:sending|giving|paying))\b/u.test(t) && each && !/\b(?:less|extra on)\b/.test(t)) return "send";
  if (/\b(?:lump sum|if (?:i|we)|invest\w*|put|deposit)\b|^\W*\D{0,3}\d/.test(t) && /\d\s?(?:%|percent)/.test(t) && !each && YEARS.test(t) && !/\bnet worth\b|\bwealth\b|\b(?:reach|goal|target|need|to have)\b/.test(t) && amountsSaid(message, "USD").length) return "lump";
  if (has(`^\\W*(?:please )?(?:save|put aside|set aside) ${N}(?: \\p{L}+)? (?:${PER})\\W*$`).test(t)) return "extra";
  if (has(`\\b(?:extra|more|another|additional)\\b`).test(t) && each && /\b(?:sav\w+|put|set|invest\w*|aside|add)\b/.test(t) && /\b(?:if|suppose|say|would|adding|what (?:does|do|is)|how much)\b/.test(t) && !/\bhow (?:can|do|should|could) (?:i|we)\b/.test(t)) return "extra";
  if (each && YEARS.test(t.replace(/(\d+) months\b/g, "for 1 years")) && /\b(?:how much (?:is|would|does|will) (?:that|it|this)|what(?:'s| is| does| would) (?:that|it|this)|in total|altogether|add up|come to)\b/.test(t) && !/\b(?:sav\w*|invest\w*|aside|loan|afford)\b/.test(t)) return "times";
  if ((/\bnet worth\b|\bwealth\b|\bwhere (?:will|would|are) (?:i|we)\b.*\bbe\b|\bwhat (?:will|would) (?:i|we) be worth\b|\bhow (?:much|rich) (?:will|would) (?:i|we) (?:have|be)\b/.test(t) || CARRY.test(t)) && YEARS.test(t) && !each && !/\b(?:did|was|were|had|ago|last|saved|save)\b/.test(t)) return "ahead";
  if (/\b(?:what|how much|how big|percent\w*|share|part|portion|fraction)\b.*\b(?:of|is) (?:my|our|all|total)?\b.*\b(?:wealth|net worth|money|assets?|savings|total|everything)\b/.test(t) && /\b(?:is|are|sits?|held|in) (?:\w+ ){0,4}?(?:stocks?|shares?|equit(?:y|ies)|funds?|etfs?|gold|cash|investments?|crypto|property)\b/.test(t) && /\b(?:share|percent\w*|part|portion|fraction|%)\b/.test(t)) return "sharein";
  if (/\b(?:how|where|what|find|show|help|ways?|can)\b/.test(t) && !/\bif\b/.test(t) && amount && has(`\\b(?:cut|trim|shave|slash|find|free up|reduce|lower|save)\\b.*\\d`).test(t) && /\b(?:cut|trim|shave|slash|free up|reduce|lower)\b/.test(t) && (each || /\bspending|costs?|expenses?|bills?\b/.test(t)) && !/%|\bpercent\b|\bto \D{0,3}\d/.test(raw)) return "cut";
  if (!amount && /\b(?:how much (?:more|left|longer|further|to go|is (?:left|missing)|do (?:i|we) (?:still )?(?:need|have (?:left|to go)))|how (?:far|close|near)|how long (?:until|till|before|to|will|would)|when (?:will|can|do|would|are|am)|what(?:'s| is) (?:left|missing)|remaining|still (?:need|to go|to save)|left to|reach|on track|progress|goals?|targets?)\b/.test(t) && !/\b(?:did|spen[dt]\w*|budget|earn\w*|due|bills?)\b|\b(?:invest\w*|income|zakat) (?:goals?|targets?)\b/.test(t)) return "goal?";
  return "";
}

const listed = (names) => (names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0] || "");
const safe = (name) => String(name || "Other").replace(/[*"`\n[\]]/g, " ").replace(/\s+/g, " ").trim().slice(0, 40) || "Other";
const capital = (words) => words.replace(/^./u, (c) => c.toUpperCase());
const lasts = (n) => (n < 12 ? `${n} month${n === 1 ? "" : "s"}` : `${Math.floor(n / 12)} year${n < 24 ? "" : "s"}${n % 12 ? ` and ${n % 12} month${n % 12 === 1 ? "" : "s"}` : ""}`);
const TIMES = { day: 365, week: 52, fortnight: 26, month: 12, quarter: 4, year: 1 };
const FILLER = new Set("i we my our the a an it that this all of on for to and or if what how much would do does save us me paying pay year month a per in both each spending buying using subscription subscriptions altogether entirely completely then now just".split(" "));

/**
 * @param {string} message
 * @param {{ book: object, today: string, rate: object | number, country?: string }} given
 * @returns {null | { kind: "answer" | "ask", message: string, spoken: string }} null when it is not one of these after all
 */
export function readOwn(typed, { book: whole, today, rate, takeCountry, means = {} }) {
  const message = spelled(typed), kind = asksOwn(message);
  if (!kind || !whole?.wallets?.length) return null;
  const t = read(message), several = countriesOf(whole).length > 1;
  const named = several && !["moveto", "lump", "times", "value", "newgoal", "settled", "send"].includes(kind) ? takeCountry(t, whole) : { country: "", rest: t };
  const sums = dailySums(whole, rate, today, named.country), { book } = sums, main = sums.currency;
  const place = named.country ? ` in ${countryName(named.country)}` : "";
  const exact = (n) => moneyText(main, cents(n)), money = (n) => exact(Math.abs(n) >= 100 ? Math.round(n) : n).replace(/[.,]00(?![\d.,])/, "");
  const balance = sums.balances(), holds = (w) => balance.get(w.id) || 0, worth = (w) => sums.convert(holds(w), w.currency, main);
  const convert = (n, from, to) => sums.convert(n, from, to);
  const ours = /\b(?:we|our|us)\b/.test(t) ? `\n\n_This is from your own Daily${place ? `,${place}` : ""}. What others in your household keep in theirs is not counted._` : "";
  const answer = (words, more = {}) => ({ kind: "answer", message: `${words}${more.plain ? "" : ours}`, spoken: "The answer from their Daily is on the screen.", ...more });
  const list = openWallets(book), debts = list.filter((w) => w.kind === "debt" && holds(w) < -0.004), growing = list.filter((w) => GROWS.includes(w.kind));

  // The usual month, by the one rule in usualMonth.js.
  const now = today.slice(0, 7), first = book.entries.reduce((a, e) => (!a || e.date < a ? e.date : a), "").slice(0, 7);
  const rows = (type) => book.entries.filter((e) => e.type === type && sums.hasCounted(e)).map((e) => ({ e, month: e.date.slice(0, 7), date: e.date, amount: sums.worth(e), note: String(e.note || "").trim(), name: categoryOf(book, e.category)?.name || "Other", group: book.groups.find((g) => g.id === categoryOf(book, e.category)?.group)?.name || "" }));
  const spent = rows("expense"), earned = rows("income").filter((x) => !GROWS.includes(walletOf(whole, x.e.wallet)?.kind));
  const { left, months: base, spent: goes, earned: comes } = usualMonth({ spent, earned, today, single: true }), counted = new Set([...goes.rows, ...comes.rows]);
  const per = (all) => all.reduce((a, x) => a + (counted.has(x) ? x.amount / (x.e.type === "income" ? comes : goes).count : 0), 0);
  const basis = base.length ? `_From ${base.length === 1 ? "your last whole month" : `the average of your last ${base.length} whole months`}${goes.once.size ? ", without one-time purchases" : ""}${goes.odd || comes.odd ? `${goes.once.size ? " and" : ","} without one month that was unlike the rest` : ""}._` : "";
  /** What usually goes into a wallet each month, less what comes out of it, in that wallet's money. */
  const into = (w) => typical(base.map((month) => book.entries.filter((e) => sums.hasCounted(e) && e.date.startsWith(month)).reduce((a, e) => {
    const got = e.type === "transfer" && e.to === w.id ? e.toAmount ?? convert(e.amount, walletOf(whole, e.wallet)?.currency ?? main, w.currency) : 0;
    return a + got - (e.wallet === w.id && e.type !== "income" ? e.amount : 0);
  }, 0))).mean;
  const show = (w, n) => moneyText(w.currency, cents(n)).replace(/[.,]00(?![\d.,])/, "");
  const later = (n) => monthName(monthBack(now, -n));
  const months = (owed, pays) => (pays > 0 ? Math.ceil(Math.round((owed / pays) * 1e6) / 1e6) : Infinity);
  const NO_RATES = "Barakah doesn't keep the interest rate of a loan, so none is counted. Your lender's statement shows it.";
  const said = () => amountSaid(message, main, convert);
  const owing = (w) => ({ w, name: safe(w.name), owed: -holds(w), pays: into(w), gross: book.entries.some((e) => e.type === "transfer" && e.to === w.id && sums.hasCounted(e) && base.includes(e.date.slice(0, 7))) });

  if (kind === "halal") {
    return answer(`I can't judge whether an investment is halal. That is for a scholar, or the fund's own Sharia board.\n\nHow to check one:\n1. Look for “Sharia compliant” in the fund's documents, and who certifies it.\n2. See what the companies in it do. Banks that lend with interest, alcohol, gambling and pork are the usual reasons for a no.\n3. See how much debt and interest income those companies have. Screening services publish this.\n4. Ask a scholar you trust about anything unclear.${growing.length ? `\n\n### What you hold${place}\n${growing.map((w) => `- **${safe(w.name)}:** ${show(w, holds(w))}`).join("\n")}` : ""}`);
  }

  if (kind === "owedus") {
    const lent = whole.wallets.filter((w) => !w.archived && w.kind !== "debt" && (w.kind === "other" && holds(w) > 0.004 || /\b(?:lent|owes?|owed to|loan to|receivable)\b/i.test(w.name)));
    if (lent.length) return answer(`These wallets look like money owed to you:\n${lent.map((w) => `- **${safe(w.name)}:** ${show(w, holds(w))}`).join("\n")}`);
    return answer("I see nothing recorded as owed to you. Daily has no place of its own for money you lent, only for what you owe.\n\nTo follow it, open Daily, go to Wallets and add one named after the person, such as “Lent to Bilal”.", { next: ["How much do I owe?"] });
  }

  if (kind === "interest") {
    if (!debts.length) return answer(`Your Daily${place} has no debt in it, so there is no loan or card to pay interest on.`);
    const about = walletsIn(t, debts), those = (about.length ? about : debts).map(owing);
    const recorded = spent.filter((x) => /\binterest\b/i.test(`${x.note} ${x.name}`) && x.date.startsWith(today.slice(0, 4))).reduce((a, x) => a + x.amount, 0);
    const part = Number(t.match(/(\d+(?:\.\d+)?)\s?(?:%|percent)/)?.[1]) || 0, owed = those.reduce((a, d) => a + convert(d.owed, d.w.currency, main), 0);
    const lines = those.map((d) => `- **${d.name}:** ${show(d.w, d.owed)} owed`).join("\n");
    if (part) return answer(`At ${part}% a year, ${money(owed)} costs about **${money((owed * part) / 100)}** in interest a year, or ${money((owed * part) / 1200)} a month, at what is owed today.\n${lines}`);
    return answer(`${recorded > 0 ? `You recorded **${exact(recorded)}** of interest in ${today.slice(0, 4)}.` : "I can't tell: Barakah doesn't keep the interest rate of a loan or card, and no interest is recorded in your Daily."}\n\nYou owe **${money(owed)}**${place}:\n${lines}\n\nEvery 1% a year on that is about ${money(owed / 100)} a year. Your lender's statement shows the rate. Tell me it, such as “how much interest do I pay at 6%”, and I can work it out.`);
  }

  if (kind === "settled") {
    const about = walletsIn(t, list.filter((w) => w.kind === "debt")), some = about.length ? about : /\b(?:loan|debt)\b/.test(t) ? debts : [];
    if (!some.length) return null;
    const open = some.filter((w) => holds(w) < -0.004);
    if (!open.length) return answer(`${listed(some.map((w) => safe(w.name)))} already ${some.length > 1 ? "have" : "has"} nothing left to pay.`);
    const from = list.filter((w) => ["spending", "cash", "savings"].includes(w.kind));
    if (open.length > 1) return { kind: "ask", message: `Which one is paid: ${open.map((w) => safe(w.name)).join(" or ")}?`, spoken: "Which debt is paid?", choices: open.map((w) => `Mark ${w.name} as paid in Daily`), fill: (n) => `Mark ${n} as paid`, among: open.map((w) => w.id) };
    const [w] = open, owed = cents(-holds(w)), unit = { USD: " dollars", INR: " rupees" }[w.currency] || ` ${w.currency}`;
    const fill = (n) => `Move ${owed}${unit} from ${n} to ${w.name}`;
    const same = from.filter((x) => x.currency === w.currency);
    return { kind: "ask", message: `${safe(w.name)} still has **${show(w, owed)}** to pay. Which wallet was it paid from? I'll make the transfer for you to check, and nothing is owed after it.${from.length ? "" : " There is no wallet to pay it from in your Daily."}`, spoken: "Which wallet was it paid from?", choices: same.slice(0, 5).map((x) => `${fill(x.name)} in Daily`), fill, among: from.map((x) => x.id) };
  }

  if (kind === "order") {
    const about = walletsIn(t, debts), those = (about.length ? about : debts).map(owing), invests = /\binvest/.test(t);
    const pots = invests ? [] : walletsIn(t, list.filter((w) => w.kind === "savings" || GROWS.includes(w.kind))).filter((w) => !about.includes(w));
    if (!debts.length) return answer(`Your Daily${place} has no debt in it, so there is nothing to pay off first.`);
    const debtLines = those.map((d) => `- **${d.name}:** ${show(d.w, d.owed)} owed${d.pays > 0 ? `, ${show(d.w, d.pays)} a month paid now, done in about ${lasts(months(d.owed, d.pays))}` : d.gross ? ", with as much charged to it as is paid in the last 6 months" : ", no payment recorded in the last 6 months"}`);
    const other = pots.map((w) => { const goal = w.goal || 0, more = goal - holds(w), put = into(w); return `- **${safe(w.name)}:** ${show(w, holds(w))} saved${goal ? ` of ${show(w, goal)}, ${more > 0 ? `${show(w, more)} to go` : "goal reached"}` : ""}${put > 0 ? `, ${show(w, put)} a month put in now` : ""}`; });
    if (!other.length) {
      const which = invests ? growing : list.filter((w) => w.kind === "savings");
      const has = which.reduce((a, w) => a + worth(w), 0), put = which.reduce((a, w) => a + convert(into(w), w.currency, main), 0);
      other.push(`- **${invests ? "Investments" : "Savings"}:** ${money(has)} held${put > 0 ? `, about ${money(put)} a month put in now` : ""}`);
    }
    return answer(`Both sides, from your own figures${place}:\n\n### What you owe\n${debtLines.join("\n")}\n\n### ${invests ? "Investing" : "Saving"}\n${other.join("\n")}\n\nAbout **${money(left)}** is left in a usual month.\n\n### What usually decides it\n- **A debt that charges interest** grows each month. Paying a dear one, such as a credit card, early saves that interest for certain.\n- **A debt with no interest** costs nothing extra to pay slowly, as long as every payment is on time.\n- ${invests ? "**Investing can go up or down**, so it is never certain to beat what a debt costs." : "**Saving first** makes sense when there is a date to meet, or no money kept for a surprise."}\n- Either way, pay at least what is due on every debt.\n\n_${NO_RATES} The choice is yours: this is general, not advice for you._`);
  }

  if (kind === "clearnow") {
    const about = walletsIn(t, debts), those = (about.length ? about : debts).map(owing);
    if (!debts.length) return DEBT.test(t) ? answer(`Your Daily${place} has no debt in it.`) : null;
    if (!about.length && !DEBT.test(t) && !/\b(?:everything|it all|all of it)\b/.test(t)) return null;
    const owed = those.reduce((a, d) => a + convert(d.owed, d.w.currency, main), 0);
    const of = (...kinds) => list.filter((w) => kinds.includes(w.kind)).reduce((a, w) => a + worth(w), 0);
    const ready = of("spending", "cash"), saved = of("savings"), cash = ready + saved, all = about.length ? listed(those.map((d) => d.name)) : those.length > 1 ? "all your debts" : those[0].name;
    const lines = `\n${those.map((d) => `- **${d.name}:** ${show(d.w, d.owed)}`).join("\n")}`;
    if (cash + 0.004 < owed) return answer(`**Not today.** You owe ${money(owed)} on ${all}${place}, and hold ${money(cash)} in spending, cash and savings wallets: ${money(owed - cash)} short.${lines}`);
    const month = per(spent), pots = list.filter((w) => w.kind === "savings" && w.goal);
    return answer(`**Yes.** You hold ${money(cash)} in spending, cash and savings wallets${place}, and owe ${money(owed)} on ${all}. That would leave **${money(cash - owed)}**${month > 0 ? `, about ${((cash - owed) / month).toFixed(1)} usual months of spending` : ""}.${lines}\n\n${ready >= owed ? `Your spending and cash wallets alone hold ${money(ready)}, so savings could stay as they are.` : `Your spending and cash wallets hold ${money(ready)}, so ${money(owed - ready)} would have to come from savings${pots.length ? `, some of it kept for ${listed(pots.map((w) => safe(w.name)))}` : ""}.`}`);
  }

  if (kind === "payoff" || kind === "payoff?") {
    const about = walletsIn(t, debts), extra = /\b(?:extra|more|another|additional|on top|over(?:pay|payment))\b/.test(t);
    // Words for a loan that is not in their Daily must not be answered with the others.
    const other = !about.length && t.match(/\b(?:my|our|the) ([\p{L}]+(?: [\p{L}]+)?) (?:loan|debt|card)\b/u)?.[1];
    if (other && debts.length && !/^(?:whole|entire|total|other|same|credit)$/.test(other)) return answer(`I don't see a debt called “${safe(other)}” in your Daily. These are the ones there:\n${debts.map((w) => `- **${safe(w.name)}:** ${show(w, -holds(w))}`).join("\n")}`);
    const paid = !about.length && walletsIn(t, list.filter((w) => w.kind === "debt"));
    if (paid && paid.length) return answer(`${safe(paid[0].name)} has nothing left to pay.`);
    if (!about.length && !(DEBT.test(t) && (extra || !/\bfree\b/.test(t)) && extra)) return kind === "payoff" && !debts.length ? answer(`Your Daily${place} has no debt in it.`) : null;
    const those = (about.length ? about : debts).map(owing);
    if (!those.length) return null;
    const one = those.length === 1 ? those[0] : null, unit = one ? one.w.currency : main;
    const owed = one ? one.owed : those.reduce((a, d) => a + convert(d.owed, d.w.currency, main), 0), usual = Math.max(0, one ? one.pays : those.reduce((a, d) => a + convert(Math.max(0, d.pays), d.w.currency, main), 0));
    const f = (n) => moneyText(unit, cents(n)).replace(/[.,]00(?![\d.,])/, ""), name = one ? one.name : `${listed(those.map((d) => d.name))} together`;
    const amounts = /\d/.test(t) ? amountsSaid(message, unit, convert).filter((x) => x.each) : [], more = amounts[0]?.monthly || 0;
    const part = Number(t.match(/(\d+(?:\.\d+)?)\s?(?:%|percent)/)?.[1]) || 0;
    if (amounts.length && !Number.isFinite(more)) return answer(`How much is that in ${unit}? Ask again with the amount in that money.`);
    const time = (pays) => { const r = part / 1200; return r ? (pays <= owed * r ? Infinity : Math.ceil(-Math.log(1 - (owed * r) / pays) / Math.log(1 + r) - 1e-6)) : months(owed, pays); };
    const pays = extra && more ? usual + more : more || usual;
    if (!(pays > 0)) return answer(`You owe **${f(owed)}** on ${name}. ${one?.gross ? "What is charged to it is as much as what you pay on it" : "No payment to it is recorded in your last 6 whole months"}, so I can't say when it will be done. Tell me what you will pay, such as “how long to pay off ${one ? name : "my debts"} at ${f(Math.max(10, Math.round(owed / 24 / 10) * 10))} a month”.`);
    const n = time(pays), at = part ? ` at ${part}% a year` : "";
    if (n === Infinity || n > 1200) return answer(`You owe **${f(owed)}** on ${name}. ${f(pays)} a month would not pay it off${at}. It takes more than that.`);
    const before = extra && more && usual > 0 ? time(usual) : 0;
    const words = [`You owe **${f(owed)}** on ${name}.`];
    if (extra && more) words.push(usual > 0 ? `With ${f(more)} more on top of the ${f(usual)} a month you usually pay, ${f(pays)} in all, it is done in **${lasts(n)}**, by **${later(n)}**. At ${f(usual)} a month it takes ${lasts(before)}, until ${later(before)}: **${lasts(before - n)}** sooner.`.replace(/: \*\*0 months\*\* sooner/, ", the same month") : `No usual payment to it is recorded in your last 6 whole months, so this counts ${f(more)} a month alone: done in **${lasts(n)}**, by **${later(n)}**.`);
    else words.push(`At ${more ? `${f(pays)} a month` : `the ${f(pays)} a month you usually pay`}, it is done in **${lasts(n)}**, by **${later(n)}**.${more && usual > 0 && Math.abs(usual - more) > 0.5 ? ` You usually pay ${f(usual)} a month, which takes ${lasts(time(usual))}, until ${later(time(usual))}.` : ""}`);
    if (extra && more && one) { const need = convert(more, unit, main); words.push(left > 0 ? `About ${money(left)} is left in a usual month, so ${need <= left ? "this fits" : `this is ${money(need - left)} more than that`}.` : "Nothing is left over in a usual month now, so this would have to come from savings or from spending less."); }
    return answer(`${words.join("\n")}\n\n${part ? "" : `_${NO_RATES} With interest it takes a little longer._`}`.trim());
  }

  if (kind === "newgoal") {
    const text = String(message).trim();
    const [aim] = amountsSaid(text, main, convert).filter((x) => !x.each), target = aim?.amount, code = aim?.code || main;
    if (!(target > 0)) return null;
    const month = t.match(/\b(?:by|before|in|until|till)\s+(?:the\s+)?(?:end\s+of\s+|start\s+of\s+)?(?:next\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*(?:\s+(20\d\d))?\b/), year = !month && t.match(/\b(?:by|before|in|until)\s+(?:the\s+)?(?:end\s+of\s+)?(20\d\d|next year)\b/)?.[1], span = !month && !year && t.match(/\bin (\d+) (months?|years?)\b/);
    let until = "";
    if (month) { const m = MONTH_NAMES.findIndex((x) => x.toLowerCase().startsWith(month[1])) + 1, y = Number(now.slice(0, 4)); until = `${month[2] || (m > Number(now.slice(5)) ? y : y + 1)}-${String(m).padStart(2, "0")}`; }
    else if (year) until = `${/next/.test(year) ? Number(now.slice(0, 4)) + 1 : year}-12`;
    else if (span) until = monthBack(now, -Number(span[1]) * (/^y/.test(span[2]) ? 12 : 1));
    const what = t.replace(/^.*?\b(?:goal|target)\b\s*(?:(?:of|for|to|called|named)\s+)?[:,-]?\s*/, "").replace(/\b(?:by|before|in|until|till)\s+(?:the\s+)?(?:(?:end|start)\s+of\s+)?(?:next\s+)?(?:[a-z]{3,9}\s+)?(?:20\d\d|year|\d+ (?:months?|years?)|(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*)\b/g, " ").replace(/(?:\p{Sc}\s?)?\d[\d,.]*\s?(?:k\b|thousand|lakhs?|million)?\s?(?:dollars?|rupees?|usd|inr|pounds?|euros?)?/gu, " ").replace(/^\W*(?:(?:of|for|to|a|an|the|save|saving|buy)\s+)*/, "").replace(/\b(?:for|of|to)\s*$/, "").replace(/\s+/g, " ").trim();
    const pot = walletsIn(what, list.filter((w) => w.kind !== "debt")).find((w) => w.kind === "savings" || GROWS.includes(w.kind));
    const start = pot ? worth(pot) : 0, need = Math.max(0, target - start), n = until ? (Number(until.slice(0, 4)) - Number(now.slice(0, 4))) * 12 + Number(until.slice(5)) - Number(now.slice(5)) : 0;
    const label = what ? ` for ${pot ? safe(pot.name) : safe(what)}` : "", turned = code !== main ? ` (${moneyText(code, aim.said)} at today's rate)` : "";
    const words = [];
    if (until && n <= 0) words.push(`${monthName(until)} is already here, so choose a later month.`);
    else if (!need) words.push(`${safe(pot.name)} already holds ${money(start)}, so ${money(target)} is reached.${pot.goal ? ` Its goal is ${show(pot, pot.goal)} now.` : ""}`);
    else if (n) words.push(`To have **${money(target)}**${turned}${label} by ${monthName(until)}, put aside **${money(need / n)}** a month for ${lasts(n)}${start > 0 ? `, on top of the ${money(start)} already there` : ""}. ${left <= 0 ? "Nothing is left over in a usual month now." : left >= need / n ? `About ${money(left)} is left in a usual month, so this fits.` : `That is ${money(need / n - left)} more than the ${money(left)} left in a usual month.`}`);
    else words.push(`**${money(target)}**${turned}${label}${start > 0 ? `, with ${money(start)} already there,` : ""} takes ${left > 0 ? `about ${lasts(months(need, left))} if all of the ${money(left)} left in a usual month goes to it` : "more than is left over in a usual month now"}.`);
    return answer(`${words.join("\n")}\n\nI can't save a goal from here. Daily keeps it on a savings wallet: open Daily, go to Wallets, ${pot ? `open ${safe(pot.name)}, choose **Edit wallet** and type the amount in **Goal**.` : "add one of the kind Savings (or open one you have) and type the amount in **Goal**."} Then ask me “how much more for ${what ? (pot ? safe(pot.name) : safe(what)) : "my goal"}”.`);
  }

  if (kind === "value") {
    const m = t.match(/^\W*(?:please )?(?:update|set|change|make|correct|fix|edit) (?:the |my |our )?(.+?)(?:'s)?(?: (value|worth|balance|price|amount(?: owed)?|total))?(?: from .+?)? (?:to|as|at|is) \D{0,4}\d/u) || t.match(/^\W*(?:the |my |our )?(.+?) is (?:now |currently )?(worth) \D{0,4}\d/u);
    if (!m) return null;
    const words = m[1].replace(/\b(?:value|worth|balance|price) (?:of|for|in) (?:the |my )?/, ""), clear = m[2] || words !== m[1];
    const fits = walletsNamed(words, list), full = fits.length === 1 && tokens(fits[0].name).every((x) => tokens(words).includes(x));
    if (fits.length !== 1 || (!clear && !full)) return null;
    // "Change rent to 2200" is a transaction, even when a wallet has that word in its name.
    if (!clear && book.entries.some((e) => tokens(e.note).join(" ") === tokens(words).join(" "))) return null;
    const [w] = fits, to = amountsSaid(message, w.currency, convert).at(-1)?.amount;
    if (!(to >= 0) || !Number.isFinite(to)) return null;
    const debt = w.kind === "debt", is = debt ? -holds(w) : holds(w), by = cents(to - is), field = debt ? "Still to pay" : "Balance now", unit = { USD: " dollars", INR: " rupees" }[w.currency] || ` ${w.currency}`;
    if (!by) return answer(`${safe(w.name)} is already at ${moneyText(w.currency, cents(is))}.`);
    const how = `I can't change a wallet's value from here. Open Daily, go to Wallets, open ${safe(w.name)}, choose **Edit wallet** and type ${moneyText(w.currency, cents(to))} in **${field}**.`;
    return answer(`${safe(w.name)} is at **${moneyText(w.currency, cents(is))}** now, so ${moneyText(w.currency, cents(to))} is **${moneyText(w.currency, Math.abs(by))} ${by > 0 ? "more" : "less"}**.\n\n${how}${by > 0 && GROWS.includes(w.kind) ? "\n\nTo keep the growth as income instead, so your totals show it, tap the button below." : ""}`, by > 0 && GROWS.includes(w.kind) ? { next: [`Add income of ${by}${unit} for ${w.name} growth in ${w.name} to Daily`] } : {});
  }

  if (kind === "goal?") {
    const pots = list.filter((w) => w.kind !== "debt" && !["spending", "cash"].includes(w.kind)), withGoal = pots.filter((w) => w.goal > 0);
    const about = walletsIn(t, pots), asksGoal = /\bgoals?\b|\btargets?\b/.test(t);
    const line = (w) => {
      const more = w.goal - holds(w), put = into(w);
      if (more <= 0) return `**${safe(w.name)}** has reached its goal: ${show(w, holds(w))} of ${show(w, w.goal)}.`;
      return `**${safe(w.name)}** has **${show(w, more)}** to go: ${show(w, holds(w))} saved of ${show(w, w.goal)}. ${put > 0 ? `At the ${show(w, put)} a month you usually put in, that is about **${lasts(months(more, put))}**, by **${later(months(more, put))}**.` : "Nothing went into it in your last 6 whole months, so I can't say when. Tell me what you will put in each month."}`;
    };
    if (about.length) {
      const goals = about.filter((w) => w.goal > 0);
      if (goals.length) return answer(goals.map(line).join("\n"));
      if (!asksGoal && !/\bhow much more\b|\breach\b|\bto go\b|\bstill need\b/.test(t)) return null;
      const w = about[0];
      return answer(`${safe(w.name)} holds **${show(w, holds(w))}**, and has no goal set, so I can't say how much is left. Open Daily, go to Wallets, open ${safe(w.name)}, choose **Edit wallet** and type the amount in **Goal**. Or tell me it: “when will I have 20,000 in savings”.`);
    }
    if (!asksGoal) return null;
    const other = t.match(/\b(?:my|our|the) ([\p{L}]+(?: [\p{L}]+)?) (?:goal|target)\b/u)?.[1];
    if (/\b(?:zakat|fitness|weight)\b/.test(t)) return null;
    const missing = other && !/^(?:saving|savings|financial|money|own|current|next)$/.test(other) ? `I don't see a wallet for “${safe(other)}” with a goal. ` : "";
    if (!withGoal.length) return answer(`${missing}None of your wallets has a goal yet. Open Daily, go to Wallets, open a savings wallet, choose **Edit wallet** and type the amount in **Goal**.`);
    return answer(`${missing}${missing ? "Your goals are:" : "Your goals:"}\n${withGoal.map((w) => `- ${line(w)}`).join("\n")}`);
  }

  if (kind === "afford") {
    const one = said();
    if (!one || one.many || !(one.amount > 0)) return null;
    const of = (...kinds) => list.filter((w) => kinds.includes(w.kind)).reduce((a, w) => a + worth(w), 0);
    const ready = of("spending", "cash"), saved = of("savings"), cash = ready + saved, price = one.amount, month = per(spent);
    const thing = t.match(/\bafford (?:to (?:buy|get|have) )?(?:a |an |the |our |my )?(.+?)[?.!]*$/u)?.[1].replace(/(?:\p{Sc}\s?)?\d[\d,.]*\s?(?:k\b|thousand|lakhs?|million)?\s?(?:dollars?|rupees?|usd|inr|pounds?|euros?)?/gu, " ").replace(/\b(?:for|at|of|that costs?|costing|worth|a|an)\b/g, " ").replace(/\s+/g, " ").trim();
    const turned = one.code !== main ? ` (${moneyText(one.code, one.said)} at today's rate)` : "";
    const wait = left > 0 ? months(price, left) : 0, pots = list.filter((w) => w.kind === "savings" && w.goal);
    const words = cash >= price
      ? [`${thing ? `${capital(safe(thing))} for` : ""} **${money(price)}**${turned}: you hold **${money(cash)}** in spending, cash and savings wallets${place}, so the money is there. It would leave **${money(cash - price)}**${month > 0 ? `, about ${((cash - price) / month).toFixed(1)} usual months of spending` : ""}.`.trim(), ready >= price ? "" : `Only ${money(ready)} of it is in spending and cash. The rest is in savings${pots.length ? `, some of it kept for ${listed(pots.map((w) => safe(w.name)))}` : ""}.`]
      : [`${thing ? `${capital(safe(thing))} for` : ""} **${money(price)}**${turned}: you hold **${money(cash)}** in spending, cash and savings wallets${place}, so it is ${money(price - cash)} short today.`.trim()];
    words.push(left > 0 ? `About ${money(left)} is left in a usual month, so saving it without touching what you hold takes about **${lasts(wait)}**, until ${later(wait)}.` : "Nothing is left over in a usual month now, so it would all come from what you hold.");
    const owed = debts.reduce((a, w) => a - worth(w), 0);
    if (owed > 0) words.push(`You also owe ${money(owed)}.`);
    return answer(`${words.filter(Boolean).join("\n")}\n\n${basis}`);
  }

  if (kind === "ahead") {
    const m = t.match(YEARS), years = Number(m[1] || m[2]) || (/couple/.test(m[1] || "") ? 2 : 1), have = sums.netWorth();
    if (!base.length) return answer("I need at least one whole month of your Daily to look ahead. Ask me again next month.");
    const part = Number(t.match(/(\d+(?:\.\d+)?)\s?(?:%|percent)/)?.[1]) || 0, r = part / 100, a = left * 12;
    const at = (k) => (r ? have * (1 + r) ** k + (a * ((1 + r) ** k - 1)) / r : have + a * k);
    const marks = [...new Set([1, Math.round(years / 2), years])].filter((k) => k > 0 && k <= years).sort((x, y) => x - y);
    return answer(`In ${years} year${years === 1 ? "" : "s"} you would have about **${money(at(years))}**${place}: ${money(have)} today, and about ${money(left)} left each month${r ? `, all growing at ${part}% a year` : ""}.\n${marks.length > 1 ? `${marks.map((k) => `- **After ${k} year${k === 1 ? "" : "s"}:** ${money(at(k))}`).join("\n")}\n` : ""}${r ? `- **Without growth:** ${money(have + a * years)}\n` : ""}\n${basis.slice(0, -2)}, going on the same. ${r ? "Real growth is never this even, and can be a loss." : "Growth of investments and rising prices are left out. Say a rate to see one, such as “net worth in 10 years at 5%”."}_`);
  }

  if (kind === "extra") {
    const [one] = amountsSaid(message, main, convert).filter((x) => x.each);
    if (!one) return null;
    if (!Number.isFinite(one.monthly)) return answer(`How much is that in ${main}? Ask again with the amount in that money.`);
    const f = (n) => moneyText(one.code, cents(n)).replace(/[.,]00(?![\d.,])/, ""), yearly = one.said * TIMES[one.each], long = t.match(/\bfor (\d{1,2}) (years?|months?)\b/), n = long ? Number(long[1]) * (/^y/.test(long[2]) ? 12 : 1) : 0;
    const invests = /\binvest/.test(t), put = growing.reduce((a, w) => a + convert(into(w), w.currency, main), 0), part = Number(t.match(/(\d+(?:\.\d+)?)\s?(?:%|percent)/)?.[1]) || 0;
    const total = (yearly * n) / 12, r = part / 1200, grown = r && n ? (yearly / 12) * (((1 + r) ** n - 1) / r) : 0;
    const plus = /\b(?:extra|more|another|additional)\b/.test(t) ? " more" : "", words = [n ? `${f(one.said)}${plus} a ${one.each} for ${lasts(n)} is **${f(total)}** put in${grown ? `. At ${part}% a year it would be about **${f(Math.round(grown))}**` : ""}.` : `${f(one.said)}${plus} a ${one.each} is **${f(yearly)}**${plus} a year${one.each === "month" ? "" : `, or about ${f(Math.round(yearly / 12))} a month`}.`];
    if (one.code !== main) words.push(`That is about ${money(n ? convert(total, one.code, main) : one.monthly * 12)}${n ? "" : " a year"} at today's rate.`);
    if (invests && put > 0) words.push(`This is on top of the ${money(put)} a month you put into investments now${n ? `, which is ${money(put * n)} over the same time` : ""}.`);
    words.push(left <= 0 ? "Nothing is left over in a usual month now, so it would need less spending." : one.monthly <= left ? `About ${money(left)} is left in a usual month${place}, so this fits, with ${money(left - one.monthly)} still free.` : `About ${money(left)} is left in a usual month${place}, so this is ${money(one.monthly - left)} a month more than that.`);
    return answer(`${words.join("\n")}${n && !part ? "\n\n_No growth is counted, because nobody can know it. Say a rate to see one, such as “at 5%”._" : ""}`);
  }

  if (kind === "times") {
    const one = amountsSaid(message, main, convert).find((x) => x.each), long = t.match(/\b(\d{1,3}) (years?|months?|weeks?)\b/);
    if (!one || !long) return null;
    const f = (n) => moneyText(one.code, cents(n)).replace(/[.,]00(?![\d.,])/, ""), years = Number(long[1]) / { y: 1, m: 12, w: 52 }[long[2][0]], total = one.said * TIMES[one.each] * years, there = convert(total, one.code, main);
    return answer(`${f(one.said)} a ${one.each} for ${long[1]} ${long[2]} is **${f(total)}** in all.${one.code !== main && Number.isFinite(there) ? ` That is about ${money(there)} at today's rate.` : ""}`);
  }

  if (kind === "lump") {
    const one = amountsSaid(message, main, convert).find((x) => !x.each && x.rank > 0), m = t.match(YEARS), years = m && (Number(m[1] || m[2]) || 1), part = Number(t.match(/(\d+(?:\.\d+)?)\s?(?:%|percent)/)?.[1]);
    if (!one || !years || !part) return null;
    const f = (n) => moneyText(one.code, Math.round(n)).replace(/[.,]00(?![\d.,])/, ""), end = one.said * (1 + part / 100) ** years, there = convert(end, one.code, main);
    return answer(`${f(one.said)} growing at ${part}% a year for ${years} year${years === 1 ? "" : "s"} would be about **${f(end)}**, so ${f(end - one.said)} more than you put in.${one.code !== main && Number.isFinite(there) ? ` That is about ${money(there)} at today's rate.` : ""}\n\n_Counted once a year, before tax and fees. Growth is never certain, and an investment can also lose value._`);
  }

  if (kind === "send") {
    const one = amountsSaid(message, main, convert).find((x) => x.each);
    if (!one || walletsIn(t, debts).length) return null;
    if (!Number.isFinite(one.monthly)) return answer(`I have no exchange rate for that money. Ask again with the amount in ${main}.`);
    const turned = one.code !== main || one.each !== "month" ? `${moneyText(one.code, one.said).replace(/[.,]00(?![\d.,])/, "")} a ${one.each} is about **${exact(one.monthly)}** a month${one.code !== main ? " at today's rate" : ""}, or` : `${money(one.monthly)} a month is`;
    const after = left - one.monthly;
    return answer(`${turned} **${money(one.monthly * 12)}** a year.\n${left > 0 ? `About ${money(left)} is left in a usual month now. After this, **${after >= 0 ? `${money(after)}** would be` : `you would be ${money(-after)}** short`}${after >= 0 ? " left" : ""}, so you could save ${money(Math.min(one.monthly, left) * 12)} less in a year.` : "Nothing is left over in a usual month now, so it would come out of what you hold."}\n\n${basis}`);
  }

  if (kind === "losen") {
    const one = amountsSaid(message, main, convert).find((x) => x.each);
    if (!one || !Number.isFinite(one.monthly)) return null;
    const after = left - one.monthly;
    return answer(`${money(one.monthly)} a month less is **${money(one.monthly * 12)}** a year.\nAbout ${money(per(earned))} comes in and ${money(per(spent))} goes out in a usual month${place}. ${after >= 0 ? `**${money(after)}** a month would still be left, instead of ${money(left)}.` : `You would be **${money(-after)}** a month short.`}\n\n${basis}`);
  }

  if (kind === "lose") {
    const m = t.match(new RegExp(`\\bif (?:my |our |the )?(\\p{L}+)\\b(?: \\p{L}+)? ?${LOSE}\\b\\s*(.*)$`, "u")), who = m?.[1] || "", rest = (m?.[2] || t).replace(/\bhow\b.*$|\bwhat\b.*$/, "");
    if (who && !/^(?:i|we)$/.test(who)) return answer(`I only see your own Daily, so I can't tell how much ${capital(who)} earns from that. If ${capital(who)} shares it with you, open it on the Daily page.\n\nTell me the amount and I can work it out, such as “what if our income drops by 500 a month”.`, { next: ["What if our income drops by 500 a month?"], plain: true });
    const words = tokens(rest).filter((x) => !FILLER.has(x) && !/^(?:work|working|job|income|pay|money)$/.test(x));
    const near = (x, y) => x === y || (x.length > 5 && y.startsWith(x.slice(0, 6))) || isTypo(x, y);
    const hits = words.length ? earned.filter((x) => words.some((y) => tokens(`${x.note} ${x.name}`).some((z) => near(y, z)))) : earned.filter((x) => /\bsalary\b/i.test(`${x.note} ${x.name}`));
    const each = per(hits);
    if (!(each > 0)) return answer(`I found no income${words.length ? ` for “${safe(words.join(" "))}”` : ""} in your last 6 whole months, so I can't say what stopping it would do. Tell me the amount, such as “what if our income drops by 500 a month”.`);
    const after = left - each;
    return answer(`${safe(hits[0].note || hits[0].name)} brings in about **${money(each)}** a month${place}, so without it you are **${money(each)}** a month worse off, or ${money(each * 12)} a year.\n${after >= 0 ? `**${money(after)}** a month would still be left, instead of ${money(left)}.` : `You would be **${money(-after)}** a month short, instead of ${money(left)} left.`}\n\n${basis}`);
  }

  if (kind === "stop") {
    const m = t.match(new RegExp(`\\b${STOP}\\b\\s+(.+?)(?=\\s*[?.!]|,\\s*(?:how|what|would|will|do(?:es)?|can|i|we)\\b|\\s+(?:how|what|would|will|do(?:es)?|can|could|i|we|save|a year|a month|per)\\b|$)`, "u"));
    if (!m) return null;
    const things = m[1].split(/\s*(?:,|&|\+|\band\b|\bplus\b|\bor\b)\s*/).map((x) => ({ shown: x.split(/\s+/).filter((y) => !FILLER.has(y)).join(" "), words: tokens(x).filter((y) => !FILLER.has(y)) })).filter((x) => x.words.length);
    if (!things.length || things.some((x) => x.words.length > 4)) return null;
    const year = addDays(today, -364), used = new Set();
    const parts = things.map(({ shown, words }) => {
      const by = (f) => spent.filter((x) => { const of = tokens(f(x)); return words.every((w) => of.some((y) => y === w || isTypo(w, y))); });
      const hits = by((x) => x.note).filter((x) => x.month >= base[0]), whole1 = by((x) => x.name);
      // "Diesel" and "takeaways" are everyday words for one of their categories.
      const ids = Object.keys(means).filter((id) => words.every((w) => means[id].split(" ").includes(w))), meant = spent.filter((x) => ids.includes(x.e.category));
      const all = (hits.length ? hits : whole1.length ? whole1 : meant).filter((x) => !used.has(x.e));
      all.forEach((x) => used.add(x.e));
      return { name: shown, each: per(all), noted: hits.length > 0, named: whole1.length > 0, year: all.filter((x) => x.date >= year).reduce((a, x) => a + x.amount, 0) };
    });
    // One whole category, such as "if I stop restaurants", is answered with its chart elsewhere.
    if (parts.length === 1 && !parts[0].noted && parts[0].named && /\bif (?:i|we) (?:stop|quit|drop|cancel|skip|give up)\b/.test(t)) return null;
    const got = parts.filter((x) => x.each > 0), none = parts.filter((x) => !(x.each > 0)).map((x) => x.name);
    const lost = none.length ? `\nI found nothing called ${listed(none.map((x) => `“${safe(x)}”`))} in your last 6 whole months, so ${none.length > 1 ? "they are" : "it is"} not counted.` : "";
    if (!got.length) return answer(lost.trim());
    const each = got.reduce((a, x) => a + x.each, 0);
    return answer(`Without ${listed(got.map((x) => capital(safe(x.name))))} you would save **${exact(each * 12)}** a year, or ${exact(each)} a month${place}.${got.length > 1 ? `\n${got.map((x) => `- **${capital(safe(x.name))}:** ${exact(x.each)} a month`).join("\n")}` : ""}${lost}\n\n${basis}`);
  }

  if (kind === "dearer") {
    const m = t.match(/\b(?:if|suppose|say)\s+(?:my |the |our )?(.+?)\s+(?:cost |costs |prices? )?(?:rise|rises|rose|increase[sd]?|jump(?:s|ed)?|climb(?:s|ed)?|go(?:es)? up|went up|gets?|(?:is|are|was|were) up)\b/u);
    if (!m) return null;
    const words = tokens(m[1]).filter((x) => !/^(?:cost|price|bill|fee|spending|expense|payment)$/.test(x) && !FILLER.has(x)), full = tokens(m[1]).filter((x) => !FILLER.has(x));
    if (!words.length) return null;
    // "If my rent goes up by 100" is answered with its chart elsewhere, when a category has just that name.
    if (/\b(?:go(?:es)?|went) up\b/.test(t) && !/\bnext year\b/.test(t) && book.categories.some((c) => tokens(c.name).join(" ") === words.join(" "))) return null;
    const part = Number(t.match(/(\d+(?:\.\d+)?)\s?(?:%|percent)/)?.[1]) || 0, year = addDays(today, -364);
    const by = (f, w) => spent.filter((x) => { const of = tokens(f(x)); return w.length && w.every((y) => of.some((z) => z === y || isTypo(y, z))); });
    const recent = (all) => all.filter((x) => x.date >= year), hits = [recent(by((x) => x.name, words)), recent(by((x) => x.note, full)), recent(by((x) => x.note, words))].find((x) => x.length) || [];
    if (!hits.length) return null;
    const total = hits.reduce((a, x) => a + x.amount, 0), seen = first > year.slice(0, 7) ? Math.max(1, new Set(spent.filter((x) => x.date >= year).map((x) => x.month)).size) : 12;
    // Said for a year, or paid only now and then: the whole of the last year is the fair figure to start from.
    const months12 = new Set(hits.map((x) => x.month)).size, one = part ? null : amountSaid(String(message).slice(String(message).search(/\bby\b|\bup\b|\brise|\bincreas|\bjump/i)), main, convert);
    if (!part && !(one?.monthly > 0)) return null;
    // An amount on a monthly thing is each month's; the other answer has the chart.
    if (!/\bnext year\b|\ba year\b|\bper year\b|\byearly\b/.test(t) && months12 >= seen - 1) {
      const now6 = per(hits), more = part ? (now6 * part) / 100 : one.monthly;
      return answer(`${capital(safe(m[1]))} would cost about **${exact(more)}** more a month, or ${exact(more * 12)} a year: ${exact(now6)} now, ${exact(now6 + more)} then${part ? `, ${part}% more` : ""}.\nYou would have about **${money(left - more)}** left in a usual month instead of ${money(left)}.\n\n${basis}`);
    }
    const more = part ? (total * part) / 100 : one.each ? one.monthly * 12 : one.amount;
    return answer(`${capital(safe(m[1]))} would cost about **${exact(more)}** more a year: ${exact(total)} in the last 12 months, ${exact(total + more)} then${part ? `, ${part}% more` : ""}. That is about ${exact(more / 12)} a month${place}.\nAbout ${money(left)} is left in a usual month now, so ${money(left - more / 12)} after it.`);
  }

  if (kind === "moveto") {
    const there = takeCountry(t, whole).country, all = countriesOf(whole);
    if (!there) return null;
    if (all.length < 2) return answer(`All of your Daily is in ${inHome(there)} already, so there is no other country to compare with.`);
    const of = (code) => { const s = dailySums(whole, rate, today, code), one = (type) => { const { rows: kept, count } = type === "income" ? comes : goes, ids = new Set(kept.map((x) => x.e.id)); return s.book.entries.filter((e) => ids.has(e.id)).reduce((a, e) => a + sums.convert(s.worth(e), s.currency, main), 0) / count; }; return { spends: one("expense"), earns: one("income") }; };
    const got = of(there), others = all.filter((c) => c !== there).map((c) => ({ c, ...of(c) }));
    if (!(got.spends > 0)) return answer(`I found no spending in ${inHome(there)} in your last 6 whole months, so I can't say what living there would cost.`);
    const gone = others.reduce((a, x) => a + x.spends, 0);
    return answer(`With only your costs in ${inHome(there)}, a usual month would be about **${money(got.spends)}** instead of ${money(got.spends + gone)}: **${money(gone)}** a month less, or ${money(gone * 12)} a year.\nIncome in ${inHome(there)} is about ${money(got.earns)} a month, so ${got.earns >= got.spends ? `${money(got.earns - got.spends)} would be left` : `you would be ${money(got.spends - got.earns)} short`} if everything earned elsewhere stopped.\n\n_From the average of your last ${base.length} whole months. It counts only what you pay there now: rent, school and health care of your own would come on top._`);
  }

  if (kind === "retire") {
    if (!base.length) return null;
    const yearly = per(spent) * 12, ages = [...t.matchAll(/\b(\d\d)\b/g)].map((x) => Number(x[1])).filter((x) => x >= 16 && x <= 90);
    const at = Number(t.match(/\b(?:retire\w*|stop working)\b\D{0,12}\b(?:at|by|when i(?:'m| am)|age)\s*(?:age )?(\d\d)\b/)?.[1]) || 0, age = Number(t.match(/\b(?:i(?:'m| am)|aged?|im|now) (\d\d)\b(?! when)/)?.[1]) || ages.find((x) => x !== at) || 0;
    const have = growing.reduce((a, w) => a + worth(w), 0), need = yearly * 25, years = at && age && at > age ? at - age : 0, short = Math.max(0, need - have);
    const words = [`Your usual spending${place} is about ${money(yearly)} a year. A common guide is to have **25 times a year's spending** before you stop working, which is about **${money(need)}** in today's money.`, `Your investing, retirement and children's wallets hold **${money(have)}** now.`];
    if (years) words.push(`From ${age} to ${at} is ${years} years. To put in the other ${money(short)} with no growth at all takes **${money(short / (years * 12))}** a month. About ${money(left)} is left in a usual month now.`);
    else words.push(at ? `Tell me your age too, such as “retire at ${at}, I am 40”, and I can say what that takes each month.` : "Tell me your age and when you want to stop, such as “retire at 60, I am 40”, and I can say what that takes each month.");
    return answer(`${words.join("\n")}\n\n_This is a rough guide, not advice. Growth, rising prices, a pension and a paid-off home all change it a lot._`);
  }

  if (kind === "sharein") {
    const KINDS = [[/\b(?:stocks?|shares? (?:and|in)|equit(?:y|ies)|funds?|etfs?)\b/, (w) => ["stocks", "etf", "mutual-funds", "index", "funds"].includes(w.invest) || (GROWS.includes(w.kind) && !w.invest && /\b(?:funds?|stocks?|shares|equity|etf|index)\b/i.test(w.name)), "stocks and funds"], [/\bgold\b/, (w) => w.invest === "gold" || /\bgold\b/i.test(w.name), "gold"], [/\bcrypto\b/, (w) => w.invest === "crypto" || /\b(?:crypto|bitcoin)\b/i.test(w.name), "crypto"], [/\bproperty\b/, (w) => /property|real-estate/.test(w.invest || "") || /\b(?:house|flat|property|land)\b/i.test(w.name) && w.kind === "investing", "property"], [/\binvestments?\b/, (w) => GROWS.includes(w.kind), "investments"], [/\bcash\b/, (w) => ["cash", "spending"].includes(w.kind), "cash and spending wallets"]];
    const tail = t.replace(/\b(?:what|how much)\b.*?\b(?:share|percent\w*|part|portion|fraction)\b/, " "), found = KINDS.find(([words]) => words.test(tail)) || KINDS.find(([words]) => words.test(t));
    if (!found) return null;
    const all = list.filter((w) => w.inNetWorth), some = all.filter(found[1]), sum = some.reduce((a, w) => a + worth(w), 0), total = sums.netWorth();
    if (!some.length) return answer(`None of your wallets${place} is marked as ${found[2]}. Open Daily, go to Wallets and choose what an investing wallet holds.`);
    if (!(total > 0)) return answer(`Your ${found[2]} are worth ${money(sum)}${place}. What you owe is more than what you own, so there is no share to work out.`);
    const others = growing.filter((w) => !some.includes(w));
    return answer(`About **${((sum / total) * 100).toFixed(1)}%** of your net worth${place} is in ${found[2]}: ${money(sum)} of ${money(total)}.\n${some.map((w) => `- **${safe(w.name)}:** ${show(w, holds(w))}`).join("\n")}${others.length && found[2] !== "investments" ? `\n\nOther investments: ${listed(others.map((w) => `${safe(w.name)} ${show(w, holds(w))}`))}.` : ""}`);
  }

  if (kind === "cut") {
    const one = said();
    if (!one || one.many || !(one.monthly > 0) || !base.length) return null;
    const goal = one.monthly, by = new Map();
    for (const x of spent) if (counted.has(x) && !NEEDED.test(`${x.name} ${x.group}`)) by.set(x.name, (by.get(x.name) || 0) + x.amount / goes.count);
    const all = [...by].map(([name, n]) => ({ name, n })).filter((x) => x.n >= 1).sort((a, b) => b.n - a.n).slice(0, 6), pool = all.reduce((a, x) => a + x.n, 0);
    if (!pool) return answer(`Everything you spend${place} looks like something you need, so I can't point to a cut.`);
    // The same part of each, never more than half: a plan that leaves nothing is no plan.
    const share = Math.min(0.5, goal / pool), cuts = all.map((x) => ({ ...x, less: Math.round(x.n * share) })), most = pool * 0.5;
    if (share < 0.5) cuts[0].less += Math.round(goal) - cuts.reduce((a, x) => a + x.less, 0);
    const got = cuts.reduce((a, x) => a + x.less, 0);
    return answer(`${share < 0.5 ? `These cuts come to **${money(got)}** a month${place}, about ${Math.round(share * 100)}% off what you can change:` : `Halving everything you can change saves about **${money(got)}** a month${place}, ${money(goal - most)} short of ${money(goal)}. The rest would have to come from bills such as rent:`}\n${cuts.map((x) => `- **${safe(x.name)}:** ${money(x.n)} a month now, **${money(x.less)}** less, so ${money(x.n - x.less)}`).join("\n")}\n\nRent, loans, school, health and giving are left alone. You can also take it all from one or two of these.\n\n${basis}`);
  }

  if (kind === "budget") {
    const [one] = amountsSaid(message, main), said1 = named.rest || t;
    if (!one) return null;
    const month = { start: `${now}-01`, end: today }, lines = [];
    const words = tokens(said1);
    for (const code of named.country ? [named.country] : several ? countriesOf(whole) : [""]) {
      const s = dailySums(whole, rate, today, code), period = { start: month.start, end: addDays(`${monthBack(now, -1)}-01`, -1) };
      for (const x of s.progress(period).sections.flatMap((y) => y.lines)) {
        const name = categoryOf(whole, x.category)?.name || "Other", of = tokens(name);
        if (of.length && of.every((w) => words.includes(w))) lines.push({ code, name, x, s });
      }
    }
    // Set in more than one country: the money said, or the one with the larger budget in their main money.
    const line = lines.find((l) => l.s.currency === one.code) || lines[0];
    if (!line) return null;
    const f = (n) => moneyText(line.s.currency, cents(n)), was = line.x.planned, n = one.code === line.s.currency ? one.said : convert(one.said, one.code, line.s.currency);
    const down = /\b(?:take|cut|reduce|lower|drop|less)\b/.test(t), to = /\b(?:to|at) \D{0,4}\d/.test(t.replace(/\badd \D{0,4}\d/, "")) && !/\bby \D{0,4}\d/.test(t);
    const then = to ? n : down ? Math.max(0, was - n) : was + n, rest = then - line.x.spent;
    const where = line.code ? ` in ${inHome(line.code)}` : "";
    return answer(`Your ${line.name} budget${where} would go from ${f(was)} to **${f(then)}** a month. You spent ${f(line.x.spent)} this month, so ${rest >= 0 ? `**${f(rest)}** would be left` : `you would be **${f(-rest)}** over`}, instead of ${was - line.x.spent >= 0 ? `${f(was - line.x.spent)} left` : `${f(line.x.spent - was)} over`}.\n\nIt changes the plan only: no money moves, and ${then > was ? `${f(then - was)} less of your income is free for other things` : `${f(was - then)} a month is free for other things`}. Nothing is saved yet.`, { next: [`Set my ${line.name} budget to ${cents(then)}${line.code ? ` in ${inHome(line.code)}` : ""}`] });
  }
  return null;
}
