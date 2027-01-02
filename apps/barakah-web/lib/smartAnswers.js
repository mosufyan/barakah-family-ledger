/**
 * "Understand me better": a person's own yes to sending most of what they type or say to an AI service, so it
 * is understood better. It is off for
 * everyone until they turn it on themselves; nobody can do that for them. The Barakah admin's "Smart answers" must be
 * on for the household as well, and that is a separate check: `member.smartAnswers` is only the person's own yes.
 */
import { CHAT_PROVIDERS } from "./assistant/policy.js";
import { household, sql } from "./db.js";

/** Every service a question may go to. The notice names them all. */
const SERVICES = { grok: { name: "Grok", by: "xAI" }, claude: { name: "Claude", by: "Anthropic" } };

/**
 * The notice people say yes to. Changed words need the next number here (tests/smartAnswers.test.js holds the two
 * together), and a new service changes the version by itself. Either way everyone is asked again.
 */
const NOTICE_NUMBER = 2;
export const NOTICE_VERSION = [NOTICE_NUMBER, ...CHAT_PROVIDERS].join("-");

/** Icons are the names both apps draw. The website and the iPhone app show these words as they come. */
export const NOTICE = {
  title: "Understand me better",
  about: "Barakah does not know every way to ask a question. If you turn this on, an AI service can help it understand yours. Barakah still works out the answer itself.",
  parts: [
    { id: "sent", icon: "chat", color: "#3D7A9A", title: "What is sent", words: "Most of what you type or say to the assistant, and today's date. A change Barakah recognises, such as a purchase to add, is not sent." },
    { id: "hidden", icon: "shield", color: "#1F8F78", title: "What is hidden first", words: "Amounts, and the names of the people in your household. Email addresses and phone numbers too." },
    { id: "typed", icon: "pencil", color: "#A97418", title: "What goes as you typed it", words: "The rest of your words, such as shop names and the names of other people. Leave out what you do not want to share." },
    { id: "never", icon: "lock.fill", color: "#E0664C", title: "What this never sends", words: "Your transactions, balances, totals and answers. Barakah works those out itself. Answers said aloud are different: see the last part." },
    { id: "service", icon: "sparkles", color: "#8C6BB8", title: "Which service", words: "Grok, made by xAI, or Claude, made by Anthropic. The Barakah admin chooses which one, and whether the other is the backup." },
    { id: "choice", icon: "person", color: "#5F9A46", title: "It is your choice", words: "This is optional, and only for you. Nobody can turn it on for you, and your household is not told. You can turn it off at any time." },
    { id: "aloud", icon: "mic", color: "#C75F93", title: "Asking aloud is separate", words: "When you ask aloud or have a live call, what you say goes to Grok's voice service, made by xAI. So does the short answer, with its amounts, so that it can be said. The names of people in your household are left out of that answer. This is so whether the setting above is on or off." },
  ],
};

/** Whether this member's row holds a yes to the notice as it is now. Anything unexpected is a no. */
export function saidYes(row) {
  const at = row?.smart_answers_at;
  if (!(at instanceof Date) && typeof at !== "string") return false;
  return Number.isFinite(new Date(at).getTime()) && row.smart_answers_notice === NOTICE_VERSION;
}

/**
 * The services in use now, first to last: the Barakah admin's choice, then the backup if that is on.
 * @param {{ chatProvider: string, chatFallbackEnabled: boolean }} policy
 * @param {Record<string, boolean>} ready which services have a key on this server
 */
export function servicesInUse(policy, ready) {
  const order = [policy.chatProvider, ...(policy.chatFallbackEnabled ? CHAT_PROVIDERS.filter((id) => id !== policy.chatProvider) : [])];
  return order.filter((id) => ready[id] && SERVICES[id]).map((id) => ({ id, ...SERVICES[id] }));
}

/** Saves this person's own yes, to the notice as it is now, or their no. False when they are no longer a member. */
export async function saveChoice(memberId, on) {
  const rows = await sql(
    `update household_members
     set smart_answers_at = case when $3::text is null then null else now() end, smart_answers_notice = $3::text
     where household_id = $2 and id = $1 returning id`,
    [memberId, household(), on === true ? NOTICE_VERSION : null]
  );
  return rows.length === 1;
}
