import { householdNames, saysName } from "./llmPrivacy.js";
import { amountsInWords, bareNumbersSaid, fold, isDateWord, isMoneyWord } from "./numberWords.js";

/** One spelling for the ways to write the same letters: wide forms, accents, Arabic vowel marks and alefs, hidden characters. */
const plain = (text) => String(text || "").normalize("NFKC").toLowerCase().normalize("NFD")
  .replace(/[\u0300-\u036f\u064b-\u065f\u0670\u093c\u00ad\u200b-\u200f\u2060\ufeff\u0640]/g, "")
  .replace(/[ٱأإآ]/g, "ا").replace(/[ىی]/g, "ي").replace(/ک/g, "ك").replace(/[ةہھ]/g, "ه").normalize("NFC");
const wordsOf = (text) => text.match(/[\p{L}\p{M}]+/gu) || [];
const NO_SPACES = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;

/** Whether a word is this part of a name, with whatever its language joins on: "وأحمد", "राजने". Longer words may match too: better the screen than a name sent out. */
function holds(word, part) {
  if (word === part) return true;
  if (/\p{Script=Latin}/u.test(part)) return part.length > 1 && word === `${part}s`;
  if (part.length < 2) return false;
  if (!/[\p{Script=Arabic}\p{Script=Hebrew}]/u.test(part)) return word.startsWith(part);
  return part.length > 2 ? word.includes(part) : word.length <= part.length + 2 && (word.startsWith(part) || word.endsWith(part));
}

/** "One" is left out: "which one?" */
const NUMBER = /\b(?:two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|fou?rty|fifty|sixty|seventy|eighty|ninety|hundreds?|thousands?|lakhs?|lacs?|crores?|millions?|billions?|dozens?|half|quarter|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|eleventh|twelfth|(?:thir|four|fif|six|seven|eigh|nine)teenth|twentieth|thirtieth)\b/i;
const DAY = /\b(?:january|february|april|june|july|august|september|october|november|december|jan|feb|apr|jun|jul|aug|sept?|oct|nov|dec|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|ramadan|eid)\b/i;
/** "You may type" and "march on" are not months. */
const MAY_OR_MARCH = /\b(?:in|of|on|by|since|until|till|from|to|this|last|next|early|late|mid)\s+(?:may|march|mar)\b|(?<=\p{L}[\p{L},]*\s)(?:May|March)\b/u;

/** An amount, a count or a day said in words. */
function inWords(text) {
  if (NUMBER.test(text) || DAY.test(text) || MAY_OR_MARCH.test(text) || amountsInWords(text, { aboutMoney: true }).length) return true;
  // Hindi and other numbers in their own letters. "do" and "sat" in latin letters are English words too.
  const own = text.replace(/[a-z]+/gi, ".");
  return [...bareNumbersSaid(own)].some((n) => n !== 1) || wordsOf(own).some((word) => isDateWord(fold(word)));
}

/**
 * Whether an answer holds an amount, a count, a date, or anybody's name. For an app that does not ask for spoken amounts,
 * such an answer stays on the member's screen. For one that does, aloud.js makes the short answer that is said instead.
 * When it is not clear, it is private.
 * @param {string} text
 * @param {{ name?: string, email?: string }[]} [members]
 */
export function tellsPrivate(text, members = []) {
  const given = String(text || "");
  if (/[\p{N}\p{Sc}@]/u.test(given) || inWords(given)) return true;
  const names = householdNames(members);
  if (saysName(given, names)) return true;
  const said = plain(given), words = [...new Set(wordsOf(said))];
  return names.some((name) => wordsOf(plain(name)).some((part) => (NO_SPACES.test(part) ? said.includes(part) : words.some((word) => holds(word, part)))));
}

/**
 * The last look at words that are to be said: a name in letters other than Latin may have an ending joined on, or stand
 * in a text without spaces. Latin names are found before this (wordsForVoice).
 * @param {string} text @param {{ name?: string, email?: string }[]} [members]
 */
export function withoutNames(text, members = []) {
  const parts = householdNames(members).flatMap((name) => wordsOf(plain(name))).filter((part) => !/\p{Script=Latin}/u.test(part));
  if (!parts.length) return text;
  const whole = parts.filter((part) => NO_SPACES.test(part)).sort((a, b) => b.length - a.length);
  const out = whole.reduce((rest, part) => rest.split(part).join(" someone "), String(text).normalize("NFC"));
  return out.replace(/[\p{L}\p{M}]+/gu, (word) => (parts.some((part) => !NO_SPACES.test(part) && holds(plain(word), part)) ? "someone" : word));
}

/** What may stand beside a number that is repeated on its own. "5 May", "5 lakh" and "5 days" are something else. */
const MAY_FOLLOW = new Set("in or for and to as from is right correct".split(" "));
const MAY_LEAD = new Set("that is it was in or and for amount say said mean".split(" "));

/**
 * "Is that 500 rupees or dollars?" only repeats an amount the service itself just heard, so it may ask that aloud.
 * Only a short question counts, and only the very amount the service sent.
 */
export function withoutSaid(text, args = {}) {
  const said = String(text || ""), amount = Number(args?.amount);
  if (!(amount > 0) || said.length > 160 || /\n/.test(said) || !/\?/.test(said)) return said;
  return said.replace(/\p{Sc}?\s?\d[\d,]*(?:\.\d+)?/gu, (one, at) => {
    const number = one.replace(/^[^\d]+/, "").replace(/,+$/, "");
    const before = said.slice(0, at + one.search(/\S/)), after = said.slice(at + one.length);
    if (!/^(?:\d+|\d{1,3}(?:,\d{2,3})*,\d{3})(?:\.\d+)?$/.test(number) || Number(number.replace(/,/g, "")) !== amount) return one;
    if (/[\p{L}\p{M}\p{N}/:.#%+~–—−-]$/u.test(before) || /^(?:[\p{L}\p{M}\p{N}/:#%+~–—−-]|\.\d)/u.test(after)) return one;
    const last = before.match(/([\p{L}\p{M}]+)[\s\p{Sc}]*$/u)?.[1] || "", next = after.match(/^\s*([\p{L}\p{M}]+)/u)?.[1] || "";
    const fits = (word, list) => !word || list.has(word.toLowerCase()) || isMoneyWord(word) || isMoneyWord(word.toLowerCase());
    return fits(last, MAY_LEAD) && fits(next, MAY_FOLLOW) ? " " : one;
  });
}
