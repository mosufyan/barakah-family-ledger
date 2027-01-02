/**
 * Minimize household data leaving the server for third-party chat models.
 * - Strip emails / phones / mailto / obvious secrets
 * - Replace currency and large numeric facts with reversible placeholders
 * so phrasing can stay useful without shipping raw ledger amounts.
 */

import { MONEY } from "../../src/countries.js";
import { aboutMoney, dateOrCount, numbersToHide, yearInWord, yearIsMoney } from "./bareNumbers.js";
import { amountsInWords, hasSmallMoney, numbersInLetters, plainDigits } from "./numberWords.js";

// Every repeat has an end, so that a long odd text cannot keep the server busy.
const EMAIL_RE = /[\p{L}\p{M}\p{N}._%+&'’-]{1,64}@[\p{L}\p{M}\p{N}.-]{1,253}\.[\p{L}\p{M}]{2,24}/gu;
/** An international bank account number, in one piece or in fours. */
const IBAN_RES = [/(?<![\p{L}\p{N}])[A-Z]{2}\d{2}[A-Z0-9]{11,30}(?![\p{L}\p{N}])/giu, /(?<![\p{L}\p{N}])[A-Z]{2}\d{2}(?:[ -][A-Z0-9]{4}){2,7}(?:[ -][A-Z0-9]{1,4})?(?![\p{L}\p{N}])/gu];
// Not the tail of an amount such as "₹2,87,650.00 (26.4%)".
const PHONE_RE = /(?<![\w,.$₹])\+?\d[\d\s().-]{7,}\d/g;
const PHONE_MIN_DIGITS = 9;
/** "ph987 654 3210", "no.987 654 3210" */
const JOINED_PHONE_RE = /(?<=[\p{L}_]\.?)\+?\d[\d\s().-]{7,}\d/gu;
/** What is left once all else is hidden: four digits or more, wherever they stand. A token is stepped over. */
const LEFT_DIGITS_RE = /⟦[^⟧]{0,12}⟧|(?<!\p{Nd})\p{Nd}{1,3}(?:[,٬'’]\p{Nd}{2,3})+(?:[.٫]\p{Nd}+)?(?!\p{Nd})|\p{Nd}{4,}(?:[.,٫]\p{Nd}+)*/gu;
/** 123,456.78 and Indian grouping 1,23,456.78, or no commas at all. */
const MINUS = "(?:(?<![0-9⟧])-)?"; // Not the dash of a range, 5,000-6,000.
const AMOUNT = String.raw`${MINUS}(?:\d{1,3}(?:,\d{2,3})+|\d+)(?:\.\d+)?`;
/** The same in any script's digits, or written the European way: 1.234,50 or 1 234,50; or 1e5. */
const ANY_AMOUNT = String.raw`${MINUS}(?:\p{Nd}{1,3}(?:[ \u00a0\u202f]\p{Nd}{3})+(?:[.,]\p{Nd}{1,2})?(?![\p{Nd}])|\p{Nd}{1,3}(?:\.\p{Nd}{3})+,\p{Nd}{1,2}|\p{Nd}{1,3}(?:[,٬'’]\p{Nd}{2,3})+(?:[.٫]\p{Nd}+)?|\p{Nd}+(?:[.,٫]\p{Nd}+)?(?:[eE]\p{Nd}{1,2})?)`;
/** Not in the middle of a word or a number, nor inside a ⟦L1⟧ token. */
const START = String.raw`(?<![\p{L}\p{M}\p{N}.,⟦])`;
const END = String.raw`(?![\p{L}\p{M}\p{N}])`;
const GAP = String.raw`[\s\u00a0]{0,3}`;
const anyCase = (words) => words.replace(/[a-z]/gi, (c) => `[${c.toLowerCase()}${c.toUpperCase()}]`);
/** Codes that are also everyday English words count only in capitals. */
const WORDY = new Set(["ALL", "TOP", "TRY", "CUP", "MAD", "PEN", "BOB", "GEL", "SOS", "MOP", "LAK", "AMD", "RON", "BAM"]);
const CODE = [...MONEY.keys()].map((code) => (WORDY.has(code) ? code : anyCase(code))).join("|");
/** Signs made of letters. */
const SIGNS = "kr|zł|Kč|Rp|RM|Ft|lei|лв";
const SCALES = {
  hundred: 100, thousand: 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, lacs: 1e5, crore: 1e7, crores: 1e7, million: 1e6, billion: 1e9,
};
/** Only after a number: "50 grand", "10k". */
const SHORT_SCALES = { grand: 1e3, thou: 1e3, k: 1e3, K: 1e3, mn: 1e6, bn: 1e9, cr: 1e7, Cr: 1e7 };
/** Only beside a currency: "₹5L" is money, "2 L of milk" and "5 m" are not. */
const UNIT_SCALES = { L: 1e5, M: 1e6, m: 1e6 };
/** Hindi, Urdu, Arabic, Telugu, Tamil, Kannada. */
const LOCAL_SCALES = {
  "सौ": 100, "हज़ार": 1e3, "हजार": 1e3, "लाख": 1e5, "करोड़": 1e7, "ہزار": 1e3, "لاکھ": 1e5, "کروڑ": 1e7, "ألف": 1e3, "الف": 1e3, "آلاف": 1e3, "مليون": 1e6,
  "వేలు": 1e3, "వేల": 1e3, "లక్ష": 1e5, "లక్షలు": 1e5, "లక్షల": 1e5, "కోటి": 1e7, "కోట్లు": 1e7, "ஆயிரம்": 1e3, "லட்சம்": 1e5, "கோடி": 1e7, "ಸಾವಿರ": 1e3, "ಲಕ್ಷ": 1e5, "ಕೋಟಿ": 1e7,
};
const LOCAL_MONEY = "रुपये|रुपए|रुपया|रुपयों|रुपयो|रु|डॉलर|दिरहम|रियाल|روپے|روپیہ|روپیے|ڈالر|درہم|درهم|دراهم|ريال|ريالات|دينار|دولار|روبية|రూపాయలు|రూపాయల|రూపాయి|డాలర్లు|రూ|ரூபாய்|டாலர்|ரூ|ರೂಪಾಯಿ|ರೂಪಾಯಿಗಳು|ಡಾಲರ್|ರೂ|रू|টাকা|রুপি|রুপিয়া|ر\\.س|د\\.إ";
const SCALE_WORDS = Object.keys(SCALES).join("|");
const SCALE_NAMES = `${anyCase(SCALE_WORDS)}|${Object.keys(SHORT_SCALES).join("|")}|${Object.keys(LOCAL_SCALES).join("|")}`;
/** "5 lakh", and "2 lakh 50 thousand" as one amount. */
const SCALED = String.raw`${ANY_AMOUNT}${GAP}(?:${SCALE_NAMES})${END}(?:${GAP}(?:and\s)?${ANY_AMOUNT}${GAP}(?:${SCALE_NAMES})${END}){0,3}`;
const QUANTITY = String.raw`(?:${SCALED}|${ANY_AMOUNT}(?:${GAP}(?:${Object.keys(UNIT_SCALES).join("|")})${END})?)`;
const MONEY_WORDS = "dollars?|bucks|cents?|rupees?|rupaye|paise|dirhams?|riyals?|rials?|dinars?|euros?|pounds?|quid|pence|yen|yuan|taka|ringgit|rupiah|lira|francs?|rand|krona|kroner?|pesos?|baht|won|shillings?|naira";
/** "$5,000", "€50", "AED: 45", "Rs. 500", "US$ 20", "kr 50", and each with "lakh" or "k" after it. */
const CURRENCY_RE = new RegExp(String.raw`(?:\p{Sc}|${START}(?:${CODE}|${SIGNS}|[Rr][Ss]\.?))${GAP}:?${GAP}${QUANTITY}`, "gu");
/** "45 AED", "1950 dirhams", "5 lakh rupees", "50 €", "5 लाख रुपये". */
const AFTER_RE = new RegExp(String.raw`${START}${QUANTITY}(?:/-)?${GAP}(?:\p{Sc}|(?:${CODE}|${SIGNS}|${anyCase(MONEY_WORDS)}|[Rr][Ss]|${LOCAL_MONEY})${END})`, "gu");
/** "5 lakh", "2.5 crore", "10k". */
const SCALED_RE = new RegExp(String.raw`${START}${SCALED}`, "gu");
/** "½ lakh", "2½ लाख" */
const FRACTION_RE = new RegExp(String.raw`(?:\p{Nd}{1,9}\s?)?[¼-¾⅐-⅞]${GAP}(?:${SCALE_NAMES})${END}`, "gu");
/** Numbers in another script, such as Arabic or Hindi digits. */
const OTHER_DIGITS_RE = /(?:(?![0-9])\p{Nd})(?:[\p{Nd}.,٬٫]*\p{Nd})?/gu;

const scaleOf = (word) => SCALES[word.toLowerCase()] || SHORT_SCALES[word] || UNIT_SCALES[word] || LOCAL_SCALES[word] || LOCAL_SCALES[word.normalize("NFC")] || 1;
const PART_RE = /-?\d{1,3}(?:[ \u00a0\u202f]\d{3})+,\d{1,2}|-?\d[\d.,]*(?:[eE]\d{1,2})?/g;

/**
 * The number a hidden amount stands for: "₹5 lakh" is 500000, "fifty thousand" is 50000.
 * Null when it could mean more than one number: the person is then asked.
 */
export function amountNumber(value) {
  const given = String(value || "");
  if (hasSmallMoney(given)) return null;
  const said = amountsInWords(given, { aboutMoney: true });
  if (said.length) return said.length === 1 ? said[0].value() : null;
  // "fifty", with no "hundred" or "dollars" to it.
  const { runs } = numbersInLetters(given);
  if (runs.length === 1 && !(given.slice(0, runs[0].start) + given.slice(runs[0].end)).trim()) return runs[0].value;
  const text = plainDigits(given).replace(/[٬'’]/g, ",").replace(/٫/g, ".");
  const parts = [...text.matchAll(PART_RE)].map((found) => {
    const raw = found[0].replace(/[.,]+$/, "").replace(/[ \u00a0\u202f]/g, "");
    const european = /^-?\d{1,3}(?:\.\d{3})+,\d{1,2}$/.test(raw) || /^-?\d+,\d{1,2}$/.test(raw);
    const after = text.slice(found.index + found[0].length).match(/^[\s\u00a0]*([\p{L}\p{M}]+)/u)?.[1] || "";
    return { number: Number(european ? raw.replace(/\./g, "").replace(",", ".") : raw.replace(/,/g, "")), scale: scaleOf(after) };
  });
  // "5 500" may be one number or two.
  if (/\d[ \u00a0\u202f]\d{3}(?![\d,])/.test(text)) return null;
  // Joined parts go down in size, as they are said: lakh, then thousand.
  if (!parts.length || parts.some((part, i) => i > 0 && part.scale >= parts[i - 1].scale)) return null;
  const total = parts.reduce((sum, part) => sum + part.number * part.scale, 0);
  return Number.isFinite(total) ? Math.round(total * 1000) / 1000 : null;
}
const GROUPED_RE = /(?<![\w.,])(?:(?<![0-9⟧])-)?\d{1,3}(?:,\d{2,3})+(?:\.\d+)?(?!\w)/g;
/** Chart rows: `"Zakat" : 287650`. */
const CHART_VALUE_RE = new RegExp(String.raw`("\s*:\s*)(${AMOUNT})`, "g");
const MAILTO_RE = /mailto:[^\s)>\]]+/gi;
const URL_RE = /https?:\/\/[^\s)>\]]+/gi;
const SECRETISH_RE = /\b(?:sk|pk|key|token|secret|bearer)[-_a-z0-9]{0,64}[:=]\s*['"]?[a-z0-9._-]{12,}/gi;

/** Emails and account numbers go first and whole, before the digits in them could be taken for amounts. */
const wholeIn = (text) => IBAN_RES.reduce((out, re) => out.replace(re, (m) => (m.replace(/\D/g, "").length >= 10 ? "[redacted-account]" : m)),
  (/@/.test(String(text || "")) ? String(text).replace(MAILTO_RE, "[redacted-mailto]").replace(EMAIL_RE, "[redacted-email]") : String(text || "").replace(MAILTO_RE, "[redacted-mailto]")));

const LINK_RE = /!?\[([^\]\n]{0,300})\]\([^)\n]{0,2000}\)/g;
const ADDRESS_RES = [/\b[a-z][a-z0-9+.-]{0,20}:\/\/[^\s)>\]"*`]*/gi, /\bmailto:[^\s)>\]"*`]*/gi, /\bwww\.[^\s)>\]"*`]+/gi, /[^\s@()<>[\]"*`]{1,64}@[^\s@()<>[\]"*`]{1,253}\.[^\s@()<>[\]"*`]{2,24}/g,
  // "evil.example/?q=⟦L1⟧": some screens make a link of it without "https".
  /(?<![\p{L}\p{N}.-])[\p{L}\p{N}-]{1,63}(?:\.[\p{L}\p{N}-]{1,63}){0,6}\.[a-z]{2,24}[/?#][^\s⟦]{0,300}⟦\S{0,300}/giu];
/**
 * The words of a reply a model wrote, with no link or address in them: Barakah never sends one out, so any that
 * comes back is made up, and an amount put inside one would leave with a tap.
 */
export function withoutLinks(text) {
  let out = String(text || "");
  // Again until nothing changes: taking one out can join the pieces around it into another.
  for (let before = "", n = 0; before !== out && n < 8; n++) {
    before = out;
    out = ADDRESS_RES.reduce((rest, re) => rest.replace(re, ""), out.replace(LINK_RE, "$1"));
  }
  return out.replace(/:\/\//g, " ").replace(/\bmailto:/gi, " ").replace(/\]\(/g, "] (");
}

/**
 * @param {string} text
 */
export function redactPiiForExternalLlm(text) {
  return wholeIn(text)
    .replace(PHONE_RE, (m) =>
      m.replace(/\D/g, "").length >= PHONE_MIN_DIGITS ? "[redacted-phone]" : m
    )
    .replace(SECRETISH_RE, "[redacted-secret]")
    .replace(URL_RE, "[redacted-url]");
}

/**
 * Strip currency chrome so Mermaid pie / chart values stay parseable.
 * @param {string} currencyOrNumber
 */
export function plainNumberFromCloakedValue(currencyOrNumber) {
  const raw = String(currencyOrNumber || "").replace(/[\p{Sc},\s]/gu, "").trim();
  if (raw && !Number.isNaN(Number(raw))) return raw;
  const number = amountNumber(currencyOrNumber);
  return number === null ? String(currencyOrNumber || "") : String(number);
}

/** Whether a text holds an amount of money written out. */
const writesMoney = (text) => [CURRENCY_RE, AFTER_RE].some((re) => text.search(re) >= 0);

/** Decimals and 3+ digit integers; digits inside ⟦L1⟧ tokens follow a letter and are skipped. */
const BARE_NUMBER_RE = /(?<![\w.,⟦])(?:(?<![0-9⟧])-)?\d+(?:\.\d+)?(?![\w⟧])/g;
const YEAR_RE = /^(?:19|20)\d{2}$/;

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** Letters with a mark, by the plain letter under it: "e" → "éèêë…". Text and name may each have it or not. */
const MARKED = new Map([["o", "øØ"], ["l", "łŁ"], ["d", "đĐð"], ["i", "ı"]]);
for (let code = 0xc0; code < 0x1f00; code = code === 0x24f ? 0x1e00 : code + 1) {
  const letter = String.fromCodePoint(code);
  const base = letter.normalize("NFD")[0];
  if (base !== letter && /[a-z]/i.test(base)) MARKED.set(base, `${MARKED.get(base) || ""}${letter}`);
}
/** The plain letters of a latin name; other scripts keep their marks, which are letters there. */
const plainLetters = (text) => [...text.normalize("NFD").replace(/[\u064b-\u0652\u0670\u0640]/g, "").replace(/([a-z])[\u0300-\u036f]+/gi, "$1").normalize("NFC")]
  .map((one) => ({ ø: "o", Ø: "O", ł: "l", Ł: "L", đ: "d", Đ: "D", ı: "i" })[one] || one).join("");
const MARKS = "[\\u0640\\u064b-\\u065f\\u0670]*";
const letterPattern = (one) => (/[اأإآٱ]/.test(one) ? `[اأإآٱ][\u0653-\u0655]*${MARKS}` : /\p{Script=Arabic}/u.test(one) ? `${escapeRegExp(one)}${MARKS}` : /[a-z]/i.test(one) ? `[${one}${MARKED.get(one) || ""}][\u0300-\u036f]*` : escapeRegExp(one));
/** Written without spaces, or with endings joined on, so a name there has no edge to look for. */
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
const JOINED_ENDINGS = /[\p{Script=Hangul}\p{Script=Telugu}\p{Script=Tamil}\p{Script=Kannada}\p{Script=Malayalam}]/u;
/** Two-letter names that are also words. At the start of a sentence the capital says nothing. */
const SHORT_WORDS = new Set("am an as at be by do go he hi if in is it me my no of oh ok on or so to up us we".split(" "));

/** @param {string} name @param {boolean} short a two-letter part, which counts only with its capital */
function namePattern(name, short) {
  const forms = short && /[a-z]/i.test(name) ? [...new Set([name[0].toUpperCase() + name.slice(1).toLowerCase(), name.toUpperCase()])] : [...new Set([name, name.normalize("NFD")])];
  // "Jo In" is not the word "join": only a long name may be run together.
  const space = NO_SPACES.test(name) || name.length > 7 ? "[\\s_.-]{0,3}" : "[\\s_.-]{1,3}";
  const said = forms.map((form) => [...form].map((one) => (one === " " ? space : letterPattern(one))).join("")).join("|");
  // "and", "for" and "with" are joined on in Arabic, as "ने" and "को" may be in Hindi.
  const before = NO_SPACES.test(name) ? "" : /\p{Script=Arabic}/u.test(name) ? "(?<=(?<![\\p{L}\\p{M}])[وفبلك]{0,2})" : "(?<![\\p{L}\\p{M}])";
  const after = NO_SPACES.test(name) || (JOINED_ENDINGS.test(name) && (name.length > 2 || /\p{Script=Hangul}/u.test(name))) ? "" : /\p{Script=Devanagari}/u.test(name) ? "(?=(?:ने|को|का|के|की|से|में|पर)?(?![\\p{L}\\p{M}]))" : "(?=s?(?![\\p{L}\\p{M}]))";
  return new RegExp(`${before}(?:${said})${after}`, short ? "gu" : "giu");
}

/**
 * Full names first, then each word of a name, longest first.
 * @param {unknown} names
 * @returns {{ name: string, re: RegExp, short: boolean }[]}
 */
function nameVariants(names) {
  const seen = new Map();
  for (const raw of Array.isArray(names) ? names : []) {
    const full = String(raw || "").trim().replace(/\s+/g, " ");
    if (full.length < 2) continue;
    seen.set(full.toLowerCase(), { name: full, short: false });
    for (const part of full.split(/[\s.'’-]+/)) {
      if (part.length < 2 || seen.has(part.toLowerCase())) continue;
      seen.set(part.toLowerCase(), { name: part, short: part.length === 2 });
    }
  }
  return [...seen.values()].sort((a, b) => b.name.length - a.name.length).map((one) => ({ ...one, re: namePattern(plainLetters(one.name), one.short) }));
}

function replaceNames(text, names, put) {
  let out = String(text || "");
  for (const { name, re, short } of nameVariants(names)) {
    out = out.replace(re, (m, ...rest) => {
      const [at, all] = rest.slice(-2);
      return short && SHORT_WORDS.has(m.toLowerCase()) && /(?:^|[.!?\n])\s*$/.test(all.slice(Math.max(0, at - 6), at)) ? m : put(name, m, at, all);
    });
  }
  return out;
}

/** Whether a text holds anybody's name, in any of the ways that would be hidden. */
export function saysName(text, names) {
  let found = false;
  replaceNames(text, names, () => { found = true; return " "; });
  return found;
}

/** Nine digits or more in any script, with the marks people put in a phone number. Not an amount with its sign or commas. */
const VOICE_PHONE_RE = /(?<!\p{Nd}|\p{Nd}[.,]|\p{Sc}\s?)\+?\p{Nd}[\p{Nd}\s().-]{7,}\p{Nd}/gu;
const ISO_DAY_RE = /((?<!\p{Nd})(?:19|20)\d\d-\d\d-\d\d(?!\p{Nd}))/u;
const MONTH_RE = /^(?:april|may|june|july|august)$/i;

/**
 * One line of a short spoken answer, on its way to the voice service, which says it aloud. Its amounts and dates go, as
 * the member is there to hear them. Names of people in the household, emails, phone and account numbers do not.
 * Given before "₹500" becomes "500 rupees": the sign is what tells an amount from a phone number.
 * @param {string} text @param {string[]} names @param {Map<string, string>} [met] who was met in the lines before
 */
export function wordsForVoice(text, names, met = new Map()) {
  // "Zubaida" and "Zubaida Trial" are the same person.
  const someone = (name, found, at, all) => {
    if (MONTH_RE.test(found) && (/^,?\s+\d/.test(all.slice(at + found.length)) || /\d\s+$/.test(all.slice(Math.max(0, at - 4), at)))) return found;
    const who = (names.find((one) => String(one).toLowerCase().includes(name.toLowerCase())) || name).toLowerCase();
    if (!met.has(who)) met.set(who, met.size ? "another person" : "one person");
    return met.get(who);
  };
  const shown = String(text || "").replace(/[\u00ad\u200b-\u200f\u2060\ufeff]/g, "").replace(/[\uff01-\uff5e]/g, (one) => one.normalize("NFKC"));
  return replaceNames(wholeIn(shown), names, someone).replace(SECRETISH_RE, "a code").replace(URL_RE, "a link")
    // A date beside a count is not a phone number.
    .split(ISO_DAY_RE).map((part, i) => (i % 2 ? part : part.replace(VOICE_PHONE_RE, (m) => (m.replace(/\P{Nd}/gu, "").length >= PHONE_MIN_DIGITS ? "a private number" : m)))).join("")
    .replace(/\[redacted-(?:email|mailto)\]/g, "an email address").replace(/\[redacted-account\]/g, "an account number");
}

/**
 * The names to hide for a household: each person's own and, for whoever saved none, the start of their email, which is
 * what the app shows for them, with its first part.
 * @param {({ name?: string | null, email?: string | null } | null | undefined)[]} members
 */
export function householdNames(members) {
  return (members || []).flatMap((one) => {
    if (one?.name) return [one.name];
    const shown = String(one?.email || "").split("@")[0], first = shown.split(/[^\p{L}\p{M}]+/u).find((part) => part.length > 2);
    return [...new Set([shown, first])].filter(Boolean);
  });
}

function createCloaker({ amountsNeeded = true } = {}) {
  /** @type {Map<string, string>} */
  const map = new Map();
  /** @type {Map<string, string>} */
  const nameTokens = new Map();
  let amounts = 0;
  let people = 0;
  const putAmount = (value) => {
    const token = `⟦L${++amounts}⟧`;
    map.set(token, value);
    return token;
  };
  const putName = (canonical) => {
    const key = canonical.toLowerCase();
    if (!nameTokens.has(key)) {
      const token = `⟦P${++people}⟧`;
      nameTokens.set(key, token);
      map.set(token, canonical);
    }
    return nameTokens.get(key);
  };

  /** Amounts said in words, with the digits that belong to them: "5 लाख पचास हज़ार". */
  const wordsIn = (text, spending) => {
    const keeps = (piece) => dateOrCount(text, piece.start, piece.end);
    let out = "";
    let at = 0;
    for (const { start, end } of amountsInWords(text, { keeps, aboutMoney: spending })) {
      if (start < at) continue;
      out += text.slice(at, start) + putAmount(text.slice(start, end));
      at = end;
    }
    return out + text.slice(at);
  };

  const amountsIn = (text, spending = false) =>
    wordsIn(String(text || "").replace(CHART_VALUE_RE, (_m, before, value) => before + putAmount(value)).replace(FRACTION_RE, (m) => putAmount(m)), spending)
      .replace(CURRENCY_RE, (m) => putAmount(m))
      .replace(AFTER_RE, (m) => putAmount(m))
      .replace(SCALED_RE, (m) => (/^401k$/i.test(m) ? m : putAmount(m))) // A 401k is an account.
      .replace(OTHER_DIGITS_RE, (m, at, all) => {
        const end = at + m.length;
        return dateOrCount(all, at, end) && !(YEAR_RE.test(plainDigits(m)) && yearIsMoney(all, at, end, spending)) ? m : putAmount(m);
      })
      .replace(GROUPED_RE, (m) => putAmount(m))
      .replace(/(?<![\w.])-?\d+(?:\.\d+)?(?=\s*%|\s*USD|\s*INR|\s*turns?\b)/gi, (m) => putAmount(m));

  /** `spending`: the person's own words about money, where a small number is an amount too unless it is a day or a count. `smallLater`: `hideAll` looks at those. */
  const bareNumbersIn = (text, spending, smallLater) =>
    String(text || "").replace(BARE_NUMBER_RE, (m, at, all) => {
      const digits = m.replace(/^-/, "");
      const start = at + m.length - digits.length;
      // "10-15 thousand": the 15 thousand is hidden already.
      if (/^\s{0,2}[-–—/]\s{0,2}⟦L/.test(all.slice(at + m.length, at + m.length + 8))) return putAmount(m);
      if (YEAR_RE.test(digits)) return yearIsMoney(all, start, at + m.length, spending) ? putAmount(m) : m;
      if (digits.includes(".") || digits.length > 2) return dateOrCount(all, start, at + m.length, { datesOnly: true }) ? m : putAmount(m);
      return spending && !smallLater && !dateOrCount(all, start, at + m.length) ? putAmount(m) : m;
    });

  /** The last look: digits joined to letters or a full stop, "rent2500" and "no.98765", which the patterns above step over. */
  const leftIn = (text, spending) =>
    text.replace(LEFT_DIGITS_RE, (m, at, all) => {
      if (m[0] === "⟦") return m;
      const end = at + m.length;
      const plain = plainDigits(m);
      if (/^\d{4}\.\d{1,2}\.\d{1,2}$/.test(plain) || /^(?:20[123]\d,)+20[123]\d$/.test(plain) || dateOrCount(all, at, end, { datesOnly: true })) return m;
      if (!YEAR_RE.test(plain)) return putAmount(m);
      const joined = /[\p{L}\p{M}_]/u.test(`${all[at - 1] || ""}${all[end] || ""}`);
      return (joined ? yearInWord(all, at, end) : !yearIsMoney(all, at, end, spending)) ? m : putAmount(m);
    });
  const joinedPhonesIn = (text) =>
    text.replace(JOINED_PHONE_RE, (m) => (m.replace(/\D/g, "").length >= PHONE_MIN_DIGITS && !/\d{4}-\d{2}-\d{2}/.test(m) ? "[redacted-phone]" : m));

  /** Emails go first, whole. Then amounts before other PII so money is never taken for a phone number. */
  const cloak = (text, names, spending = false, smallLater = false) =>
    leftIn(bareNumbersIn(replaceNames(joinedPhonesIn(redactPiiForExternalLlm(amountsIn(wholeIn(text), spending))), names, putName), spending, smallLater), spending);

  /** Every number that is left and is not surely a date or a count. `unclear`: one may be either, so the text is not to go. */
  const hideAll = (text) => {
    const { hide, unclear } = numbersToHide(text);
    let out = "", at = 0;
    for (const { start, end } of hide) {
      if (start < at) continue;
      out += text.slice(at, start) + putAmount(text.slice(start, end));
      at = end;
    }
    return { text: out + text.slice(at), unclear };
  };

  /** The model's words, with links taken out first so that no amount or name is ever put inside an address. */
  const restore = (s) => {
    let restored = withoutLinks(s);
    if (!restored.trim()) return "";
    let replaced = 0;

    // Inside mermaid fences, restore as plain numbers so charts can render.
    restored = restored.replace(/```([a-zA-Z0-9_-]*)[ \t]*\n?([\s\S]*?)```/g, (full, lang, body) => {
      const langLc = String(lang || "").toLowerCase();
      const isMermaid =
        langLc === "mermaid" ||
        (!langLc &&
          /^(pie|flowchart|graph|sequenceDiagram|xychart)/i.test(String(body || "").trim()));
      if (!isMermaid) return full;
      let next = String(body || "");
      for (const [token, value] of map) {
        if (!next.includes(token)) continue;
        next = next.split(token).join(plainNumberFromCloakedValue(value));
        replaced += 1;
      }
      const tag = langLc || "mermaid";
      return `\`\`\`${tag}\n${next.replace(/\n$/, "")}\n\`\`\``;
    });

    for (const [token, value] of map) {
      if (!restored.includes(token)) continue;
      restored = restored.split(token).join(value);
      if (token.startsWith("⟦L")) replaced += 1;
    }
    // Incomplete restore or context amounts dropped entirely → caller keeps grounded.
    if (map.size && /⟦[LP]\d+⟧/.test(restored)) return "";
    // An amount written out by the model itself is made up: the real ones never left this server.
    if (requiredAmounts > 0 && replaced === 0 && (amountsNeeded || writesMoney(restored))) return "";
    return restored;
  };

  let requiredAmounts = 0;
  const requireAmountsSoFar = () => {
    requiredAmounts = amounts;
  };

  return { amountsIn, cloak, hideAll, restore, requireAmountsSoFar };
}

/**
 * Amounts only; callers sending text off-box should use prepareOutboundLlmPayload.
 * @param {string} text
 * @returns {{ text: string, restore: (s: string) => string }}
 */
export function cloakLedgerFactsForLlm(text) {
  const cloaker = createCloaker();
  const out = cloaker.amountsIn(text);
  cloaker.requireAmountsSoFar();
  return { text: out, restore: cloaker.restore };
}

/**
 * Everything sent to an outside model passes through here: PII redacted, amounts
 * and household names swapped for ⟦Ln⟧ / ⟦Pn⟧ tokens that only this server can restore.
 * `amountsNeeded: false` is for questions that may have nothing to do with the amounts in the facts.
 * A small bare number in the message is hidden when the message is about spending; `change` says that it is.
 * `strict` hides every number in the message, in digits or in letters, that is not surely a date or a count. When one
 * may be either, `unclear` is true and the message comes back empty: it must not be sent.
 * @param {{ userMessage?: string, grounded?: string, names?: string[], amountsNeeded?: boolean, change?: boolean, strict?: boolean }} params
 */
export function prepareOutboundLlmPayload({ userMessage = "", grounded = "", names = [], amountsNeeded = true, change = false, strict = false } = {}) {
  const cloaker = createCloaker({ amountsNeeded });
  // Cut first: more than this is never sent, and hiding details in it would only take time.
  const safeGrounded = cloaker.cloak(String(grounded || "").slice(0, 16_000), names);
  cloaker.requireAmountsSoFar();
  const asked = String(userMessage || "").slice(0, 4000);
  const cloaked = cloaker.cloak(asked, names, change || aboutMoney(asked), strict);
  const { text: safeUser, unclear } = strict ? cloaker.hideAll(cloaked) : { text: cloaked, unclear: false };
  return {
    userMessage: unclear ? "" : safeUser.slice(0, 2000),
    unclear,
    grounded: safeGrounded.slice(0, 4000),
    restore: cloaker.restore,
  };
}
