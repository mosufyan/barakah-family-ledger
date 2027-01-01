import { LIMITS } from "../src/limits.js";
import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { sanitizeAvatarDataUrl } from "./avatarSanitize.js";
import { adoptHousehold, household, lockFor, sql, withTransaction } from "./db.js";
import { getCookie, setCookie } from "./http.js";
import { columns, emailMatch, findMemberByEmail, normalizeEmail, read, seal, withDetails, withDetailsOrLocked } from "./personal.js";
import { openAvatar } from "./vault.js";
import { isHosted } from "./hosting.js";
import { editsFamily, feedsFamily } from "../src/roles.js";
import { saidYes } from "./smartAnswers.js";

/** OWASP-aligned scrypt cost for new hashes. Legacy records stay on Node defaults. */
export const SCRYPT_N = 32768;
export const SCRYPT_R = 8;
export const SCRYPT_P = 1;
const SCRYPT_KEYLEN = 64;
const SCRYPT_MAXMEM = 64 * 1024 * 1024;
const LEGACY_SCRYPT = { N: 16384, r: 8, p: 1 };

export const SESSION_COOKIE = "fl_session";
/** Shorter sessions reduce the window if a cookie is stolen by an automated agent. */
export const SESSION_DAYS = 7;
const INVITE_DAYS = 14;
const MFA_CHALLENGE_MINUTES = 5;

export function newId() {
  return randomBytes(16).toString("hex");
}

// Where an email or a name is read or written, lib/personal.js does it.
export { findMemberByEmail, normalizeEmail };

function scryptHash(password, salt, params) {
  return scryptSync(String(password), salt, SCRYPT_KEYLEN, {
    N: params.N,
    r: params.r,
    p: params.p,
    maxmem: SCRYPT_MAXMEM,
  });
}

function parseScryptRecord(stored) {
  const parts = String(stored || "").split("$");
  if (parts[0] !== "scrypt") return null;
  if (parts.length === 3 && parts[1] && parts[2]) {
    return { ...LEGACY_SCRYPT, salt: parts[1], hash: parts[2], legacy: true };
  }
  if (parts.length === 6) {
    const N = Number(parts[1]);
    const r = Number(parts[2]);
    const p = Number(parts[3]);
    if (![N, r, p].every((n) => Number.isInteger(n) && n > 0)) return null;
    if (N < 16384 || N > 1_048_576 || (N & (N - 1)) !== 0) return null;
    if (r > 32 || p > 16) return null;
    if (!parts[4] || !parts[5]) return null;
    return { N, r, p, salt: parts[4], hash: parts[5], legacy: false };
  }
  return null;
}

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptHash(password, salt, { N: SCRYPT_N, r: SCRYPT_R, p: SCRYPT_P }).toString("hex");
  return `scrypt$${SCRYPT_N}$${SCRYPT_R}$${SCRYPT_P}$${salt}$${hash}`;
}

export function passwordNeedsRehash(stored) {
  const parsed = parseScryptRecord(stored);
  if (!parsed) return false;
  return parsed.legacy || parsed.N < SCRYPT_N || parsed.r !== SCRYPT_R || parsed.p !== SCRYPT_P;
}

export function verifyPassword(password, stored) {
  const parsed = parseScryptRecord(stored);
  if (!parsed) return false;
  const next = scryptHash(password, parsed.salt, parsed);
  const prev = Buffer.from(parsed.hash, "hex");
  if (prev.length !== next.length) return false;
  return timingSafeEqual(prev, next);
}

/**
 * Valid scrypt record so a missing or malformed account still pays one scrypt.
 * Generated once per process; never a real member password.
 */
const DUMMY_PASSWORD_HASH = hashPassword(randomBytes(32).toString("hex"));

function isScryptRecord(stored) {
  return Boolean(parseScryptRecord(stored));
}

/**
 * Check a password without a fast reject when the account or hash is missing.
 * A missing member still runs scrypt against the dummy record, then fails.
 */
export function passwordMatches(password, stored) {
  const usable = isScryptRecord(stored);
  const ok = verifyPassword(password, usable ? stored : DUMMY_PASSWORD_HASH);
  return Boolean(usable && ok);
}

export function hashToken(token) {
  return createHash("sha256").update(String(token)).digest("hex");
}

export function memberHasMfa(row) {
  return Boolean(row?.totp_secret && row?.totp_enabled_at);
}

/** Hosted owner accounts must finish authenticator setup before using the ledger. */
export function ownerMfaSetupRequired(row) {
  const hosted = isHosted() || process.env.NODE_ENV === "production";
  return Boolean(hosted && row?.role === "owner" && !memberHasMfa(row));
}

export function publicMember(row) {
  if (!row) return null;
  const avatarRaw = row.avatar_data ?? row.avatarData ?? null;
  const who = read("member", row);
  return {
    id: row.id,
    email: who.email,
    name: who.name,
    role: row.role,
    canEdit: editsFamily(row.role),
    feedsFamily: feedsFamily(row.role),
    isOwner: row.role === "owner",
    mfaEnabled: memberHasMfa(row),
    recoveryCodesLeft: memberHasMfa(row) && Array.isArray(row.totp_recovery_hashes) ? row.totp_recovery_hashes.length : 0,
    mfaSetupRequired: ownerMfaSetupRequired(row),
    avatarData: sanitizeAvatarDataUrl(openAvatar(row.id, avatarRaw)),
  };
}

export async function countMembers() {
  const rows = await sql("select count(*)::int as n from household_members");
  return Number(rows[0]?.n) || 0;
}

export async function findMemberById(id) {
  const rows = await sql("select * from household_members where id = $1 limit 1", [id]);
  return withDetails("member", rows[0] || null);
}

/** @param {Function} [query] the query of a transaction this sign-in belongs to */
export async function createSession(memberId, query = sql) {
  const token = randomBytes(32).toString("hex");
  const id = newId();
  const expires = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await query(
    `insert into household_sessions (id, member_id, token_hash, expires_at)
     values ($1, $2, $3, $4)`,
    [id, memberId, hashToken(token), expires.toISOString()]
  );
  return {
    token,
    expiresAt: expires,
    cookie: setCookie(SESSION_COOKIE, token, {
      maxAgeSec: SESSION_DAYS * 24 * 60 * 60,
    }),
  };
}

export function clearSessionCookie() {
  return setCookie(SESSION_COOKIE, "", { clear: true });
}

export async function getSessionMember(request) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const rows = await sql(
    `select m.*, h.status as household_status
     from household_sessions s
     join household_members m on m.id = s.member_id
     join households h on h.id = m.household_id
     where s.token_hash = $1 and s.expires_at > now()
     limit 1`,
    [hashToken(token)]
  );
  const found = rows[0] ? withDetailsOrLocked("member", rows[0]) : null;
  // This person's own yes to an AI service reading a question's words (lib/smartAnswers.js): true or false, never unset.
  const member = found && { ...found, smartAnswers: saidYes(found) };
  // From here on, every query in this request belongs to the member's own household.
  if (member) adoptHousehold(member.household_id);
  return member;
}

/** Why a member may not use the app right now, or null. */
export function pausedReason(member) {
  if (member?.household_status === "paused") return "This household is paused. Ask the Barakah admin.";
  if (member?.status === "paused") return "Your account is paused. Ask the Barakah admin.";
  return null;
}

/** Id of the sign-in this request belongs to. */
export async function getSessionId(request) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const rows = await sql(
    `select id from household_sessions where token_hash = $1 and expires_at > now() limit 1`,
    [hashToken(token)]
  );
  return rows[0]?.id || null;
}

export async function destroySession(request) {
  const token = getCookie(request, SESSION_COOKIE);
  if (!token) return;
  await sql("delete from household_sessions where token_hash = $1", [hashToken(token)]);
}

/**
 * Sign out every device for a member, and end everything else that could let someone in without signing in.
 * @param {string} memberId
 * @param {{ keepSession?: string | null }} [options] the one sign-in to leave, when a person signs out their other devices
 */
export async function destroyAllSessionsForMember(memberId, { keepSession = null } = {}) {
  // First of all, reset links sent earlier: one could still set another password.
  await sql("update household_password_resets set used_at = now() where member_id = $1 and used_at is null", [memberId]);
  await sql("delete from household_sessions where member_id = $1 and ($2::text is null or id <> $2)", [memberId, keepSession]);
  // Pending MFA step-up tokens must not survive a forced sign-out.
  await sql("delete from mfa_challenges where member_id = $1", [memberId]);
  // Nor a passkey that was being added. Passkeys already added stay: each needs its own device and person.
  await sql("delete from passkey_challenges where member_id = $1", [memberId]);
  // Nor does any device stay "known" for the sign-in lockout (lib/knownDevice.js).
  await sql("delete from known_devices where member_id = $1", [memberId]);
}

/** Issue a short-lived MFA step token after password succeeds (no session yet). */
export async function createMfaChallenge(memberId) {
  await sql(
    `delete from mfa_challenges
     where member_id = $1 or expires_at < now() - interval '1 day'`,
    [memberId]
  );
  const token = randomBytes(32).toString("hex");
  const id = newId();
  const expires = new Date(Date.now() + MFA_CHALLENGE_MINUTES * 60 * 1000);
  await sql(
    `insert into mfa_challenges (id, member_id, token_hash, expires_at)
     values ($1, $2, $3, $4)`,
    [id, memberId, hashToken(token), expires.toISOString()]
  );
  return { mfaToken: token, expiresAt: expires };
}

/** Look up an open MFA challenge without marking it consumed. */
export async function peekMfaChallenge(mfaToken) {
  const token = String(mfaToken || "").trim();
  if (!token) return null;
  const rows = await sql(
    `select m.*, c.id as challenge_id
     from mfa_challenges c
     join household_members m on m.id = c.member_id
     where c.token_hash = $1
       and c.consumed_at is null
       and c.expires_at > now()
     limit 1`,
    [hashToken(token)]
  );
  return withDetails("member", rows[0] || null);
}

/** Atomically mark an open MFA challenge consumed; returns member row or null. */
export async function consumeMfaChallenge(mfaToken) {
  const token = String(mfaToken || "").trim();
  if (!token) return null;
  const updated = await sql(
    `update mfa_challenges c
     set consumed_at = now()
     from household_members m
     where c.token_hash = $1
       and c.consumed_at is null
       and c.expires_at > now()
       and m.id = c.member_id
     returning m.*, c.id as challenge_id`,
    [hashToken(token)]
  );
  return withDetails("member", updated[0] || null);
}

export async function requireMember(request, { roles, allowOwnerMfaSetup = false } = {}) {
  const member = await getSessionMember(request);
  if (!member) return { error: { status: 401, message: "Sign in first." } };
  const paused = pausedReason(member);
  if (paused) return { error: { status: 423, message: paused } };
  if (roles && !roles.includes(member.role)) {
    return { error: { status: 403, message: "Your role cannot do that. Ask the household owner." } };
  }
  if (!allowOwnerMfaSetup && ownerMfaSetupRequired(member)) {
    return {
      error: {
        status: 403,
        message: "Set up the authenticator app to continue.",
      },
    };
  }
  return { member };
}

export function inviteExpiryIso() {
  return new Date(Date.now() + INVITE_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * A new invite for this email, in place of any open one: one email has one invite that works.
 * Two at once wait for each other, so they cannot both stay open.
 */
export const HOUSEHOLD_FULL = `A household can have ${LIMITS.people} people, with open invites. Remove someone or cancel an invite first.`;

/** For a caller of `createInvite`: a full household is an answer, anything else is still a failure. */
export const whenFull = (reason) => {
  if (reason?.full) return { full: reason.full };
  throw reason;
};

export async function createInvite({ email, role, name, invitedBy }) {
  const token = randomBytes(24).toString("hex");
  const id = newId();
  const expiresAt = inviteExpiryIso();
  const address = normalizeEmail(email);
  const home = household();
  const sealed = await seal("invite", { id, home }, { email: address, name: name || "" });
  await withTransaction(async (query) => {
    await lockFor(query, `invite:${home}:${sealed.index}`);
    const same = await emailMatch("invite", "household_invites", address, 2, query);
    // Counted one invite at a time, so two sent together cannot both take the last place.
    await lockFor(query, `people:${home}`);
    const [{ people }] = await query(
      `select (select count(*) from household_members where household_id = $1)::int
            + (select count(*) from household_invites where household_id = $1 and accepted_at is null and revoked_at is null and expires_at > now() and not (${same.where}))::int as people`,
      [home, ...same.params]
    );
    if (people >= LIMITS.people) throw Object.assign(new Error("household_full"), { full: HOUSEHOLD_FULL });
    await query(
      `update household_invites set revoked_at = now()
       where household_id = $1 and ${same.where} and accepted_at is null and revoked_at is null`,
      [home, ...same.params]
    );
    await query(
      `insert into household_invites
        (id, personal, email_index, role, token_hash, invited_by, expires_at, household_id)
       values ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [id, sealed.personal, sealed.index, role, hashToken(token), invitedBy || null, expiresAt, home]
    );
  });
  return { id, token, expiresAt, email: address, role, name: name || "" };
}

export async function findOpenInviteByToken(token) {
  const rows = await sql(
    `select * from household_invites
     where token_hash = $1
       and revoked_at is null
       and accepted_at is null
       and expires_at > now()
     limit 1`,
    [hashToken(token)]
  );
  return withDetails("invite", rows[0] || null);
}

const RESET_HOURS = 1;

export function resetExpiryIso() {
  return new Date(Date.now() + RESET_HOURS * 60 * 60 * 1000).toISOString();
}

/**
 * Create a one-time password-reset token for a member. Links sent earlier keep working until one
 * is used or they run out: if asking again cancelled them, anyone who knows the email could keep
 * cancelling the link its owner was just sent.
 */
export async function createPasswordReset(memberId) {
  const token = randomBytes(32).toString("hex");
  const id = newId();
  const expiresAt = resetExpiryIso();
  await sql(
    `insert into household_password_resets (id, member_id, token_hash, expires_at)
     values ($1, $2, $3, $4)`,
    [id, memberId, hashToken(token), expiresAt]
  );
  return { id, token, expiresAt };
}

export async function findOpenPasswordReset(token) {
  const rows = await sql(
    `select r.*, ${columns("member", "m")}
     from household_password_resets r
     join household_members m on m.id = r.member_id
     where r.token_hash = $1
       and r.used_at is null
       and r.expires_at > now()
     limit 1`,
    [hashToken(token)]
  );
  return withDetails("member", rows[0] || null);
}

export async function consumePasswordReset(token, newPassword) {
  const raw = String(token || "").trim();
  if (!raw) return null;
  return withTransaction(async (query) => {
    // Atomic claim — only one concurrent request can mark the token used.
    const claimed = await query(
      `update household_password_resets r
       set used_at = now()
       from household_members m
       where r.token_hash = $1
         and r.used_at is null
         and r.expires_at > now()
         and m.id = r.member_id
       returning r.*, ${columns("member", "m")}`,
      [hashToken(raw)]
    );
    const reset = withDetails("member", claimed[0] || null);
    if (!reset) return null;
    await query(
      `update household_password_resets set used_at = now() where member_id = $1 and used_at is null`,
      [reset.member_id]
    );
    await query(
      `update household_members
       set password_hash = $1, updated_at = now()
       where id = $2`,
      [hashPassword(newPassword), reset.member_id]
    );
    // Whoever knew the old password may have added a passkey, so those go too. Before the sessions, as in lib/passkeys.js.
    await lockFor(query, `passkeys:${reset.member_id}`);
    await query("delete from passkey_challenges where member_id = $1", [reset.member_id]);
    const passkeys = await query("delete from passkeys where member_id = $1 returning id", [reset.member_id]);
    reset.passkeysRemoved = passkeys.length;
    // Sign out all devices after a password change.
    await query("delete from household_sessions where member_id = $1", [reset.member_id]);
    await query("delete from mfa_challenges where member_id = $1", [reset.member_id]);
    // A new password ends every "known device" (lib/knownDevice.js).
    await query("delete from known_devices where member_id = $1", [reset.member_id]);
    return reset;
  });
}
