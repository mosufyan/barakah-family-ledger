import { newId } from "./auth.js";
import { currentHousehold, sql } from "./db.js";
import { alertFailure, logEvent } from "./observability.js";
import { householdOfEmail } from "./personal.js";
import { hashExtra } from "./rateLimit.js";

const BURST_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_BURST = 8;
const MFA_BURST = 6;
const PASSKEY_BURST = 6;
const PASSWORD_BURST = 6;

/**
 * Record a security event without storing raw emails, tokens, or passwords.
 * @param {{ kind: string, memberId?: string, subject?: string }} evt
 */
export async function recordSecurityEvent({ kind, memberId = "", subject = "" } = {}) {
  const eventKind = String(kind || "").trim().slice(0, 40);
  if (!eventKind) return { count: 0 };
  const subjectHash = hashExtra(subject);
  try {
    // The household of the request, or of the person it is about: a failed sign-in has no request household yet.
    const home = currentHousehold();
    const ofEmail = !home && !memberId && String(subject).includes("@") ? await householdOfEmail(subject) : null;
    await sql(
      `insert into security_events (id, kind, member_id, subject_hash, household_id)
       values ($1, $2, $3, $4, coalesce($5,
         (select household_id from household_members where id = $3),
         $6))`,
      [newId(), eventKind, memberId || null, subjectHash, home, ofEmail]
    );
    await sql(`delete from security_events where created_at < now() - interval '14 days'`);
    const rows = await sql(
      `select count(*)::int as n
       from security_events
       where kind = $1
         and subject_hash = $2
         and created_at > now() - interval '15 minutes'`,
      [eventKind, subjectHash]
    );
    return { count: Number(rows[0]?.n) || 0, subjectHash };
  } catch (err) {
    logEvent("warn", "security_event_write_failed", {
      kind: eventKind,
      detail: String(err?.message || err).slice(0, 180),
    });
    return { count: 0, subjectHash };
  }
}

export async function noteLoginFailure(email) {
  const recorded = await recordSecurityEvent({ kind: "login_failed", subject: email });
  if (recorded.count === LOGIN_BURST) {
    await alertFailure({
      message: "Many failed sign-ins",
      status: 401,
      path: "/api/auth/login",
      detail: `At least ${LOGIN_BURST} failed sign-ins for one account in ${BURST_WINDOW_MS / 60000} minutes.`,
    });
  }
  return recorded;
}

export async function noteMfaFailure(memberId) {
  const recorded = await recordSecurityEvent({
    kind: "mfa_failed",
    memberId,
    subject: memberId,
  });
  if (recorded.count === MFA_BURST) {
    await alertFailure({
      message: "Many wrong authenticator codes",
      status: 401,
      path: "/api/auth/mfa/verify",
      detail: `At least ${MFA_BURST} failed authenticator checks for one member in 15 minutes.`,
    });
  }
  return recorded;
}

/** A signed-in device gave the wrong password when asked for it again: perhaps not its owner. */
export async function notePasswordFailure(memberId) {
  const recorded = await recordSecurityEvent({ kind: "password_failed", memberId, subject: memberId });
  if (recorded.count === PASSWORD_BURST) {
    await alertFailure({
      message: "Many wrong passwords from a signed-in device",
      status: 401,
      path: "/api/auth",
      detail: `At least ${PASSWORD_BURST} wrong passwords for one member in ${BURST_WINDOW_MS / 60000} minutes.`,
    });
  }
  return recorded;
}

export async function notePasskeyFailure(memberId) {
  const recorded = await recordSecurityEvent({ kind: "passkey_failed", memberId, subject: memberId });
  if (recorded.count === PASSKEY_BURST) {
    await alertFailure({
      message: "Many failed passkey sign-ins",
      status: 401,
      path: "/api/auth/passkeys/sign-in",
      detail: `At least ${PASSKEY_BURST} failed passkey sign-ins for one member in ${BURST_WINDOW_MS / 60000} minutes.`,
    });
  }
  return recorded;
}
