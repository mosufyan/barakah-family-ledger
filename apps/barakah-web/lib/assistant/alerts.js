import { sanitizeAssistantPolicy } from "./policy.js";

const nameOf = (member) => member?.name || member?.email || "A member";

/**
 * The assistant's emails to whoever runs Barakah. Their design and words are in lib/email.js, with every other email.
 * @param {string} setting the policy switch for this one
 * @param {{ policy?: unknown, sendOwnerEmail?: typeof import("../email.js").sendOwnerEmail, appOrigin?: string }} params
 * @param {(email: typeof import("../email.js")) => { subject: string, html: string, text: string }} write
 */
async function alertOwner(setting, { policy, sendOwnerEmail, appOrigin }, write) {
  const clean = sanitizeAssistantPolicy(policy);
  if (!clean.alertEmailEnabled || !clean[setting]) return { ok: false, skipped: true, reason: "alerts_disabled" };
  try {
    const email = await import("../email.js");
    return await (sendOwnerEmail || email.sendOwnerEmail)({ ...write(email), appOrigin });
  } catch {
    // Nobody waits for these, and sendEmail has already logged why. A failed email must not stop the server.
    return { ok: false, reason: "send_failed" };
  }
}

/**
 * Someone used up a daily limit. Only the first refusal sends an email, not every question after it.
 * @param {{ policy?: unknown, member?: { id?: string, name?: string, email?: string }, kind?: string, quota?: { first?: boolean, max?: number, retryAfterSec?: number },
 *   sendOwnerEmail?: typeof import("../email.js").sendOwnerEmail, appOrigin?: string }} params
 */
export async function maybeAlertQuotaHit({ member, kind, quota, ...rest } = {}) {
  if (!quota?.first) return { ok: false, skipped: true, reason: "already_sent" };
  return alertOwner("alertEmailQuotaHit", rest, (email) =>
    email.assistantLimitEmailTemplate({ who: nameOf(member), kind, max: quota.max, freeAt: Date.now() + (Number(quota.retryAfterSec) || 0) * 1000 }));
}

/**
 * A change someone confirmed could not be saved.
 * @param {{ policy?: unknown, member?: { id?: string, name?: string, email?: string },
 *   sendOwnerEmail?: typeof import("../email.js").sendOwnerEmail, appOrigin?: string }} params
 */
export async function maybeAlertFailedWrite({ member, ...rest } = {}) {
  return alertOwner("alertEmailFailedWrite", rest, (email) => email.changeNotSavedEmailTemplate({ who: nameOf(member) }));
}

/**
 * Someone asked for a person. What they wrote stays in the app.
 * @param {{ policy?: unknown, member?: { id?: string, name?: string, email?: string },
 *   sendOwnerEmail?: typeof import("../email.js").sendOwnerEmail, appOrigin?: string }} params
 */
export async function maybeAlertOwnerLiveAgent({ member, ...rest } = {}) {
  return alertOwner("alertEmailLiveAgent", rest, (email) => email.chatRequestEmailTemplate({ who: nameOf(member) }));
}
