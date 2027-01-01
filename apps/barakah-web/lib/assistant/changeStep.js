/** A change told in everyday words: read on this server, against the person's own Daily, and answered with a card or one short question. */
import { readDailyBook } from "../dailyBook.js";
import { beforeCard, cardHeld } from "./cardCheck.js";
import { dayGiven, handleDailyRequest, proposeDailyDraft } from "./daily.js";
import { readChangeSaid, whereElse } from "./changeSaid.js";
import { plainNames } from "./cardTools.js";
import { inEverydayEnglish } from "./everydayWords.js";
import { isOwnWording } from "./ownWords.js";
import { gateAssistantWrites } from "./ledgerWrite.js";
import { CHANGES } from "./unplaced.js";
import { CHANGES_OFF, changesOn } from "../../src/assistant/changes.js";

/** For the family's own page, which has its own steps and its own rules on who may change it. */
const FAMILYS = /\b(?:(?:to|on|in|into|from) (?:the |our )?(?:family|household)(?! (?:trip|dinner|lunch|holiday|car|doctor|meal))|yearly page|fixed (?:costs?|expenses?)|zakat page)\b/i;

/** @returns {Promise<null | { read: object | null, where: string }>} what was told, or null when it is no change that is known here */
export async function changeTold({ message, member, members = [], ledger, policy, today }) {
  if (!member?.id || !message.trim() || message.length > 500 || FAMILYS.test(message) || isOwnWording(message)) return null;
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok || !gate.caps.ask) return null;
  const { book } = await readDailyBook(member.id);
  if (!book?.wallets.length) return null;
  const plain = plainNames(message, book), real = message;
  return plain.back(await toldIn({ message: plain.text, real, book: plain.book, member, members, ledger, policy, today, back: plain.back }));
}
async function toldIn({ message, real, book, member, members, ledger, policy, today, back }) {
  const known = { book, today: dayGiven(today) }, where = whereElse(inEverydayEnglish(message).text, book);
  if (where) return { read: null, where };
  // What is no payment, or has a word that is not certain, is asked about before anything is read.
  const first = beforeCard(message, known);
  if (first.ask) return { read: { ...first, found: true }, where: "" };
  // What a wallet holds or is worth now: the steps that know its value answer, and nothing is sent anywhere.
  const worth = first.value ? await handleDailyRequest({ message: back(first.text), today, ledger, member, members, policy }) : null;
  if (worth) return { read: { found: true, answered: worth }, where: "" };
  if (first.entry) return { read: { action: "add", payload: first.entry }, where: "", said: real };
  const read = readChangeSaid(first.text, known);
  if (read?.action !== "add") return read ? { read, where, said: first.text } : null;
  const held = cardHeld(first.text, read.payload, known);
  return { said: first.text, read: held.ask ? { ...held, found: true } : { ...read, payload: held.entry, note: [held.say, read.note].filter(Boolean).join(" ") }, where };
}

const quick = (answer, spoken, more = {}) => ({ answer, spoken, local: true, usedLlm: false, change: true, ...more });
/** The usual steps already made a card, or asked something that fits what was said. */
export const settled = (found) => Boolean(found && (found.draft || found.pending || found.choices?.length || (found.change && !found.answer.startsWith(CHANGES))));

/** Every word was used, or the entries it can mean were found: nothing the usual steps read is surer. */
export const sure = (told) => Boolean(told && (told.where || told.read.action || told.read.found));

/** @returns {Promise<object | null>} the card, the question, or where it is done */
export async function answerTold(told, { member, policy, today }) {
  if (!told) return null;
  if (told.where) return quick(told.where, "That is not done from here. Where to do it is on their screen.");
  const { read } = told;
  if (read.answered) return { ...read.answered, change: true };
  if (!changesOn()) return quick(CHANGES_OFF, CHANGES_OFF);
  if (read.ask) return quick(read.ask, "Something is missing for that change. The question is on their screen.", read.choices?.length ? { choices: read.choices } : {});
  const proposed = await proposeDailyDraft({ member, policy, intent: { action: `daily_txn_${read.action}`, payload: read.payload }, said: told.said, today });
  if (proposed.ask) return quick(proposed.message, "Something in that change is not certain. The question is on their screen.", proposed.choices.length ? { choices: proposed.choices } : {});
  if (!proposed.ok) return quick(proposed.message, proposed.message);
  return quick(`${proposed.draft.preview}.${[read.note, proposed.say].filter(Boolean).map((x) => ` ${x}`).join("")} Check the card, then tap Confirm to save it. Nothing is saved until you do.`,
    `A card to ${read.action === "edit" ? "change" : read.action} this in their Daily is on the screen. Ask them to check it and tap Confirm.`, { draft: proposed.draft });
}
