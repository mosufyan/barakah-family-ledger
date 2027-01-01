/**
 * Turn a typed or spoken request ("add 500 rupees for groceries") into fields.
 * Pure text work: no ledger access and no network. `homes` are the household's countries.
 */
import { currencyOf } from "../../src/countries.js";
import { HOMES } from "../../src/homes.js";
import { dateOrCount } from "./bareNumbers.js";
import { UNCLEAR, withDigits } from "./numberWords.js";
import { homeOfMoney, moneyIn, placesIn, plainMoney, wordsFor } from "./places.js";

const ONES = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9,
  ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16,
  seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50,
  sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
const SCALES = {
  thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, million: 1e6, crore: 1e7, crores: 1e7,
};
const CURRENCY_WORD = /^(rupees?|rs|inr|dollars?|bucks|usd)$/i;

const RUPEES = /₹|\b(?:rupees?|rs|inr|lakhs?|lacs?|crores?)\b/i;
const DOLLARS = /\$|\b(?:dollars?|bucks|usd)\b/i;

const STOP = new Set(["the", "a", "an", "my", "for", "of", "in", "on", "to", "and", "with", "from", "one"]);
/** Words to compare names by: lower case, no filler, singular. */
export function tokens(value) {
  return String(value || "")
    .toLowerCase()
    .split(/[^\p{L}\p{M}\p{N}]+/u)
    .filter((t) => t && !STOP.has(t))
    .map((t) => (t.length > 3 ? t.replace(/ies$/, "y").replace(/s$/, "") : t));
}

/** Shops and brands with a number in their name. Never part of an amount: $711.55 is not 7-Eleven. */
const NUMBERED_NAMES = /(?<![\p{L}\p{N}\p{Sc}.,'’])(?:(?:7|seven)(?:[\s-]{0,3}eleven|\s?-\s?11|\s{1,3}11)|forever(?:[\s-]{0,3}21|[\s-]{1,3}twenty[\s-]one)|(?:99|ninety[\s-]nine)\s{1,3}(?:ranch|cents only)|studio\s{1,3}(?:54|fifty[\s-]four)|motel\s{1,3}(?:6|six)|super\s{1,3}(?:8|eight)|pier\s{1,3}(?:1|one)|(?:24|twenty[\s-]four)\s{1,3}hour\s{1,3}(?:fitness|gym)|(?:21|twenty[\s-]one)\s{1,3}pilots|(?:iphone|ipad|pixel|playstation|ps|windows|xbox)\s{1,3}\d{1,3})(?![\p{L}\p{N}]|[.,'’]\d)/giu;
/** Runs `read` with those names set aside, so no part of one is taken for an amount. */
function besideNames(text, read) {
  const names = [];
  const put = text.replace(NUMBERED_NAMES, (name) => `\ue000${String.fromCharCode(0xe100 + Math.min(names.push(name) - 1, 999))}\ue001`);
  const back = (part) => part.replace(/\ue000([\ue100-\uf4ff])\ue001/g, (_m, at) => names[at.charCodeAt(0) - 0xe100] ?? "");
  return back(read(put));
}

const RUPEE_WORD = String.raw`(?:rupees?|rs|inr)\b`;
const FRACTION = /(?<![\p{L}\p{N}.,])(?:\d{1,9}\s{0,2}[¼-¾⅐-⅞]|[¼-¾⅐-⅞]|(?:\d{1,9}\s{1,2})?\d{1,2}\/\d{1,2})(?:\s{1,3}of)?(?:\s{1,3}an?)?\s{0,3}(?=(?:lakhs?|lacs?|crores?|thousand|hundred|million|billion|k|rupees?|rs|inr|dollars?|bucks|usd|₹|\$)(?!\p{L}))(?:(?:lakhs?|lacs?|crores?|thousand|hundred|million|billion|k)(?!\p{L}))?/giu;
const ARTICLES = ["a", "A", "an", "An", "AN", "aN"];
/** "a" or "an" before a number of its own. "half a 5 lakh" and "2 a 5" stay in doubt. */
const ARTICLE = new RegExp(String.raw`(?<![\p{L}\p{N}_'’.-]|\d\s{1,3}|\b(?:half|quarter)\s{1,3})an?(?=\s{1,3}(?:\p{Sc}\s{0,2})?(?:\d|(?:${Object.keys(ONES).join("|")})(?!\p{L})))`, "giu");
/** "a 1.2m house": the m is for million beside something with a price, and for metres beside a cable. */
const MILLIONS = /(?<![\p{L}\p{N}.,])(\d{1,3}(?:\.\d{1,3})?)m(?=\s{1,3}(?:house|flat|apartment|villa|property|mortgage|loan|budget|inheritance)(?!\p{L})|\s{0,3}$)/giu;
/** Amounts in words and short forms as digits. One that is not certain becomes 00, and the person is asked. */
function settled(text, edit) {
  const spelled = text
    .replace(/(?<![\p{L}\p{N}.,])\.(?=\d)/gu, "0.")
    // "5 L rupees" and "₹5L" are lakhs. "5 L milk" is not money.
    .replace(/((?:₹|\brs\.?)\s{0,2}\d[\d.,]{0,20})\s?L(?![\p{L}\p{N}])/giu, "$1 lakh")
    .replace(new RegExp(String.raw`(?<![\p{L}\p{N}.,])(\d[\d.,]{0,20})\s?L(?=\s{1,3}${RUPEE_WORD})`, "giu"), "$1 lakh")
    .replace(/(\p{Sc}\s{0,2}\d[\d.,]{0,20})\s?M(?![\p{L}\p{N}])/gu, "$1 million")
    .replace(/(?<![\p{L}\p{N}.,])(\d[\d.,]{0,20})\s?m(?=\s{1,3}(?:dollars?|usd|rupees?)\b)/giu, "$1 million")
    .replace(/(\p{Sc}\s{0,2}\d[\d.,]{0,20})m(?![\p{L}\p{N}])/gu, "$1 million")
    .replace(MILLIONS, (all, number, at, whole) => (/\p{L}/u.test(whole.slice(0, at)) && !/\p{L}/u.test(whole.slice(at + all.length)) ? all : `${number} million`))
    .replace(FRACTION, `${UNCLEAR} `);
  // Set aside, so the "a" of "a 25k car" is not read as 1 beside 25k: two numbers would leave the amount in doubt.
  const apart = spelled.replace(ARTICLE, (word) => String.fromCharCode(0xe010 + ARTICLES.indexOf(word)));
  return withDigits(apart, { edit, keeps: (piece) => dateOrCount(apart, piece.start, piece.end) })
    .replace(/[\ue010-\ue015]/g, (mark) => ARTICLES[mark.charCodeAt(0) - 0xe010]);
}
const isEdit = (text) => /^\W{0,3}(?:edit|update|change|correct|fix|modify|set|adjust|make)\b/i.test(text);

/** "two thousand five hundred" → "2500", "do lakh" → "200000", "1.5 lakh" → "150000", "5k" → "5000", "10-15 thousand" → "00". */
export const digitsFromSpokenNumbers = (text, homes = HOMES) => besideNames(String(text || ""), (rest) => readDigits(rest, homes));

/** A money sign or word beside a digit. */
const MARKED = /(?:\p{Sc}|\brs\.?|\binr|\busd)\s{0,3}\d|\d\s{0,3}(?:\p{Sc}|(?:rupees?|rs|inr|dollars?|bucks|usd)\b)/iu;
const LINK = /^(?:to|or|and|from|-|point)$/;

function readDigits(text, homes) {
  const others = wordsFor(homes)?.monies || [];
  const isMoney = (w) => CURRENCY_WORD.test(w) || others.some(([, re]) => re.test(w));
  const ready = settled(text, isEdit(text));
  const marked = MARKED.test(ready);
  const words = ready.replace(/(\p{L})-(?=\p{L})/gu, "$1 - ").split(/\s+/).filter(Boolean);
  const bare = (w) => String(w || "").toLowerCase().replace(/[.,;:!?]+$/, "");
  // "401k" is an account, not 401,000. "1,50" and "1.234,50" are left as they are for takeAmount.
  const digits = (w) => bare(w) !== "401k" && bare(w) !== UNCLEAR && bare(w).match(/^(\p{Sc}|rs\.?)?(\d{1,3}(?:,\d{2,3})*,\d{3}(?:\.\d+)?|\d+(?:\.\d+)?)(k)?$/u);
  const out = [];
  let i = 0;
  while (i < words.length) {
    let j = i;
    let total = 0;
    let current = 0;
    let prefix = "";
    let scaled = false;
    let seen = false;
    let odd = false;
    while (j < words.length) {
      const w = bare(words[j]);
      const num = digits(words[j]);
      if (num && (!seen || (scaled && !num[1] && Number(num[2].replace(/,/g, "")) < 1000))) {
        if (num[1]) prefix = num[1];
        current += Number(num[2].replace(/,/g, "")) * (num[3] ? 1000 : 1);
        seen = true;
        if (num[3]) scaled = true;
      } else if (Object.hasOwn(ONES, w) && !(seen && !scaled && digits(words[i]))) {
        // "one fifty" and "twenty thirty" are not sums.
        if (seen && current % 100 && !(current % 10 === 0 && current % 100 >= 20 && ONES[w] < 10)) odd = true;
        current += ONES[w];
        seen = true;
      } else if (w === "hundred" && seen) {
        current = (current || 1) * 100;
        scaled = true;
      } else if (Object.hasOwn(SCALES, w) && seen) {
        total += (current || 1) * SCALES[w];
        current = 0;
        scaled = true;
      } else if (
        (w === "a" || w === "an") && !seen &&
        (bare(words[j + 1]) === "hundred" || Object.hasOwn(SCALES, bare(words[j + 1])))
      ) {
        current = 1;
        seen = true;
      } else if (
        seen && (w === "and" || w === "-") &&
        (Object.hasOwn(ONES, bare(words[j + 1])) || (scaled && digits(words[j + 1])))
      ) {
        // "five hundred and fifty", "twenty-five"
      } else {
        break;
      }
      j += 1;
    }
    // Four decimals: exchange rates use them.
    const value = Math.round((total + current) * 1e4) / 1e4;
    const spoken = j > i && !digits(words[i]);
    // Leave "the one for 200" and "add one transaction" alone.
    const moneyNext = isMoney(bare(words[j])) && !(/^(?:rs|inr|usd)$/.test(bare(words[j])) && digits(words[j + 1]));
    const meant = seen && (!spoken || scaled || value >= 10 || moneyNext);
    // "30 dollars for eleven apples": the amount is there already, so the words stay words.
    const name = spoken && marked && !scaled && !moneyNext && !LINK.test(bare(words[j])) && !LINK.test(bare(words[i - 1]));
    if (meant && name) {
      out.push(...words.slice(i, j));
      i = j;
    } else if (meant && odd) {
      out.push(UNCLEAR);
      i = j;
    } else if (meant) {
      const tail = words[j - 1].match(/[.,;:!?]+$/)?.[0] || "";
      // "1.250" may be 1,250: takeAmount decides.
      out.push(j === i + 1 && /^\D{0,3}\d+\.\d{3}\D?$/.test(words[i]) ? words[i] : `${prefix}${value}${tail}`);
      i = j;
    } else {
      out.push(words[i]);
      i += 1;
    }
  }
  return out.join(" ").replace(/ - /g, "-")
    // "ninety two and a half"
    .replace(/(?<![\p{L}\d.,])(\d{1,3}) and a half(?=\s(?:for|on|in|at|to)\b|[.!?]?$)/giu, "$1.5");
}

const AMOUNT_RE =
  /(?<![\p{L}\d.,])(₹|\$|rs\.?|inr|usd|rupees?)?\s{0,3}(\d(?:[\d.,’']{0,30}\d)?)(?![.,’']?\d)(?![\d\p{L}]{0,30}\p{L})\s{0,3}(rupees?|rs\b\.?|inr|₹|dollars?|bucks|usd|\$)?/giu;

/** The same pattern, with the household's other money in it. */
function amountRe(homes) {
  const money = wordsFor(homes)?.money;
  if (!money) return AMOUNT_RE;
  const { source, flags } = AMOUNT_RE;
  return new RegExp(source.replace("(₹|", `(${money}|₹|`).replace(/\((?=rupees\?\|rs\\b)/, `((?:${money})(?![\\p{L}])|`), flags);
}

/**
 * "5 500 rupees" may be 5,500, or 500 on the 5th, and "iPhone 17 800 dollars" is 800. Taken out, so that
 * the person is asked for the amount instead of being shown a guess.
 */
const SPLIT_NUMBER = /(?<![\p{L}\p{Nd}.,])\p{Nd}{1,3}(?:[ \u00a0\u202f]\p{Nd}{3})+(?:[.,]\p{Nd}{1,2})?(?![\p{L}\p{Nd}]|[.,]\p{Nd})/gu;
export const withoutSplitNumbers = (text, instead = " ") => String(text || "").replace(SPLIT_NUMBER, instead);
/** "1,250.50" and "2,87,650", also "1.234,50" and "1,50 €". Null when it could be more than one number: "1,50 rupees", "1.250". */
function readNumber(raw, euros, threeDecimals) {
  // 0 stands where a split number was: the sentence is still about an amount, but not which one.
  if (raw === UNCLEAR || raw === "0") return null;
  if (/^\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(raw)) return Number(raw.replace(/\./g, "").replace(",", "."));
  if (/^\d+,\d{1,2}$/.test(raw)) return euros ? Number(raw.replace(",", ".")) : null;
  if (/^\d+\.\d{3}$/.test(raw)) return threeDecimals ? Number(raw) : null;
  return /^(?:\d{1,3}(?:,\d{2,3})*,\d{3}|\d+)(?:\.\d+)?$/.test(raw) ? Number(raw.replace(/,/g, "")) : null;
}

/** What stands between two numbers that belong to one doubt: "10 to 15", "2 x 50", "3 for 20". */
const BETWEEN = /^\s{0,3}(?:-|–|—|~|to|or|and|&|\/|x|×|\*|\+|times|by|@|at|for|point|plus|minus|less|of|ya)?\s{0,3}$/i;
/** After a number: it is not the whole amount. */
const MORE_AFTER = /^\s{0,3}(?:and\s{1,3}(?:a\s{1,3})?(?:half|quarter)\b|[¼-¾⅐-⅞]|\+|(?:each|apiece|a piece|cents?|paise|paisa|pence)\b|¢)/i;
/** Before a number: it is a part of it, or less than nothing. */
const PART_BEFORE = /(?:\b(?:half|quarter|quarters|third|thirds|percent|couple|dozens?)\s{1,3}(?:of\s{1,3})?(?:an?\s{1,3})?|%\s{0,3}of\s{1,3}|\b(?:minus|negative|less)\s{1,3}|(?:^|\s)[-−])$/i;
const CENTS = /^\s{0,3}(?:cents?|paise|paisa|pence|¢)/i;
const ROUGHLY = /\b(?:(?:between|around|about|roughly|nearly|almost|approximately|approx|maybe|half|quarter|quarters|third|a|of|percent|minus|negative|less)\s{1,3}){1,4}$/i;
const ABOUT = /\b(?:(?:around|about|roughly|nearly|almost|approximately|approx|maybe)\s{1,3}){1,2}$/i;
/** "flat 12", "for 3 days": never the amount, even when it is the only number. */
const COUNTS = /^\s{1,3}(?:days?|weeks?|months?|years?|hours?|hrs?|minutes?|mins?|times(?!\s{1,3}\p{Sc}?\s?\d)|people|persons?|kids|children|guests|friends|nights?|items?|pairs?|dozen|kgs?|grams?|gm|km|kms|ml|l|litres?|liters?|lbs?|percent|am|pm)\b/iu;

/**
 * The amount in the text, and the text without it. `unclear` when something was said about an amount but not
 * which one: a wrong amount is far worse than a question.
 */
function takeAmount(text, homes, { edit = false } = {}) {
  const names = [...text.matchAll(NUMBERED_NAMES)].map((m) => [m.index, m.index + m[0].length]);
  const all = [...text.matchAll(amountRe(homes))].map((m) => {
    const at = m.index + m[0].indexOf(m[2], (m[1] || "").length);
    const end = m.index + m[0].trimEnd().length;
    const after = text.slice(at + m[2].length, at + m[2].length + 24);
    const near = `${text.slice(Math.max(0, m.index - 3), at)} ${after.slice(0, 8)}`;
    return {
      raw: m[2], index: m.index, at, end, currency: m[1] || m[3] || "",
      value: readNumber(m[2], /€|\beur/i.test(near), /dinar|rial|omani|\b(?:kwd|bhd|omr|jod|tnd|iqd)\b/i.test(after)),
      inName: names.some(([from, to]) => at >= from && at < to),
      after: text.slice(end, end + 24),
    };
  }).filter((m) => !m.inName);
  for (const m of all) {
    const numberEnd = m.at + m.raw.length;
    // "in 2025" was taken before this, so "2000 for tea" is an amount unless a month stands before it.
    let counted = m.raw !== UNCLEAR && !m.currency && dateOrCount(text, m.at, numberEnd, { yearsToo: false });
    m.sure = !m.currency && (/^\s{0,2}%/.test(m.after) || COUNTS.test(m.after) || (counted && !/^\s{1,3}(?:best|top|main|last|recent|others?|more|most|latest|m|g)\b/i.test(m.after)));
    if (/^\s{1,3}times\s{1,3}\p{Sc}?\s?\d/iu.test(m.after)) m.sure = counted = false;
    m.count = m.sure || counted || (!m.currency && /^-\p{L}/u.test(m.after)) || (!m.currency && /\b(?:flat|room|apt|apartment|unit|size|class|grade|level|gate|suite|route|terminal|chapter|season|sector|block|number|no\.?|#)\s{0,2}$/i.test(text.slice(Math.max(0, m.index - 12), m.at)));
    const before = text.slice(Math.max(0, m.index - 24), m.index + (m.currency && m.at > m.index ? 0 : m.at - m.index));
    // The dash of "rent - 500" is written next to the word before it.
    if (m.value === null || MORE_AFTER.test(text.slice(numberEnd, numberEnd + 16)) || MORE_AFTER.test(m.after) || PART_BEFORE.test(before)) m.doubt = true;
    // "50 cents" beside "5 dollars" is part of the amount.
    m.money = Boolean(m.currency) || CENTS.test(text.slice(numberEnd, numberEnd + 16));
  }
  all.forEach((m, n) => {
    const next = all[n + 1];
    if (!next) return;
    const gap = text.slice(m.end, next.index);
    const link = gap.trim().toLowerCase();
    if (!BETWEEN.test(gap) || (edit && link === "to")) return;
    // "5 to 10 days": both are counts.
    if (next.sure && !m.currency) m.count = m.sure = m.sure || ["to", "or", "-", "–"].includes(link);
    if (m.count || next.count) return;
    if (["for", "at"].includes(link) && m.currency) return;
    // "45 2 coffees"
    if (!link && m.value >= 10 && next.value !== null && next.value < 10 && !next.doubt && !next.currency && !text.slice(0, m.index).trim() && /^\s{1,3}\p{L}/u.test(next.after)) {
      next.count = true;
      return;
    }
    // "45 for 2 coffees" is 45, and "3 for 20" could be 20 or 60.
    if (link === "for" && !next.currency && /^\s{1,3}(?!(?:at|on|in|from|to|for|under|today|yesterday|and)\b)\p{L}/iu.test(next.after)) next.count = true;
    else m.doubt = next.doubt = m.joined = true;
  });
  // "2x50"
  const times = !all.some((m) => m.currency) && text.match(/(?<![\p{L}\d.,])\d{1,9}\s?[x×*]\s?\d{1,9}(?!\d)/iu);
  for (const m of text.matchAll(/(?<![\p{L}\d.,])\d{1,9}[x×*](?=\d)/giu)) {
    const by = all.find((one) => one.at === m.index + m[0].length) || null;
    if (by) by.doubt = true;
  }

  const real = all.filter((m) => !m.count && !m.doubt);
  const doubts = all.filter((m) => m.doubt && !(m.count && !m.currency));
  const marked = real.filter((m) => m.currency);
  const one = (list) => (new Set(list.map((m) => m.value)).size === 1 ? list[0] : null);
  let pick = null;
  let unclear = false;
  const last = all.at(-1);
  if (doubts.some((m) => m.money || m.raw === "0") || (doubts.length && !marked.length) || times) {
    // "add 10-15 thousand for rent 12000 rupees": the answer to "How much was it?" comes last.
    const answer = real.includes(last) && !text.slice(last.end).trim().replace(/[.!]$/, "") && /\p{L}/u.test(text.slice(doubts.at(-1)?.end ?? 0, last.index)) && (last.currency || last.value >= 100);
    pick = answer ? last : null;
    unclear = !pick;
  } else if (marked.length) {
    pick = one(marked);
    unclear = !pick;
  } else if (real.length) {
    // "45 for iPhone case size 12": the amount was said first, on its own.
    const first = real[0];
    const lead = !text.slice(0, first.index).trim() && /^\s{1,3}(?:on|for|at|in|from|to)\b/i.test(first.after);
    pick = one(real) || (lead ? first : null);
    unclear = !pick;
  } else pick = one(all.filter((m) => !m.sure && !m.doubt));

  // What is left of an amount that was not clear is not a name.
  const cut = pick ? [...(doubts.length && pick === last ? doubts : []), pick] : unclear ? [...doubts, ...marked] : [];
  let rest = text;
  for (const m of [...new Set(cut)].sort((a, b) => b.index - a.index)) {
    const linked = all[all.indexOf(m) + 1];
    const end = m.joined && linked ? linked.index : m.end + (m.doubt ? rest.slice(m.end, m.end + 16).match(MORE_AFTER)?.[0].length ?? 0 : 0);
    let before = rest.slice(0, m.index);
    if (m.doubt && !all[all.indexOf(m) - 1]?.joined) before = before.slice(0, -30) + before.slice(-30).replace(/(?:\d{1,3}\s?%\s?of|\d{1,9}\s?[x×*]|(?<=^|\s)[-−])\s{0,3}$/i, " ").replace(ROUGHLY, " ");
    else if (!m.doubt) before = before.slice(0, -30) + before.slice(-30).replace(ABOUT, " ");
    rest = `${before} ${rest.slice(end)}`;
  }
  if (times && unclear) rest = rest.replace(/(?<![\p{L}\d.,])\d{1,9}\s?[x×*]\s?\d{1,9}(?!\d)/iu, " ");
  return { amount: pick ? pick.value : null, currency: pick?.currency || (unclear ? [...doubts, ...marked].find((m) => m.currency)?.currency || "" : ""), rest, unclear };
}

/** "in 2025", but not "for 2025 rupees". Take it before the amount. */
function takeYear(text, homes) {
  const money = wordsFor(homes)?.money;
  if (money && new RegExp(`\\b20[1-3]\\d\\s*(?:${money})(?![\\p{L}])`, "iu").test(text)) return { year: "", rest: text };
  const m = text.match(
    /\b(?:in|for|to|of|from)\s+(?:the\s+)?(?:year\s+)?(20[1-3]\d)\b(?!\s*(?:rupees?|rs|inr|₹|dollars?|bucks|usd|\$)|[.,]?\d)/i
  );
  if (!m) return { year: "", rest: text };
  return { year: m[1], rest: text.replace(m[0], " ") };
}

const PLACE = String.raw`india|indian|usa|u\.s\.a\.?|u\.s\.?|america|american|united states`;
const homeRe = (place) => new RegExp(
  String.raw`(?<!\b(?:to|from)\s+)\b(?:(?:in|on|under|for|at)\s+)?(?:my\s+|the\s+|our\s+)?(${place})(?![\p{L}])(?:\s+(?:home|house|side|ledger|account|list)\b)?`,
  "iu"
);
// "to USA expenses" names the list. "flight to India" is a description.
const listRe = (place) => new RegExp(
  String.raw`\b(?:to|from)\s+(?:my\s+|the\s+|our\s+)?(${place})(?![\p{L}])(?=\s+(?:fixed|expenses?|incomes?|investments?|transactions?)\b)`,
  "iu"
);
const [HOME_RE, LIST_RE] = [homeRe(PLACE), listRe(PLACE)];

/** How a country is written in a request: "usa", "india", or its two letters such as "ae". */
const word = (code) => ({ US: "usa", IN: "india" })[code] || code.toLowerCase();

function takeCountry(text, homes) {
  // "US" in capitals only: "dinner for us" is not a country.
  const spelled = text.replace(/\bUS\b/g, "USA");
  const more = wordsFor(homes)?.place;
  const m = more
    ? spelled.match(listRe(`${more}|${PLACE}`)) || spelled.match(homeRe(`${more}|${PLACE}`))
    : spelled.match(LIST_RE) || spelled.match(HOME_RE);
  if (!m) return { country: "", rest: text, raw: "" };
  const [other] = placesIn(m[1], homes);
  return {
    country: other ? word(other) : /^ind/i.test(m[1]) ? "india" : "usa",
    rest: spelled.replace(m[0], " "),
    raw: m[0],
  };
}

export function countryFromCurrency(text, homes = HOMES) {
  const { found, rest } = moneyIn(String(text || ""), homes);
  if (found.length) return word(homeOfMoney(found[0], homes));
  if (DOLLARS.test(rest)) return word(plainMoney("dollar", homes));
  if (RUPEES.test(rest)) return word(plainMoney("rupee", homes));
  return "";
}

function typeFromText(text) {
  if (/\b(?:fixed|recurring)\s+(?:(?:monthly|yearly|family|household)\s+)?(?:costs?|expenses?|charges?|bills?|payments?|fees?)\b/i.test(text)) return "fixed";
  if (/\b(?:expenses?|spent|spend|bought|paid for|i paid|we paid)\b/i.test(text)) return "expense";
  if (/\b(?:invest(?:ed|ments?)?|sip|mutual funds?|401\s?\(?k\)?|roth|ppf|nps)\b/i.test(text)) return "investment";
  if (/\b(?:income|salary|paycheck|received|earned|got paid|refund|cashback|dividends?|bonus|(?:bank|savings?|deposit)(?: account)? interest|interest (?:earned|received|income))\b/i.test(text)) return "income";
  return "";
}

const EDGE =
  /^(?:(?:a|an|the|my|our|of|for|on|in|to|at|as|with|from|is|was|and|it|that|this|called|named|by|under|amount|worth|just|please|also|another|new)\b[\s,:-]*)+|(?:[\s,:-]*\b(?:a|an|the|my|our|of|for|on|in|to|at|as|with|from|is|was|and|it|called|named|by|under|worth|please|today|yesterday|now|amount|thanks|thank you)\b)+$/gi;
const FILLER =
  /\b(?:transactions?|txns?|entry|entries|expenses?|incomes?|investments?|invested|fixed costs?|line items?|fixed|recurring)\b/gi;

/** What is left once the instruction words are gone: "groceries". */
export function cleanLabel(text, { keepType = false, homes = HOMES } = {}) {
  let s = moneyIn(String(text || ""), homes).rest.replace(/["“”‘’`]/g, " ");
  if (!keepType) s = s.replace(FILLER, " ");
  s = s.replace(/₹|\$|\b(?:rupees?|rs|inr|dollars?|bucks|usd)\b\.?/gi, " ").replace(/\s+/g, " ");
  let before;
  do {
    before = s;
    s = s.trim().replace(/^[\s.,;:!?-]+|[\s.,;:!?-]+$/g, "").replace(EDGE, "").trim();
  } while (s !== before);
  return s.slice(0, 120);
}

function takeCategory(text) {
  const patterns = [
    /\b(?:under|in|into|to|with)\s+(?:the\s+)?([\p{L}\d][\p{L}\d &/-]*?)\s+category\b/iu,
    /[,\s]*\b(?:(?:under|in|into|with|and)\s+)?(?:the\s+)?category\s+(?:is\s+|as\s+|of\s+|to\s+|called\s+)?([\p{L}\d][\p{L}\d &/-]*)$/iu,
    /\bunder\s+(?:the\s+)?([\p{L}\d][\p{L}\d &/-]*)$/iu,
  ];
  for (const re of patterns) {
    const m = text.match(re);
    if (m) return { category: m[1].trim(), rest: text.replace(m[0], " ") };
  }
  return { category: "", rest: text };
}

const POLITE =
  /^(?:(?:ok(?:ay)?|hey|hi|hello|yes|yeah|so|um|uh|and|now|also|grok|assistant|please|kindly|just|can you|could you|would you|will you|can we|i want (?:you )?to|i(?:'d| would) like (?:you )?to|i need (?:you )?to|i have to|let's|let us|go ahead and|help me(?: to)?)\b[\s,.!-]*)+/i;
const QUESTION = /^(?:how|what|when|why|where|which|who|show|tell|is|are|did|do|does|summari[sz]e|compare|list|explain|remind)\b/i;
const ADD = /^(?:add|create|insert|record|log|enter|put(?: in)?|note(?: down)?|draft|save|make)\b(?!\s+(?:up|them|all|together|it all)\b)/i;
const PAST_SPEND = /^(?:i|we)(?:'ve| have)?\s+(?:just\s+)?(?:spent|paid|bought)\b/i;
const PAST_EARN = /^(?:i|we)(?:'ve| have)?\s+(?:just\s+)?(?:received|earned|got(?: paid)?)\b/i;
const PAST_INVEST = /^(?:(?:i|we)(?:'ve| have)?\s+(?:just\s+)?)?invested\b/i;
const EDIT = /^(?:edit|update|change|correct|fix|modify|rename|set|adjust)\b/i;
const DELETE = /^(?:delete|remove|erase|get rid of)\b/i;
const OTHER_THINGS =
  /^\W*(?:(?:a|an|the|my|our|new|another|custom|expense|income|ledger|current|active|live)\s+)*(?:category|categories|year|fx|exchange rate|usd|zakat asset|investment target)\b/i;
const NOT_LEDGER = /^\W*(?:(?:a|an|the|my|our|new|another|this|all|old)\s+)*(?:members?|user|viewer|contributor|editor|owner|person|password|email|theme|language|voice|backup|chat|draft|conversation|message|access|role|chart|diagram|graph|reminder|subject|sure)\b/i;

/** "Okay, can you please add…" → "add…"; empty for a question. */
export function withoutCourtesies(message) {
  const text = String(message || "").replace(/\s+/g, " ").trim().replace(POLITE, "");
  return QUESTION.test(text) ? "" : text;
}

/**
 * @param {string} message
 * @returns {null | { action: string, [key: string]: unknown }}
 */
export function parseWriteRequest(message, homes = HOMES) {
  const spoken = withoutCourtesies(withoutSplitNumbers(besideNames(String(message || ""), (rest) => settled(rest, isEdit(withoutCourtesies(rest)))), " 0 "));
  if (!spoken) return null;
  const text = digitsFromSpokenNumbers(spoken, homes);
  // "1.5 lakh" is rupees, and is 150000 by now.
  const original = `${withoutCourtesies(message)} . ${spoken}`;

  let action = "";
  let verb = null;
  let type = "";
  if ((verb = text.match(DELETE))) action = "delete";
  else if ((verb = text.match(EDIT))) action = "edit";
  else if ((verb = text.match(ADD))) action = "add";
  else if ((verb = text.match(PAST_SPEND))) [action, type] = ["add", "expense"];
  else if ((verb = text.match(PAST_EARN))) [action, type] = ["add", "income"];
  else if ((verb = text.match(PAST_INVEST))) [action, type] = ["add", "investment"];
  if (!action) return null;

  // "…, add it as an investment" says what to do with it, not what it is called.
  const body = text.slice(verb[0].length).replace(/[\s,.;]+(?:and\s+|so\s+)?(?:please\s+)?(?:add|record|log|save|put|note)\s+(?:it|this|that)(?:\s+(?:as|to|in|into|under|please)\b.*)?[\s.!]*$/i, "").trim();
  if (NOT_LEDGER.test(body)) return null;
  const lineCategory = action === "edit" && /^(?:the\s+)?category\s+(?:of|for|on)\b/i.test(body);
  if (OTHER_THINGS.test(body) && !lineCategory) return { action: "other" };
  // "I got a question", "make it shorter", "set a goal": no amount, nothing about money.
  const soft = type || /^(?:make|put|note|save|draft|enter|set|fix|correct|adjust|create|log)/i.test(verb[0]);
  if (soft && !/\d/.test(body) && !/\b(?:transaction|expense|income|entry|investment|amount|fixed cost)\b/i.test(body)) {
    return null;
  }

  if (action === "add") return parseAdd(body, type, original, homes);
  if (action === "delete") return parseTarget("delete", body, original, homes);
  return parseEdit(body, /^rename/i.test(verb[0]), original, homes);
}

const PIECE = String.raw`(?:\p{Sc}|rs\.?\s?)?\s?\d[\d.,]*(?:\s*(?:rupees?|rs|inr|dollars?|bucks|usd|\p{Sc}))?\s+(?:for|on)\s+(?!\d)`;
const TWO = new RegExp(String.raw`^(.*?${PIECE}\p{L}[^\d]*?)\s*(?:,\s*(?:and\s+)?|\band\s+|\bplus\s+)(?:(?:also\s+)?(?:add|log|record|note)\s+)?(${PIECE}(?!(?:\d+|one|two|three|a|an|the)\s+(?:days?|people|persons?|weeks?|months?|kids|guests)\b)\p{L}.*)$`, "iu");
/** "5 dollars for coffee and 12 for lunch" is two things. Each as its own request, or null when it is one. */
export function severalAdds(message) {
  const text = withoutCourtesies(message);
  const m = (ADD.test(text) || PAST_SPEND.test(text) || /^(?:spent|paid)\b/i.test(text)) && text.match(TWO);
  if (!m) return null;
  const first = m[1].replace(/^\P{Sc}*?(?=(?:\p{Sc}|\brs\.?)?\s?\d)/u, "").trim();
  const money = first.match(/^(?:\p{Sc}|rs)?\s?[\d.,]+\s*(rupees?|rs|inr|dollars?|bucks|usd)\b/iu)?.[1];
  const more = severalAdds(`add ${m[2]}`)?.map((x) => x.replace(/^add\s+/, "")) || [m[2].replace(/[.!\s]+$/, "").replace(/\s+(?:to|in|into)\s+(?:my\s+)?daily$/i, "")];
  return [first, ...more].slice(0, 4).map((x) => `add ${money && !/\p{Sc}|\b(?:rupees?|rs|inr|dollars?|bucks|usd)\b/iu.test(x) ? x.replace(/^([\d.,]+)/, `$1 ${money}`) : x}`);
}

const moneyOfWord = (name) => currencyOf({ usa: "US", india: "IN" }[name] || name.toUpperCase());

function parseAdd(body, forcedType, original, homes) {
  const yr = takeYear(body, homes);
  const cat = takeCategory(yr.rest);
  const amt = takeAmount(cat.rest, homes);
  const money = countryFromCurrency(amt.currency, homes) || countryFromCurrency(original, homes);
  const place = takeCountry(amt.rest, homes);
  // Euros are kept in more than one country, so the one that was named wins.
  const currency = money && place.country && moneyOfWord(money) === moneyOfWord(place.country) ? place.country : money;
  // "hotel in India, 500 dollars": the money says USA, so India is part of the name.
  const clash = currency && place.country && currency !== place.country;
  const type = forcedType || typeFromText(original);
  return {
    action: "add",
    type,
    country: currency || place.country,
    amount: amt.amount,
    description: cleanLabel(clash ? amt.rest : place.rest, { homes }),
    category: cat.category,
    year: yr.year,
  };
}

function parseTarget(action, body, original, homes) {
  const yr = takeYear(
    body.replace(/\s+(?:from|in|on)\s+(?:the|my|our)\s+(?:ledger|list|app|transactions)\b/i, ""),
    homes
  );
  const amt = takeAmount(yr.rest, homes);
  const place = takeCountry(amt.rest, homes);
  const latest = /\b(?:last|latest|newest|most recent)\b/i.test(place.rest);
  const rest = latest
    ? place.rest.replace(/\b(?:last|latest|newest|most recent)\b(?:\s+one)?/gi, " ")
    : place.rest;
  return {
    action,
    type: /\b(?:expense|income|investment|fixed)\b/i.test(body) ? typeFromText(original) : "",
    country: countryFromCurrency(amt.currency, homes) || place.country,
    description: cleanLabel(rest.replace(/\bones?\b/gi, " ").replace(/\b(?:i|we|you)\s+(?:just\s+)?(?:added|made|entered)\b/gi, " "), { homes }),
    current_amount: amt.amount,
    year: yr.year,
    latest,
  };
}

function parseEdit(body, rename, original, homes) {
  // The new value follows the last "to" ("from 500 to 600", "Flights to Delhi to 900").
  let at = body.toLowerCase().lastIndexOf(" to ");
  // "change rent to 10 to 15 dollars"
  const earlier = at > 0 ? body.toLowerCase().lastIndexOf(" to ", at - 1) : -1;
  if (earlier >= 0 && /^(?:(?:about|around|between|roughly|maybe)\s{1,3})?(?:\p{Sc}|rs\.?)?\s{0,2}\d[\d.,]{0,30}(?:\s{1,3}(?:rupees?|rs|inr|dollars?|bucks|usd))?$/iu.test(body.slice(earlier + 4, at).trim())) at = earlier;
  if (at < 0) return parseTarget("edit", body, original, homes);
  const before = body.slice(0, at);
  const value = body.slice(at + 4).trim().replace(/[.!?,]+$/, "").replace(/\s+(?:please|instead|now)$/i, "");
  const yr = takeYear(value, homes);
  const money = takeAmount(yr.rest, homes);
  // "change rent to 10-15 dollars": the card opens on what is there now.
  const unclear = money.unclear && !cleanLabel(takeCountry(money.rest, homes).rest, { homes });
  const onlyMoney = money.amount != null && !cleanLabel(takeCountry(money.rest, homes).rest, { homes });
  const aboutCategory = /\bcategory\b/i.test(body);
  const aboutName = rename || /\b(?:name|description|label|title)\b/i.test(before);
  const target = parseTarget(
    "edit",
    before
      .replace(/\b(?:the\s+)?(?:amount|category|name|description|label|title|price|cost|value)\b(?:\s+(?:of|for|on)\b)?/gi, " ")
      .replace(/\bfrom(?=\s*[₹$]?\s*\d)/gi, " "),
    original,
    homes
  );
  if (yr.year && !target.year) target.year = yr.year;
  if (aboutCategory) return { ...target, category: value.replace(/\bcategory\b/gi, "").trim() };
  if (unclear && !aboutName) return { ...target, amount: null };
  if (onlyMoney && !aboutName) {
    return {
      ...target,
      amount: money.amount,
      country: target.country || countryFromCurrency(money.currency, homes),
    };
  }
  if (aboutName) return { ...target, new_description: cleanLabel(value, { keepType: true, homes }) };
  // No new value after all: "edit the flight to Delhi".
  return parseTarget("edit", body, original, homes);
}
