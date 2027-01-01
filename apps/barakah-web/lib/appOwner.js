/**
 * The Barakah admin: one person who looks after every household, outside all of them.
 * Their sign-in is separate from any household's: its own cookie, its own password,
 * a code every time, and 15 minutes at most.
 */
import { randomBytes, timingSafeEqual } from "node:crypto";
import { hashToken, newId, normalizeEmail, passwordMatches } from "./auth.js";
import { forgetConsoleDevices } from "./consoleDevice.js";
import { sql, withTransaction } from "./db.js";
import { getCookie, setCookie } from "./http.js";
import { withDetails } from "./personal.js";
import { hashExtra } from "./rateLimit.js";
import { consumeRecoveryHash, generateRecoveryCodes, generateTotpSecret, hashRecoveryCodes, matchTotpStep, otpauthUri } from "./totp.js";
import { CONSOLE_PLACE, readSecret, resealConsole, secretToStore } from "./authenticatorSecret.js";
import { otpauthQrDataUrl } from "./totpQr.js";

export const APP_COOKIE = "fl_app";
export const APP_MINUTES = 15;
export const APP_PASSWORD_MIN = 12;
/** Failed sign-ins allowed for one email, or from one address, in 15 minutes. */
export const APP_TRIES = 5;

/** Minutes a started authenticator setup waits for its confirming code. */
export const APP_SETUP_MINUTES = 15;

export async function appOwnerRow() {
  return withDetails("appOwner", (await sql(`select * from app_owners where id = 1`))[0] || null);
}

/** Whether the console has an authenticator of its own, and no longer takes the founding owner's codes. */
export const hasOwnAuthenticator = (row) => Boolean(row?.console_totp_secret && row?.console_totp_enabled_at);

const recoveryHashes = (row) => (Array.isArray(row?.console_recovery_hashes) ? row.console_recovery_hashes : []);
export const recoveryCodesLeft = (row) => (hasOwnAuthenticator(row) ? recoveryHashes(row).length : 0);

/** A fresh authenticator code for this secret, or null. Never one at or before `afterStep`.
 * `place` is whose secret it is: the console's, or a member's. */
export function freshStep(storedSecret, code, afterStep, place = CONSOLE_PLACE) {
  try {
    return matchTotpStep(readSecret(place, storedSecret), String(code || ""), { afterStep: afterStep == null ? null : Number(afterStep) });
  } catch {
    return null;
  }
}

const sameText = (a, b) => {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Checks the email, the password and a fresh code, all three, every time, and takes the code
 * so it cannot be used again. Costs the same whether or not the email is the Barakah admin's.
 */
export async function checkAppOwner({ email, password, code }) {
  const row = await appOwnerRow();
  const passwordOk = passwordMatches(String(password || ""), row?.password_hash);
  const emailOk = Boolean(row) && sameText(normalizeEmail(email), normalizeEmail(row.email));
  if (!row || !passwordOk || !emailOk) return emailOk ? "password" : false;
  return (await useConsoleCode(row, code)) ? true : "code";
}

/**
 * Uses up a second factor for the console: a fresh code, or, once the console has its own
 * authenticator, one of its recovery codes. Before that it is the founding owner's authenticator;
 * after, only the console's own: the founding owner's codes are then refused.
 * @param {Awaited<ReturnType<typeof appOwnerRow>>} row @param {string} code
 * @returns {Promise<boolean>}
 */
export async function useConsoleCode(row, code) {
  if (!row) return false;
  const own = hasOwnAuthenticator(row);
  const column = own ? "console_totp_last_step" : "totp_last_step";
  const step = freshStep(own ? row.console_totp_secret : row.totp_secret, code, row[column]);
  if (step !== null) {
    const taken = await sql(
      `update app_owners set ${column} = $1 where id = 1 and (${column} is null or ${column} < $1) returning id`,
      [step]
    );
    if (taken.length) await resealConsole(row, own ? "console_totp_secret" : "totp_secret");
    return taken.length > 0;
  }
  if (!own) return false;
  const remaining = consumeRecoveryHash(recoveryHashes(row), code);
  if (!remaining) return false;
  // Only if the list is still the one that was read: the same recovery code cannot be used twice at once.
  const used = await sql(
    `update app_owners set console_recovery_hashes = $1::jsonb where id = 1 and console_recovery_hashes = $2::jsonb returning id`,
    [JSON.stringify(remaining), JSON.stringify(recoveryHashes(row))]
  );
  return used.length > 0;
}

/**
 * Starts setting up the console's own authenticator: a new secret, sealed and waiting for a
 * confirming code. This is the only time the secret is ever given out.
 * @param {string} email shown in the authenticator app
 */
export async function startOwnAuthenticator(email) {
  const secret = generateTotpSecret();
  const expires = new Date(Date.now() + APP_SETUP_MINUTES * 60 * 1000);
  await sql(
    `update app_owners set console_totp_pending_cipher = $1, console_totp_pending_expires_at = $2 where id = 1`,
    [await secretToStore(CONSOLE_PLACE, secret), expires.toISOString()]
  );
  const otpauthUrl = otpauthUri({ secret, email, issuer: "Barakah Admin console" });
  return { secret, otpauthUrl, qrDataUrl: await otpauthQrDataUrl(otpauthUrl), expiresAt: expires.toISOString() };
}

/**
 * Confirms the waiting secret with a code from it. From then on the console takes only this
 * authenticator: the copy of the founding owner's secret is erased, earlier recovery codes end, and
 * no device stays known to the console (lib/consoleDevice.js).
 * @returns {Promise<{ recoveryCodes: string[] } | { problem: string }>}
 */
export async function confirmOwnAuthenticator(code) {
  const row = await appOwnerRow();
  if (!row?.console_totp_pending_cipher) return { problem: "Start setting up the authenticator again." };
  if (!row.console_totp_pending_expires_at || new Date(row.console_totp_pending_expires_at).getTime() < Date.now()) {
    await sql(`update app_owners set console_totp_pending_cipher = null, console_totp_pending_expires_at = null where id = 1`);
    return { problem: "That took too long. Start setting up the authenticator again." };
  }
  const step = freshStep(row.console_totp_pending_cipher, code, null);
  if (step === null) return { problem: "That code is not right. Check your authenticator app and try again." };
  const recoveryCodes = generateRecoveryCodes(8);
  const set = await withTransaction(async (query) => {
    const rows = await query(
      `update app_owners
       set console_totp_secret = console_totp_pending_cipher,
           console_totp_last_step = $1,
           console_totp_enabled_at = now(),
           console_recovery_hashes = $2::jsonb,
           console_totp_pending_cipher = null,
           console_totp_pending_expires_at = null,
           totp_secret = null,
           totp_last_step = null
       where id = 1 and console_totp_pending_cipher = $3
       returning id`,
      [step, JSON.stringify(hashRecoveryCodes(recoveryCodes)), row.console_totp_pending_cipher]
    );
    if (rows.length) await forgetConsoleDevices(query);
    return rows;
  });
  if (!set.length) return { problem: "Start setting up the authenticator again." };
  return { recoveryCodes };
}

/**
 * Wrong codes given with the right email and password in the last 15 minutes. Only these lock
 * the sign-in: a stranger who does not know the password cannot lock the Barakah admin out.
 */
export async function recentFailures(email) {
  const rows = await sql(
    `select count(*)::int as n from app_console_log where action = 'sign_in_failed' and detail->>'email' = $1 and detail->>'wrong' = 'code' and at > now() - interval '15 minutes'`,
    [hashExtra(normalizeEmail(email))]
  );
  return Number(rows[0]?.n) || 0;
}

export async function createAppSession() {
  const token = randomBytes(32).toString("hex");
  await sql(`delete from app_owner_sessions where expires_at < now()`);
  await sql(
    `insert into app_owner_sessions (id, token_hash, expires_at) values ($1, $2, now() + make_interval(mins => $3))`,
    [newId(), hashToken(token), APP_MINUTES]
  );
  return { cookie: setCookie(APP_COOKIE, token, { maxAgeSec: APP_MINUTES * 60, sameSite: "Strict" }) };
}

export const clearAppCookie = () => setCookie(APP_COOKIE, "", { clear: true, sameSite: "Strict" });

/** The Barakah admin, when this request carries a live console session. A household session never counts. */
export async function requireAppOwner(request) {
  const token = getCookie(request, APP_COOKIE);
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return { error: { status: 401, message: "Sign in to the console" } };
  const rows = await sql(`select id, expires_at from app_owner_sessions where token_hash = $1 and expires_at > now()`, [hashToken(token)]);
  if (!rows[0]) return { error: { status: 401, message: "Sign in to the console" } };
  const owner = await appOwnerRow();
  if (!owner) return { error: { status: 401, message: "Sign in to the console" } };
  return { owner: { email: owner.email }, sessionId: rows[0].id, expiresAt: new Date(rows[0].expires_at).toISOString() };
}

export async function endAppSession(request) {
  const token = getCookie(request, APP_COOKIE);
  if (token) await sql(`delete from app_owner_sessions where token_hash = $1`, [hashToken(String(token))]);
}

/**
 * Writes what the Barakah admin did. The log can be added to, never changed. When it touches a household,
 * that household's own Activity shows it too.
 */
export async function logConsole({ action, householdId = null, memberId = null, detail = {} }, query = sql) {
  await query(
    `insert into app_console_log (id, action, household_id, member_id, detail) values ($1, $2, $3, $4, $5::jsonb)`,
    [newId(), String(action).slice(0, 60), householdId, memberId, JSON.stringify(detail)]
  );
  if (householdId) {
    await query(
      `insert into security_events (id, kind, member_id, subject_hash, household_id) values ($1, 'app_owner_action', $2, $3, $4)`,
      [newId(), memberId, String(action).slice(0, 60), householdId]
    );
  }
}
