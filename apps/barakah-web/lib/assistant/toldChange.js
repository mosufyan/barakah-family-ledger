/**
 * Changes told as something that happened: "gave 200 at the mosque after jummah", "I gave Shafiq another 300", "the shoes
 * were 4 lakh, no sorry 400". Each comes back in the words the card is read from. A question is never one of these.
 * Pure text work: nothing is saved here, and nothing is sent anywhere.
 */
import { openWallets } from "../../src/daily/book.js";
import { walletsNamed } from "./walletSaid.js";
import { digitsFromSpokenNumbers } from "./writeParse.js";

const AMOUNT = String.raw`(?:\p{Sc}|rs\.?)?\s?\d[\d,.]*\d?(?:\s?(?:k|thousand|lakhs?|lacs?)\b)?(?:\s(?:rupees?|rs|dollars?|bucks|quid|pounds?|euros?|ri[ya]+ls?|taka|dirhams?|dinars?|usd|inr|gbp|eur|qar|sar|aed|bdt|pkr)\b)?`;
const DAY = String.raw`(?:today|yesterday|last night|this (?:morning|afternoon|evening)|on (?:sun|mon|tues|wednes|thurs|fri|satur)day)`;
const ASKS = /\?\s*$|\b(?:how|what|which|when|why|where|who|whose|should|could|would|shall|is it|are we|am i|if)\b/i;
/** Said of a plan, a limit or a rate, "was 500" is no payment. */
const NO_PAYMENT = /\b(?:budgets?|goals?|targets?|limits?|rates?|balances?|income|salar(?:y|ies)|savings?|zakat|nisab|totals?|spending|expenses|net worth|it|that|this|there|they|we|i|not|last one|entry|transaction)\b/i;
const HINDI = { doodh: "milk", dudh: "milk", sabzi: "vegetables", sabji: "vegetables", aur: "and", roti: "bread", chawal: "rice", gosht: "meat", phal: "fruit", kapde: "clothes", kapray: "clothes", dawai: "medicine", dawa: "medicine", kiraya: "rent", rashan: "groceries", ration: "groceries", chai: "tea", khana: "food", bijli: "electricity", pani: "water", kitab: "books", kitaben: "books" };

/** Words said around it that say nothing about the money, and the first of two amounts when they put themselves right. */
export function putRight(message) {
  return String(message || "")
    .replace(/[\s,.!]*\b(?:al ?hamdu ?lill?ah|ma ?sha ?a?llah|subhan ?a?llah|jaza?k ?a?llah(?: khair)?)\b[\s,.!]*/gi, " ").replace(/^\s+|\s+$/g, "")
    .replace(/(?:\p{Sc}\s?)?\d[\d,.]*\d?(?:\s?(?:k|thousand|hundred|lakhs?|lacs?|crores?)\b)?[\s,.;!-]*(?:\b(?:no|oops|sorry|wait|nahi|scratch that|i mean|i meant|make that)\b[\s,.;!-]*){1,4}(?=(?:\p{Sc}\s?)?\d)/giu, "")
    .replace(/\bafter (?:the )?(?:jumm?u?'?ah?|friday)(?: (?:prayers?|namaz|salah))?\b/gi, "on friday");
}

/** What happened, as a request to add it. Anything else comes back as it was. */
export function toldPlainly(message) {
  const text = putRight(message);
  if (!/\d/.test(digitsFromSpokenNumbers(text)) || ASKS.test(text)) return text;
  // "60 fuel, 35 snacks and 110 pharmacy today": each one with its own day, so that they can be added one after another.
  const list = text.match(new RegExp(String.raw`^\W*(?:add|log|record|note|bought|spent|paid|(?:i|we) (?:had|spent|paid|bought|got)) ((?:${AMOUNT} (?:for |on )?(?!(?:and|dollars?|rupees?|pounds?|euros?|quid|bucks|rs|taka|ri[ya]+ls?|dirhams?|dinars?)\b)[\p{L}][\p{L}' ]*?(?:\s*(?:,|&|\+|\band\b)\s*(?:and )?|$|(?= ${DAY}))){2,6})(?: ?(${DAY}))?[\s.!]*$`, "iu"));
  if (list) {
    const parts = list[1].split(/\s*(?:,|&|\+|\band\b)\s*(?=(?:and )?(?:\p{Sc}|rs\.?)?\s?\d)/iu).map((x) => x.replace(/^and /i, "").match(new RegExp(String.raw`^(${AMOUNT}) (?:for |on )?(.+?)\s*$`, "iu"))).filter(Boolean).map((p) => `${p[1].trim()} for ${p[2]}${list[2] ? ` ${list[2]}` : ""}`);
    if (parts.length > 1) return `add ${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
  }
  const made = (thing) => thing.trim().split(/\s+/).map((w) => HINDI[w.toLowerCase()] || w).join(" "), day = (said) => (!said ? "" : /aaj|today/i.test(said) ? " today" : " yesterday");
  let m = text.match(new RegExp(String.raw`^\W*(?:(aaj|kal) )?(${AMOUNT}) (?:ka|ki|ke) (\p{L}[\p{L} ]*?) (?:liy[ae]|li|le liya|kharid[aei]+|dal(?:wa)?ya|bhar(?:wa)?ya|mangwa?ya|khaya|diya)(?: (aaj|kal))?[\s.!]*$`, "iu"));
  if (m) return `add ${m[2].trim()} for ${made(m[3])}${day(m[1] || m[4])}`;
  m = text.match(new RegExp(String.raw`^\W*(?:(?:i|we) )?(?:just )?(?:gave|donated) (${AMOUNT}) (?:at|to|in|for) (?:the |our |my )?(mosque|masjid|charity|sadaqah|madrasah?)\b(.*)$`, "iu"));
  if (m) return `add ${m[1].trim()} for ${m[2]}${m[3]}`;
  // "The shoes yesterday were 400".
  m = text.match(new RegExp(String.raw`^\W*(?:the |my |our |an? )?(\p{L}[\p{L}'& ]{1,30}?)(?: (${DAY}))? (?:was|were|came to) (${AMOUNT})(?: (${DAY}))?[\s.!]*$`, "iu"));
  if (m && !NO_PAYMENT.test(m[1])) return `add ${m[3].trim()} for ${m[1].trim()}${m[2] || m[4] ? ` ${m[2] || m[4]}` : ""}`;
  // "Petrol 55 from cash": a thing, its price and what paid for it.
  m = text.match(new RegExp(String.raw`^\W*(\p{L}[\p{L}'& ]{1,30}?) (${AMOUNT}) (from (?:my |the )?\p{L}[\p{L} ]{1,25})[\s.!]*$`, "iu"));
  if (m && !NO_PAYMENT.test(m[1]) && !/^(?:add|move|transfer|send|sent|put|pay|paid|take|took|got|get|received|income|change|delete|remove|edit|set|show|save|saved|borrowed?|lent|gave|give|spent|bought|withdrew|earned|record|log|note|refund|deposit\w*|shift\w*)\b/i.test(m[1])) return `add ${m[2].trim()} for ${m[1]} ${m[3]}`;
  return text;
}

const PERSON = String.raw`(?!(?:me|us|it|him|her|them|you|back|away|up|out|for|to|the|a|an|my|our|another|over|about|around)\b)(\p{L}[\p{L}']{1,20}(?: (?!another|the|a)\p{L}[\p{L}']{1,20})?)`;
const GAVE = new RegExp(String.raw`^\W*(?:(?:i|we) )?(?:have )?(?:just )?(gave|sent|paid|lent) (?:my |our )?${PERSON} (?:another |back )?(${AMOUNT})\b(.*)$`, "iu"), SENT = new RegExp(String.raw`^\W*(?:(?:i|we) )?(?:have )?(?:just )?(?:sent|gave) (?:another )?(${AMOUNT}) to (?:my |our )?${PERSON}(?= (?:through|via|by|from|using|with|for|on|today|yesterday)\b|[\s.!]*$)(.*)$`, "iu"), CAME = /^\W*move (.+?) from (.+?)((?: (?:today|yesterday|on .+))?)[\s.!]*$/i;
/** Money told as given to a person. */
export const givenTo = (message) => { const text = putRight(message); return !ASKS.test(text) && (GAVE.test(text) || SENT.test(text)); };

/**
 * Money given to a person, or that came back from one. Where a wallet has that person's name, it is a transfer: what they
 * owe grows or falls. Otherwise it was spent.
 * @param {string} text @param {object} book
 */
export function withPerson(text, book) {
  if (ASKS.test(text)) return text;
  const theirs = openWallets(book).filter((w) => w.kind === "other" || w.kind === "debt"), usual = openWallets(book).find((w) => w.id === book.settings.wallet);
  const gave = text.match(GAVE), sent = gave ? null : text.match(SENT);
  if (gave || sent) {
    const [who, amount, rest] = gave ? [gave[2], gave[3], gave[4]] : [sent[2], sent[1], sent[3]], fits = walletsNamed(who, theirs), more = rest.replace(/\b(?:through|via)\b/i, "from");
    if (fits.length === 1) return `move ${amount.trim()} to ${fits[0].name}${more}`;
    if (fits.length || (gave && /^(?:lent|paid)$/i.test(gave[1])) || walletsNamed(who, openWallets(book)).length) return text;
    return `add ${amount.trim()} for ${who}${more}`;
  }
  const came = text.match(CAME);
  if (came && usual && !/\bto\b/i.test(came[2]) && walletsNamed(came[2], theirs).length === 1) return `move ${came[1]} from ${walletsNamed(came[2], theirs)[0].name} to ${usual.name}${came[3]}`;
  return text;
}

/** Something that happened, told without a word such as "add", so that nobody takes it for a question. */
export const tellsChange = (message, plainly) => givenTo(message) || (plainly !== String(message || "").trim() && plainly !== putRight(message) && /^(?:add|move|received|i got|borrowed)\b/i.test(plainly));
