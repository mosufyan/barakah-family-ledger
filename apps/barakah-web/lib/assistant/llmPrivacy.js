/**
 * Minimize household data leaving the server for third-party chat models.
 * - Strip emails / phones / mailto / obvious secrets
 * - Replace currency and large numeric facts with reversible placeholders
 * so phrasing can stay useful without shipping raw ledger amounts.
 */

import { MONEY } from "../../src/countries.js";
import { aboutMoney, dateOrCount, yearIsAmount } from "./bareNumbers.js";
import { amountsInWords, hasSmallMoney, plainDigits } from "./numberWords.js";

// Every repeat has an end, so that a long odd text cannot keep the server busy.
const EMAIL_RE = /[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{1,253}\.[a-zA-Z]{2,24}\b/g;
// Not the tail of an amount such as "₹2,87,650.00 (26.4%)".
const PHONE_RE = /(?<![\w,.$₹])\+?\d[\d\s().-]{7,}\d/g;
const PHONE_MIN_DIGITS = 9;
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

/**
 * @param {string} text
 */
export function redactPiiForExternalLlm(text) {
  return String(text || "")
    .replace(MAILTO_RE, "[redacted-mailto]")
    .replace(EMAIL_RE, "[redacted-email]")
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
const NAME_PART_MIN = 3;
const NAMED_RE = /"(?:description|new_description|category|person)"\s{0,20}:\s{0,20}"(?:[^"\\]|\\.){0,1000}"/g;

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Full names first, then each word of a name, longest first.
 * @param {unknown} names
 */
function nameVariants(names) {
  const seen = new Map();
  for (const raw of Array.isArray(names) ? names : []) {
    const full = String(raw || "").trim().replace(/\s+/g, " ");
    if (full.length < 2) continue;
    seen.set(full.toLowerCase(), full);
    for (const part of full.split(" ")) {
      if (part.length >= NAME_PART_MIN && !seen.has(part.toLowerCase())) {
        seen.set(part.toLowerCase(), part);
      }
    }
  }
  return [...seen.values()].sort((a, b) => b.length - a.length);
}

function createCloaker({ amountsNeeded = true } = {}) {
  /** @type {Map<string, string>} */
  const map = new Map();
  /** @type {Map<string, string>} */
  const nameTokens = new Map();
  let amounts = 0;
  let people = 0;
  /** What a token stands for, where the words around it had a say. @type {Map<string, () => number | null>} */
  const numbers = new Map();
  const putAmount = (value, number) => {
    const token = `⟦L${++amounts}⟧`;
    map.set(token, value);
    if (number) numbers.set(token, number);
    return token;
  };
  const numberOf = (token) => (numbers.has(token) ? numbers.get(token)() : amountNumber(map.get(token)));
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
    for (const { start, end, value } of amountsInWords(text, { keeps, aboutMoney: spending })) {
      if (start < at) continue;
      out += text.slice(at, start) + putAmount(text.slice(start, end), value);
      at = end;
    }
    return out + text.slice(at);
  };

  const amountsIn = (text, spending = false) =>
    wordsIn(String(text || "").replace(CHART_VALUE_RE, (_m, before, value) => before + putAmount(value)).replace(FRACTION_RE, (m) => putAmount(m, () => null)), spending)
      .replace(CURRENCY_RE, (m) => putAmount(m))
      .replace(AFTER_RE, (m) => putAmount(m))
      .replace(SCALED_RE, (m) => (/^401k$/i.test(m) ? m : putAmount(m))) // A 401k is an account.
      .replace(OTHER_DIGITS_RE, (m, at, all) => (dateOrCount(all, at, at + m.length) ? m : putAmount(m)))
      .replace(GROUPED_RE, (m) => putAmount(m))
      .replace(/(?<![\w.])-?\d+(?:\.\d+)?(?=\s*%|\s*USD|\s*INR|\s*turns?\b)/gi, (m) => putAmount(m));

  /** `spending`: the person's own words about money, where a small number is an amount too unless it is a day or a count. */
  const bareNumbersIn = (text, spending) =>
    String(text || "").replace(BARE_NUMBER_RE, (m, at, all) => {
      const digits = m.replace(/^-/, "");
      const start = at + m.length - digits.length;
      // "10-15 thousand": the 15 thousand is hidden already.
      if (/^\s{0,2}[-–—/]\s{0,2}⟦L/.test(all.slice(at + m.length, at + m.length + 8))) return putAmount(m);
      if (YEAR_RE.test(digits)) return spending && yearIsAmount(all, start, at + m.length) ? putAmount(m) : m;
      if (digits.includes(".") || digits.length > 2) return dateOrCount(all, start, at + m.length, { datesOnly: true }) ? m : putAmount(m);
      return spending && !dateOrCount(all, start, at + m.length) ? putAmount(m) : m;
    });

  const namesIn = (text, names) => {
    let out = String(text || "");
    for (const name of nameVariants(names)) {
      const re = new RegExp(`(?<![\\p{L}\\p{N}_])${escapeRegExp(name)}(?![\\p{L}\\p{N}_])`, "giu");
      out = out.replace(re, () => putName(name));
    }
    return out;
  };

  /** Amounts before PII so money is never taken for a phone number; names after so emails redact whole. */
  const cloak = (text, names, spending = false) => bareNumbersIn(namesIn(redactPiiForExternalLlm(amountsIn(text, spending)), names), spending);

  const restore = (s) => {
    let restored = String(s || "");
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

  /**
   * For a reply that is JSON: amounts come back as plain numbers, quoted by the model or not.
   * In a name or a category they come back exactly as they were written: "401k" stays "401k".
   */
  const restoreJson = (s) => {
    let text = String(s || "").replace(NAMED_RE, (found) =>
      found.replace(/⟦[LP]\d{1,6}⟧/g, (token) => (map.has(token) ? JSON.stringify(map.get(token)).slice(1, -1) : token)));
    for (const [token, value] of map) {
      if (!text.includes(token)) continue;
      const number = token.startsWith("⟦L") ? numberOf(token) : null;
      const inside = JSON.stringify(number === null ? String(value) : String(number)).slice(1, -1);
      text = text.replace(new RegExp(String.raw`(:\s{0,20})${token}(?=\s{0,20}[,}])`, "g"), (_m, before) => before + (number === null ? `"${inside}"` : inside));
      text = text.split(token).join(inside);
    }
    return text;
  };

  let requiredAmounts = 0;
  const requireAmountsSoFar = () => {
    requiredAmounts = amounts;
  };

  /** Each amount hidden so far: its token, how it was written, and its number or null. */
  const hidden = () => [...map].filter(([token]) => token.startsWith("⟦L")).map(([token, said]) => ({ token, said, number: numberOf(token) }));

  return { amountsIn, cloak, hidden, restore, restoreJson, requireAmountsSoFar };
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
 * @param {{ userMessage?: string, grounded?: string, names?: string[], amountsNeeded?: boolean, change?: boolean }} params
 */
export function prepareOutboundLlmPayload({ userMessage = "", grounded = "", names = [], amountsNeeded = true, change = false } = {}) {
  const cloaker = createCloaker({ amountsNeeded });
  // Cut first: more than this is never sent, and hiding details in it would only take time.
  const safeGrounded = cloaker.cloak(String(grounded || "").slice(0, 16_000), names);
  cloaker.requireAmountsSoFar();
  const asked = String(userMessage || "").slice(0, 4000);
  const safeUser = cloaker.cloak(asked, names, change || aboutMoney(asked));
  return {
    userMessage: safeUser.slice(0, 2000),
    grounded: safeGrounded.slice(0, 4000),
    restore: cloaker.restore,
    restoreJson: cloaker.restoreJson,
    hidden: cloaker.hidden,
  };
}
