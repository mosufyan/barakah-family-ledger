/**
 * A card is made only when every word of the message was used, or is known to say nothing about the money. Before anything
 * is read: a misspelt day is put right, a wallet said by its kind is found, and a worth, a balance or a sum still to be
 * worked out is asked about. After it is read: whatever is left over is named in a question, never left in a note in
 * silence. Asking is always better than guessing. Pure text work on the person's own book: nothing is saved or sent.
 */
import { categoryOf, countryOf, GROWS, moneyText, openCategories, openWallets, usualWallet, walletOf } from "../../src/daily/book.js";
import { COUNTRIES } from "../../src/countries.js";
import { ABOUT, amountsOf, ASKS, dayIn, NOT_SAID, paidAlready, POLITE, QUIET } from "./changeSaid.js";
import { ask, COMMON, dayName, escaped, LEAD, lower, onDay, plainNames, quoted, root, walletsIn, wordsOf, wordsOfMine } from "./cardTools.js";
import { CURRENCY, HARMLESS } from "./cardWords.js";
import { MEANS, MONTHS } from "./dailyWords.js";
import { inEverydayEnglish } from "./everydayWords.js";
import { dayLeft, namedDays, whichDay } from "./saidDays.js";
import { describedWallet, towardsDebt, walletLeft, whichWallet } from "./saidWallets.js";
import { categoryOfThing, isThing } from "./thingsBought.js";
import { isTypo } from "./typo.js";
import { isLoan, paysWith, walletsNamed } from "./walletSaid.js";
import { digitsFromSpokenNumbers } from "./writeParse.js";

/* ---------- Days, as people misspell them ---------- */

const WEEK = ["monday", "tuesday", "wednesday", "thursday", "friday", "saturday", "sunday"];
const DAYS = ["yesterday", "today", "tomorrow", "tonight", ...WEEK, ...MONTHS.filter((m) => m.length > 4)];
/** Short ways to write a day. */
const SHORT = { yday: "yesterday", yest: "yesterday", yester: "yesterday", ystd: "yesterday", ytd: "", "2day": "today", tdy: "today", tday: "today", tod: "today", tmrw: "tomorrow", tmr: "tomorrow", tmw: "tomorrow", tomoz: "tomorrow", "2moro": "tomorrow", "2morrow": "tomorrow", tonite: "tonight", "2nite": "tonight", weds: "wednesday", wednes: "wednesday", tues: "tuesday", thur: "thursday", thurs: "thursday" };
const SAFE = new Set("sundae sundaes monda money monkey many today's match march marsh march's tidy tide fridge fried fries friend friends sunny sundry sundries body augustus toady thirsty thirty mayday saturated turkey".split(" "));
/** Short written forms of a currency: read only beside the amount, and only when the wallet keeps that currency. */
const SHORT_MONEY = { rm: ["MYR"], rp: ["IDR"], kr: ["SEK", "NOK", "DKK"], zl: ["PLN"], "zł": ["PLN"], tl: ["TRY"], sr: ["SAR"], dh: ["AED", "MAD"], dhs: ["AED", "MAD"], qr: ["QAR"], le: ["EGP"], ksh: ["KES"], tsh: ["TZS"], ush: ["UGX"], rmb: ["CNY"] };
/** How many slips there are between two words, a swap of two letters counting as one. */
function slips(a, b) {
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let k = 1; k <= b.length; k += 1) d[0][k] = k;
  for (let i = 1; i <= a.length; i += 1) for (let k = 1; k <= b.length; k += 1) {
    d[i][k] = Math.min(d[i - 1][k] + 1, d[i][k - 1] + 1, d[i - 1][k - 1] + (a[i - 1] === b[k - 1] ? 0 : 1));
    if (i > 1 && k > 1 && a[i - 1] === b[k - 2] && a[i - 2] === b[k - 1]) d[i][k] = Math.min(d[i][k], d[i - 2][k - 2] + 1);
  }
  return d[a.length][b.length];
}
/** The day or month a word is a slip for, or "". */
export function dayMeant(word) {
  const w = lower(word);
  if (DAYS.includes(w) || SAFE.has(w) || isThing(w) || !/^[a-z]{4,11}$/.test(w)) return "";
  const near = DAYS.map((d) => ({ d, n: slips(w, d) })).filter(({ d, n }) => w[0] === d[0] && n <= (d.length >= 8 ? 2 : 1) && (d.length > 5 || w.at(-1) === d.at(-1))).sort((a, b) => a.n - b.n);
  return near.length && (near.length === 1 || near[0].n < near[1].n) ? near[0].d : "";
}
/** The message with every day and month spelt as it is meant. `known` are words of this person's own names, which stay. */
export function withDays(text, known = new Set()) {
  return text.replace(/\bday b4 (?=yest|yday)/gi, "day before ").replace(/[\p{L}\p{N}][\p{L}\p{N}']*/gu, (w) => (known.has(lower(w)) ? w : SHORT[lower(w)] || dayMeant(w) || w)).replace(/\b(?:the )?day before yesterday\b/gi, "the day before yesterday");
}

/* ---------- A wallet said by its kind ---------- */

const isCard = (w) => w.kind === "debt" && !isLoan(w);
const BRANDS = "paypal|apple pay|google pay|samsung pay|gpay|apple cash|cash app|cashapp|venmo|zelle|revolut|wise|klarna|clearpay|afterpay|monzo|starling|chase|curve|paytm|phonepe|upi|bizum|m-?pesa|stc pay|alipay|wechat|touch ?n ?go|tng|grabpay|gopay|ovo|dana|papara|stripe|skrill|payoneer|amex|visa|mastercard|hsbc|lloyds|natwest|barclaycard|santander|halifax|nationwide";
const KINDS = [
  ["credit card", String.raw`(?:credit ?cards?|cc|credit)`, isCard],
  ["bank card", String.raw`(?:debit ?cards?|debit|bank ?cards?|current ?accounts?|current|checking(?: ?accounts?)?|bank(?: ?accounts?)?|main ?accounts?)`, (w) => w.kind === "spending"],
  ["savings", String.raw`savings?(?: ?(?:accounts?|pots?))?`, (w) => w.kind === "savings"],
  ["cash", String.raw`(?:cash|coins|notes|banknotes|loose change|hard cash)(?: ?(?:wallet|in hand))?`, (w) => w.kind === "cash"],
  ["investments", String.raw`(?:investments?|isa|brokerage|stocks? account)`, (w) => GROWS.includes(w.kind)],
  ["card", String.raw`(?:card|plastic|contactless)`, (w) => w.kind === "spending" || isCard(w)],
];
/** Cards, funds and accounts that are things to buy or to give to. */
const A_THING = /\b(?:gift|birthday|sim|greetings?|christmas|eid|wedding|thank ?you|business|memory|sd|graphics|library|id|oyster|bus|train|phone|top ?up|score|post|yellow|red|green|school|church|mosque|masjid|relief|orphans?|charity|trust|netflix|spotify|prime|utility|water|electricity|gas|internet)\s+(?:cards?|funds?|accounts?|wallets?|purses?)\b/i;
/**
 * A wallet that was mentioned in any way has to be exactly one of theirs.
 * @returns {{ text: string } | { ask: string, choices: string[] }} the text with the wallet's own name in it, or the question
 */
function kindsSaid(text, book, { amount, item, day, spending }) {
  const open = openWallets(book), pays = (list) => (spending ? list.filter((w) => paysWith(w) || !spending) : list);
  const names = (list) => list.map((w) => w.name).slice(0, 6).join(", ");
  const which = (said, list) => ask(`Which wallet was it? ${said}`, amount && item ? list.slice(0, 5).map((w) => `Add ${amount} for ${item} from ${w.name}${day}`) : []);
  // "Barclays debit card": the name says which one.
  let out = open.reduce((all, w) => all.replace(new RegExp(`(?<![\\p{L}\\p{N}])(${escaped(w.name)})\\s+(?:debit|credit|bank)(?:\\s+card)?(?![\\p{L}\\p{N}])`, "iu"), "$1"), text);
  const lead = String.raw`(?<![\p{L}\p{N}])(from|out of|off of|off|with|using|via|through|by|on|onto|into|in|to|towards?|charged to|paid(?: by| in| with)?)\s+`, own = String.raw`((?:my|the|our|a|an|his|her)\s+)?`;
  const named = (phrase) => walletsNamed(phrase, open);
  // "From the naira account": by the money it keeps.
  let m = out.match(new RegExp(String.raw`${lead}${own}(\p{L}+) (?:account|wallet|card)\b`, "iu"));
  if (m) {
    const code = amountsOf(`1 ${m[3]}`, [...new Set(open.map((w) => w.currency))])[0]?.code, list = code && code !== "?" ? open.filter((w) => w.currency === code && paysWith(w)) : [];
    if (list.length === 1 && !named(m[3]).length) {
      if (amount && !/\p{Sc}|\p{L}{2}/u.test(amount)) return ask(`${list[0].name} is the one that fits ${quoted(`${m[3]} account`)}. Is it ${moneyText(code, Number(amount.replace(/,/g, "")))} in that money?`, item ? [`Add ${amount} ${code} for ${item} from ${list[0].name}${day}`] : []);
      return { text: out.replace(m[0], `${m[1]} ${list[0].name}`) };
    }
    if (list.length > 1 && !named(m[3]).length) return which(`${quoted(m[3])} fits ${names(list)}.`, list);
  }
  for (const [name, words, fits] of KINDS) {
    m = out.match(new RegExp(`${lead}${own}((?:(?:joint|own|petty|personal|other|usual|same|new|old) )?${words})(?![\\p{L}\\p{N}-])`, "iu")) || (name === "card" || name === "cash" || name === "credit card" ? out.match(new RegExp(`(?<![\\p{L}])()()(${words})\\W*$`, "iu")) : null);
    if (!m || A_THING.test(out.slice(Math.max(0, m.index - 14), m.index + m[0].length + 1))) continue;
    // "With the garage card": what stands before it says which card, and the last check asks about it.
    if (!m[1] && new RegExp(String.raw`(?<![\p{L}])(?:from|out of|with|using|via|on)\s+(?:my|the|our|his|her)\s+(?:[\p{L}'-]+\s+){1,3}$`, "iu").test(out.slice(0, m.index))) continue;
    const said = m[3], whole = m[0], into = /^(?:to|into|in|towards?|onto)$/i.test(m[1]), after = out.slice(m.index + whole.length);
    // "A credit card" with an article is a thing, and "the bank" is a place when money goes to it.
    if (/^an?\s/i.test(m[2] || "") || (name === "bank card" && (into || /^(?:on|by|off|at)$/i.test(m[1]) && /^bank$/i.test(said))) || /^(?:credit|current|in credit)$/i.test(said) && /^\s*(?:note|score|check|limit|report|interest|year|month)/i.test(after)) continue;
    // Its own name says which one: "the Bonus card", "Pocket".
    if (walletsIn(out, book).found.some((f) => f.whole && f.at <= m.index + whole.length && f.end >= m.index + whole.length - said.length)) continue;
    // "On the amex credit card", "barclays debit card": the name stands beside the kind.
    const before = out.slice(0, m.index + whole.length - said.length).match(/(\p{L}[\p{L}\p{N}'-]*)\s+$/u)?.[1];
    if (before && !new RegExp(`^(?:${LEAD}|my|the|our|paid)$`, "i").test(before) && named(before).length === 1) { out = out.replace(whole, `${m[1]} ${named(before)[0].name} `); continue; }
    if (/\b(?:joint|other|new|old)\b/i.test(said)) return which(`I don't know which one ${quoted(said)} is. You have ${names(pays(open))}.`, pays(open).filter(paysWith));
    const exact = named(said), list = exact.length ? exact : open.filter(fits), use = list.filter((w) => !into || name !== "card" || isCard(w));
    if (name === "savings" && !use.length) return which(`I don't see a savings wallet in your Daily. You have ${names(open)}.`, open.filter(paysWith));
    if (!use.length) return which(`I don't see a wallet for ${quoted(said)}. You have ${names(open)}.`, open.filter(paysWith));
    if (use.length > 1) return which(`${quoted(said)} fits ${names(use)}.`, use);
    out = `${out.slice(0, m.index)}${m[1] && !/^(?:paid|charged)/i.test(m[1]) ? m[1] : "from"} ${use[0].name}${after}`;
  }
  // "With paypal", "using revolut": a name of a way to pay that is none of their wallets.
  m = out.match(new RegExp(String.raw`${lead}${own}(${BRANDS})(?![\p{L}\p{N}])`, "iu"));
  if (m && !named(m[3]).length && !walletsIn(out, book).found.some((f) => f.at <= m.index + m[0].length && f.end >= m.index) && !(/^(?:to|for|from|in|on)$/i.test(m[1]) && !/^(?:paypal|apple pay|google pay|gpay|amex|visa|mastercard|upi|revolut|klarna)$/i.test(m[3]))) return which(`I don't see one called ${quoted(m[3])}. You have ${names(open)}.`, open.filter(paysWith));
  // "Out of the emergency fund", "on my travel card".
  m = out.match(new RegExp(String.raw`(?<![\p{L}\p{N}])(from|out of|off|with|using|via|through|on|into|in)\s+(my|the|our)\s+((?:\p{L}[\p{L}'-]*\s+){1,2}?)(card|account|wallet|pot|fund|purse)(?![\p{L}])`, "iu"));
  if (m && !A_THING.test(m[0]) && !walletsIn(out, book).found.some((f) => f.at < m.index + m[0].length && f.end > m.index) && named(`${m[3]}${m[4]}`).length !== 1 && named(m[3]).length !== 1) return which(`I don't see one called ${quoted(m[3] + m[4])}. You have ${names(open)}.`, open.filter(paysWith));
  return { text: out };
}

/* ---------- What is no payment at all ---------- */

const PAYS = /\b(?:spent|spend|paid|pay|paying|bought|buy|cost|costs|got|get|received|earned|gave|give|sent|send|moved?|transfer(?:red)?|sold|donated|withdrew|withdraw|deposited|topped|invest(?:ed)?|refund(?:ed)?|borrowed|lent|put|add(?:ed)?|log|record(?:ed)?|took|ordered|charged)\b/i;
const WORTH_NOW = /\b(?:worth(?! of)|valued|valuation|values?|priced)\b/i;
const MOVED_TO = /\b(?:stands?|sits?|standing|sitting|now|is|are|'s|went|gone|goes|up|down|climbed|rose|risen|fell|fallen|dropped|drops|grown|grew|jumped|shot|crept|sank|slid|slipped|back|reached|hit|hits|passed|crossed|touched)\b(?:\s+(?:up|down|back|now|about|around|roughly|nearly|almost|just|over|under|at|to|standing|sitting))*\s*[:=]?\s*$/i;
const HOLDING = /\b(?:gold|silver|shares?|stocks?|isa|sipp|crypto|bitcoin|btc|ethereum|etfs?|funds?|portfolio|pension|investments?|property|house|flat|land|plot|car|van|jewellery|jewelry)\b/i;
/** Words that say nothing in a sentence about what a wallet holds. */
const OF_BALANCE = new Set("balance balances should say says said show shows showing read reads actually actual really real has have having had contain contains holds hold left remaining remains correct correction fix set update change adjust make short over out by not what you your app say only reality truth bank statement instead wrong right is are was be down up to it there there's now but and the it's its real amount total must off still currently exactly holding owe owes owing owed too much little many".split(" "));
const SIGNS = /\b(?:balances?|should (?:say|be|read|show|have)|says?|shows?|showing|reads?|actually|really|has|have|contains?|holds?|left|remaining|set|adjust|correct|short|reality|there'?s|there is|is|are|down to|owe[sd]?|what you)\b/i;
const PLANNED = /\b(?:about to|going to|gonna|planning(?: to| on)?|plan to|need to|have to|has to|must|ought to|supposed to|intend(?:ing)? to|hoping to|due to|yet to|still to)\s+(?:go |be )?(?:pay|paying|spend|spending|buy|buying|give|giving|settle|get)\b|^\W*(?:i|we)(?:'ll| will)\s+(?:pay|spend|buy|give|send|get)\b/i;

/** @returns {null | { ask: string, choices: string[] }} */
function noPayment(text, book, { amounts, day }) {
  const open = openWallets(book), { found, rest } = walletsIn(text, book), pays = PAYS.test(text.replace(/\bset\b/gi, " ")), one = found[0]?.wallet || null;
  if (PLANNED.test(text) && !/\b(?:add|log|record|note)\b/i.test(text)) return ask(`That sounds like something still to come (${quoted(text.match(PLANNED)[0])}), and I only add what has happened. Tell me once it is paid, or say it as done, such as “paid ${amounts[0].said.trim()} for …”.`);
  if (amounts.length > 2) return null;
  const lead = text.slice(0, amounts[0].at), holds = one && GROWS.includes(one.kind) ? one : null;
  const thing = lead.match(HOLDING)?.[0] || text.match(HOLDING)?.[0] || "", kept = holds || (thing ? open.find((w) => GROWS.includes(w.kind) && wordsOf(w.name).some((t) => root(t) === root(lower(thing)))) : null);
  // "Up 300" is how much it changed, not what it is.
  const changed = /\b(?:up|down)(?: by)?\s*\p{Sc}?\s*$/iu.test(lead);
  const worth = WORTH_NOW.test(text) && !/\bworth of\b|\d\s*(?:\p{L}+\s+)?worth\b/iu.test(text), moved = (kept || /\b(?:house|flat|property|car|van|portfolio|shares|stocks|pension|crypto|bitcoin)\b/i.test(lead)) && MOVED_TO.test(lead) && !changed && !/\b(?:costs?|cost|bill)\b/i.test(text);
  // The steps that know a wallet's value say how far it is from what Daily has, and offer the gain as income.
  const now = (w) => ({ value: true, text: `set the balance of ${w.name} to ${(amounts.length > 1 && /\bnot\b[^\d]*$/i.test(text.slice(0, amounts[0].at)) ? amounts[1] : amounts[0]).n}` });
  if (!pays && kept && (worth || moved)) return now(kept);
  if (!pays && (worth || moved)) return ask(`That sounds like what it is worth now, not a payment, so I haven't made a card. If it is one of your wallets, open **Daily › Wallets**, open it, choose **Edit wallet** and type what it is worth in **Balance now**.`);
  const target = one || (/\b(?:my |the )?(?:purse|pocket|cash|wallet)\b/i.test(text) && !pays ? open.filter((w) => w.kind === "cash").slice(0, 2) : null), wallet = Array.isArray(target) ? (target.length === 1 ? target[0] : null) : target;
  if (!wallet && !/\b(?:balance|purse)\b/i.test(text)) return null;
  // Only the wallet, an amount and words of a balance: nothing was bought and nothing moved.
  let bare = rest;
  for (const a of amounts) bare = bare.replace(a.said.toLowerCase().trim(), " ");
  const left = wordsOf(bare).filter((w) => !OF_BALANCE.has(w) && !CURRENCY.has(w) && !HARMLESS.has(w) && !QUIET.has(w) && !/^(?:purse|pocket|fund|pot|short|set)$/.test(w));
  if (!pays && !changed && !left.length && !day && !/\baside\b/i.test(text) && SIGNS.test(text) && !(amounts.length === 2 && !/\bnot\b/i.test(text))) return wallet && !/\b(?:short|over|out)\b/i.test(text) ? now(wallet) : ask(`That sounds like what is in ${wallet ? `**${wallet.name}**` : "your wallet"} now, not a payment, so I haven't made a card. To put a balance right, open **Daily › Wallets**, open ${wallet ? `**${wallet.name}**` : "the wallet"}, choose **Edit wallet** and type what is really in it in **Balance now**.`);
  return /\bbalance\b/i.test(text) && !pays ? ask(`Is that the balance of a wallet? I can't set one from here: open **Daily › Wallets**, open the wallet, choose **Edit wallet** and type what is really in it in **Balance now**.`) : null;
}

/* ---------- Amounts that still have to be worked out ---------- */

const COUNT = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, couple: 2, pair: 2, dozen: 12 };
const EACH = /\b(?:each|apiece|a ?piece|per (?:person|head|piece|item|ticket|night|day|hour|session|class|lesson|kilo|kg|litre|liter|box|pack)|a (?:head|night|pop|go|time|session|lesson|class|ticket|kilo|litre)|pp)\b/i;
const TIMES = /\d\s*(?:[×*]|x(?![a-z]))\s*\p{Sc}?\s?\d|\b(?:\d+|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:times|lots? of)\s+(?:\p{Sc}\s?)?\d|\bx\s?\d+\b|\b\d+x\b/iu;
const MORE = /\b(?:twice|double|triple|treble|thrice|quadruple)\b(?=\s*(?:\p{Sc}?\s?\d|$|that|the amount|of)|\W*$)|\d\S*\s+(?:twice|thrice|double|doubled)\b/iu;
const VAGUE = /\b(?:couple|few|several|dozens?|half|quarter|third|some)(?: of)?(?: an?)? (?:hundreds?|thousands?|grand|k|million|lakhs?|quid|pounds|dollars|bucks|euros)\b|\b(?:two|three|four|five|six) figures\b|\b\d+\s?(?:something|odd|ish|-ish)\b|\bdouble (?:digits?|figures?)\b/i;
const SLANG = /(?:\b(\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|half an?)\s+)(tenners?|fivers?|scores?|pony|ponies|ponys|monkeys?|tons?|bags?(?! of)|stacks?|racks?|large|nicker|century)\b(?! (?:of|bag|toy))/i;
const SHARE = String.raw`(\d+(?:[.,]\d+)?)\s*(?:%|percent\b|per cent\b|pct\b)|%\s*(\d+(?:[.,]\d+)?)`;
const ON_TOP = /\b(?:tips?|gratuity|service|servis|vat|gst|tax|kdv|ppn|surcharge|on top|extra|more|added|fee|commission|delivery)\b/i, TAKEN_OFF = /\b(?:off|discount|less|minus|cheaper|reduction|rebate|cashback)\b/i;
function unworked(text, { amounts, item, day }) {
  const say = (said, total, words = item) => ask(`I haven't made a card yet, because of ${quoted(said)}: I'm not sure of the whole amount. ${total ? `Is it ${total} altogether?` : "Tell me it in one number, such as “add 210 for dinner”."}`, total ? [`Add ${total} for ${words || "this"}${day}`] : []);
  const number = (x) => COUNT[lower(x)] || (/^(?:an?)$/i.test(x) ? 1 : /^half/i.test(x) ? 0.5 : Number(x)), tidy = (n) => String(Math.round(n * 100) / 100);
  // "Lunch 40 plus 10% tip", "add 12.5% service to the 60 for dinner": worked out, and asked, as it is not what was typed.
  const share = text.match(new RegExp(SHARE, "iu"));
  if (share && !/\bat\s+\d+(?:\.\d+)?\s*(?:%|percent)|\b(?:years?|months?|a year|per year|p\.?a\.?)\b/i.test(text) && (PAYS.test(text) || item || /\+|\bplus\b/i.test(text)) && !/\b(?:of (?:my|our|the) (?:income|salary|pay|wages|spending|money)|interest|growth|return|inflation)\b/i.test(text)) {
    const price = amountsOf(text.replace(share[0], " ".repeat(share[0].length)), []).filter((a) => !/^\s*(?:%|percent)/i.test(text.slice(a.end))), rate = Number((share[1] || share[2]).replace(",", ".")), near = text.replace(share[0], " ");
    const sign = /\b(?:including|includes?|inclusive|incl|included|of which|already)\b/i.test(near) ? 0 : TAKEN_OFF.test(near) ? -1 : ON_TOP.test(near) || /\+|\b(?:plus|and|with|arti|artı|tambah)\b/i.test(near) ? 1 : null;
    return say(share[0].trim(), price.length === 1 && sign !== null && rate > 0 && rate <= 100 ? tidy(price[0].n * (1 + (sign * rate) / 100)) : "");
  }
  let m = text.match(VAGUE);
  if (m) return say(m[0]);
  if ((m = text.match(SLANG)) && !/\b(?:bags?|stacks?|racks?|tons?)\b/i.test(m[2]) || (m && /^an?$|^\d/i.test(m[1]) && new RegExp(`${escaped(m[0])}\\s*(?:$|on\\b|for\\b|to\\b)`, "i").test(text))) return say(m[0], /^(?:tenner|fiver)/i.test(m[2]) ? tidy(number(m[1]) * (/^t/i.test(m[2]) ? 10 : 5)) : "", item);
  m = text.match(/(?<![\d.])(\d[\d.,]*)\s*(?:[×*]|x)\s*(?:\p{Sc}\s?)?(\d[\d.,]*)/iu) || text.match(/\b(\d+|two|three|four|five|six|seven|eight|nine|ten|twelve)\s+(?:times|lots? of)\s+(?:\p{Sc}\s?)?(\d[\d.,]*)/iu);
  if (m) return say(m[0], tidy(number(m[1]) * Number(m[2].replace(/,/g, ""))));
  if ((m = text.match(TIMES) || text.match(MORE))) return say(m[0]);
  if ((m = text.match(EACH)) && amounts.length) {
    const price = amounts.length === 1 ? amounts[0] : amounts.find((a) => new RegExp(`^\\s*(?:${EACH.source})`, "i").test(text.slice(a.end))) || amounts.at(-1), rest = `${text.slice(0, price.at)} ${text.slice(price.end)}`;
    const half = /\bhalf a dozen\b/i.test(rest), counts = half ? [6] : [...rest.matchAll(/\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|couple|pair|dozen)\b/gi)].map((x) => number(x[1])).filter((n) => n > 0);
    // "300 a day" in what was paid once is for the steps that know a repeat.
    if (/^(?:a|per) day$/i.test(m[0])) return null;
    return say(`${price.said.trim()} ${m[0]}`, counts.length === 1 ? tidy(counts[0] * price.n) : "", item);
  }
  return null;
}

/* ---------- Money between their own wallets, in any words ---------- */

const SPENDS = /\b(?:spent|spend|bought|buy|paid|pay|cost|donated|ordered|gave|given|give|got|received|earned|sold|refund(?:ed)?|withdrew|withdraw|borrowed|lent|charged|salary)\b/i;
const MOVING = /^(?:move|moved|transfer|transferred|shift|shifted|put|add|added|save|saved|invest|invested|send|sent|deposit|deposited|log|record|recorded|set)$/;
const AROUND = new Set("money pot away over aside back up off out fund bill payment account some the into onto from towards toward goal balance of across from i we i've we've just also then".split(" "));
function movedInWords(text, book, { amounts, day, today }) {
  if (amounts.length !== 1 || SPENDS.test(text) || /\bnot\b/i.test(text)) return null;
  const { found, rest } = walletsIn(text, book), [amount] = amounts;
  if (!found.length || found.length > 2) return null;
  const when = dayIn(rest.replace(amount.said.toLowerCase().trim(), " "), today), words = wordsOf(when.rest).filter((w) => !AROUND.has(w) && !CURRENCY.has(w) && !QUIET.has(w)), verb = words.length === 1 ? words[0] : "";
  // One word that is no thing and no known verb, before the amount: "chucked 50", "slid 100 over".
  if (words.length > 1 || (verb && (MOVING.test(verb) || isThing(verb) || wordsOfMine(book).has(verb) || lower(text).indexOf(verb) > amount.at))) return null;
  if (!verb && !/\b(?:off|up|over|away|aside|back|down)\b/i.test(text)) return null;
  const said = amount.said.trim(), on = onDay(day, today), outOf = (f) => /^(?:from|out of|off|off of|via|using|with|through)$/.test(f.lead) && !(isLoan(f.wallet) || (/^off/.test(f.lead) && f.wallet.kind === "debt"));
  if (found.length === 2) {
    const from = found.find(outOf) || (found.every((f) => !f.lead) ? null : found.find((f) => !f.lead && !outOf(f) && found.some((x) => x !== f && x.lead))), to = found.find((f) => f !== from);
    if (!from) return ask(`Which of the two did the ${said} leave: ${found.map((f) => f.wallet.name).join(" or ")}?`, [`Move ${said} from ${found[0].wallet.name} to ${found[1].wallet.name}${on}`, `Move ${said} from ${found[1].wallet.name} to ${found[0].wallet.name}${on}`]);
    return { text: `Move ${said} from ${from.wallet.name} to ${to.wallet.name}${on}` };
  }
  const [{ wallet: into }] = found, others = openWallets(book).filter((w) => w.id !== into.id && w.currency === into.currency && paysWith(w));
  if (outOf(found[0])) return ask(`Where did the ${said} from ${into.name} go? If it was spent, say what it was for. If it moved, tell me the wallet.`, openWallets(book).filter((w) => w.id !== into.id && w.currency === into.currency).slice(0, 4).map((w) => `Move ${said} from ${into.name} to ${w.name}${on}`));
  const usual = usualWallet(book);
  if (!paysWith(into) && usual && usual.id !== into.id && usual.currency === into.currency) return { text: `Move ${said} from ${usual.name} to ${into.name}${on}` };
  return ask(`Which wallet did the ${said} come from? I read that as money moved into ${into.name}.`, others.slice(0, 5).map((w) => `Move ${said} from ${w.name} to ${into.name}${on}`));
}

/** The message with the date of a day that was named, or the question which day it was. */
function dayByName(text, book, today) {
  const found = namedDays(text, today);
  if (!found.ask || !found.days) return found;
  const [amount] = amountsOf(found.rest, [...new Set(openWallets(book).map((w) => w.currency))]), item = itemIn(found.rest, book);
  return ask(found.ask, amount && item ? found.days.map((d) => `Add ${amount.said.trim()} for ${item}${onDay(d, today)}`) : []);
}

/* ---------- Before it is read ---------- */

const CHANGING = /^\W*(?:please )?(?:delete|remove|erase|edit|change|rename|fix|correct|update|undo)\b/i;
/** "Add 14.20 as Shopping, note “Flibberts”, from Barclays, on Dec 12, 2026": a button of this file, read exactly. */
const EXACT = /^Add ([\d.]+) as (.+?), note “([^”]*)”, from (.+?)(?:, on ([A-Z][a-z]+) (\d{1,2}), (20\d\d))?$/;
function exactly(message, book, today) {
  const m = String(message || "").trim().match(EXACT);
  if (!m) return null;
  const same = (a, b) => lower(a).trim() === lower(b).trim(), wallet = openWallets(book).find((w) => same(w.name, m[4])), category = openCategories(book).find((c) => same(c.name, m[2])), type = book.groups.find((g) => g.id === category?.group)?.type, month = m[5] ? MONTHS.findIndex((x) => x.startsWith(lower(m[5]).slice(0, 3))) + 1 : 0;
  if (!wallet || !["expense", "income"].includes(type) || !(Number(m[1]) > 0)) return null;
  return { type, amount: Number(m[1]), wallet: wallet.id, category: category.id, date: month ? `${m[7]}-${String(month).padStart(2, "0")}-${m[6].padStart(2, "0")}` : today, note: m[3].slice(0, 200) };
}

/**
 * @param {string} message
 * @param {{ book: object, today: string }} known
 * @returns {{ text: string } | { entry: object } | { ask: string, choices: string[] }} the message to read, the entry itself, or the question to put first
 */
export function beforeCard(message, { book, today }) {
  const typed = String(message || "").trim(), entry = book?.wallets?.length ? exactly(typed, book, today) : null;
  if (entry) return { entry };
  if (!book?.wallets?.length || typed.length > 500 || !/\d|\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\w+teen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|grand|couple|figures)\b/i.test(typed)) return { text: message };
  const plain = typed.replace(POLITE, "");
  if (ASKS.test(plain) || ABOUT.test(plain)) return { text: message };
  let text = withDays(typed, wordsOfMine(book));
  if (CHANGING.test(text.replace(POLITE, "")) && !/\bbalance\b/i.test(text)) return { text: text === typed ? message : text };
  if (NOT_SAID.test(text)) return { text: text === typed ? message : text };
  if (/\d\s*grand\b|\bhalf a grand\b/i.test(text) && !/\bgrand (?:piano|prix|canyon|total|hotel)\b/i.test(text)) text = text.replace(/\bhalf a grand\b/gi, "500").replace(/(\d[\d,]*(?:\.\d+)?)\s*grand\b/gi, (all, n) => String(Number(n.replace(/,/g, "")) * 1000));
  // "Paid the monthly gym bill": it was one payment, so how often it comes says nothing about this one.
  if (paidAlready(text)) text = text.replace(/\b(?:monthly|weekly|yearly|annual|quarterly|regular|recurring|usual)\s+(?=\p{L})/giu, "");
  const day0 = dayByName(text, book, today);
  if (day0.ask) return day0;
  text = day0.text;
  const english = inEverydayEnglish(text), read = (digitsFromSpokenNumbers(english.text) || english.text).replace(/\s+/g, " ").trim(), mine = [...new Set(openWallets(book).map((w) => w.currency))];
  const when = dayIn(read, today), amounts = amountsOf(when.rest, mine), day = when.day, on = onDay(day, today);
  const item = () => itemIn(when.rest, book);
  const held = unworked(english.text.replace(/\bhalf a (?=hundred|thousand)/gi, "half "), { amounts, item: item(), day: on });
  if (held) return held;
  if (!amounts.length) return { text: text === typed ? message : text };
  const not = noPayment(when.rest, book, { amounts, day });
  if (not) return not;
  const said = amounts[0].said.trim(), spending = SPENDS.test(read);
  let base = english.language ? read : text;
  const owed = amounts.length === 1 ? towardsDebt(base, book, { amount: said, today }) : null;
  if (owed?.ask) return owed;
  if (owed) return owed.sure ? { text: owed.move } : ask(`Is that money towards ${owed.to.name}?`, [owed.move]);
  const like = describedWallet(base, book, { places: true });
  if (like && (like.lead || !item())) {
    if (like.fits.length !== 1) return whichWallet(like.said, book, like.fits, amounts.length === 1 && item() && !like.into ? (w) => `Add ${said} for ${item()} from ${w.name}${on}` : null);
    base = `${base.slice(0, like.at)} ${like.into ? "to" : "from"} ${like.fits[0].name} ${base.slice(like.end)}`.replace(/\s+/g, " ").trim();
  } else if (like) return whichWallet(like.said, book, like.fits, (w) => `Add ${said} for ${item()} from ${w.name}${on}`);
  // "20 cash on petrol": cash right after the amount is what paid.
  const coins = openWallets(book).filter((w) => w.kind === "cash");
  if (coins.length === 1) base = base.replace(/(\d\s*(?:\p{Sc}|\p{L}{3,7})?)\s+(?:in )?cash(?=\s+(?:on|for)\b)/iu, `$1 from ${coins[0].name}`);
  const named = kindsSaid(base, book, { amount: amounts.length === 1 ? said : "", item: item(), day: on, spending });
  if (named.ask) return named;
  const plainly = named.text === (english.language ? read : text) ? when.rest : dayIn(named.text, today).rest, moved = movedInWords(plainly, book, { amounts: amountsOf(plainly, mine), day, today });
  if (moved) return moved;
  if (named.text !== (english.language ? read : text)) return { text: named.text };
  return { text: text === typed ? message : text };
}
/** What was bought, in the words that are known to be things, for a button. */
const itemIn = (text, book) => { const mine = wordsOfMine(book); return wordsOf(text).filter((w) => (isThing(w) || (mine.has(w) && !COMMON.has(w) && !HARMLESS.has(w) && !QUIET.has(w))) && !openWallets(book).some((x) => wordsOf(x.name).includes(w)) && !/^(?:card|cards|half|piece|set)$/.test(w)).slice(0, 4).join(" "); };

/* ---------- After it is read ---------- */

const NUMBERS = /^(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|hundred|thousand)$/;
const RISKY = /^(?:each|apiece|twice|double|triple|half|couple|few|several|split|share|shared|cancelled|canceled|declined|refused|rejected|bounced|failed|voided|reversed|quoted|nearly|almost|skipped|missed|avoided|planned|\p{L}+n't|minus|less|plus|extra|except|without|including|excluding|not|never|or|if|maybe|approx|owe|owes|owed|borrowed|lent|due|unpaid|pending|balance|worth|value|total|short|wrong|instead|until|till|every|weekly|monthly|yearly|daily|hourly|tomorrow|tonight|later|soon|recently|earlier|previous|last|next|before|after|ago|since|weekend|fortnight|noon|midnight)$/u;
/** Words that lead to a place or a person, so a name nobody knows yet can stand after them. */
/** What happened to the money, in words that are read as spending or as money in. */
const VERBS = new Set("landed arrived donated sold credited debited collected won dropped treated ordered grabbed picked filled fill booked settled refunded repaid returned handed hit blew blown splashed chipped tipped used fixed serviced renewed replaced rented hired ate had went going grab order buying paying spending getting giving sending donate sell settle refund reimbursed contributed bill billed invoice invoiced deducted taken eve towards mine cash across petty".split(" "));
const TO_A_NAME = /\b(?:with|at|for|to|from|by)\s+(?:(?:my|the|our|a|an)\s+)?(?:[\p{L}'&-]+\s+)?$/iu;
/** Days in languages whose words are not read here. None of them may end up in a note. */
const DAY_ELSEWHERE = /^(?:dün|dun|bugün|bugun|yarın|yarin|evvelsi|kemarin|besok|lusa|hier|aujourd'hui|demain|avant-hier|ayer|hoy|mañana|anteayer|ontem|hoje|ieri|oggi|gisteren|vandaag|jana|leo|ana|lana|semalam|gestern|heute|kal|aaj|parso|pazartesi|salı|çarşamba|perşembe|cuma|cumartesi|senin|selasa|rabu|kamis|jumat|sabtu|minggu|lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|lunes|martes|miércoles|jueves|viernes|sábado|domingo)$/u;
const GENERAL = new Set(["other", "income"]);
/** Small words of languages whose every word is not known here. Beside one, an unknown word is asked about. */
const ELSEWHERE = /^(?:untuk|beli|bayar|dari|di|ke|yang|dan|tidak|belum|sudah|için|icin|ve|bir|değil|degil|aldım|aldim|verdim|ödedim|odedim|harcadım|harcadim|pour|une|des|du|les|payé|acheté|pas|pagué|pague|compré|compre|para|una|unos|el|los|las|und|für|fur|nicht|bezahlt|gekauft|ich|ein|eine|comprei|paguei|um|uma|não|nao|speso|pagato|comprato|per|il|niet|voor|betaald|gekocht|nimelipa|nimenunua|kwa|kupiłem|zapłaciłem|za|na|nie)$/u;

/** Where this person's own past entries, or what the thing is, would put it. */
function categoryMeant(label, entry, book) {
  const flow = { expense: "expense", income: "income" }[entry.type], fits = (id) => openCategories(book).some((c) => c.id === id && book.groups.find((g) => g.id === c.group)?.type === flow);
  const past = book.entries.filter((e) => e.type === entry.type && e.note && !GENERAL.has(e.category) && fits(e.category));
  for (const near of [false, true]) for (const w of label.filter((x) => x.length > 3 && !isThing(x))) {
    const same = past.filter((e) => wordsOf(e.note).some((t) => root(t) === root(w) || (near && isTypo(w, t)))), ids = new Set(same.map((e) => e.category));
    if (ids.size === 1) return [...ids][0];
  }
  const ids = [...new Set(label.map(categoryOfThing).filter((id) => id && fits(id)))];
  return entry.type === "expense" ? ids[0] || "" : "";
}

/**
 * @param {string} message as it was read, with its days and wallets put right
 * @param {object} entry the card that would be made
 * @returns {{ entry: object, say: string } | { ask: string, choices: string[] }}
 */
export function cardHeld(message, entry, { book, today, answered = false, amountGiven = false }) {
  if (!entry || !["expense", "income", "transfer"].includes(entry.type)) return { entry, say: "" };
  const english = inEverydayEnglish(String(message || "").replace(/^In Daily: |\b(?:to|in|into|on|for) (?:my |our |the )?daily\b/gi, " ")).text, text = digitsFromSpokenNumbers(english.replace(POLITE, "")) || english, wallet = walletOf(book, entry.wallet), into = walletOf(book, entry.to);
  const when = dayIn(text, today), rest = when.rest, mine = wordsOfMine(book), money = `${entry.amount} ${wallet?.currency ?? ""}`.trim(), on = entry.date !== today ? `, on ${dayName(entry.date)}` : "";
  const exact = (category, note) => `Add ${entry.amount} as ${category}, note “${note}”, from ${wallet?.name}${on}`;

  // A wallet that was named and is in no part of the card.
  const others = walletsIn(rest, book).found.filter((f) => f.wallet.id !== entry.wallet && f.wallet.id !== entry.to && !wordsOf(f.wallet.name).every((w) => wordsOf(`${wallet?.name} ${into?.name || ""}`).includes(w)) && (f.whole ? f.lead || !COMMON.has(lower(f.wallet.name)) : f.lead) && !wordsOf(entry.note).some((w) => book.entries.some((e) => lower(e.note) === lower(entry.note)) && wordsOf(f.wallet.name).includes(w)));
  if (others.length) return ask(`Which wallet was it? You said ${quoted(others[0].wallet.name)}, and I'm not sure how it belongs to this.`, [others[0].wallet, wallet].filter((w) => w && paysWith(w) && entry.type !== "transfer").map((w) => `Add ${money} for ${entry.note || categoryOf(book, entry.category)?.name || "this"} from ${w.name}${onDay(entry.date, today)}`));

  const place = countryOf(wallet), used = new Set([wallet?.name, into?.name, categoryOf(book, entry.category)?.name, MEANS[entry.category], COUNTRIES.get(place)?.name, into && COUNTRIES.get(countryOf(into))?.name, { US: "usa us america american states united", IN: "india indian", GB: "uk britain british england" }[place]].flatMap(wordsOf).flatMap((w) => [w, root(w)]));
  const tokens = [...rest.matchAll(/\d[\d,]*(?:\.\d+)?|\p{L}[\p{L}\p{M}']*/gu)].map((m) => ({ said: m[0], w: lower(m[0]), at: m.index, number: /^\d/.test(m[0]) }));
  const filed = book.entries.some((e) => e.note && lower(e.note) === lower(entry.note));
  const value = (t) => Number(t.said.replace(/,/g, "")), isAmount = (t) => t.number && (value(t) === entry.amount || [1e3, 1e5, 1e6, 1e7].some((k) => Math.abs(value(t) * k - entry.amount) < 0.01) || /^\d+,\d{1,2}$/.test(t.said) && Number(t.said.replace(",", ".")) === entry.amount);
  const filler = (w) => HARMLESS.has(w) || QUIET.has(w) || HARMLESS.has(root(w)) || VERBS.has(w) || CURRENCY.has(w) || CURRENCY.has(root(w)) || w.length < 2;
  const known = (w) => used.has(w) || used.has(root(w)) || mine.has(w) || mine.has(root(w)) || isThing(w);
  const amountAt = tokens.findIndex(isAmount);
  for (const t of amountAt < 0 ? [] : [tokens[amountAt - 1], tokens[amountAt + 1]]) if (t && SHORT_MONEY[t.w]?.includes(wallet?.currency)) used.add(t.w);
  const strange = tokens.filter((t) => !t.number && (RISKY.test(t.w) && !used.has(t.w) && !(t.w === "worth" && /\bworth of\b/i.test(rest)) && !(mine.has(t.w) && wordsOf(entry.note).length > 1) || !(filler(t.w) || known(t.w))));
  // A second number, such as how many: fine beside what was bought, and never when it could change the amount.
  if (amountAt < 0 && !answered && /\d/.test(text)) return ask(`I haven't made a card yet, because I'm not sure of the amount. I read ${money}. Say the whole message again with the amount in digits, such as “${entry.amount}”.`);
  const counts = (i) => tokens[i + 1] && known(tokens[i + 1].w) && !filler(tokens[i + 1].w);
  // What was just typed after "How much was it?" takes the place of the numbers before it.
  // "Capital One" and "N26": a number in the name of the wallet on the card.
  const named = new Set(lower(`${wallet?.name} ${into?.name || ""}`).match(/\d+|\p{L}+/gu));
  const spare = amountAt < 0 || amountGiven ? [] : tokens.filter((t, i) => i !== amountAt && (t.number || NUMBERS.test(t.w)) && !isAmount(t) && !counts(i) && !(mine.has(t.w) && filed) && !named.has(t.w));
  if (spare.length) return ask(`I haven't made a card yet, because I'm not sure what ${quoted(spare.map((t) => t.said).join(" "))} means here. Is ${money} the whole amount? Say it again with one number only.`);

  const beside = tokens[amountAt + 1], gap = amountAt >= 0 && beside ? rest.slice(tokens[amountAt].at + tokens[amountAt].said.length, beside.at) : "", label = tokens.filter((t) => !t.number && !filler(t.w) && !(used.has(t.w) && wordsOf(`${wallet?.name} ${into?.name}`).includes(t.w))).map((t) => t.w);
  const unsure = (list) => ask(`I haven't made a card yet, because I'm not sure what ${quoted(list.map((t) => t.said).join(" "))} means here. Say it again with only the amount, what it was for, the day and the wallet.`, entry.type !== "transfer" && !GENERAL.has(entry.category) ? [exact(categoryOf(book, entry.category)?.name, label.filter((w) => known(w) && !RISKY.test(w)).join(" "))] : []);
  // "Moved 50 from Monzo": to where? It is no spending as long as nobody said so.
  if (entry.type !== "transfer" && /\b(?:moved?|transfer(?:red)?|shift(?:ed)?)\b/i.test(text) && !label.some((w) => isThing(w))) return ask(`Which of your wallets did it go to? I read ${quoted(text.match(/\b(?:moved?|transfer(?:red)?|shift(?:ed)?)\b/i)[0])} as money between your own wallets.`, openWallets(book).filter((w) => w.id !== entry.wallet && w.currency === wallet?.currency).slice(0, 5).map((w) => `Move ${money} from ${wallet.name} to ${w.name}${onDay(entry.date, today)}`));
  // The button of a question about money lent, in this app's own words.
  if (/\bfor money lent, /i.test(text) || (answered && entry.type === "transfer")) return { entry, say: "" };
  const elsewhere = strange.filter((t) => DAY_ELSEWHERE.test(t.w) || DAYS.includes(t.w) || dayMeant(t.w));
  if (elsewhere.length) return ask(`Which day was it? I'm not sure about ${quoted(elsewhere.map((t) => t.said).join(" "))}, so I haven't made a card. Say it again with the day, such as “yesterday” or “on ${dayName(today)}”.`);
  if (strange.some((t) => t === beside) && /^\s*$/.test(gap)) return unsure([beside]);
  if (strange.some((t) => RISKY.test(t.w))) return unsure(strange.filter((t) => RISKY.test(t.w)));
  if (entry.type === "transfer") return strange.length ? unsure(strange.slice(0, 4)) : { entry, say: "" };

  let category = entry.category;
  if (GENERAL.has(category)) category = categoryMeant(label, entry, book) || category;
  const name = categoryOf(book, category)?.name || "Other", fixed = { ...entry, category };
  // What is put aside, invested or owed is not spent from.
  if (entry.type === "expense" && wallet && !paysWith(wallet) && !filed) return ask(`${wallet.name} is not a wallet you pay from. Which wallet paid for it?`, openWallets(book).filter((w) => paysWith(w) && w.currency === wallet.currency).slice(0, 5).map((w) => `Add ${money} for ${entry.note || name} from ${w.name}${onDay(entry.date, today)}`));
  if (entry.date > today && /\b(?:paid|spent|bought|got|received|gave|donated|ordered|sold)\b/i.test(text)) return ask(`${dayName(entry.date)} has not come yet, and I only add what has happened. Which day was it?`);
  // The day, read once more on its own: a day that was said and is not on the card was not understood.
  if (when.day && when.day !== entry.date) return ask(`Which day was it: ${dayName(when.day)} or ${dayName(entry.date)}?`);
  if (!strange.length) return { entry: fixed, say: "" };
  const inEnglish = /^[\x20-\x7e£€]*$/.test(rest), settled = category !== "other" && !(category === "income" && entry.type === "income" && !/\b(?:income|got|received|earned|collected|(?:paid|gave|sent|handed) (?:me|us)|from)\b/i.test(text));
  // A name for what was bought that nobody knows is a note, and no reason to wait. In another language such a word can be a day or a "not".
  const foreign = Boolean(inEverydayEnglish(String(message || "")).language) || !inEnglish || strange.some((t) => ELSEWHERE.test(t.w)) || tokens.some((t) => ELSEWHERE.test(t.w));
  // "Cancelled the 12 gym": a word for what was done, and not for what was bought.
  const deed = strange.some((t) => /(?:ed|ing)$|^(?:drew|lost|found|stole|stolen|broke|swap|threw|slung|flung|owns?|keeps?|holds?)$/.test(t.w) && !/\b(?:for|a|an|some|the|my|our|of|at|called|named)\s+(?:\p{L}+\s+)?$/iu.test(rest.slice(0, t.at)) && !/^\p{Lu}/u.test(t.said));
  const aNote = !deed && entry.type === "expense" && !foreign && strange.length <= 4 && (label.length > strange.length || /\b(?:for|on|a|an|some|the|bought|ordered|got|called|named)\b/i.test(rest) || (settled && label.length));
  if (aNote && !answered) return { entry: fixed, say: `I kept ${quoted(strange.map((t) => t.said).join(" "))} in its note.` };
  if (!settled && strange.length > 2) return unsure(strange.slice(0, 5));
  if (!settled) {
    const list = ["groceries", "shopping", "restaurant", "health", "other"].map((id) => openCategories(book).find((c) => c.id === id)).filter(Boolean), note = entry.note || strange.map((t) => t.said).join(" ");
    return ask(`What is ${quoted(strange.map((t) => t.said).join(" "))}? I don't know it from your Daily, so I haven't made a card. Which category does it belong to?`, entry.type === "expense" ? list.map((c) => exact(c.name, note)) : []);
  }
  if (answered) return { entry: fixed, say: "" };
  // The name of a place or a person, after a word that leads to one, is kept in the note and said so.
  const giver = rest.match(/^\W*(?:my |our )?(\p{L}+)(?: \p{L}+)? (?:has |just )?(?:paid|gave|sent|handed) (?:me|us)\b/iu)?.[0] || "";
  const aName = strange.every((t) => t.at < giver.length || TO_A_NAME.test(rest.slice(0, t.at)) || (/^\p{Lu}/u.test(t.said) && t.at > 0)) && inEnglish && strange.length <= 3;
  return aName ? { entry: fixed, say: `I kept ${quoted(strange.map((t) => t.said).join(" "))} in its note.` } : unsure(strange.slice(0, 4));
}

/* ---------- The last step before any card ---------- */

/** A word that is surely a wallet's, and no shop's. */
const KNOWN_KEPT = /\b(?:accounts?|cards?|wallets?|banks?|savings?|overdraft|pot|purse|pension)\b/i;

/**
 * Every card passes here, whoever read it: typed, recorded, from a live call, the answer to a question, or a change.
 * @param {string} said the message as it was read
 * @param {{ action: string, payload: object }} intent the card that would be made
 * @returns {{ intent: object, say: string } | { ask: string, choices: string[] }}
 */
export function lastCheck(said, intent, { book, today }) {
  const plain = plainNames(String(said || ""), book);
  return plain.back(checked(plain.text, intent, { book: plain.book, today }));
}
function checked(said, intent, { book, today }) {
  const action = String(intent?.action || ""), edit = action === "daily_txn_edit", was = edit ? book.entries.find((e) => e.id === intent.payload?.id) : null, full = String(said || "").trim();
  if (!["daily_txn_add", "daily_txn_edit"].includes(action) || (edit && !was)) return { intent, say: "" };
  // A button of this file names everything, and every part of it is on the card.
  const button = edit ? null : exactly(full, book, today);
  if (button && button.amount === intent.payload.amount) return { intent, say: "" };
  const entry = { ...was, ...intent.payload }, wallet = walletOf(book, entry.wallet), mine = wordsOfMine(book), note = String(entry.note || ""), changed = (key) => !edit || (intent.payload[key] !== undefined && intent.payload[key] !== was[key]);
  const text = withDays(full.replace(/^In Daily: |\b(?:to|in|into|on|for|from) (?:my |our |the )?daily\b/gi, " "), mine).replace(/\s+/g, " ").trim(), english = inEverydayEnglish(text).text, when = dayIn(english, today);
  const filed = Boolean(note) && book.entries.some((e) => lower(e.note) === lower(note));
  const money = `${entry.amount} ${wallet?.currency ?? ""}`.trim(), label = () => itemIn(when.rest, book) || (filed ? note : "") || categoryOf(book, entry.category)?.name || "this", again = edit || entry.type === "transfer" ? null : (w) => `Add ${entry.amount} ${w.currency} for ${label()} from ${w.name}${onDay(entry.date, today)}`;

  // The day: one with a name, or one that nobody read.
  if (!edit) {
    const named = dayByName(text, book, today);
    if (named.ask) return named;
    if (named.day && named.day !== entry.date) return ask(`Which day was it: ${dayName(named.day)} or ${dayName(entry.date)}?`);
  }
  const unread = filed ? "" : edit ? (changed("note") && (namedDays(`on ${note}`, today).ask || dayIn(note, today).day) ? note : "") : dayLeft(when.rest) || (note && dayIn(note, today).day ? note : "");
  if (unread && (edit || !when.day)) return whichDay(unread, today);

  // Money towards a debt is a move to it, and no spending.
  if (!edit && entry.type === "expense") {
    const owed = towardsDebt(english, book, { amount: money, today });
    if (owed?.ask) return owed;
    if (owed) {
      if (!owed.sure || owed.from.currency !== wallet?.currency) return ask(`Is that money towards ${owed.to.name}?`, [owed.move]);
      const category = openCategories(book).some((c) => c.id === "transfer") ? "transfer" : book.settings.transferCategory || "transfer";
      return { intent: { ...intent, payload: { type: "transfer", amount: entry.amount, wallet: owed.from.id, to: owed.to.id, category, date: entry.date, note: "" } }, say: "" };
    }
  }

  // A wallet, a bank, a country or another money that is not the one on the card.
  const left = filed && !edit && lower(when.rest).includes(lower(note)) ? lower(when.rest).replace(lower(note), " ") : when.rest;
  const phrase = edit ? (changed("note") || changed("wallet") || changed("amount") ? walletLeft(left, entry, book, { mine: new Set([...mine, ...wordsOf(was.note)]), person: true }) : "") : walletLeft(left, entry, book, { mine }) || (filed ? "" : walletLeft(note, entry, book, { mine }));
  // "Shoes 60 from Clarks": a shop or a wallet, which only they know. One tap says that it was a shop.
  const shop = !edit && entry.type !== "transfer" && note && /^from (?!my |our )/i.test(phrase) && !KNOWN_KEPT.test(phrase) ? phrase.replace(/^from (?:the )?/i, "") : "";
  if (shop) return ask(`Is ${quoted(shop)} a shop, or the wallet that paid? I don't see a wallet with that name. Tap to keep it in the note, or choose the wallet.`, [`Add ${entry.amount} as ${categoryOf(book, entry.category)?.name}, note “${note}”, from ${wallet?.name}${entry.date !== today ? `, on ${dayName(entry.date)}` : ""}`, ...openWallets(book).filter((w) => paysWith(w) && w.currency === wallet?.currency && w.id !== wallet?.id).slice(0, 4).map(again)]);
  if (phrase) return whichWallet(phrase, book, [], again);

  const other = entry.category === "other" && changed("category") && !/\bother\b/i.test(full);
  return { intent, say: other ? `I don't know which category that belongs to, so it is under **${categoryOf(book, "other")?.name || "Other"}**. You can change it on the card.` : "" };
}
