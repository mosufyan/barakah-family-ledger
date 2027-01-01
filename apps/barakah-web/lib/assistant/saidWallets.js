/**
 * A wallet said by what it is and not by its name: "my Nigerian account", "the naira card", "akbank kartı", "what I owe on
 * the van". It is one of their own when exactly one fits. Otherwise it is asked about, and the usual wallet is never used
 * in its place. Pure text work on the person's own book.
 */
import { countryOf, openWallets, usualWallet } from "../../src/daily/book.js";
import { COUNTRIES, MONEY } from "../../src/countries.js";
import { ask, COMMON, escaped, lower, onDay, quoted, root, walletsIn, wordsOf } from "./cardTools.js";
import { CURRENCY, HARMLESS } from "./cardWords.js";
import { amountsOf, dayIn, QUIET } from "./changeSaid.js";
import { categoryOfThing, isThing } from "./thingsBought.js";
import { isLoan, paysWith } from "./walletSaid.js";

/* ---------- Countries and their money ---------- */

/** What belongs to a country, in words that are not its name. */
const OF_COUNTRY = { US: "us usa american america states dolar", GB: "uk british britain english england scottish scotland welsh wales london ingiliz inggris", AE: "uae emirati emirates dubai abudhabi", SA: "saudi ksa suudi", TR: "turkish turk türk turki türkiye turkiye istanbul", IN: "indian hindustani hindistan", PK: "pakistani", BD: "bangladeshi bengali", NG: "nigerian nigeria lagos abuja", ID: "indonesian indonesia indo jakarta endonezya", MY: "malaysian malaysia", SG: "singaporean singapore", DE: "german germany deutsch deutsche deutsches alman", FR: "french france français francais française fransız", ES: "spanish spain español espanol", IT: "italian italy italiano", PT: "portuguese portugal", NL: "dutch netherlands holland", BE: "belgian belgium", CH: "swiss switzerland", AT: "austrian austria", IE: "irish ireland", PL: "polish poland polski polska", SE: "swedish sweden", NO: "norwegian norway", DK: "danish denmark", FI: "finnish finland", GR: "greek greece", RU: "russian russia", UA: "ukrainian ukraine", EG: "egyptian egypt cairo", MA: "moroccan morocco", DZ: "algerian algeria", TN: "tunisian tunisia", KE: "kenyan kenya nairobi", TZ: "tanzanian tanzania", UG: "ugandan uganda", GH: "ghanaian ghana", ZA: "southafrican sa", ET: "ethiopian ethiopia", SO: "somali somalia", SD: "sudanese sudan", QA: "qatari qatar doha", KW: "kuwaiti kuwait", BH: "bahraini bahrain", OM: "omani oman", JO: "jordanian", LB: "lebanese lebanon", IQ: "iraqi iraq", SY: "syrian syria", YE: "yemeni yemen", IR: "iranian iran", AF: "afghan afghanistan", LK: "srilankan lankan", NP: "nepali nepalese nepal", CN: "chinese china", JP: "japanese japan", KR: "korean korea", HK: "hongkong", TW: "taiwanese taiwan", TH: "thai thailand", VN: "vietnamese vietnam", PH: "filipino philippine philippines", AU: "australian australia aussie", NZ: "newzealand kiwi", CA: "canadian canada", MX: "mexican mexico", BR: "brazilian brazil", AR: "argentinian argentina", CL: "chilean", CO: "colombian colombia", PE: "peruvian" };
const COUNTRY = new Map([...COUNTRIES.entries()].flatMap(([code, c]) => (/\s/.test(c.name) ? [] : [[lower(c.name), code]])).concat(Object.entries(OF_COUNTRY).flatMap(([code, words]) => words.split(" ").map((w) => [w, code]))));
const TWO = [[/\bsouth african?\b/gi, "southafrican"], [/\bsri lankan?\b/gi, "srilankan"], [/\bhong kong\b/gi, "hongkong"], [/\bnew zealand\b/gi, "newzealand"], [/\bunited states\b/gi, "usa"], [/\bunited kingdom\b/gi, "britain"], [/\bsaudi arabian?\b/gi, "saudi"], [/\babu dhabi\b/gi, "abudhabi"]];
/** Money words that are everyday words as well, or names. */
const NO_MONEY = new Set("real won som sol lev leu lek rand crown crowns half grand k hundred thousand million cent cents penny pence lakh lac crore dong kip lari try all top mad sek cad cup".split(" "));
const currencyOfWord = (w, mine) => { if (NO_MONEY.has(w) || !(CURRENCY.has(w) || CURRENCY.has(root(w)) || /^dolar\p{L}{0,4}$|^euro$/u.test(w))) return ""; const code = amountsOf(`1 ${/^dolar/.test(w) ? "dollars" : w}`, mine)[0]?.code; return code && code !== "?" ? code : /^(?:dolar|dollar)/.test(w) ? "USD" : ""; };

/* ---------- Words for a place where money is kept ---------- */

const KEPT = new RegExp(String.raw`^(?:accounts?|acct|a\/c|cards?|wallets?|banks?|savings?|purse|pot|isa|overdraft|chequing|checking|konto|girokonto|kontos?|bankkonto|karten?|kreditkarte|sparkonto|compte|carte|banque|cuenta|tarjeta|banco|ahorros|conta|cart[aã]o|conto|rekening\p{L}*|kartu|dompet|tabungan|akaun|kad|hesa[bp]\p{L}*|kart\p{L}{0,5}|banka\p{L}*|c[uü]zdan\p{L}*|khata|khate|khaata|hisaab|khaate|akaunti|benki|خات[ہےا]|حساب\p{L}*|بطاقة|بطاقتي|بنك|خاتہ|कार्ड|खात[ाेे]|बैंक)$`, "iu");
const FOREIGN = /^(?:foreign|overseas|abroad|international|multicurrency|home)$/;
/** Banks and ways to pay, so that a name that is none of their wallets is never taken for something bought. */
const BANKS = new RegExp(String.raw`^(?:paypal|gpay|cashapp|venmo|zelle|revolut|klarna|clearpay|afterpay|monzo|starling|paytm|phonepe|upi|bizum|mpesa|alipay|wechat|tng|grabpay|gopay|papara|skrill|payoneer|amex|visa|mastercard|maestro|hsbc|lloyds|natwest|barclays|barclaycard|santander|halifax|nationwide|rbs|tsb|citi|citibank|chase|wellsfargo|hdfc|icici|sbi|axis|kotak|maybank|cimb|rhb|bca|bri|bni|mandiri|ocbc|dbs|uob|rbc|scotiabank|bmo|cibc|tangerine|simplii|fnb|absa|nedbank|capitec|standardbank|investec|tymebank|gtb|gtbank|uba|zenith|access|opay|kuda|palmpay|garanti|ziraat|akbank|isbank|[iı][sş]bank\p{L}*|yapikredi|halkbank|vak[iı]fbank|denizbank|enpara|finansbank|ing|n26|commerzbank|sparkasse|dkb|bnp|bbva|caixabank|sabadell|unicredit|intesa|mbank|pekao|millennium|alrajhi|rajhi|alinma|emiratesnbd|enbd|adcb|mashreq|easypaisa|jazzcash|meezan|bkash|nagad|equity|kcb|attijari|anz|westpac|commbank|nab|boa|usbank|capitalone|sofi|chime|amazonpay)$`, "iu");
/** Names of banks that are everyday words too: only after a word that leads to a wallet. */
const ALSO_WORDS = /^(?:access|chase|axis|equity|ing|nab|zenith|millennium|mandiri|opay|tangerine|visa|citi|sofi|absa|chime|boa)$/;
const FROM = "from|out of|off of|using|via|through|charged to|mit|von|vom|aus|avec|depuis|con|desde|dari|dengan|pakai|dal|dalla", INTO = "to|into|in|onto|toward|towards";
/** Things to buy that have such a word in them. */
const A_THING = /(?<![\p{L}])(?:gift|birthday|sim|greetings?|christmas|eid|wedding|thank ?you|business|memory|sd|graphics|library|id|oyster|bus|train|travel|phone|top ?up|score|post|yellow|red|green|school|church|mosque|masjid|food|blood|piggy|power|data|jewellery|netflix|spotify|prime|utility|water|electricity|gas|internet|playing|pokemon|trading|report|invitation)\s+(?:cards?|accounts?|wallets?|purses?|banks?|pot)(?![\p{L}])|(?<![\p{L}])(?:bank|card|account|overdraft|wallet)\s+(?:fees?|charges?|holiday|interest|statement|transfer fee|holder|reader|case|strap|game|replacement)(?![\p{L}])|(?<![\p{L}])(?:flower|plant|tea|coffee|cooking|new|leather|a)\s+(?:pot|wallet|purse)(?![\p{L}])/iu;

const KIND = [
  [/^(?:savings?|tabungan|sparkonto|ahorros)$/iu, (w) => w.kind === "savings"],
  [/^(?:cash|nakit|tunai|bargeld|efectivo)$/iu, (w) => w.kind === "cash"],
  [/^(?:credit|kredi|kreditkarte|cc)$/iu, (w) => w.kind === "debt" && !isLoan(w)],
  [/^(?:current|checking|chequing|debit|girokonto|accounts?|banks?|banka\p{L}*|hesa[bp]\p{L}*|rekening\p{L}*|konto|compte|cuenta|conta|conto|khata|akaun)$/iu, (w) => w.kind === "spending"],
  [/^(?:cards?|kart\p{L}*|kartu|karten?|carte|tarjeta|kad)$/iu, (w) => w.kind === "spending" || (w.kind === "debt" && !isLoan(w))],
];
const split = (text) => [...text.matchAll(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'/]*/gu)].map((m) => ({ said: m[0], w: lower(m[0]).replace(/'s$/, ""), at: m.index, end: m.index + m[0].length }));

/**
 * The wallet described in the text, if one is: "from my Nigerian account", "the naira one", "dari rekening Indonesia".
 * `places` leaves out one said by its money alone, for the step that asks whether the amount is in that money.
 * @returns {null | { said: string, at: number, end: number, into: boolean, fits: object[] }}
 */
export function describedWallet(given, book, { places = false } = {}) {
  const text = TWO.reduce((all, [re, one]) => all.replace(re, (x) => one.padEnd(x.length, " ")), given), open = openWallets(book), mine = [...new Set(open.map((w) => w.currency))], all = split(text), main = usualWallet(book)?.currency;
  const names = new Set(open.flatMap((w) => wordsOf(w.name)).filter((w) => !COMMON.has(w)));
  const sort = (t, i) => {
    if (!t || names.has(t.w)) return null;
    if (COUNTRY.has(t.w)) return (w) => countryOf(w) === COUNTRY.get(t.w);
    const code = /\d/.test(all[i - 1]?.said || "") ? "" : currencyOfWord(t.w, mine);
    if (code && places) return null;
    if (code) return (w) => w.currency === code;
    return FOREIGN.test(t.w) && (t.w !== "home") ? (w) => w.currency !== main : null;
  };
  for (let i = 0; i < all.length; i += 1) {
    const one = /^ones?$/.test(all[i].w);
    if (!one && !KEPT.test(all[i].w)) continue;
    let from = i, to = i;
    const tests = [], kinds = one ? [] : KIND.filter(([re]) => re.test(all[i].w)).slice(0, 1).map(([, fit]) => fit);
    for (let k = i - 1; k >= Math.max(0, i - 3); k -= 1) {
      const fit = sort(all[k], k), kind = KIND.find(([re]) => re.test(all[k].w))?.[1];
      if (!fit && !kind) break;
      if (fit) tests.push(fit); else kinds.push(kind);
      from = k;
    }
    if (!one) for (let k = i + 1; k <= Math.min(all.length - 1, i + 2); k += 1) {
      const fit = sort(all[k], k);
      if (fit) { tests.push(fit); to = k; break; }
      if (!/^(?:in|of|from|di|en|in|für)$/.test(all[k].w)) break;
    }
    if (!tests.length || A_THING.test(text.slice(all[Math.max(0, from - 1)].at, all[Math.min(all.length - 1, to + 1)].end))) continue;
    const lead = text.slice(0, all[from].at).match(new RegExp(String.raw`(?<![\p{L}\p{N}])(?:(${FROM}|${INTO}|off|with|by|on|for|at)\s+)?(?:(?:my|our|the|a|an|his|her|their|benim|meinem?|meiner|mon|ma|mi|saya)\s+)?$`, "iu"));
    // "A German bank", "for the Turkish bank": a place, and "20 dollar card bill" an amount.
    if (/^(?:for|at)$/i.test(lead?.[1] || "")) continue;
    let fits = open.filter((w) => tests.every((t) => t(w)));
    const close = fits.filter((w) => kinds.every((k) => k(w)));
    if (close.length || kinds.length > 1) fits = close;
    return { said: given.slice(all[from].at, all[to].end), at: lead ? lead.index : all[from].at, end: all[to].end, into: new RegExp(`^(?:${INTO})$`, "i").test(lead?.[1] || ""), lead: lead?.[1] || "", fits };
  }
  return null;
}
export const haveList = (book, list = openWallets(book)) => list.map((w) => w.name).slice(0, 6).join(", ");
/** The question about a wallet that is none of theirs, or several. */
export function whichWallet(said, book, fits, again) {
  const open = openWallets(book), list = fits.length ? fits : open.filter(paysWith);
  return ask(`Which wallet was it? ${fits.length ? `${quoted(said)} fits ${haveList(book, fits)}` : `I don't see one that fits ${quoted(said)}. You have ${haveList(book)}`}.`, again ? list.slice(0, 5).map(again) : []);
}

/**
 * What in the message speaks of a wallet, or of where the money came from or went, and is on no part of the card.
 * @param {string} text the message without its day
 * @returns {string} the phrase, or ""
 */
export function walletLeft(text, entry, book, { mine = new Set(), person = false } = {}) {
  const open = openWallets(book), wallet = open.find((w) => w.id === entry.wallet), into = open.find((w) => w.id === entry.to);
  let rest = TWO.reduce((all, [re, one]) => all.replace(re, one), lower(text));
  // The names of the wallets on the card are used, with the words beside them that say what they are.
  const more = "(?:\\s+(?:wallet|account|card|bank|pot|fund|savings|bill|balance|debit|credit|current|cash|kart\\p{L}*|hesa[bp]\\p{L}*|'?\\p{L}{1,3}))*?";
  for (const w of [wallet, into].filter(Boolean)) {
    rest = rest.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(lower(w.name))}(?:'?[a-zıöüşçğ]{1,4})?(?:\\s+(?:debit|credit|bank))?(?:\\s+(?:wallet|account|card|bank|pot|fund|savings|bill|balance))?(?![\\p{L}\\p{N}])`, "giu"), " @ ");
    for (const t of wordsOf(w.name)) if (t.length > 2 && !COMMON.has(t) && !isThing(t)) rest = rest.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escaped(t)}(?:${more})(?:\\s+(?:wallet|account|card|bank))?(?![\\p{L}\\p{N}])`, "giu"), " @ ");
  }
  const d = describedWallet(rest, book);
  if (d && !d.fits.some((w) => w.id === entry.wallet || w.id === entry.to)) return d.said;
  if (d) rest = `${rest.slice(0, d.at)} @ ${rest.slice(d.end)}`;
  const all = split(rest), money = [...new Set(open.map((w) => w.currency))], kindFits = (w) => KIND.find(([re]) => re.test(w))?.[1], at = (i) => all[i]?.w || "";
  const leads = (i) => { const m = rest.slice(0, all[i].at).match(new RegExp(String.raw`(?<![\p{L}\p{N}])(${FROM}|${INTO}|off|with|by|on)\s+((?:my|our|the|a|an|his|her|their)\s+)?((?:[\p{L}'-]+\s+){0,3})$`, "iu")); return m ? { lead: lower(m[1]), own: (m[2] || "").trim(), between: m[3], at: m.index } : null; };
  for (let i = 0; i < all.length; i += 1) {
    const { w, said } = all[i], near = leads(i), known = mine.has(w) && !KEPT.test(w);
    if (known) continue;
    // A bank or a way to pay that is not on the card.
    const pair = `${w}${at(i + 1)}`;
    if ((BANKS.test(w) && (!ALSO_WORDS.test(w) || (near && !near.between.trim()))) || /^(?:applepay|googlepay|samsungpay|applecash|amazonpay|barclaycard|capitalone|yapikredi|alrajhi|wellsfargo|standardbank|standardchartered|cashapp)$/.test(pair)) return near && !near.between.trim() ? rest.slice(near.at, all[i].end) : said;
    const around = rest.slice(all[Math.max(0, i - 1)].at, all[Math.min(all.length - 1, i + 1)].end);
    if (KEPT.test(w) && !A_THING.test(around)) {
      const fits = kindFits(w), ours = fits && wallet && (fits(wallet) || (into && fits(into)));
      // "On my German kart", "from the joint account": whatever stands between is not known.
      const other = near?.between.trim().split(/\s+/).filter((x) => x && !/^(?:bank|debit|credit|current|cash|main|usual|own|personal|savings?|checking|chequing|@)$/.test(x));
      if (near && near.lead !== "for" && !/^an?$/.test(near.own) && (other.length ? !(near.lead === "in" || /^(?:to|on|by)$/.test(near.lead) && !near.own && !other.some((x) => !isThing(x))) : !ours && w !== "bank" && w !== "banks")) return rest.slice(near.at, all[i].end);
      if (!/^(?:accounts?|cards?|wallets?|banks?|savings?|purse|pot|isa)$/.test(w) && !ours) return said;
      if (/^(?:overdraft)$/.test(w) && near) return rest.slice(near.at, all[i].end);
    }
    if (w === "cash" && wallet?.kind !== "cash" && into?.kind !== "cash" && !/^(?:back|machine|point|isa|advance|prize|gift|withdrawal|flow|and)$/.test(at(i + 1)) && !/^(?:back|petty)$/.test(at(i - 1))) return said;
    // Another country, or another money, than that of the card: fine in "trip to Turkey" and "Indian takeaway".
    const code = COUNTRY.get(w), other = currencyOfWord(w, money), same = [wallet, into].filter(Boolean);
    if (code && !same.some((x) => countryOf(x) === code) && !/^(?:sa|us|states|indo|turk|try|all|jordan|chad|georgia|turkey|dolar)$/.test(w)) {
      const thing = isThing(at(i + 1)) || /^(?:food|lessons?|class|visa|embassy|passport|trip|restaurant|style|grand|sim|delight|rug|coffee|tea)$/.test(at(i + 1));
      const place = near && !near.between.trim() && /^(?:to|towards?|into)$/.test(near.lead), alone = all.filter((t) => isThing(t.w)).length > 0;
      if (!thing && !place && (near && /^(?:from|out of|using|via|through|with|on|off|by|in)$/.test(near.lead) && !near.between.trim() || (alone && i === all.length - 1 && !near && !/\b(?:for|to|at)\s+(?:\p{L}+\s+)?$/u.test(rest.slice(0, all[i].at))))) return near ? rest.slice(near.at, all[i].end) : said;
    }
    if (other && !same.some((x) => x.currency === other) && !/\d\s*$/.test(rest.slice(0, all[i].at)) && !isThing(at(i + 1))) return said;
  }
  // "From the emergency money", "out of the holiday jar".
  const pot = rest.match(/(?<![\p{L}\p{N}])(?:from|out of|using|with|via)\s+(?:(?:my|our|the)\s+)?(?:[\p{L}'-]+\s+){1,3}(?:money|funds?|stash|kitty|allowance|jar|envelope|box|budget|reserves?)(?![\p{L}])/u);
  if (pot && !gives(pot[0])) return pot[0];
  // "Out of my zorbo", "via zorbo", "using zorbo": nothing known stands after the word that leads to where it came from.
  const gave = entry.type === "income" || /(?<![\p{L}])(?:bought|buy|got|get|ordered|picked|grabbed|collected|refund\w*|returned?|back|received)(?![\p{L}])/u.test(rest);
  for (const m of rest.matchAll(new RegExp(String.raw`(?<![\p{L}\p{N}])(${FROM}|with|on|in|into|to|onto|off|by)\s+((?:my|our|the)\s+)?([\p{L}][\p{L}\p{M}'&-]*)`, "giu"))) {
    // "Out of petty cash", "from the hole in the wall".
    if (/^\s+(?:cash|change|in the wall)\b/.test(rest.slice(m.index + m[0].length))) continue;
    const word = m[3].replace(/'s$/, ""), lead = m[1], own = /my|our/.test(m[2] || "");
    if (!/^(?:from|out of|off of|using|via|through|charged to)$/.test(lead) && !(own && /^(?:with|on|in|into|to|onto|off)$/.test(lead))) continue;
    if (mine.has(word) || mine.has(root(word)) || isThing(word) || HARMLESS.has(word) || QUIET.has(word) || COUNTRY.has(word) || /^(?:mr|mrs|miss|uncle|auntie|boss|manager|landlord|employer|client|customer|team|company|insurance)$/.test(word)) continue;
    // "Bought dates from Zorbo", "received 60 from Zorbo": a shop or a person. "From my zorbo" is a wallet.
    if (lead === "from" && !own && (gave || person)) continue;
    return m[0];
  }
  return "";
}

/** "With birthday money": what it was given for, and no place where it is kept. */
const gives = (phrase) => /\b(?:lunch|gift|birthday|eid|lego|shoe|tool|music|jewell?ery|pencil|window) (?:box|money|envelope)\b/u.test(phrase) && !/^(?:from|out of)/.test(phrase);

/* ---------- Money towards what is owed ---------- */

const B = String.raw`(?<![\p{L}\p{N}])`, E = String.raw`(?![\p{L}\p{N}])`;
const OWED = new RegExp(`${B}(?:loans?|debts?|mortgages?|emis?|owed?|owes|owing|borrowed|kredi(?!\\s*kart)(?:si|sine|sini|yi|ye)?|bor[cç]\\p{L}{0,5}|hutang\\p{L}*|utang|cicilan|pinjaman|kpr|dettes?|pr[eê]t|schulden|hypothek|darlehen|deudas?|pr[eé]stamo|hipoteca|qar[zd]a?|karza?|قرض\\p{L}*|دين|कर्ज\\p{L}*|क़र्ज़)${E}`, "iu");
/** Said of other payments as well, so it needs the name or the kind of the debt beside it. */
const MAYBE_OWED = new RegExp(`${B}(?:instal?lments?|repayments?|repaid|repay|financ(?:e|ing)|taksit\\p{L}*|angsuran|minimum payment|statement|(?:card|\\p{L}+) (?:bill|balance|payment|repayment))${E}`, "iu");
const PAID_OFF = new RegExp(`${B}(?:(?:paid|pay|paying|pays|clear(?:ed|ing)?|knocked|took|chipped|put|settled)(?:\\s+(?:down|back))?)\\s+(?:(?:\\p{Sc}\\s?)?[\\d.,]+k?\\s*\\p{L}{0,8}\\s+)?(?:off|down|towards?)${E}(?!\\s+(?:day|work|the back))`, "iu");
const NOT_TOWARDS = new RegExp(`${B}(?:insurance|arrangement|broker|solicitor|valuation|fees?|interest|lent|lend|borrowed|got|received|took out|taken out|from (?:the|my) (?:loan|mortgage) (?:company|money))${E}|\\d\\s*%\\s*off|${B}(?:day|time|days|hours?) off${E}`, "iu");
const ALIKE = [["home", "house", "mortgage", "flat", "property", "konut", "ev", "kpr", "rumah", "hypothek", "hipoteca", "makan", "ghar"], ["car", "van", "auto", "vehicle", "araba", "mobil", "gaadi", "motor", "motorbike", "bike"]];
const alike = (w) => ALIKE.find((list) => list.includes(w)) || [w];
const EMPTY = new Set("loan loans debt debts card cards credit emi finance repayment account the my our of a balance bill payment to bank".split(" "));

/**
 * Money towards something owed: a move to that wallet, when exactly one fits.
 * @returns {null | { ask: string, choices: string[] } | { to: object, from: object | null, sure: boolean, move: string }}
 */
export function towardsDebt(text, book, { amount, today }) {
  const open = openWallets(book), debts = open.filter((w) => w.kind === "debt"), when = dayIn(text, today), said = when.rest, owed = OWED.test(said), maybe = MAYBE_OWED.test(said), off = PAID_OFF.test(said);
  // "Move 10 from Monzo to the loan" is read as a move already.
  if (/^\W*(?:i |we )?(?:move|moved|transfer|transferred|shift|shifted)\b/i.test(said)) return null;
  // A plan, or what would be paid every month, is no payment that was made.
  if (/\b(?:a|per|every|each) (?:month|week|year)\b|\b(?:additional|extra|if|would|could|plan(?:ning)?|goal|how|when|until|sooner|faster|early)\b/i.test(said)) return null;
  if (!debts.length || !amount || !(owed || maybe || off) || NOT_TOWARDS.test(said)) return null;
  // Someone who writes it down as spending, such as a mortgage among the bills, goes on doing so.
  const owedWord = lower(said.match(OWED)?.[0] || ""), filed = owedWord && book.entries.some((e) => e.type === "expense" && e.note && wordsOf(e.note).includes(owedWord) && wordsOf(said).filter((w) => w.length > 3 && !EMPTY.has(w)).some((w) => wordsOf(e.note).includes(w)));
  if (filed) return null;
  const all = wordsOf(said), own = (w) => wordsOf(w.name).filter((t) => !EMPTY.has(t)), named = debts.filter((w) => own(w).some((t) => all.some((x) => x === t || alike(t).includes(x))));
  const cards = debts.filter((w) => !isLoan(w)), loans = debts.filter(isLoan), ofCard = /(?<![\p{L}])(?:credit ?cards?|cards?|cc)(?![\p{L}])/iu.test(said);
  const things = all.filter((w) => isThing(w) && !EMPTY.has(w) && !debts.some((d) => own(d).some((t) => t === w || alike(t).includes(w))) && !alike("mortgage").includes(w) && !alike("car").includes(w) && !/^(?:family|kids?|off|big|last|month|week|half|year|finance|morning|evening|company)$/.test(w));
  // "Paid off the plumber", "phone instalment": something bought, and no debt of theirs is named.
  if (!owed && !named.length && !(off && ofCard && cards.length)) return !things.length && maybe && /instal|repay|taksit|angsuran/i.test(said.match(MAYBE_OWED)[0]) ? which(debts) : null;
  if (!owed && named.length && things.some((w) => !["car", "rent", "insurance"].includes(categoryOfThing(w)) || categoryOfThing(w) === "insurance")) return null;
  // "Paid 30 for lunch on Amex" has no such word. "Amex bill" and "off the amex" mean what is owed on it.
  const source = named.length && !owed && off && !new RegExp(`${B}(?:off|down|towards?)(?:\\s+(?:of|on))?(?:\\s+(?:my|the|our))?\\s+(?:${named.flatMap(own).flatMap(alike).map(escaped).join("|")})`, "iu").test(said) && !maybe && !ofCard;
  if (source) return null;
  const general = owed && !/loan|mortgage|emi|kredi|cicilan|pinjaman|kpr|pr[eê]t|hypothek|darlehen|pr[eé]stamo|hipoteca/i.test(owedWord), other = owed && !general && !named.length && (/mortgage|hypothek|hipoteca|kpr/i.test(owedWord) || new RegExp(`${B}(\\p{L}+)\\s+${escaped(owedWord)}${E}`, "iu").exec(said)?.[1]?.match(/^(?!(?:the|my|our|a|an|of|off|for|on|to|this|last|bank|personal|toward|towards|paid|pay|paying|monthly|down|from|and|some|back)$)\p{L}{2,}$/iu));
  const list = named.length ? named : other ? [] : ofCard ? cards : general ? debts : loans.length ? loans : debts;
  function which(from) {
    const amounts = `${amount}`.trim();
    return ask(`Which of your debts was that money for? You have ${haveList(book, debts)}.`, from.slice(0, 5).map((w) => `Pay ${amounts} to ${w.name}${onDay(when.day, today)}`));
  }
  if (list.length !== 1) return which(list.length ? list : debts);
  const to = list[0], paid = walletsIn(said, book).found.map((f) => f.wallet).filter((w) => w.id !== to.id), from = paid.length === 1 ? paid[0] : paid.length ? null : [usualWallet(book), ...open].find((w) => w && w.id !== to.id && paysWith(w) && w.currency === to.currency);
  if (!from || !paysWith(from)) return ask(`Which wallet did the ${amount} towards ${to.name} come from?`, open.filter((w) => paysWith(w) && w.id !== to.id && w.currency === to.currency).slice(0, 5).map((w) => `Move ${amount} from ${w.name} to ${to.name}${onDay(when.day, today)}`));
  const used = new Set([...wordsOf(from.name), ...own(to).flatMap(alike), ...wordsOf(to.name)]), left = all.filter((w) => !used.has(w) && !EMPTY.has(w) && !HARMLESS.has(w) && !QUIET.has(w) && !CURRENCY.has(w) && !OWED.test(w) && !alike("mortgage").includes(w) && !/^(?:repayments?|instal?lments?|repaid|finance|what|took|chipped|knocked|down|minimum|statement|paying|monthly|odedim|ödedim|yatirdim|yatırdım|bayar|bezahlt|pag[uo]é?|company)$/.test(w));
  const names = new RegExp(`${B}(?:${escaped(lower(from.name))}|${wordsOf(from.name).filter((w) => w.length > 2 && !COMMON.has(w)).map(escaped).join("|") || "@"})\\p{L}{0,4}${E}`, "iu");
  // A wallet was described that is not the one it would leave.
  if (!paid.length && (walletLeft(said.replace(OWED, " ").replace(names, " ").replace(new RegExp(`${B}(?:the\\s+)?bank${E}|${B}(?:credit\\s+)?cards?${E}`, "giu"), " ").replace(new RegExp(`${B}(?:${[...used].map(escaped).join("|")})${E}`, "giu"), " "), { type: "transfer", wallet: from.id, to: to.id }, book) || describedWallet(said, book))) return ask(`Which wallet did the ${amount} towards ${to.name} come from?`, open.filter((w) => paysWith(w) && w.id !== to.id && w.currency === to.currency).slice(0, 5).map((w) => `Move ${amount} from ${w.name} to ${to.name}${onDay(when.day, today)}`));
  // "Slung 1500 at the home loan": one word before the amount that is no thing says how it was paid.
  const verb = left.length === 1 && !isThing(left[0]) && !/n't$|^(?:cancelled|nearly|almost|half|twice|missed|skipped|declined|not|planned)$/.test(left[0]) && new RegExp(`^\\W*(?:i |we |just )*${escaped(left[0])}\\s`, "iu").test(text);
  return { to, from, sure: !left.length || verb, move: `Move ${amount} from ${from.name} to ${to.name}${onDay(when.day, today)}` };
}
export const nameOfMoney = (code) => MONEY.get(code)?.name || code;
