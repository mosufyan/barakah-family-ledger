/** A question read by plainForm.js and worked out by the same steps a form of the AI service is. All of it on this server. */
import { homesOf } from "../../src/homes.js";
import { normalizeState } from "../../src/model.js";
import { listLedgerYearIds } from "./ledgerTools.js";
import { readDailyBook } from "../dailyBook.js";
import { logEvent } from "../observability.js";
import { ANOTHERS, dayGiven } from "./daily.js";
import { answerForm } from "./formAnswer.js";
import { MORE } from "./formMore.js";
import { familyFigures, ownFigures } from "./formFigures.js";
import { gateAssistantWrites } from "./ledgerWrite.js";
import { aboutTheirs, readPlainForm } from "./plainForm.js";
import { ratesFor } from "./dailyRates.js";

/** Said when a message asks two things and only the first is answered. */
export const onlyFirst = (left) => `_I answer one question at a time. This leaves out “${left}”. Please ask that by itself._`;

/** @returns {Promise<{ answer: string, spoken: string, speak: string, local: true, usedLlm: false } | null>} null when a word of the question has no place in a form */
export async function answerHere({ message, member, members = [], ledger, policy, today, app = "" }) {
  if (!member?.id || message.length > 400) return null;
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok || !gate.caps.ask) return null;
  const day = dayGiven(today), { book } = await readDailyBook(member.id), started = Boolean(book?.wallets.length);
  const kept = normalizeState(ledger), homes = homesOf(kept), rates = await ratesFor(started ? book : null, ledger, day, !started);
  const own = started ? ownFigures(book, rates, day) : null, familys = listLedgerYearIds(ledger).length ? familyFigures(ledger, day) : null;
  const ours = /\b(?:we|our|ours|us|family|household)\b/i.test(message);
  for (const figures of ours ? [familys, own] : [own, familys]) {
    if (!figures) continue;
    const read = readPlainForm(message, { today: day, figures, homes });
    if (!read) continue;
    try {
      const known = { book, rates, ledger, members, member, today: day, restore: read.restore, app, smart: Boolean(member.smartAnswers) }, found = Object.hasOwn(MORE, read.form.ask) ? MORE[read.form.ask](read.form, known) : answerForm(read.form, known);
      // "Last petrol, when and how much": the day and the amount are both in a list of payments.
      if (["last", "list"].includes(read.form.ask) && /^(?:when|how much|when and how much|how much and when)\W*$/i.test(read.left || "")) read.left = "";
      if (typeof found === "string" && !/^I (?:can't|couldn't) /.test(found)) return { answer: read.left ? `${found}\n\n${onlyFirst(read.left)}` : found, left: read.left || "", spoken: "The answer is on their screen.", speak: found, local: true, usedLlm: false, plan: Boolean(read.plan), ask: read.form.ask, sure: Boolean(read.sure) || ["afford", "bills", "people", "advice"].includes(read.form.ask) || (Boolean(read.form.when.period) && ["gain", "balance", "goal"].includes(read.form.ask)) || Boolean(read.form.days || read.form.flow || read.form.often || read.form.within), since: Boolean(read.form.when.from && !read.form.when.to) };
    } catch (problem) {
      logEvent("warn", "assistant_plain_form_failed", { ask: read.form.ask, kind: problem?.name || "" });
    }
    return null;
  }
  return null;
}

/** Somebody else's own money: said to be private, with no figure of the family's beside it. A wallet or a note of the person's own that has that name is theirs to ask about. */
export async function theirMoney({ message, member, members = [] }) {
  const said = String(message || "").replace(/[‘’]/g, "'"), mine = String(member?.name || "").toLowerCase().split(" ")[0];
  const names = members.filter((m) => m.id !== member?.id).map((m) => String(m.name || "").split(" ")[0]).filter((n) => n && n.toLowerCase() !== mine);
  if (!member?.id || said.length > 400 || !aboutTheirs(said, names)) return null;
  const { book } = await readDailyBook(member.id), owner = said.match(/\b(\p{L}+)'s\b/u)?.[1]?.toLowerCase();
  if (owner && book?.wallets.some((w) => w.name.toLowerCase().includes(owner))) return null;
  return { answer: ANOTHERS, spoken: "Each person's Daily is private to them. Family has the household's totals.", speak: ANOTHERS, local: true, usedLlm: false };
}
