import { randomBytes } from "node:crypto";
import { maybeAlertOwnerLiveAgent } from "./alerts.js";
import { appendAssistantAudit } from "./audit.js";
import { sanitizeAssistantPolicy } from "./policy.js";
import { resolveVoiceLocaleId } from "./voiceLocales.js";
import { effectiveAssistantCaps } from "./permissions.js";
import { household, sql } from "../db.js";
import { columns, read } from "../personal.js";
import { openedText, sealedText } from "../vault.js";

export const LIVE_MESSAGE_MAX_LENGTH = 4000;

/**
 * @param {{
 *   member: { id?: string, role?: string },
 *   policy: unknown,
 *   quota?: { ok?: boolean, remaining?: number },
 * }} params
 */
export function gateAssistantEscalate({ member, policy, quota } = {}) {
  const clean = sanitizeAssistantPolicy(policy);
  const caps = effectiveAssistantCaps(member, clean);

  if (!clean.enableAssistant) {
    return { ok: false, status: 503, message: "The assistant is turned off for this household." };
  }
  if (clean.incidentMode) {
    return { ok: false, status: 503, message: clean.incidentMessage };
  }
  if (clean.maintenanceMode) {
    return { ok: false, status: 503, message: clean.maintenanceMessage };
  }
  if (!clean.enableLiveReplyInbox || !clean.chatOfferLiveAgent) {
    return {
      ok: false,
      status: 503,
      message: "Live-agent handoff is not available right now.",
    };
  }
  if (member?.role === "owner" || caps.ownerAdmin) {
    return {
      ok: false,
      status: 403,
      message: "Owners reply in Manage household › Chats with you. Ask the household owner is for everyone else.",
    };
  }
  if (!caps.escalate) {
    return {
      ok: false,
      status: 403,
      message: "You do not have permission to request a live agent.",
    };
  }
  if (quota && quota.ok === false) {
    return {
      ok: false,
      status: 429,
      message: "Live session limit reached for this window. Try again later.",
      remaining: Math.max(0, Number(quota.remaining) || 0),
    };
  }
  return { ok: true, caps, policy: clean };
}

/**
 * @param {{ member: { id?: string, role?: string }, policy: unknown }} params
 */
export function gateOwnerLiveInbox({ member, policy } = {}) {
  const clean = sanitizeAssistantPolicy(policy);
  const caps = effectiveAssistantCaps(member, clean);
  if (!clean.enableAssistant) {
    return { ok: false, status: 503, message: "The assistant is turned off for this household." };
  }
  if (!clean.enableLiveReplyInbox) {
    return { ok: false, status: 503, message: "Owner live reply inbox is disabled." };
  }
  if (!caps.ownerAdmin) {
    return { ok: false, status: 403, message: "Owner access required." };
  }
  return { ok: true, policy: clean };
}

function sanitizeBody(body) {
  const text = String(body || "").trim().slice(0, LIVE_MESSAGE_MAX_LENGTH);
  return text;
}

/**
 * @param {{ memberId: string, locale?: string, message: string, policy?: unknown }} params
 */
export async function createLiveSession({ memberId, member, locale, message, policy } = {}) {
  const mid = String(memberId || "").trim().slice(0, 64);
  const body = sanitizeBody(message);
  if (!mid || !body) throw new Error("memberId and message required");

  const clean = sanitizeAssistantPolicy(policy);
  const loc = resolveVoiceLocaleId(
    locale,
    clean.chatVoiceLocalesEnabled,
    clean.chatVoiceLocaleDefault,
  );
  const sessionId = randomBytes(16).toString("hex");

  await sql(
    `insert into assistant_live_sessions (id, member_id, status, locale, household_id)
     values ($1, $2, 'open', $3, $4)`,
    [sessionId, mid, loc, household()]
  );

  const msgRows = await sql(
    `insert into assistant_live_messages (session_id, sender, body, household_id)
     values ($1, 'member', $2, $3)
     returning id, session_id, sender, body, created_at`,
    [sessionId, await sealedText(`chat:${sessionId}`, body), household()]
  );

  await appendAssistantAudit({
    memberId: mid,
    action: "live_escalate",
    summary: "Member opened a live-agent session.",
    meta: { sessionId, locale: loc },
  });

  void maybeAlertOwnerLiveAgent({
    policy,
    member,
  });

  return {
    sessionId,
    status: "open",
    locale: loc,
    messages: msgRows.map(mapMessageRow),
  };
}

function mapMessageRow(row) {
  return {
    id: Number(row.id),
    sender: String(row.sender),
    body: String(openedText(`chat:${row.session_id}`, row.body)),
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString(),
  };
}

async function loadSessionRow(sessionId) {
  const rows = await sql(
    `select id, member_id, status, locale, created_at, updated_at
     from assistant_live_sessions where household_id = $2 and id = $1 limit 1`,
    [sessionId, household()]
  );
  return rows[0] || null;
}

/**
 * @param {{ sessionId: string, memberId: string, afterId?: number }} params
 */
export async function pollLiveSession({ sessionId, memberId, afterId = 0 } = {}) {
  const sid = String(sessionId || "").trim();
  const mid = String(memberId || "").trim().slice(0, 64);
  if (!sid || !mid) return { ok: false, reason: "invalid" };

  const session = await loadSessionRow(sid);
  if (!session) return { ok: false, reason: "not_found" };
  if (String(session.member_id) !== mid) return { ok: false, reason: "forbidden" };

  const after = Math.max(0, Math.trunc(Number(afterId) || 0));
  const msgRows = await sql(
    `select id, session_id, sender, body, created_at
     from assistant_live_messages
     where household_id = $3 and session_id = $1 and id > $2
     order by id asc`,
    [sid, after, household()]
  );

  return {
    ok: true,
    status: String(session.status),
    locale: String(session.locale),
    messages: msgRows.map(mapMessageRow),
  };
}

/**
 * @param {{ sessionId: string, memberId?: string, sender: "member"|"owner", body: string }} params
 */
export async function appendLiveMessage({ sessionId, memberId, sender, body } = {}) {
  const sid = String(sessionId || "").trim();
  const text = sanitizeBody(body);
  const who = sender === "owner" ? "owner" : "member";
  if (!sid || !text) return { ok: false, reason: "invalid" };

  const session = await loadSessionRow(sid);
  if (!session) return { ok: false, reason: "not_found" };
  if (String(session.status) !== "open") return { ok: false, reason: "closed" };

  if (who === "member") {
    const mid = String(memberId || "").trim().slice(0, 64);
    if (!mid || String(session.member_id) !== mid) return { ok: false, reason: "forbidden" };
  }

  const rows = await sql(
    `insert into assistant_live_messages (session_id, sender, body, household_id)
     values ($1, $2, $3, $4)
     returning id, session_id, sender, body, created_at`,
    [sid, who, await sealedText(`chat:${sid}`, text), household()]
  );

  await sql(
    `update assistant_live_sessions set updated_at = now() where household_id = $2 and id = $1`,
    [sid, household()]
  );

  return { ok: true, memberId: String(session.member_id), message: mapMessageRow(rows[0]) };
}

/**
 * @returns {Promise<Array<{ id: string, memberId: string, status: string, locale: string, preview: string, lastSender: string, updatedAt: string }>>}
 */
export async function listOwnerLiveSessions() {
  const rows = await sql(
    `select s.id, s.member_id, s.status, s.locale, s.updated_at,
            ${columns("member", "hm", "member_")},
            (select body from assistant_live_messages m
             where m.session_id = s.id order by id desc limit 1) as preview,
            (select sender from assistant_live_messages m
             where m.session_id = s.id order by id desc limit 1) as last_sender
     from assistant_live_sessions s
     left join household_members hm on hm.id::text = s.member_id and hm.household_id = s.household_id
     where s.household_id = $1
     order by case when s.status = 'open' then 0 else 1 end, s.updated_at desc
     limit 100`,
    [household()]
  );
  return rows.map((r) => ({ ...r, who: r.member_pid ? read("member", r, "member_") : { name: "", email: "" } })).map((r) => ({
    id: String(r.id),
    memberId: String(r.member_id),
    memberName: r.who.name,
    memberEmail: r.who.email,
    status: String(r.status),
    locale: String(r.locale),
    preview: String(openedText(`chat:${r.id}`, r.preview) || "").slice(0, 200),
    lastSender: String(r.last_sender || ""),
    updatedAt: r.updated_at ? new Date(r.updated_at).toISOString() : "",
  }));
}

/**
 * @param {{ sessionId: string, ownerMemberId: string }} params
 */
export async function closeLiveSession({ sessionId, ownerMemberId } = {}) {
  const sid = String(sessionId || "").trim();
  const ownerId = String(ownerMemberId || "").trim().slice(0, 64);
  if (!sid || !ownerId) return { ok: false, reason: "invalid" };

  const session = await loadSessionRow(sid);
  if (!session) return { ok: false, reason: "not_found" };

  await sql(
    `update assistant_live_sessions set status = 'closed', updated_at = now() where household_id = $2 and id = $1`,
    [sid, household()]
  );

  await appendAssistantAudit({
    memberId: ownerId,
    action: "live_close",
    summary: "Owner closed a live-agent session.",
    meta: { sessionId: sid },
  });

  return { ok: true };
}

/**
 * Permanently remove a chat; its messages go with it (cascade).
 * @param {{ sessionId: string, ownerMemberId: string }} params
 */
export async function deleteLiveSession({ sessionId, ownerMemberId } = {}) {
  const sid = String(sessionId || "").trim();
  const ownerId = String(ownerMemberId || "").trim().slice(0, 64);
  if (!sid || !ownerId) return { ok: false, reason: "invalid" };

  const rows = await sql(`delete from assistant_live_sessions where household_id = $2 and id = $1 returning id`, [sid, household()]);
  if (!rows.length) return { ok: false, reason: "not_found" };

  await appendAssistantAudit({
    memberId: ownerId,
    action: "live_delete",
    summary: "Owner deleted a live-agent session.",
    meta: { sessionId: sid },
  });
  return { ok: true };
}

/**
 * Owner poll: full thread for one session.
 * @param {{ sessionId: string, afterId?: number }} params
 */
export async function pollLiveSessionForOwner({ sessionId, afterId = 0 } = {}) {
  const sid = String(sessionId || "").trim();
  if (!sid) return { ok: false, reason: "invalid" };
  const session = await loadSessionRow(sid);
  if (!session) return { ok: false, reason: "not_found" };

  const after = Math.max(0, Math.trunc(Number(afterId) || 0));
  const msgRows = await sql(
    `select id, session_id, sender, body, created_at
     from assistant_live_messages
     where household_id = $3 and session_id = $1 and id > $2
     order by id asc`,
    [sid, after, household()]
  );

  return {
    ok: true,
    session: {
      id: sid,
      memberId: String(session.member_id),
      status: String(session.status),
      locale: String(session.locale),
    },
    messages: msgRows.map(mapMessageRow),
  };
}