/** Which money an amount was said in: "20,000 euros", "£500", "AED 900", "5 lakh". */
import { MONEY } from "../../src/countries.js";

/** A word several countries use means this one, unless the person's own money has the same word. */
const USUAL = { dollar: "USD", buck: "USD", rupee: "INR", pound: "GBP", quid: "GBP", euro: "EUR", dirham: "AED", riyal: "SAR", rial: "OMR", dinar: "KWD", franc: "CHF", yen: "JPY", yuan: "CNY", peso: "MXN", lira: "TRY", krona: "SEK", krone: "NOK" };
/** Codes people type small. Others, such as ALL and TRY, are everyday words, so they count only in capitals. */
const SMALL = new Set(["usd", "inr", "eur", "gbp", "aed", "sar", "pkr", "bdt", "cad", "aud", "sgd", "myr", "qar", "kwd", "omr", "bhd", "jpy", "cny", "chf"]);
const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SCALE = "(?:\\s*(?:k|thousand|lakhs?|lacs?|million|crores?))?";

const names = new Map(), words = new Map(), symbols = new Map();
for (const [code, { name, symbol }] of MONEY) {
  const said = name.toLowerCase();
  names.set(said, code);
  const last = said.split(" ").at(-1);
  words.set(last, [...(words.get(last) || []), code]);
  const sign = symbol.trim();
  if (/^(?:\p{Sc}|\p{Lu}{1,3}\p{Sc})$/u.test(sign)) symbols.set(sign, [...(symbols.get(sign) || []), code]);
}
const FULL = new RegExp(`\\b(${[...names.keys()].filter((x) => x.includes(" ")).sort((a, b) => b.length - a.length).map(escaped).join("|")})(?:s|es)?\\b`, "i");
const WORD = new RegExp(`(?:\\d[\\d,.]*${SCALE}\\s*|\\bin\\s+)(${[...new Set([...words.keys(), ...Object.keys(USUAL)])].sort((a, b) => b.length - a.length).map(escaped).join("|")})(?:s|es)?\\b`, "i");
const SIGN = new RegExp(`(${[...symbols.keys()].sort((a, b) => b.length - a.length).map(escaped).join("|")})\\s*\\d|\\d\\s*(${[...symbols.keys()].sort((a, b) => b.length - a.length).map(escaped).join("|")})`, "u");
const CODE = new RegExp(`\\b([a-z]{3})\\s*\\d|\\d[\\d,.]*${SCALE}\\s*([a-z]{3})\\b`, "gi");
const lastWord = (code) => MONEY.get(code)?.name.toLowerCase().split(" ").at(-1);

/** @param {string} message @param {string} own the money their figures are in @returns {{ code: string, rest: string }} no code when none was said */
export function moneySaid(message, own) {
  const text = String(message || "");
  const found = (match, code) => ({ code, rest: text.replace(match, " ") });
  const full = text.match(FULL);
  if (full) return found(full[0], names.get(full[1].toLowerCase()));
  for (const m of text.matchAll(CODE)) {
    const typed = m[1] || m[2], code = typed.toUpperCase();
    if (MONEY.has(code) && (typed === code || SMALL.has(typed))) return found(typed, code);
  }
  const sign = text.match(SIGN);
  if (sign) {
    const all = symbols.get(sign[1] || sign[2]);
    return { code: all.includes(own) ? own : all.length === 1 ? all[0] : { $: "USD", "₹": "INR", "£": "GBP", "¥": "JPY" }[sign[1] || sign[2]] || "", rest: text };
  }
  if (/\brs\b\.?\s*\d|\d\s*rs\b/i.test(text)) return { code: lastWord(own) === "rupee" ? own : "INR", rest: text };
  const word = text.match(WORD);
  if (word) {
    const plain = word[1].toLowerCase(), all = words.get(plain) || [];
    const code = lastWord(own) === plain ? own : USUAL[plain] || (all.length === 1 ? all[0] : "");
    if (code) return found(new RegExp(`${escaped(word[1])}(?:s|es)?`, "i"), code);
  }
  // Lakhs and crores are said where rupees and taka are.
  if (/\d\s*(?:lakhs?|lacs?|crores?)\b/i.test(text)) return { code: ["INR", "PKR", "BDT", "NPR", "LKR"].includes(own) ? own : "INR", rest: text };
  return { code: "", rest: text };
}

/** "150 pounds a month" is "150 a month": the amount alone, once its money is known. */
const AFTER = new RegExp(`(\\d[\\d,.]*${SCALE})\\s*(?:${[...names.keys(), ...words.keys(), ...Object.keys(USUAL), ...SMALL].filter((x) => /^[a-z ]+$/.test(x)).sort((a, b) => b.length - a.length).map(escaped).join("|")})(?:s|es)?\\b`, "gi");
export const withoutMoneyWords = (text) => String(text || "").replace(AFTER, "$1");
