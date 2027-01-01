/**
 * The same question in the words the rest of the assistant reads: typing slips, quarters and halves,
 * small counts in digits, and the many ways people say "I spent" and "I earned". Questions only, never a change.
 */
import { MONTH_NAMES } from "./insights.js";
import { sameQuestion, withoutGreeting } from "./sameQuestion.js";

const COUNTS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const PARTS = { first: 1, "1st": 1, second: 2, "2nd": 2, third: 3, "3rd": 3, fourth: 4, "4th": 4, last: 4 };

/** "The next three months" is "the next 3 months". */
export const countsInDigits = (text) => String(text).replace(new RegExp(`\\b(last|past|previous|recent|next|coming|upcoming|following)\\s+(${COUNTS.join("|")})(?=\\s+(?:days?|weeks?|months?|years?|quarters?)\\b)`, "gi"), (_, word, n) => `${word} ${COUNTS.indexOf(n.toLowerCase()) + 1}`);

const months = (year, from, count) => {
  const start = new Date(Date.UTC(year, from, 1)), end = new Date(Date.UTC(year, from + count - 1, 1));
  return `from ${MONTH_NAMES[start.getUTCMonth()]} ${start.getUTCFullYear()} to ${MONTH_NAMES[end.getUTCMonth()]} ${end.getUTCFullYear()}`;
};

/** Quarters and halves as months. One said without its year is the latest that has begun. */
function withMonths(text, today) {
  const [year, month] = today.split("-").map(Number);
  const now = Math.floor((month - 1) / 3);
  const begun = (from, said) => months(Number(said) || (from >= month ? year - 1 : year), from, 0) && (Number(said) || (from >= month ? year - 1 : year));
  return text
    .replace(/\b(?:in |for |during |over )?(?:this|the current|current) quarter\b(?:'s)?/gi, months(year, now * 3, 3))
    .replace(/\b(?:in |for |during |over )?(?:the )?(?:last|previous|past) quarter\b(?:'s)?(?! of)/gi, months(year, now * 3 - 3, 3))
    .replace(/\b(?:in |for |during |over )?(?:the )?(?:q([1-4])|(first|1st|second|2nd|third|3rd|fourth|4th|last) quarter)\b(?:'s)?(?:,? (?:of |in )?(20\d\d|this year|last year)\b)?/gi, (_, q, word, y) => {
      const from = ((Number(q) || PARTS[word.toLowerCase()]) - 1) * 3;
      return months(begun(from, /^this/i.test(y || "") ? year : /^last/i.test(y || "") ? year - 1 : y), from, 3);
    })
    .replace(/\b(?:in |for |during |over )?(?:the )?(?:h([12])|(first|1st|second|2nd|last) half)\b(?:,? (?:of |in )?(?:the )?(20\d\d|this year|last year|year)\b)?/gi, (all, h, word, y) => {
      if (!h && !y) return all;
      const from = (h ? Number(h) === 2 : !/^(?:first|1st)$/i.test(word)) ? 6 : 0;
      return months(begun(from, /^this/i.test(y || "") ? year : /^last/i.test(y || "") ? year - 1 : /^20/.test(y || "") ? y : 0), from, 6);
    });
}

const ASKED_FOR_ME = /\b(?:suggest|recommend|make|create|build|plan|show|find|tell|give|check|work out|calculate|do|budget|add|set)\b/i;

/** @param {string} message @param {string} today */
const WEEK = ["sunday", "monday", "tuesday", "wednesday", "thursday", "friday", "saturday"];
const YEAR_MONTHS = "january|february|march|april|may|june|july|august|september|october|november|december";
/** The first and last day of the latest Ramadan up to a day, from the Umm al-Qura calendar. */
export function ramadanDays(until) {
  const hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { month: "numeric", timeZone: "UTC" });
  let last = "", first = "";
  for (let i = 0; i < 400; i += 1) {
    const at = new Date(Date.parse(`${until}T00:00:00Z`) - i * 86400000), day = at.toISOString().slice(0, 10);
    if (parseInt(hijri.format(at), 10) === 9) { last ||= day; first = day; } else if (last) return [first, last];
  }
  return null;
}
/** "This March with last March" is one month in two years; "since last Friday" is since that date. */
function datesSaid(text, today) {
  const now = new Date(`${today}T00:00:00Z`);
  if (Number.isNaN(now.getTime())) return text;
  const pair = text.match(new RegExp(`\\bthis (${YEAR_MONTHS})\\b.*\\blast (?:\\1\\b|year\\b)`, "i")) || text.match(new RegExp(`\\blast (${YEAR_MONTHS})\\b.*\\bthis \\1\\b`, "i"));
  // "This year than last?" leaves its last word out.
  text = text.replace(/^.*\b(?:what|how much)(?: money)? (?:will|would) (i|we) have (?:in|after) (?:a|one|1) year\b.*$/i, "how much will $1 have by next year?");
  // A Ramadan that has been and gone has its dates.
  if (/\b(?:did|gave|given|donated|spent|earned|saved)\b/i.test(text) && !/\b(?:will|next|usual|usually|than|compared?)\b/i.test(text)) {
    text = text.replace(/\b(?:in|during|over|for|this|last) (?:this |last |the )?(?:month of )?ramad[ah]a?n(?: (20\d\d))?\b/i, (all, y) => {
      const days = ramadanDays(y ? `${y}-12-31` : today), say = (d) => `${YEAR_MONTHS.split("|")[Number(d.slice(5, 7)) - 1].replace(/^./, (c) => c.toUpperCase())} ${Number(d.slice(8))}, ${d.slice(0, 4)}`;
      // Family is kept by the month.
      if (days && /\b(?:we|our|us|family|household)\b/i.test(text)) return `from ${say(days[0]).replace(/ \d+,/, "")} to ${say(days[1]).replace(/ \d+,/, "")}`;
      return days ? `from ${say(days[0])} to ${say(days[1])}` : all;
    });
  }
  // "By the end of February" and "by summer" are the next ones.
  if (/\bhow much (?:money )?(?:will|would|could|can) (?:i|we|(?:my|our) family) (?:realistically |probably )?(?:have|save) (?:saved |left )?by\b/i.test(text)) text = text.replace(new RegExp(`\\bby (?:the )?(?:(?:end|start|beginning|middle) of )?(${YEAR_MONTHS}|jan|feb|mar|apr|jun|jul|aug|sept?|oct|nov|dec|spring|summer|autumn|winter)\\b(?! 20\\d\\d)`, "i"), (all, said) => {
    const names = YEAR_MONTHS.split("|"); said = names.find((n) => said.length < 5 && n.startsWith(said.toLowerCase().slice(0, 3))) || said;
    const m = { spring: 4, summer: 6, autumn: 9, winter: 12 }[said.toLowerCase()] || names.indexOf(said.toLowerCase()) + 1, here = now.getUTCMonth() + 1;
    return `by ${names[m - 1].replace(/^./, (c) => c.toUpperCase())} ${now.getUTCFullYear() + (m < here ? 1 : 0)}`;
  });
  // "December last year" and "last January" are one month, not a year or the latest entries.
  const named = (m, y) => `${m[0].toUpperCase()}${m.slice(1).toLowerCase()} ${y}`, spot = (m) => YEAR_MONTHS.split("|").indexOf(m.toLowerCase());
  if (!pair) text = text.replace(new RegExp(`\\b(${YEAR_MONTHS}),? (?:of )?last year\\b`, "gi"), (_, m) => named(m, now.getUTCFullYear() - 1))
    .replace(new RegExp(`(?<!\\b(?:since|than|and|with|to|vs|versus) )(?:\\b(in|during|for) )?\\blast (${YEAR_MONTHS})\\b(?! 20\\d\\d)`, "gi"), (_, lead, m) => `${lead || "in"} ${named(m, now.getUTCFullYear() - (spot(m) < now.getUTCMonth() ? 0 : 1))}`);
  text = text.replace(/\b(how much (?:did|do|have) (?:i|we) (?:spen[dt]|pay|paid) .*?) in a year\b/i, "$1 this year")
    .replace(/\bif (i|we) (?:drop|go|cut|cut back|reduce|went|dropped)(?: down)? to (\d{1,2}) ?(?:%|percent)(?: (?:hours|time|pay|of my hours))\b.*$/i, (_, who, n) => `what if ${/^i$/i.test(who) ? "my" : "our"} income dropped by ${100 - Number(n)}%?`)
    .replace(/\b(?:what does )?(our family|we) usually spend a month without one-time purchases\b/i, "what is our family's average monthly spending");
  text = text.replace(/^\W*(?:please )?set aside (?:a |an |some )?[^\d]*?((?:\p{Sc}\s?)?\d[\d,.]*) (?:a|each|every|per) month[\s.!]*$/iu, "what if I save $1 a month?");
  text = text.replace(/\bhow much (?:can|could) (i|we|(?:my|our) family) (?:realistically |probably )?save by\b/i, (_, who) => `how much will ${who} have by`);
  // Family keeps no wallets, so what it will have by a month is what it will save until then.
  const ahead = text.match(new RegExp(`\\bhow much will (we|our family) have (?:saved )?by (?:the )?(?:end of )?(${YEAR_MONTHS}) (20\\d\\d)\\b`, "i"));
  const far = ahead ? (Number(ahead[3]) - now.getUTCFullYear()) * 12 + spot(ahead[2]) - now.getUTCMonth() : 0;
  if (far > 0) text = `how much will our family save in the next ${far} months?`;
  // Why they ask is not what they ask: "self assessment is due jan, how much did I earn ...".
  text = text.replace(/^\W*(?:my |our )?(?:self[- ]assessment|tax return|taxes) (?:is|are) due[^,;.]*[,;.]\s*/i, "");
  text = text.replace(/\b(last|past) few (weeks|months)\b/gi, (_, w, unit) => `${w} ${/^w/i.test(unit) ? 4 : 3} ${unit}`)
    .replace(/^\W*(?:what'?s|what is|how much is|is there anything|anything) left(?: over)? after (?:my |the )?(?:rent|bills|mortgage)\b.*$/i, "how much did I save this month?")
    .replace(/^\W*(?:can|could) (i|we) (?:give|spare|send|put away)(?: an?)?(?: extra)? (\p{Sc}?\d[\d,.]*) (?:a|every|each|per) month\b.*$/iu, "can $1 afford $2 a month?");
  const until = text.match(/\bhow much will (we|our family) have by (?:the )?(?:end of )?(20\d\d)\b/i);
  if (until && Number(until[2]) === now.getUTCFullYear()) text = "how much will our family save this year?";
  // "The same month last year" is this one, a year ago.
  text = text.replace(/\b(?:in |during |for )?(?:the )?same month (?:of )?last year\b/i, () => `in ${YEAR_MONTHS.split("|")[now.getUTCMonth()].replace(/^./, (c) => c.toUpperCase())} ${now.getUTCFullYear() - 1}`);
  text = text.replace(/\b(?:in )?this quarter (with|to|and|vs|versus|against) (?:the )?(?:same (?:time|quarter|period) )?last year\b/i, (all, w) => {
    const names = YEAR_MONTHS.split("|").map((n) => n.replace(/^./, (c) => c.toUpperCase())), q = Math.floor(now.getUTCMonth() / 3) * 3, y = now.getUTCFullYear();
    return `from ${names[q]} ${y} to ${names[q + 2]} ${y} ${w} from ${names[q]} ${y - 1} to ${names[q + 2]} ${y - 1}`;
  });
  text = text.replace(/\bset (?:up )?(?:a |my )?(?:savings? )?(?:goal|target) (?:of|to save) (.*\d.*?) (?:for .*?)?(by .*)$/i, "how much do I need to save each month to have $1 $2?");
  text = text.replace(/\bhave (?:saved )?by (?:this time )?next year\b/i, `have by ${YEAR_MONTHS.split("|")[now.getUTCMonth()].replace(/^./, (c) => c.toUpperCase())} ${now.getUTCFullYear() + 1}`).replace(/\bin (last|next|this) (year|month|week|quarter)\b/gi, "$1 $2");
  let out = text.replace(/\b(this|last) (year|month|week|quarter)\b(.*\b(?:than|with|to|and|vs|versus|or) (?:last|this))(?=\W*$)/i, "$1 $2$3 $2");
  if (pair) {
    const month = YEAR_MONTHS.split("|").indexOf(pair[1].toLowerCase()), year = now.getUTCFullYear() - (month > now.getUTCMonth() ? 1 : 0);
    out = out.replace(new RegExp(`\\bthis ${pair[1]}\\b`, "i"), `${pair[1]} ${year}`).replace(new RegExp(`\\blast (?:${pair[1]}|year)\\b`, "i"), `${pair[1]} ${year - 1}`);
  }
  const yearNow = now.getUTCFullYear(), half = (which, y) => (/^(?:first|1st)$/i.test(which) ? `from January ${y} to June ${y}` : `from July ${y} to December ${y}`);
  out = out.replace(/\b(?:(?:in|of|during) )?(?:the )?(first|1st|second|2nd) half\b(?: (?:with|to|and|vs|versus|or|against|than) (?:in )?(?:the )?(first|1st|second|2nd) half\b)?(?: of (?:(20\d\d)|(this|last) year))?/gi, (all, a, b, y, w) => {
    const year = y || (w?.toLowerCase() === "last" ? yearNow - 1 : yearNow);
    return b ? `${half(a, year)} vs ${half(b, year)}` : half(a, year);
  });
  return out.replace(new RegExp(`\\b(?:since|from) (?:last |this |the )?(${WEEK.join("|")})\\b(?: (?:to|till|until) (?:today|now))?`, "i"), (_, day) => {
    const back = (now.getUTCDay() - WEEK.indexOf(day.toLowerCase()) + 7) % 7 || 7, at = new Date(now.getTime() - back * 86400000);
    return `since ${YEAR_MONTHS.split("|")[at.getUTCMonth()].replace(/^./, (c) => c.toUpperCase())} ${at.getUTCDate()}, ${at.getUTCFullYear()}`;
  });
}

/** Said when money runs out faster than it should, and asks for a way to spend less. */
const BLEEDING = /^.*\b(?:(?:we|i)(?:'re| are| am| r|'m)? (?:just )?(?:bleeding|burning(?: through)?|haemorrhaging|hemorrhaging|leaking) (?:money|cash)|money (?:is |just |keeps )*(?:disappear\w*|slipping|vanish\w*|flying|going down the drain|running out)|(?:can'?t|cannot) make ends meet|(?:broke|skint|nothing left) (?:by|at|before) the end of (?:the|every|each) month)\b.*$/i;
/** "Us" beside India is the country, never "show us". */
const theUsa = (text) => text.replace(/\bus(?=,? (?:vs\.?|v|versus|or|and|against|with|to|than|compared (?:to|with)) (?:in )?(?:the )?india\b)/gi, "the USA").replace(/(?<=\bindia,? (?:vs\.?|v|versus|or|and|against|with|to|than|compared (?:to|with)) (?:in )?)(?:the )?us\b/gi, "the USA").replace(/\bthe the USA\b/g, "the USA");
export function plainQuestion(message, today) {
  let text = datesSaid(String(message || "").replace(/[‘’]/g, "'").trim().replace(/\bwh?at?s?\b/gi, (w) => ({ wat: "what", wats: "what's", wht: "what", whts: "what's" })[w.toLowerCase()] || w).replace(/\belectrical?(?= bills?\b)/gi, "electricity").replace(/\b(?:cloths|cloth|clothing|clothe)\b/gi, "clothes").replace(/\byr(s?)\b/gi, "year$1").replace(/\b(?:mnth|mth)(s?)\b/gi, "month$1").replace(/\bzakaa?th?\b/gi, "zakat").replace(/^.*\bindia\b.*$/i, theUsa).replace(/\bram[aeo]*[dz]+h?a+n\b/gi, "Ramadan").replace(BLEEDING, "where can we save money"), today).replace(/\bnot counting\b/i, "except")
    .replace(/(?<=\b(?:20\d\d|month|year|week|half|quarter|q[1-4]|january|february|march|april|may|june|july|august|september|october|november|december|india|usa|us)) v\.? (?=\S)/gi, " vs ");
  // "Did I pay Netflix last month? How much?" is one question.
  text = text.replace(/([^?.!]{8,})[?.!]\s*(?:and\s+)?(?:how much(?: was it| exactly)?|please|thanks?(?: you)?)\s*[?.!]*$/i, "$1?");
  text = sameQuestion(withMonths(countsInDigits(withoutGreeting(text)), today), today);
  text = text.replace(/\bhow much (?:money )?(?:went|has gone|goes) out of my (?:wallets?|accounts?|pocket)\b/i, "how much did I spend")
    .replace(/\b(?:what|how much) money (?:came|has come) in (?:for|to) me\b|\bhow much (?:money )?(?:did|have) i (?:make|made)\b(?! on)/i, "how much did I earn")
    .replace(/\bhow much (?:money )?(?:was|is) left(?: over)? for me\b(?= (?:in|last|from|during|this year))/i, "how much did I save")
    .replace(/\bwhat did i spend (?:the )?most on in one go\b|\bmy (?:single )?(?:biggest|largest) (?:spend|purchase) in one go\b/i, "what was my biggest expense")
    .replace(/\bwhat did i (?:spend on|buy) (?:the )?most recently\b/i, "what was my latest expense")
    .replace(/\bsend (?:an |out an )?invit(?:e|ation) to\b/i, "invite");
  text = text.replace(/\b(?:summary|overview|picture|review|recap) of (my|our(?: family's)?) year\b.*$/i, (_, who) => (/^my/i.test(who) ? "summary of what I spent this year" : "summary of our family's year"))
    .replace(/\bhow (?:long|soon|many months) (?:till|until|before)\b.*\b(?:three|six|3|6) months(?: worth)? of (?:expenses|spending)\b.*$/i, "how much emergency money do I need?");
  text = text.replace(/\bhow (?:many times|often) (?:did|have|do) i (?:eat|eaten|ate) out\b/i, "how much did I spend on eating out")
    .replace(/\bhow (?:many times|often) (?:did|have|do) i (?:go|gone|went|been|buy|bought|shop|shopped|order|ordered)(?: to| at| from)?\b/i, "how much did I spend on");
  // "Petrol in 2024, how much did I spend?"
  text = text.replace(/^([\p{L}][\p{L} ]{1,24}?)((?: (?:in|for|this|last|during|from) [\p{L}\d ]{2,30})?),\s*how much (?:did|have) i (?:spend|spent|pay|paid)\W*$/iu, "how much did I spend on $1$2?");
  // "Daily" is the name of a page here, so "average daily spending" is said another way.
  text = text.replace(/\b(?:average daily|daily average(?: of)?) (spending|spend|expenses?)\b/i, "average $1 a day");
  const own = /(?<!\b(?:doing|standing|ok(?:ay)?|well|good|fine|better|bad)\s*)\s*\b(?:from|out of|with|of) my own (?:money|pocket)\b/i;
  if (own.test(text)) {
    text = text.replace(own, "");
    text = /\bhow much went (?:on|to)\b/i.test(text) ? text.replace(/\bhow much went (?:on|to)\b/i, "how much did I spend on") : /\b(?:i|my)\b/i.test(text) ? text : `my ${text}`;
  }
  if (/\bfor me\b/i.test(text) && !ASKED_FOR_ME.test(text) && !/\b(?:i|my)\b/i.test(text)) text = `my ${text.replace(/\s*\bfor me\b/i, "")}`;
  if (/\bon average\b/i.test(text)) text = `${text.replace(/,?\s*\bon average\b,?/i, " ")}${/\b(?:month|monthly|day|daily|week|year)\b/i.test(text) ? "" : " a month"}`;
  return text.replace(/\s+/g, " ").trim();
}

/* ---------- Hindi, Urdu and Arabic, in their own letters or in Latin ones ---------- */

const EASTERN = "٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹०१२३४५६७८९";
/** Vowel signs and joiners that change no word. */
const MARKS = /[\u064B-\u065F\u0670]|\u0640|\u093C|[\u200B-\u200F]/gu;
/** One spelling for letters that are typed in more than one way, and digits as 0 to 9. */
const sameLetters = (text) => String(text).normalize("NFD").replace(MARKS, "").normalize("NFC").toLowerCase()
  .replace(/[٠-٩۰-۹०-९]/g, (d) => String(EASTERN.indexOf(d) % 10)).replace(/٫/g, ".").replace(/(?<=\d)[٬،,](?=\d)/g, "")
  .replace(/[أإآٱ]/g, "ا").replace(/ك/g, "ک").replace(/[يىئ]/g, "ی").replace(/[ةہۃهھۀ]/g, "ه").replace(/ؤ/g, "و").replace(/ں/g, "ن").replace(/ے/g, "ی").replace(/ँ/g, "ं").replace(/[‘’]/g, "'");

/**
 * What each word or phrase says. The longest phrase of a kind comes first, and each is taken out of the sentence as it is
 * read, so whatever is left at the end was not understood. H is Hindi and Urdu in Latin letters, D in Devanagari,
 * U is Urdu and A is Arabic, both after `sameLetters`; Z is Arabic in Latin letters.
 */
const SAID = [
  ["time", "this month", { H: "(?:is|iss) (?:mah(?:ee|i|e)n[aeiy]+|month)", D: "इस (?:महीने|माह|मंथ)", U: "اس (?:مهینی|ماه)", A: "(?:هذا|هاد|ها) ?الشهر|الشهر (?:هذا|الحالی)|هالشهر", Z: "(?:hatha |hada |hadha )?(?:el |al |il )?sha(?:hr|her) (?:da|hatha|hada)|hal ?sha(?:hr|her)|ha(?:tha|dha|da) (?:el |al |esh |ash )?sha(?:hr|her)" }],
  ["time", "last month", { H: "(?:pichh?l[aeiy]+|pechl[aeiy]+|guzisht[ae]|last) (?:mah(?:ee|i|e)n[aeiy]+|month)", D: "(?:पिछले|गत) (?:महीने|माह)", U: "(?:پچهلی|گزشته) (?:مهینی|ماه)", A: "الشهر (?:الماضی|اللی فات|الفایت|الی فات)", Z: "(?:el |al |il |esh |ash )?sha(?:hr|her) (?:el |al |il )?(?:ma[dt]hi|madi|fat|lli fat|elli fat)" }],
  ["time", "this year", { H: "(?:is|iss) (?:saa?l|baras|year)", D: "इस (?:साल|वर्ष)", U: "اس (?:سال|برس)", A: "(?:هذه|هذی|هالسنه|هذا) ?(?:السنه|العام)|(?:السنه|العام) (?:هذه|هذی|الحالیه|الحالی)|هالسنه", Z: "ha(?:thi|dhi|di|l) ?(?:el |al |es )?sana|(?:el |al |es )?sana di" }],
  ["time", "last year", { H: "(?:pichh?l[aeiy]+|pechl[aeiy]+|guzisht[ae]|last) (?:saa?l|baras|year)", D: "(?:पिछले|गत) (?:साल|वर्ष)", U: "(?:پچهلی|گزشته) (?:سال|برس)", A: "(?:السنه|العام) (?:الماضیه|الماضی|اللی فاتت|الفایته)", Z: "(?:el |al |es )?sana (?:el |al |il )?(?:ma[dt]hiya|madya|fatet|lli fatet|elli fatet)" }],
  ["time", "this week", { H: "(?:is|iss) haft[ae]y?", D: "इस हफ्ते|इस सप्ताह", U: "اس هفتی", A: "هذا الاسبوع|هالاسبوع", Z: "ha(?:tha|da|l) ?(?:el |al )?(?:usbu3|esbo3)" }],
  ["time", "last week", { H: "pichh?l[aeiy]+ haft[ae]y?", D: "पिछले (?:हफ्ते|सप्ताह)", U: "پچهلی هفتی", A: "الاسبوع (?:الماضی|اللی فات)", Z: "(?:el |al )?(?:usbu3|esbo3) (?:el |al )?(?:ma[dt]hi|fat)" }],
  ["time", "today", { H: "aaj(?: ke din)?", D: "आज", U: "اج", A: "الیوم|النهارده", Z: "(?:el|al) ?(?:yo[uo]?m|yawm)|innaharda|ennaharda" }],
  ["time", "yesterday", { H: "kal", D: "कल", U: "کل", A: "امس|امبارح|البارحه", Z: "ams|imbare7|embare7|mbare7" }],
  ["place", "India", { H: "(?:india|hindustan|bharat)(?: (?:mein|me|main|mai|may|m))?", D: "(?:भारत|इंडिया|हिंदुस्तान)(?: में)?", U: "(?:انڈیا|بهارت|هندوستان|هند)(?: مین)?", A: "(?:فی|ب)? ?الهند", Z: "(?:fi |f)?(?:el |al |il )hind" }],
  ["place", "the USA", { H: "(?:amrika|america|amreeka|usa|us)(?: (?:mein|me|main|mai|m))?", D: "(?:अमेरिका|अमरीका)(?: में)?", U: "(?:امریکه|امریکا)(?: مین)?", A: "(?:فی|ب)? ?(?:امریکا|امیرکا)", Z: "(?:fi )?amri?ka" }],
  // What was done.
  ["act", "refund", { H: "(?:refund|wapas|waapis|vapas|wapis)(?: (?:kar )?(?:diy[aeio]+|di|de|mil[ae]?|mil[ae]? gay[ae]|aay[ae]|aa gay[ae]|kiy[ae]+))?(?: hain?)?", D: "(?:रिफंड|वापस)(?: (?:कर )?(?:दिए|दिये|दिया|मिले|मिला|आए|किए|किया))?", U: "(?:ریفنڈ|واپس)(?: (?:کر )?(?:دیی|دیا|دیه|ملی|ملا|کیی|کیا|آیی|ایی))?", A: "(?:رجعت|رجع|ارجعت|استردیت|استرجعت|ردت|رد|استرداد|مسترجع)(?: ?(?:لی|لنا|لی من))?(?: المبلغ)?", Z: "(?:raj?ja3et|raj?ja3|ragga3et|ragga3)(?: ?(?:li|lna))?" }],
  ["act", "advice", { H: "(?:paise |paisa |paisay )?bacha(?:ne|ny|nay|na|aun|un|oon|u|yen|ye|ein|en|en)(?: (?:ka|ke|ki|kaa))?(?: (?:tar[ie]*[qk]a|tar[ie]*[qk]e|tareeq[ae]y?|tips?|rasta|idea))?", D: "(?:पैसे |पैसा )?(?:बचाने|बचाना|बचाऊं|बचाएं|बचाये)(?: (?:का|के|की))?(?: (?:तरीका|तरीके|उपाय|रास्ता))?", U: "(?:پیسی |پیسه )?(?:بچانی|بچانا|بچاون|بچایین|بچاین)(?: (?:کا|کی))?(?: (?:طریقه|طریقی))?", A: "(?:کیف|ازای|شلون) (?:ا|ن|ی)?(?:وفر|دخر|قلل)(?: (?:المال|فلوس|الفلوس|مصاریفی|المصاریف|المصروف))?", Z: "(?:kef|keef|kayf|ezzay|izzay) (?:a|n)?waff?[ei]r(?: (?:el |al )?(?:floos|flous|mal))?" }],
  ["act", "most", { H: "sab ?se (?:zyada|zyaada|ziada|jyada)", D: "सबसे ज्यादा|सबसे अधिक", U: "سب سی زیاده", A: "اکثر شیء?|اکثر", Z: "aktar(?: 7aga| shi)?|akthar" }],
  ["act", "left", { H: "bacha(?: hai)?|baa?qi|baa?ki", D: "बाकी|बचा(?: है)?", U: "باقی|بچا", A: "باقی|تبقی|متبقی|بقی", Z: "ba2i|baqi|b2i" }],
  ["act", "budget", { H: "budget", D: "बजट", U: "بجٹ", A: "(?:ال)?(?:میزانیه|موازنه)(?: ?ال)?", Z: "(?:el |al )?(?:mizaniya|mizaneya|budget)" }],
  ["act", "add", { H: "(?:add|jod|jodo|jor|joro|likh|likho|daal|dalo|daalo|note)(?: (?:karo|kar do|kardo|kar|do|dein|dena))?", D: "(?:जोड़ो|जोडो|जोड़|जोड|लिखो|लिख|डालो|डाल|ऐड|नोट)(?: (?:करो|कर दो|करें|दो|दें))?", U: "(?:شامل|ایڈ|لکهو|لکه|ڈالو|ڈال|نوٹ|درج)(?: (?:کرو|کر دو|کرین|دو|دین))?", A: "(?:اضف|ضیف|ضف|سجل|زید|اکتب)(?: لی)?", Z: "(?:adif|dif|deef|sajjel|sajel|zid|zeed)(?: li)?" }],
  // What is asked about.
  ["about", "zakat", { H: "zak[aiou]*[ht]h?", D: "जकात", U: "زک[اوہ]*[ته]", A: "(?:ال)?زک[او]*(?:ه|ت)(?: (?:المال|مالی|اموالنا))?|زکاتی|زکاتنا", Z: "(?:el |al |ez |az )?zak[ae][ht]?(?:i|na)?" }],
  ["about", "debt", { H: "(?:qar[zj][ae]?|kar[zj][ae]?|udhaar|udhar|loan)", D: "(?:कर्ज|कर्जा|उधार|लोन|ऋण)", U: "(?:قرض|قرضه|ادهار|لون)", A: "(?:ال)?(?:دیون|دین|قروض|قرض)(?:نا|ی)?(?: علینا| علی)?|(?:مدیونین|مدین)", Z: "(?:el |al |ed )?(?:doyoun|diyoun|deyoon|dain|dein|2ard|qard)(?:na|i)?" }],
  ["about", "bank", { H: "(?:bank )?(?:balance|belance|bailance)(?: bank)?|bank (?:mein|me|main) (?:kitn[aei]+ )?(?:paise|paisa|paisay)", D: "(?:बैंक )?(?:बैलेंस|बैलेन्स|शेष राशि)|बैंक में (?:कितने |कितना )?(?:पैसे|पैसा)", U: "(?:بینک )?(?:بیلنس|بیلینس)|بینک مین (?:کتنی |کتنا )?(?:پیسی|پیسه|رقم)", A: "(?:ال)?رصید(?:ی|نا)?(?: (?:ال)?(?:بنک|حساب|بنکی|حسابی))?|(?:حسابی|حسابنا)(?: البنکی)?", Z: "(?:el |al |er )?ra[sc]id(?:i|na)?(?: (?:el |al )?bank)?" }],
  ["about", "salary", { H: "(?:tankhwah|tankhuwah|tankha|tankhah|tanqwah|salary|sellery|pagaar|vetan)", D: "(?:तनख्वाह|तनखाह|वेतन|सैलरी|पगार)", U: "(?:تنخواه|سیلری)", A: "(?:ال)?(?:راتب|معاش)(?:ی|نا)?", Z: "(?:el |al |er )?(?:rat[ei]b|ma3ash)(?:i|na)?" }],
  ["about", "earned", { H: "(?:kamai|kamaai|kamaya|kamaaya|kamaye|aamdani|amdani|income)", D: "(?:कमाई|कमाया|कमाए|आमदनी|आय|इनकम)", U: "(?:کمایی|کمایا|کمایی|امدنی|انکم)", A: "(?:ال)?دخل(?:ی|نا)?|کسبنا|کسبت|ربحنا", Z: "(?:el |al |ed )?dakhl(?:i|na)?|kasabna|kasabt" }],
  ["about", "saved", { H: "(?:bachat|bachatt?|bachaya|bachaye|bachaaya|saving|savings)", D: "(?:बचत|बचाया|बचाए|सेविंग)", U: "(?:بچت|بچایا|بچایی)", A: "(?:ال)?(?:ادخار|توفیر|مدخرات)(?:نا|ی)?|(?:ا)?(?:دخرنا|دخرت|وفرنا|وفرت)", Z: "waff?arna|waff?art|iddakharna" }],
  ["about", "invested", { H: "(?:nivesh|sarmaya ?kari|invest|investment)", D: "(?:निवेश|इन्वेस्टमेंट)", U: "(?:سرمایه کاری|انویسٹمنٹ)", A: "(?:ال)?استثمار(?:ات)?(?:نا|ی)?|استثمرنا|استثمرت", Z: "(?:el |al )?istithmar(?:na|i)?|estasmarna" }],
  ["thing", "eating out", { H: "ba+h?a+r (?:ka |ke |ki )?(?:kha+n[aei]+|khane pine)|(?:restaurant|hotel)s?(?: (?:ka|mein|me) khan[ae])?", D: "बाहर (?:का |के )?(?:खाना|खाने)|रेस्टोरेंट|रेस्तरां|होटल", U: "باهر (?:کا |کی )?(?:کهانا|کهانی)|ریسٹورنٹ|هوٹل", A: "(?:ال)?(?:اکل|طعام) (?:برا|بره|خارج البیت|فی الخارج|خارج المنزل)|(?:ال)?(?:مطاعم|مطعم)", Z: "(?:el |al )?(?:akl|2akl|akel) (?:el )?ba?rra|(?:el |al )?mata3[ei]m" }],
  ["thing", "food", { H: "kha+n[ae]+(?: pin[ae]+)?", D: "खाना|खाने(?: पीने)?", U: "کهانا|کهانی(?: پینی)?", A: "(?:ال)?(?:اکل|طعام)", Z: "(?:el |al )?(?:akl|2akl|akel|ta3am)" }],
  ["thing", "groceries", { H: "(?:ration|rashan|raashan|kirana|kiryana|sabzi|sabziy?an?|sabji|sauda|groce?ry|groceries)", D: "(?:राशन|किराना|किराने|सब्जी|सब्जियां|सब्जियों|ग्रोसरी)", U: "(?:راشن|کریانه|سبزی|سبزیان|گروسری|سودا)", A: "(?:ال)?(?:بقاله|خضار|خضروات|تموین)|(?:ال)?مواد (?:ال)?غذاییه|(?:ال)?سوبرمارکت", Z: "(?:el |al )?(?:ba2ala|baqala|khodar|khudar|khodra)" }],
  ["thing", "fuel", { H: "(?:petrol|patrol|diesel|tel|fuel|gas)", D: "(?:पेट्रोल|डीजल|तेल|ईंधन)", U: "(?:پیٹرول|پٹرول|ڈیزل|تیل)", A: "(?:ال)?(?:بنزین|وقود|دیزل|محروقات)", Z: "(?:el |al )?(?:banzin|benzin|benzeen|wa2ood|waqood)" }],
  ["thing", "rent", { H: "(?:kiraya|kiraaya|kiraye|rent)", D: "(?:किराया|किराए|किराये|भाड़ा|भाडा)", U: "(?:کرایه|کرایی)", A: "(?:ال)?(?:ایجار|اجار|کراء)", Z: "(?:el |al )?(?:ijar|eegar|egar)" }],
  ["thing", "electricity", { H: "(?:bijli|bijlee|light)(?: (?:ka|ke|ki))?(?: bil+)?", D: "(?:बिजली)(?: (?:का|के|की))?(?: बिल)?", U: "بجلی(?: (?:کا|کی))?(?: بل)?", A: "(?:فاتوره )?(?:ال)?کهرباء?", Z: "(?:fatoret )?(?:el |al )?kahra?ba" }],
  ["thing", "water", { H: "paa?ni(?: (?:ka|ke))?(?: bil+)?", D: "पानी(?: (?:का|के))?(?: बिल)?", U: "پانی(?: (?:کا|کی))?(?: بل)?", A: "(?:فاتوره )?(?:ال)?(?:ماء|میاه|مای)", Z: "(?:el |al )?(?:mayya|moya)" }],
  ["thing", "clothes", { H: "(?:kapd[aeo]+n?|kapr[aeo]+n?|clothes)", D: "(?:कपड़े|कपडे|कपड़ों|कपडों|कपड़ा)", U: "(?:کپڑی|کپڑون|کپڑا)", A: "(?:ال)?(?:ملابس|هدوم|ثیاب)", Z: "(?:el |al )?(?:malabes|hdoom|hodoom)" }],
  ["thing", "health", { H: "(?:dawa+(?:i|yan|iyan)?|davai|doctor|ilaaj|ilaj|aspataal|hospital)", D: "(?:दवा|दवाई|दवाइयों|डॉक्टर|इलाज|अस्पताल)", U: "(?:دوا|دوایی|دواییون|ڈاکٹر|علاج|هسپتال)", A: "(?:ال)?(?:ادویه|دواء|طبیب|دکتور|علاج|مستشفی|صیدلیه|صحه)", Z: "(?:el |al )?(?:dawa|doktor|3elag|3ilaj|saydaleya)" }],
  ["thing", "education", { H: "(?:school|iskool|padhai|parhai|taleem|fees?)(?: (?:ki|ka|ke))?(?: fees?)?", D: "(?:स्कूल|पढ़ाई|पढाई|शिक्षा)(?: की)?(?: फीस)?|फीस", U: "(?:سکول|اسکول|پڑهایی|تعلیم)(?: کی)?(?: فیس)?|فیس", A: "(?:رسوم )?(?:ال)?(?:مدرسه|مدارس|تعلیم)", Z: "(?:el |al )?(?:madrasa|madares|ta3lim)" }],
  ["thing", "travel", { H: "(?:safar|travel|ghoomne|ghumne)", D: "(?:सफर|यात्रा|घूमने)", U: "(?:سفر|گهومنی)", A: "(?:ال)?(?:سفر|سفریات|رحلات)", Z: "(?:el |al |es )?safar" }],
  ["thing", "car", { H: "ga+[dr]i", D: "(?:गाड़ी|गाडी|कार)", U: "(?:گاڑی|کار)", A: "(?:ال)?(?:سیاره|عربیه)", Z: "(?:el |al |es )?(?:sayara|3arabeya)" }],
  ["thing", "internet", { H: "(?:internet|wifi)", D: "(?:इंटरनेट|वाईफाई)", U: "انٹرنیٹ", A: "(?:ال)?(?:انترنت|نت)", Z: "(?:el |al )?(?:internet|net)" }],
  ["thing", "phone", { H: "(?:mobile|phone|fon)", D: "(?:फोन|मोबाइल)", U: "(?:فون|موبایل)", A: "(?:ال)?(?:هاتف|جوال|موبایل|تلفون)", Z: "(?:el |al )?(?:mobayel|jawal|telefon)" }],
  ["thing", "sadaqah", { H: "(?:sad[aqk]+[ahe]+|khairat|khayrat|daan)", D: "(?:सदका|खैरात|दान)", U: "(?:صدقه|خیرات)", A: "(?:ال)?صدق(?:ه|ات)", Z: "(?:el |al |es )?sada[q2]a" }],
  ["thing", "gifts", { H: "(?:tohf[aeo]+n?|gifts?|eidi)", D: "(?:तोहफे|तोहफा|उपहार)", U: "(?:تحفی|تحفه|تحایف|عیدی)", A: "(?:ال)?(?:هدایا|هدیه)", Z: "(?:el |al )?hadaya" }],
  ["ask", "how much", { H: "kitn[aeiy]+|kitn|kita", D: "कितन[ाीेि]|कितनें", U: "کتن[ایه]", A: "(?:ب)?کم|قدیش|اد ایه|شقد", Z: "kam|2addesh|addesh|ad eh|qaddesh" }],
  ["ask", "when", { H: "ka+b(?: tak)?", D: "कब(?: तक)?", U: "کب(?: تک)?", A: "متی|امتی|ایمتی", Z: "mata|emta|imta" }],
  ["ask", "what", { H: "kis (?:cheez|chiz|cheej|par|pe|pr)(?: (?:par|pe))?|kahan|kaha", D: "किस (?:चीज |पर)?(?:पर)?|कहां|कहाँ", U: "کس (?:چیز )?(?:پر)?|کهان", A: "علی (?:ماذا|ایش|ایه|شو)|این|وین|فین", Z: "3ala eh|3ala shu|fein|wein" }],
  // Whose. In Arabic the verb says it.
  ["spent", "we", { H: "(?!)", D: "(?!)", U: "(?!)", A: "(?:صرفنا|انفقنا|دفعنا|نصرف|ننفق|مصاریفنا|مصروفنا|مصروفاتنا|نفقاتنا|علینا|عندنا)", Z: "(?:sarafna|sarrafna|dafa3na|3alayna|3aleina|3andena|3andna|masarifna)" }],
  ["spent", "I", { H: "(?!)", D: "(?!)", U: "(?!)", A: "(?:صرفت|انفقت|دفعت|اصرف|انفق|مصاریفی|مصروفی|مصروفاتی|نفقاتی|اشتریت)", Z: "(?:saraft|sarraft|dafa3t|ishtareit|eshtaret|masarifi)" }],
  ["spent", "", { H: "lag[aei]|lag(?: gay[aei])|kh?ar+ch?[aeiyo]*|khrch[ae]?|kharid[aei]+|spend|spent|expenses?", D: "खर्च[ाेोि]?|खर्चे|खर्चा|खरीद[ाेी]", U: "خرچ[اهی]?|اخراجات|خرید[ای]", A: "(?:ال)?(?:مصاریف|مصروف|مصروفات|نفقات|انفاق|صرف)", Z: "(?:el |al )?(?:masarif|masareef|masroof)" }],
  ["who", "we", { H: "ham(?:ar[aei]+|ne|en|ein|ko)?|hum(?:ar[aei]+|ne|en|ein|ko|ari)?|h[au]m(?:ar[aei]+)? (?:par|pe|pr)|family|ghar", D: "हम(?:ारा|ारी|ारे|ने|ें|को)?|परिवार|घर", U: "هم(?:ارا|اری|نی|ین|کو)?|هم پر|خاندان|گهر", A: "نحن|احنا|(?:ال)?(?:عایله|عیله|اسره)(?:نا)?", Z: "e7na|i7na|na7nu" }],
  ["who", "I", { H: "main?ne|mai ne|mer[aei]+|mujh(?:e|ko|ay)?|mujh par|main", D: "मैंने|मैने|मेर[ाीे]|मुझ(?:े|को|पर)?|मैं", U: "مین نی|میر[ای]|مجه(?:ی|کو| پر)?|(?<=^ *)مین", A: "انا", Z: "ana" }],
];
/** Words that carry nothing on their own. */
const EMPTY = {
  H: "hai|hain|he|hua|huwa|huya|hui|huwi|hue|huay|tha|thi|the|raha|rahi|rahe|ho|hota|hoti|hote|gaya|gayi|gaye|gya|ka|ki|ke|kaa|ko|ne|par|pe|pr|per|se|mein|me|main|mai|may|m|kya|kyaa|bhai|bhaiya|yaar|yar|ji|janab|batao|btao|bataiye|bataein|bataen|bata|bta|do|dein|den|de|dijiye|zara|jara|aur|or|to|toh|bhi|hi|abhi|ab|tak|total|kul|sab|saara|saare|poora|poore|puri|kar|kiy[aei]+|kiye|kia|kie|ki+ya|karo|karna|karni|karen|karein|karte|karta|diy[aei]+|dena|deni|dene|dein|di|liye|liy[ae]|li|lena|chahiye|please|plz|paisa|paise|paisay|rupaya|paiso|amount|rakam|raqam|mere|apna|apne|apni|konsi|kaunsi|kaun|koi|is|us|theek|acha|accha|salam|assalam|assalamu|alaikum|walaikum|namaste|bill?|wala|wale|wali",
  D: "है|हैं|हुआ|हुई|हुए|हुये|था|थी|थे|रहा|रही|रहे|हो|होता|होती|होते|गया|गई|गए|का|की|के|को|ने|पर|पे|से|में|क्या|भाई|यार|जी|बताओ|बताइए|बताइये|बताएं|बता|दो|दें|दे|दीजिए|जरा|और|तो|भी|ही|अभी|अब|तक|टोटल|कुल|सब|सारा|पूरा|पूरे|कर|किया|किए|किये|की|करो|करना|करनी|करें|दिया|दिए|दिये|देना|देनी|देने|दी|लिए|लिये|लिया|लेना|चाहिए|कृपया|प्लीज|पैसा|पैसे|रकम|राशि|अपना|अपने|अपनी|नमस्ते|सलाम|बिल|वाला|वाले|वाली",
  U: "هی|هین|هوا|هویی|هوی|تها|تهی|رها|رهی|هو|هوتا|هوتی|گیا|گیی|کا|کی|کو|نی|پر|په|سی|مین|کیا|بهایی|یار|جی|بتاو|بتایین|بتاین|بتا|دو|دین|دی|ذرا|اور|تو|بهی|ابهی|اب|تک|ٹوٹل|کل|سب|سارا|پورا|پوری|کر|کیی|کیا|کرو|کرنا|کرنی|کرین|دیا|دیی|دینا|دینی|لیی|لیا|لینا|چاهیی|براه|مهربانی|پیسه|پیسی|رقم|اپنا|اپنی|سلام|بل|والا|والی",
  A: "فی|علی|من|الی|عن|هو|هی|ما|ماذا|هل|هذا|هذه|ال|و|یا|اخی|لو|سمحت|فضلک|کان|کانت|یکون|تکون|مجموع|اجمالی|المجموع|الاجمالی|کل|المبلغ|مبلغ|المال|مال|فلوس|الفلوس|لی|لنا|عندی|لدی|لدینا|قد|تم|شراء|لشراء|السلام|علیکم|مرحبا|موعد|یجب|تجب|تستحق|مستحقه|المستحقه|ندفع|ادفع|وقت|ب|ل|ایش|شو|ایه|حساب|اخبرنی|قل",
  Z: "fi|f|3ala|3al|el|al|il|min|men|3an|howa|heya|ma|hal|wa|w|ya|law|sama7t|kan|kanet|kol|kull|magmoo3|majmoo3|floos|flous|fulus|li|lina|lena|3andi|bel|bil|lel|shu|eh|esh",
};
const MONEY_SAID = [
  ["dollars", "डॉलर|डालर|ڈالرز?|دولارا?(?:ات)?|dollars?|dolar|dular|usd|\\$"], ["rupees", "रुपए|रुपये|रुपया|रूपये|रु|روپی|روپیه|روپیی|روبیه|rup(?:ay|iy|ee|y|e|ai|ia)[aey]*s?|rs|inr|₹"], ["dirhams", "दिरहम|درهم|دراهم|dirhams?|aed"], ["riyals", "रियाल|ریال|riyals?|sar"], ["pounds", "पाउंड|پاونڈ|جنیه|pounds?"], ["euros", "यूरो|یورو|euros?"],
];
const MONTHS_SAID = [
  "जनवरी|جنوری|ینایر|کانون الثانی", "फरवरी|فروری|فبرایر|شباط", "मार्च|مارچ|مارس|اذار", "अप्रैल|اپریل|ابریل|نیسان", "मई|مایی|مایو|ایار", "जून|جون|یونیو|حزیران", "जुलाई|جولایی|یولیو|تموز", "अगस्त|اگست|اغسطس|اب", "सितंबर|सितम्बर|ستمبر|سبتمبر|ایلول", "अक्टूबर|اکتوبر|تشرین الاول", "नवंबर|नवम्बर|نومبر|نوفمبر|تشرین الثانی", "दिसंबर|दिसम्बर|دسمبر|دیسمبر|کانون الاول",
];
/** Latin words nobody would type in English. One is enough. */
const ROMAN_HINDI = /\b(?:sakt[aei]|kis ?ko|apn[aei]|mer[aei] (?=.*\b(?:hai|hain|kya|kitn\w*)\b)|kitn[aeiy]+|kh?arch[aei]*|mah(?:ee|i|e)n[aeiy]+|pichh?l[aeiy]+|qarz[ae]?|karz[ae]?|udhaa?r|bachat|bacha(?:ne|ny|na|o|ya|un|oon)|tankhwah|tankhah?|tankhuwah|kamai|kamaya|amdani|kiraya|bijli|ration ka|rashan|kirana|sabzi|sabji|kapd[aeo]+|dawai|rup(?:ay[ae]|iye|aye)|humar[aei]|hamar[aei]|mujhe|batao|btao|bataiye|deni hai|dena hai|kab (?:hai|deni|dena|tak)|zakat kab|sab ?se zyada|aaj (?!tak\b)|kiye|diye|jodo|joro|likho|karo)\b/i;
const ROMAN_ARABIC = /\b(?:sarafna|saraft|sarrafna|dafa3na|dafa3t|3ala|3al|3andi|3andna|el akl|barra|ratebi|rasidi|floos|kam (?:sar|daf|el|al|rat|3al|ras|zak|dakh)\w*|masarif\w*|(?:hal|al|el) ?shahr|el sana|imbare7|embare7)\b|\b(?:kam|mata|emta)\b.*\d?[37]\w/i;

const NOT_CAUGHT = {
  H: ["Maaf kijiye, yeh poora samajh nahin aaya, is liye main andaze se koi raqam nahin bataunga.", "Aap aise pooch sakte hain:", ["Is mahine kitna kharch hua?", "Pichle saal ration par kitna kharch hua?", "Zakat kab deni hai?"]],
  D: ["माफ़ कीजिए, यह पूरी बात समझ नहीं आई, इसलिए मैं अंदाज़े से कोई रकम नहीं बताऊँगा।", "आप ऐसे पूछ सकते हैं:", ["इस महीने कितना खर्च हुआ?", "पिछले साल राशन पर कितना खर्च हुआ?", "ज़कात कब देनी है?"]],
  U: ["معاف کیجیے، یہ پوری بات سمجھ نہیں آئی، اس لیے میں اندازے سے کوئی رقم نہیں بتاؤں گا۔", "آپ ایسے پوچھ سکتے ہیں:", ["اس مہینے کتنا خرچ ہوا؟", "پچھلے سال راشن پر کتنا خرچ ہوا؟", "زکوٰۃ کب دینی ہے؟"]],
  A: ["عذرًا، لم أفهم هذا كاملًا، ولن أعطيك رقمًا بالتخمين.", "يمكنك أن تسأل هكذا:", ["كم صرفنا هذا الشهر؟", "كم صرفنا على البقالة السنة الماضية؟", "متى موعد الزكاة؟"]],
  Z: ["3afwan, ma fahemt kol el kalam, w mesh ha2ool rakam bel takhmeen.", "Momken tes2al keda:", ["Kam sarafna hatha el shahr?", "Kam sarafna 3ala el akl barra?", "Emta el zakat?"]],
};
/** What to say, in their own language, when a sentence was not fully understood. */
export function notCaught(tongue) {
  const [sorry, ask, examples] = NOT_CAUGHT[tongue] || NOT_CAUGHT.H;
  return { answer: `${sorry}\n${ask}\n${examples.map((x) => `- ${x}`).join("\n")}`, choices: examples };
}

function tongueOf(raw) {
  if (/[\u0900-\u097F]/.test(raw)) return "D";
  if (/[\u0600-\u06FF]/.test(raw)) return /[ٹڈڑںےہھگچپکی]/.test(raw) ? "U" : "A";
  if (/[^\p{Script=Latin}\p{Script=Common}\p{Script=Inherited}]/u.test(raw)) return "";
  return ROMAN_ARABIC.test(raw) ? "Z" : ROMAN_HINDI.test(raw) ? "H" : "";
}
const lettersEnd = "(?![\\p{L}\\p{M}\\p{N}'])", lettersStart = "(?<![\\p{L}\\p{M}\\p{N}'])";
const word = (source) => new RegExp(`${lettersStart}(?:${source})${lettersEnd}`, "gu");
const READERS = Object.fromEntries(["H", "D", "U", "A", "Z"].map((t) => [t, SAID.map(([kind, value, by]) => [kind, value, word(by[t])])]));

/**
 * A sentence in Hindi, Urdu or Arabic, as the English one it means. null when it is in none of them.
 * `left` holds the words that were not understood: with any, `text` must not be answered as if it were the whole question.
 * @returns {{ tongue: string, text: string, left: string[] } | null}
 */
export function inOtherWords(message, { place = "" } = {}) {
  const raw = String(message || "").slice(0, 600), tongue = tongueOf(raw);
  if (!tongue) return null;
  let rest = ` ${sameLetters(raw).replace(/[?؟!।۔,،;:"“”()]/g, " ").replace(/\.(?!\d)/g, " ").replace(/\s+/g, " ")} `;
  const got = {};
  const take = (kind, value, re) => { rest = rest.replace(re, () => { (got[kind] ||= []).push(value); return " "; }); };
  // Money first, so "30 डॉलर" is one thing.
  const year = rest.match(/(?<!\d)20\d\d(?!\d)(?!\s*(?:डॉलर|रु|dollar|rup|ڈالر|روپ|دولار))/)?.[0];
  if (year) rest = rest.replace(year, " ");
  let amount = "";
  for (const [name, source] of MONEY_SAID) {
    const m = rest.match(new RegExp(`(\\d+(?:\\.\\d+)?)\\s*(k|हजार|हज़ार|लाख|هزار|لاکه|الف|hazaa?r|lakh)?\\s*(?:${source})${lettersEnd}|${lettersStart}(?:${source})\\s*(\\d+(?:\\.\\d+)?)`, "u"));
    if (!m) continue;
    amount = `${m[1] || m[3]}${m[2] ? (/^(?:लाख|لاکه|lakh)$/.test(m[2]) ? " lakh" : " thousand") : ""} ${name}`;
    rest = rest.replace(m[0], " ");
    break;
  }
  if (!amount) { const m = rest.match(/(?<![\p{L}\d])\d+(?:\.\d+)?(?![\p{L}\d])/u); if (m) { amount = m[0]; rest = rest.replace(m[0], " "); } }
  MONTHS_SAID.forEach((names, i) => take("month", MONTH_NAMES[i], word(names)));
  if (tongue === "H" || tongue === "Z") MONTH_NAMES.forEach((m) => take("month", m, word(`${m.toLowerCase()}|${m.slice(0, 3).toLowerCase()}`)));
  for (const [kind, value, re] of READERS[tongue]) take(kind, value, re);
  // "क" and Latin names stay as they were typed, such as Netflix.
  const words = rest.replace(word(EMPTY[tongue]), " ").replace(word(EMPTY[tongue]), " ").trim().split(/\s+/).filter(Boolean);
  const left = words.filter((w) => !/^[\p{P}\p{S}]+$/u.test(w));
  const one = (kind) => got[kind]?.[0] || "";
  if (one("about") === "bank") left.splice(0, left.length, ...left.filter((w) => !/^(?:ال)?(?:بنک|بینک)$|^बैंक$|^bank$/.test(w)));
  // In Arabic the end of the word says whose it is: راتبي is "my salary".
  const own = /^[AZ]$/.test(tongue) && /(?:راتب|معاش|رصید|حساب|دخل|دین|دیون|زکات|مصروف|مصاریف)ی(?![\p{L}])|\b(?:rateb|ratb|ratib|ra[sc]id|dakhl|masarif)i\b/u.test(sameLetters(raw));
  const who = one("who") || (own ? "I" : "") || got.spent?.find(Boolean) || (place === "daily" ? "I" : "we");
  const did = who === "I" ? "did I" : "did we";
  const when = `${got.month ? ` in ${got.month[0]}${year ? ` ${year}` : /year/.test(one("time")) ? ` ${one("time")}` : ""}` : year ? ` in ${year}` : one("time") ? ` ${one("time")}` : ""}`;
  const where = got.place ? ` in ${got.place[0]}` : "";
  // A shop or a service keeps its own name: "netflix par kitna kharch hua".
  let thing = one("thing");
  if (!thing && !got.act?.includes("refund") && left.length === 1 && /^[a-z][a-z&'-]{2,}$/.test(left[0]) && ("spent" in got || amount)) thing = left.pop();
  const about = one("about"), asks = got.ask || [], acts = got.act || [];
  const done = (text) => ({ tongue, text, left });
  const only = (...kinds) => kinds.every((k) => (got[k] || []).length <= 1);
  if (!only("month", "place") || new Set(got.time || []).size > 1 || new Set([...(got.thing || []), ...(got.about || [])].filter(Boolean)).size > 1) return done("") && { tongue, text: "", left: left.length ? left : ["…"] };
  // Who may be given zakat, which is a rule and never a sum.
  if (about === "zakat" && GIVEN_TO.some((x) => x.test(raw))) {
    const near = KIN.find(([, x]) => x.test(raw))?.[0];
    return { tongue, text: near ? `can I give zakat to my ${near}?` : "who can receive zakat?", left: [] };
  }
  if (acts.includes("advice")) return done(`how can ${who === "I" || !got.who ? "I" : "we"} save money?`);
  if (amount && !asks.length) {
    if (acts.includes("budget")) return thing ? done(`set my ${thing} budget to ${amount}`) : { tongue, text: "", left: [...left, amount] };
    if (acts.includes("refund")) {
      const shop = left.map((w) => SHOPS[w] || (/^[a-z]+$/.test(w) ? w : "")).filter(Boolean);
      if (shop.length === left.length) left.length = 0;
      return done(`add income ${amount} for ${shop.length ? `${shop.join(" ").replace(/^./, (c) => c.toUpperCase())} ` : ""}refund${/today|yesterday/.test(one("time")) ? ` ${one("time")}` : ""}`);
    }
    if (/salary|earned/.test(about)) return done(`add income ${amount} for ${about === "salary" ? "salary" : "income"}${when}`);
    if (about === "zakat") thing = "zakat";
    return thing ? done(`add ${amount} for ${thing}${where}${when}`) : { tongue, text: "", left: left.length ? left : ["…"] };
  }
  if (amount) return { tongue, text: "", left: [...left, amount] };
  if (acts.includes("budget")) return done(thing ? `how much is left in my ${thing} budget?` : "how much is left in my budget?");
  if (about === "zakat") return done(asks.includes("when") ? "when is zakat due?" : "spent" in got ? `how much did we spend on zakat${when}?` : `how much zakat is due${when}?`);
  if (about === "debt") return done(`how much do ${who} owe?`);
  if (about === "bank") return done("what are my bank balances?");
  if (about === "salary") return done(`how much salary ${did} earn${where}${when}?`);
  if (about === "earned") return done(`how much ${did} earn${where}${when}?`);
  if (about === "saved" || (acts.includes("left") && !about && !thing && asks.includes("how much"))) return done(`how much ${did} save${where}${when}?`);
  if (about === "invested") return done(`how much ${did} invest${where}${when}?`);
  if (acts.includes("most") && ("spent" in got || asks.includes("what"))) return done(`what ${did} spend the most on${where}${when}?`);
  if ("spent" in got || (thing && asks.includes("how much"))) return done(`how much ${did} spend${thing ? ` on ${thing}` : ""}${where}${when}?`);
  // "And last month?" leans on the question before it.
  if (when && !asks.length && !thing && !Object.keys(got).some((k) => !["time", "month"].includes(k))) return done(`what about${when.replace(/^ in /, " ")}?`);
  return { tongue, text: "", left: left.length ? left : ["…"] };
}
const GIVEN_TO = [/\b(?:kis ?ko|kisko|kise|kin ?ko|kin logon ko|de sak\w*|dena jaiz|lag sakti)\b/i, /किस ?को|किसे|किन्हें|दे सक/, /کس ?کو|کسے|دے سک/, /لمن|لمين|أعطي|اعطي|تعطى|مستحق/, /\b(?:le ?meen|a3ti|a3te|leman)\b/i];
const KIN = [["brother", /\bbhai ko\b|भाई को|بھائی کو|أخي|لاخي|\bakh(?:i|ooya)\b/i], ["sister", /\b(?:behe?n|bahan|bahin) ko\b|बहन को|بہن کو|أختي|لاختي|\bo[kh]+ti\b/i], ["parents", /\b(?:walid\w*|maa|ammi|abbu|baap|maa baap) ko\b|(?:माँ|मां|माता|पिता|अम्मी|अब्बू).*को|(?:والد\p{L}*|امی|ابو|ماں) کو|والدي|أمي|أبي/iu], ["children", /\b(?:bete|beti|bacch?on|bachon) ko\b|(?:बेटे|बेटी|बच्चों) को|(?:بیٹے|بیٹی|بچوں) کو|ابني|ابنتي|أولادي/i]];
const SHOPS = { "امازون": "amazon", "अमेज़न": "amazon", "अमेजन": "amazon", "ایمازون": "amazon", "ایمیزون": "amazon", "نون": "noon", "ایکیا": "ikea", "کوستکو": "costco", "वॉलमार्ट": "walmart" };
