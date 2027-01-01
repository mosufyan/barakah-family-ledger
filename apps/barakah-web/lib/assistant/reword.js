import { AsyncLocalStorage } from "node:async_hooks";
/**
 * A question put in a way the assistant does not know for certain. The words alone, with amounts and names hidden, go to
 * the chat service, which fills in a small form about what is asked (askForm.js). The form is checked (formCheck.js) and
 * worked out here (formAnswer.js): no figure, entry or answer is ever sent, and nothing the service writes is ever shown.
 * Never a change: those need the person's own words.
 */
import { homesOf } from "../../src/homes.js";
import { normalizeState } from "../../src/model.js";
import { readDailyBook } from "../dailyBook.js";
import { logEvent } from "../observability.js";
import { answerAssistantQuestion, isSocialChitchat, looksLikeWriteRequest, readFirst } from "./ask.js";
import { FORM_SCHEMA, INSTRUCTIONS } from "./askForm.js";
import { chatCompletion, chatOrder } from "./chatLlm.js";
import { dayGiven, handleDailyRequest } from "./daily.js";
import { cancelDraft } from "./drafts.js";
import { startsMove } from "./dailyMoves.js";
import { ratesFor } from "./dailyRates.js";
import { answerForm } from "./formAnswer.js";
import { readForm } from "./formCheck.js";
import { MORE } from "./formMore.js";
import { asksNotAdds } from "./goals.js";
import { answerFromGuides } from "./guideAnswers.js";
import { latestYearOfForm } from "./emptyYear.js";
import { ONLY_MONEY } from "./ledgerAnswers.js";
import { gateAssistantWrites } from "./ledgerWrite.js";
import { householdNames, prepareOutboundLlmPayload } from "./llmPrivacy.js";
import { isOffTopic, isOffTopicFor } from "./offTopic.js";
import { parseOwnerRequest } from "./ownerParse.js";
import { isOwnWording } from "./ownWords.js";
import { asksForBudget } from "./planAhead.js";
import { plainQuestion } from "./plainQuestion.js";
import { policyFor } from "./policy.js";
import { recordSaid, withoutGreeting } from "./sameQuestion.js";
import { tellsChange } from "./toldChange.js";
import { CHANGES } from "./unplaced.js";
import { parseWriteRequest } from "./writeParse.js";
import { handleWriteRequest } from "./writeRequest.js";

const ON_SCREEN = "The answer is on the screen.";
const missedCalls = new AsyncLocalStorage();
/**
 * Runs one request and counts the times the service replied but its form was no use. Those answers say
 * `usedLlm: false`, or nothing, yet each was paid for and counts toward the day's AI allowance.
 * @template T @param {() => Promise<T>} run
 * @returns {Promise<{ result: T, missed: number }>}
 */
export async function countingMissed(run) {
  const count = { missed: 0 };
  const result = await missedCalls.run(count, run);
  return { result, missed: count.missed };
}

const [WHO, THING, WHEN] = [
  "(?:i|we|(?:our|my) (?:whole )?family)", "(?!(?:me|us|it|that|this|them|everything|average|too|much)\\b)[\\p{L}][\\p{L}'&-]*(?: (?:and |& )?[\\p{L}][\\p{L}'&-]*)?",
  "(?: (?:today|yesterday|so far|so far this (?:month|year)|(?:this|last) (?:week|month|quarter|year)|(?:in|for|during) (?:the )?(?:last|past) \\d+ (?:days|weeks|months|years)|(?:in|for|during)? ?(?:january|february|march|april|may|june|july|august|september|october|november|december)?(?: ?20\\d\\d)?))?",
];
/** Wordings that can only be read one way, so nobody else need see them. Everything else goes by the form. */
const FAMILIAR = [
  `how much (?:money )?(?:did|have|do) ${WHO} (?:spen[dt]|earn(?:ed)?|sav(?:e|ed)|invest(?:ed)?)`, `how much (?:did|have) ${WHO} (?:spen[dt]|paid|pay|give|given) (?:on|for|to|in) ${THING}`, "(?:what(?:'s| is)|show(?: me)?) my (?:net worth|budget|spending|income|savings)",
  "(?:what(?:'s| is) )?my top (?:\\d+ )?(?:spending )?categor(?:y|ies)", "suggest a (?:monthly )?budget(?: for (?:me|us|our family))?", "how much zakat (?:do (?:i|we) owe|is due|is left)", "summari[sz]e", "how much will (?:i|we) spend next (?:month|year)",
].map((form) => new RegExp(`^${form}${WHEN}[?.!\\s]*$`, "iu"));
export const isFamiliar = (message, today) => [message, plainQuestion(message, today)].some((text) => FAMILIAR.some((form) => form.test(withoutGreeting(text))));

/** Said when it is about their money but there is no way to work it out here. A near answer would pass for the right one. */
export { CHANGES };
const CANT = "I can't work that one out yet. I can add up, compare and forecast spending, income and savings, suggest a budget, plan a goal or a debt, and work out zakat.\nTry “Where can I cut my spending?”, “How much can I save each month?” or “What will I spend next month?”";

/** Words that are only ever about this app, whatever the service made of them. */
const OURS = /\b(?:nisab|zakat|sadaqah|barakah|(?:family|household|our|my) (?:yearly|year|spending|expenses|income|savings|budget|daily|ledger)|what can you (?:\w+ )?do)\b/i;
const TELLS = /^(?:(?:just|i|we)\s+){0,2}(?:paid|spent|bought|earned|received|got paid)\b.*\d/i;
/** Asked to write something down, however politely, and even with a question mark after it. */
const TOLD_TO = /^\W*(?:(?:please|pls|just|ok|okay|hi|hey|salam|and|also|can you|could you|would you|will you|i (?:want|need|would like|'d like) (?:you )?to)\b\W*)*(?:add|log|record|note|jot|write|enter|delete|remove|erase|undo|change|edit|correct|update|rename|move|transfer|shift|mark|borrowed|(?:start|make|create|set|set up|open|begin) (?:me |us )?(?:a |an |my |our |the )?(?:new )?(?:savings? )?(?:goal|target|wallet|pot))\b/i;
/** The same told in other ways, or in other languages: none of it leaves, as the service only reads questions. */
const TOLD_ELSE = /^\W*(?:please )?(?:cancel|wipe|clear|split (?=\S{0,4}\d|it\b|this\b|that\b|the bill\b)\S+|remind me|(?:i|we)(?:'ll| will| am going to| are going to) pay|(?:i |we )?(?:didn'?t|did not) (?:spend|pay|buy))\b(?!.*\?)|\b(?:daalo|dalo|daal do|dal do|jodo|likho|likh do|likh lo|hata do|mita do|bhejo)\b|(?:डालो|डाल दो|जोड़ो|जोड़ दो|लिखो|लिख दो|हटा दो|मिटा दो|ڈالو|ڈال دو|لکھو|لکھ دو|جوڑو|ہٹا دو|مٹا دو)|(?:^|\s)(?:[اأ]ضف|سجل|احذف|ادفع|دفعت|اشتريت|حول)(?=\s)/iu;
/** A question inside what was told: "we got a 5000 bonus, which goal should get it". */
const ASKS_TOO = /\b(?:which|what|how (?:much|many|long|often|far)|when will|should (?:i|we|it|that|get)|(?:can|could|would) (?:i|we|it|that)|is (?:it|that)|are we|am i|will (?:i|we|it|that))\b/i;
/** A request to change something, in words Barakah knows by itself. A question about one is not. */
export function isChange(text, day) {
  if (TOLD_ELSE.test(text)) return true;
  if (TOLD_TO.test(text) && !/^\W*(?:please )?(?:add|write) up\b/i.test(withoutGreeting(text))) return true;
  const told = recordSaid(text);
  if (tellsChange(text, told)) return true;
  if (ASKS_TOO.test(text) && !TELLS.test(text)) return false;
  if (/\?\s*$/.test(text) || asksForBudget(text) === "suggest") return false;
  if (["make", "set", "clear"].includes(asksForBudget(text)) || startsMove(text) || parseOwnerRequest(text) || looksLikeWriteRequest(text)) return true;
  return (TELLS.test(text) || Boolean(parseWriteRequest(text)?.action)) && !asksNotAdds(text, day);
}

/** What is asked back when a question can be read two ways. Barakah's words, never the service's. */
const ASK_BACK = {
  whose: "Do you mean your own money or the whole family's? Ask it again with “my” or “our family” in it.", when: "Which time do you mean? Ask it again with a month, a year or dates in it, such as “last month”.",
  thing: "What should I look at? Ask it again with the category, shop or wallet in it, as it is named in Daily.", amount: "How much is it about? Ask it again with the amount in it.", place: "Which country do you mean? Ask it again with the country in it.",
};

/**
 * @param {{ message: string, said?: string, ledger: any, members?: any[], member: any, policy: any, grokApiKey?: string, llmQuotaAvailable?: boolean,
 *   today?: string, country?: string, app?: string, service?: typeof chatCompletion }} given `said` is what they typed or said themselves, when `message`
 *   is Barakah's own reading of it: only their own words are ever sent
 * @returns {Promise<any>} the answer to the question as the form reads it, or null when the form was no use
 */
export async function askedPlainly(given) {
  const call = { replied: false };
  const found = await readByForm(given, call);
  const count = missedCalls.getStore();
  if (call.replied && !found?.usedLlm && count) count.missed += 1;
  return found;
}

/** What looks back over a time, and so can look back at the year before. */
const YEARLY = new Set(["total", "list", "count", "average", "share", "compare", "trend", "rank"]);

async function readByForm({ message, said = message, ledger, members = [], member, policy, grokApiKey, llmQuotaAvailable = true, today, country = "", app = "", place = "", service = chatCompletion }, call) {
  const clean = policyFor(member, policy);
  if (!clean.enableChatLlm || !llmQuotaAvailable || (service === chatCompletion && !chatOrder(clean, grokApiKey).length)) return null;
  const asked = String(message || "").slice(0, 600);
  const day = dayGiven(today);
  // What is turned down here, and what Barakah wrote itself, is never sent.
  if (!asked.trim() || isSocialChitchat(asked) || isFamiliar(asked, day) || (isOffTopic(asked) && isOffTopicFor(asked, member?.id ? (await readDailyBook(member.id)).book : null)) || isOwnWording(said) || isOwnWording(asked)) return null;
  // Nor is a change: Barakah reads those alone, from the person's own words.
  if (isChange(asked, day) || isChange(said, day)) return null;
  const card = await handleDailyRequest({ message: asked, place, country, today, ledger, member, members, policy: clean });
  // Whatever Barakah makes a card of, or asks "rupees or dollars?" about, never leaves, even when it also asks something.
  const daily = Boolean(card?.draft || card?.pending || card?.change);
  if (daily && !ASKS_TOO.test(asked)) return card;
  const made = daily ? card : await handleWriteRequest({ message: asked, ledger, member, members, policy: clean, today: day });
  if (made?.draft || made?.pending || made?.change) {
    // The usual steps make their own card. This one was only to find out.
    if (made.draft) await cancelDraft({ id: made.draft.id, memberId: member?.id });
    return null;
  }
  // Whoever may not ask, or a household with the assistant off, gets no answer from a form either.
  const quiet = { ...clean, enableChatLlm: false }, gate = gateAssistantWrites({ member, policy: quiet });
  if (!gate.ok || !gate.caps.ask) return null;
  const outbound = prepareOutboundLlmPayload({ userMessage: String(said).slice(0, 600), names: householdNames(members), change: true, strict: true });
  // A number that may be an amount or a date: Barakah answers alone.
  if (outbound.unclear) return null;
  const plainly = (answer, spoken = answer) => ({ answer, spoken, speak: answer, local: true, usedLlm: true });
  let form;
  try {
    const reply = await service({ policy: clean, grokApiKey, schema: FORM_SCHEMA, messages: [{ role: "system", content: `${INSTRUCTIONS}\n\nToday is ${day}.` }, { role: "user", content: outbound.userMessage }] });
    call.replied = true;
    ({ form } = readForm(reply, outbound.userMessage, { today: day, homes: homesOf(normalizeState(ledger)) }));
  } catch {
    return null;
  }
  if (!form) return null;
  // A change its own words did not show, such as "likh do". It is never made from a form.
  if (form.ask === "change") return plainly(CHANGES);
  if (form.ask === "other" && !/⟦L/.test(outbound.userMessage) && !OURS.test(asked)) return plainly(ONLY_MONEY);
  // It could not be placed, though it is about their money: said plainly, never followed by a near answer.
  if (form.ask === "cannot" || form.ask === "other") return plainly(CANT);
  if (form.ask === "unsure") return plainly(ASK_BACK[form.ask_back]);
  let found;
  try {
    const book = member?.id ? (await readDailyBook(member.id)).book : null;
    const known = { book, rates: await ratesFor(book, ledger, day, !book || form.ask === "convert" || Boolean(form.currency)), ledger, members, member, today: day, restore: outbound.restore, app, smart: true };
    found = Object.hasOwn(MORE, form.ask) ? MORE[form.ask](form, known) : answerForm(form, known);
    // No time was said and this year is still empty: the latest year that has it, with its name.
    if (typeof found === "string" && !Object.hasOwn(MORE, form.ask) && YEARLY.has(form.ask)) found = latestYearOfForm(form, found, known, (later) => answerForm(later, known));
  } catch (problem) {
    logEvent("warn", "assistant_form_failed", { ask: form.ask, kind: problem?.name || "" });
    return null;
  }
  if (!found) return null;
  if (typeof found === "string") return plainly(found, ON_SCREEN);
  const usual = await usually(found.read, { ledger, members, member, policy: quiet, today: day, country, app });
  if (!usual) return null;
  return { ...usual, answer: found.head ? `${found.head}\n\n${usual.answer}` : usual.answer, speak: usual.speak || usual.answer, local: true, usedLlm: true };
}

/** Barakah's own question, answered by the steps it takes for anything typed, with nothing left to send. */
async function usually(question, { ledger, members, member, policy, today, country, app }) {
  const guide = answerFromGuides({ message: question, member, app }), first = guide ? {} : await readFirst({ message: question, place: "", country, ledger, members, member, policy, today });
  const found = guide || first.answer || await handleDailyRequest({ message: first.question || question, place: "", country, today, ledger, member, members, policy }) || await answerAssistantQuestion({ message: first.question || question, ledger, members, member, policy, today, country });
  return !found?.answer || found.draft || found.pending || found.answer === ONLY_MONEY || found.answer.startsWith("I may not have understood") ? null : found;
}
