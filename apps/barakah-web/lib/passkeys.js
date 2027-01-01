/**
 * Passkeys: a key kept by a person's phone, computer or password manager, used after Face ID, a
 * fingerprint or the screen lock. The signatures are checked by @simplewebauthn/server; this file
 * decides what is asked for, what is kept, and what counts.
 *
 * - The site a passkey belongs to comes from the server's own settings, never from the request.
 * - Every question ("challenge") is random, kept here only as a hash, good for 5 minutes, for one
 *   purpose and, when adding, for one member. Taking it deletes it, so it works once, right or wrong.
 * - The device must have checked the person (user verification). So one passkey is two factors: the
 *   device, and the face, finger or code that opens it.
 * - The iPhone app asks through a page of the site (src/passkeys/appRequest.js). A hostile app could open
 *   that page too, so its answers fit only questions made for the app, and those are given only to a phone
 *   the app has fully signed in on before (its known-device cookie, lib/knownDevice.js), for that one member.
 * - The name, credential id and public key are sealed like the rest of a household's records.
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import {
  generateAuthenticationOptions,
  generateRegistrationOptions,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { createSession, findMemberById, hashToken, newId } from "./auth.js";
import { DataLocked, serverMarks } from "./dataCrypto.js";
import { adoptHousehold, household, lockFor, sql, withTransaction } from "./db.js";
import { emailConfigured, normalizeEmailTheme, passkeyEmailTemplate, sendEmail } from "./email.js";
import { CLOUD_RUN_ORIGIN, isHosted } from "./hosting.js";
import { logEvent } from "./observability.js";
import { withDetailsOrLocked } from "./personal.js";
import { notePasskeyFailure, recordSecurityEvent } from "./securityEvents.js";
import { openedText, sealedText } from "./vault.js";

export const PASSWORD_FIRST = "Sign in with your password once on this phone. After that, your passkey works here.";
/** Passkeys one member may have. */
export const PASSKEYS_MOST = 10;
export const PASSKEY_NAME_MOST = 40;
export const CHALLENGE_MINUTES = 5;
/** ES256, RS256 and Ed25519: what phones, computers, password managers and security keys make. */
const ALGORITHMS = [-7, -257, -8];
const TRANSPORTS = new Set(["ble", "cable", "hybrid", "internal", "nfc", "smart-card", "usb"]);

/**
 * The site passkeys are for. On the real site: APP_ORIGIN when it is a secure address, else the site's own.
 * On a developer's computer 127.0.0.1 is written as localhost, because a passkey cannot belong to a number.
 * An iPhone app's passkey names the site without a port; on the real site the two are the same.
 * @returns {{ rpID: string, origins: string[] }}
 */
export function passkeySite() {
  const hosted = isHosted();
  let url = null;
  try {
    url = new URL(String(process.env.APP_ORIGIN || "").trim());
  } catch {
    // Not set, or not an address.
  }
  if (hosted) {
    if (url?.protocol !== "https:") url = new URL(CLOUD_RUN_ORIGIN);
  } else {
    url ??= new URL("http://localhost:5173");
    if (url.hostname === "127.0.0.1") url.hostname = "localhost";
  }
  return { rpID: url.hostname, origins: [...new Set([url.origin, `https://${url.hostname}`])] };
}

/** First in a transaction that also writes a row naming the member, so that removing the member at that moment waits its turn. */
const holdMember = (query, memberId) => query(`select 1 from household_members where household_id = $2 and id = $1 for key share`, [memberId, household()]);
const placeOf = (memberId, id) => `passkey:${memberId}:${id}`;
const handleOf = (memberId) => new TextEncoder().encode(memberId);

/** A passkey's name as it is kept: plain text on one line. Empty when there is nothing to keep. */
export function passkeyName(value) {
  if (typeof value !== "string") return "";
  const line = value.replace(/[\p{Cc}\p{Cf}\p{Zl}\p{Zp}]+/gu, " ").replace(/\s+/g, " ").trim();
  // By whole characters, so an emoji at the end is never cut in half.
  return [...line].slice(0, PASSKEY_NAME_MOST).join("").trim();
}

/** What the app's page signs in place of the question it was given. No ordinary question can ever equal it. */
const onAppPage = (challenge) => createHash("sha256").update(`barakah-app-passkey:${challenge}`).digest("base64url");

/**
 * The app's page makes a passkey only for a request that this server wrote. Otherwise anyone could send
 * somebody a link that makes a useless passkey in their name, in place of the one that works.
 */
function pageRequest(asked) {
  const text = Buffer.from(JSON.stringify({ ...asked, until: Date.now() + CHALLENGE_MINUTES * 60 * 1000 })).toString("base64url");
  return { asked: text, mark: serverMarks("passkey-page", text)[0] };
}
export function isPageRequest(asked, mark) {
  if (!isText(asked, 40_000) || typeof mark !== "string" || !/^[a-f0-9]{64}$/.test(mark)) return false;
  if (!serverMarks("passkey-page", asked).some((good) => timingSafeEqual(Buffer.from(good), Buffer.from(mark)))) return false;
  return JSON.parse(Buffer.from(asked, "base64url").toString("utf8")).until > Date.now();
}

async function newChallenge(purpose, memberId = null, { app = false } = {}) {
  // Old questions go as new ones are asked, so the table stays small.
  await sql(`delete from passkey_challenges where expires_at < now()`);
  const challenge = randomBytes(32);
  const token = randomBytes(32).toString("hex");
  await sql(
    `insert into passkey_challenges (id, purpose, member_id, token_hash, challenge_hash, expires_at)
     values ($1, $2, $3, $4, $5, now() + make_interval(mins => $6))`,
    [newId(), purpose, memberId, hashToken(token), hashToken(app ? onAppPage(challenge.toString("base64url")) : challenge.toString("base64url")), CHALLENGE_MINUTES]
  );
  return { challenge, token };
}

const isToken = (token) => typeof token === "string" && /^[a-f0-9]{64}$/.test(token);

/** Takes a question out of the database, so it can never be answered twice. Null when it is gone, late or for something else. */
async function takeChallenge(token, purpose, memberId = null, query = sql) {
  if (!isToken(token)) return null;
  const rows = await query(
    `delete from passkey_challenges
     where token_hash = $1 and purpose = $2 and member_id is not distinct from $3::text
     returning challenge_hash, expires_at > now() as in_time`,
    [hashToken(token), purpose, memberId]
  );
  return rows[0]?.in_time ? rows[0].challenge_hash : null;
}

/** The same for signing in, on the website or in the app: the row also says which member the app asked for. */
async function takeSignIn(token) {
  if (!isToken(token)) return null;
  const [row] = await sql(
    `delete from passkey_challenges where token_hash = $1 and purpose in ('sign-in', 'app')
     returning challenge_hash, member_id, expires_at > now() as in_time`,
    [hashToken(token)]
  );
  return row?.in_time ? row : null;
}

const isText = (value, most) => typeof value === "string" && value.length > 0 && value.length <= most;

/** Whether what was sent has the shape of a device's answer. What it says is checked later. */
function looksRight(answer, parts) {
  const inner = answer?.response;
  return Boolean(
    answer && typeof answer === "object" && !Array.isArray(answer) && isText(answer.id, 1400) && answer.rawId === answer.id &&
    answer.type === "public-key" && inner && typeof inner === "object" && !Array.isArray(inner) && parts.every((part) => isText(inner[part], 24_000))
  );
}

async function rowsOf(memberId, query = sql) {
  return query(`select id, member_id, sealed, created_at, last_used_at from passkeys where member_id = $1 order by created_at, id`, [memberId]);
}

const iso = (value) => (value ? new Date(value).toISOString() : null);

/** What is sealed in a row. Null when it no longer opens, so one damaged passkey does not hide the others. */
function opened(row) {
  try {
    return openedText(placeOf(row.member_id, row.id), row.sealed);
  } catch {
    return null;
  }
}

/** A member's passkeys, as they are shown: never a credential id or a key. A `broken` one can only be removed. */
export async function listPasskeys(memberId) {
  const rows = await rowsOf(memberId);
  const all = rows.map(opened);
  // None opens: this server is missing its key, and the passkeys themselves are fine. Nobody should remove them for that.
  if (rows.length && all.every((kept) => !kept)) {
    const [member] = await sql(`select * from household_members where household_id = $2 and id = $1`, [memberId, household()]);
    if (rows.length > 1 || withDetailsOrLocked("member", member).detailsLocked) throw new DataLocked();
  }
  return rows.map((row, i) => {
    const kept = all[i];
    return { id: row.id, name: kept?.name ?? "Passkey that can't be read", createdAt: iso(row.created_at), lastUsedAt: iso(row.last_used_at), ...(kept ? {} : { broken: true }) };
  });
}

/**
 * Added to "password changed" and "authenticator on": neither ends a passkey, so the person is told. "" when there are none.
 * It never fails: by then the change is made, and its answer carries the backup codes or the new sign-in.
 */
export async function passkeysLeftWords(memberId) {
  const [{ n }] = await sql(`select count(*)::int as n from passkeys where member_id = $1`, [memberId]).catch(() => [{ n: 0 }]);
  return n ? `You still have ${n === 1 ? "1 passkey" : `${n} passkeys`}: remove any you don't know.` : "";
}

/** What the member's device is asked in order to make a passkey. Null when they have as many as they may. */
export async function startAdding(member, { app = false } = {}) {
  const rows = await rowsOf(member.id);
  if (rows.length >= PASSKEYS_MOST) return null;
  const { challenge, token } = await newChallenge("add", member.id, { app });
  const { rpID } = passkeySite();
  const options = await generateRegistrationOptions({
    rpName: "Barakah",
    rpID,
    userID: handleOf(member.id),
    userName: member.email,
    userDisplayName: member.name || member.email,
    challenge: new Uint8Array(challenge),
    timeout: CHALLENGE_MINUTES * 60 * 1000,
    attestationType: "none",
    // A device that already has one says so, instead of making a second.
    excludeCredentials: rows.map(opened).filter(Boolean).map(({ credentialId, transports }) => ({ id: credentialId, transports })),
    authenticatorSelection: { residentKey: "required", userVerification: "required" },
    supportedAlgorithmIDs: ALGORITHMS,
  });
  if (!app) return { token, options };
  return { token, options, page: pageRequest({ challenge: options.challenge, person: options.user.id, name: options.user.name, known: options.excludeCredentials.map((x) => x.id) }) };
}

/**
 * Checks the device's answer and keeps the passkey. The question is used up in the same step that keeps
 * it, so a reset in between leaves nothing behind. A wrong answer uses it up too.
 * @returns {Promise<{ passkey: object } | { problem: "late" | "refused" | "full" | "known" | "cannot-keep" }>}
 */
export async function finishAdding(member, { token, response, name }) {
  const [asked] = isToken(token)
    ? await sql(`select challenge_hash from passkey_challenges where token_hash = $1 and purpose = 'add' and member_id = $2 and expires_at > now()`, [hashToken(token), member.id])
    : [];
  if (!asked) return { problem: "late" };
  const expected = asked.challenge_hash;
  const refuse = async (problem) => {
    await takeChallenge(token, "add", member.id);
    return { problem };
  };
  if (!looksRight(response, ["clientDataJSON", "attestationObject"])) return refuse("refused");
  if (response.clientExtensionResults?.credProps?.rk === false) return refuse("cannot-keep");
  const { rpID, origins } = passkeySite();
  let made;
  try {
    const { verified, registrationInfo } = await verifyRegistrationResponse({
      response,
      expectedChallenge: (challenge) => hashToken(challenge) === expected,
      expectedOrigin: origins,
      expectedRPID: rpID,
      requireUserVerification: true,
      supportedAlgorithmIDs: ALGORITHMS,
    });
    if (!verified) return refuse("refused");
    made = registrationInfo.credential;
  } catch {
    // The library's own words can quote the challenge, so they are neither logged nor shown.
    logEvent("warn", "passkey_add_refused", { memberId: member.id });
    return refuse("refused");
  }
  if (made.id !== response.id) return refuse("refused");
  const id = newId();
  const sent = response.response.transports;
  const kept = {
    name: passkeyName(name) || "Passkey",
    credentialId: made.id,
    publicKey: Buffer.from(made.publicKey).toString("base64url"),
    transports: Array.isArray(sent) ? [...new Set(sent.filter((t) => TRANSPORTS.has(t)))] : [],
  };
  const sealed = await sealedText(placeOf(member.id, id), kept);
  const problem = await withTransaction(async (query) => {
    await holdMember(query, member.id);
    await lockFor(query, `passkeys:${member.id}`);
    if ((await takeChallenge(token, "add", member.id, query)) !== expected) return "late";
    const [{ n }] = await query(`select count(*)::int as n from passkeys where member_id = $1`, [member.id]);
    if (n >= PASSKEYS_MOST) return "full";
    const saved = await query(
      `insert into passkeys (id, member_id, credential_hash, sealed, counter) values ($1, $2, $3, $4, $5)
       on conflict (credential_hash) do nothing returning id`,
      [id, member.id, hashToken(made.id), sealed, made.counter]
    );
    return saved.length ? null : "known";
  });
  if (problem) return { problem };
  return { passkey: { id, name: kept.name, createdAt: new Date().toISOString(), lastUsedAt: null } };
}

/** @returns {Promise<string | null>} the name as kept, or null when this member has no such passkey */
export async function renamePasskey(memberId, id, name) {
  const [row] = await sql(`select sealed from passkeys where id = $1 and member_id = $2`, [id, memberId]);
  if (!row) return null;
  const sealed = await sealedText(placeOf(memberId, id), { ...openedText(placeOf(memberId, id), row.sealed), name });
  const saved = await sql(`update passkeys set sealed = $3 where id = $1 and member_id = $2 and sealed = $4 returning id`, [id, memberId, sealed, row.sealed]);
  return saved.length ? name : null;
}

/** @returns {Promise<string | null>} the removed passkey's name, or null when this member has no such passkey */
export async function removePasskey(memberId, id) {
  const [row] = await sql(`delete from passkeys where id = $1 and member_id = $2 returning id, sealed`, [id, memberId]);
  if (!row) return null;
  try {
    return openedText(placeOf(memberId, row.id), row.sealed).name;
  } catch {
    // One that no longer opens can still be taken away.
    return "Passkey";
  }
}

/**
 * Someone's sign-in is being set up afresh: their passkeys go with their authenticator, and so does
 * any that is being added or used at this moment. A sign-in under way holds its passkey's row, so the
 * passkeys go first and the sessions after them: the session it made is then there to be removed.
 */
export async function removeAllPasskeys(memberId) {
  const removed = await withTransaction(async (query) => {
    await lockFor(query, `passkeys:${memberId}`);
    await query(`delete from passkey_challenges where member_id = $1`, [memberId]);
    const rows = await query(`delete from passkeys where member_id = $1 returning id`, [memberId]);
    await query(`delete from household_sessions where member_id = $1`, [memberId]);
    return rows.length;
  });
  if (removed) await recordSecurityEvent({ kind: "passkey_removed", memberId, subject: memberId });
}

/**
 * What any device is asked in order to sign in. The same for everyone: it names no account.
 * @param {string | null} [memberId] the one member whose passkey may answer: for the iPhone app, or someone signed in who proves it is them
 * @param {{ app?: boolean }} [how] whether the app's own page answers it
 */
export async function startSigningIn(memberId = null, { app = true } = {}) {
  const { challenge, token } = memberId ? await newChallenge("app", memberId, { app }) : await newChallenge("sign-in");
  const options = await generateAuthenticationOptions({
    rpID: passkeySite().rpID,
    challenge: new Uint8Array(challenge),
    timeout: CHALLENGE_MINUTES * 60 * 1000,
    allowCredentials: [],
    userVerification: "required",
  });
  return { token, options };
}

/**
 * Checks a device's answer and finds whose passkey it is.
 * Everything that is wrong with it gives the same "refused", whether or not the passkey is known.
 * With `proofOf`, a member already signed in only proves it is them: another person's passkey is refused, and no
 * new sign-in is made.
 * @returns {Promise<{ member: object, session: object } | { problem: "late" | "refused" | "password-first" }>}
 */
export async function finishSigningIn({ token, response, proofOf = null }) {
  const asked = await takeSignIn(token);
  if (!asked) return { problem: "late" };
  const expected = asked.challenge_hash;
  if (!looksRight(response, ["clientDataJSON", "authenticatorData", "signature", "userHandle"])) return { problem: "refused" };
  const [row] = await sql(
    `select p.id, p.member_id, p.sealed, p.counter, m.household_id
     from passkeys p join household_members m on m.id = p.member_id where p.credential_hash = $1`,
    [hashToken(response.id)]
  );
  if (!row || (proofOf && row.member_id !== proofOf)) return { problem: "refused" };
  // The passkey names one person: the rest of this sign-in happens in their household.
  adoptHousehold(row.household_id);
  const kept = openedText(placeOf(row.member_id, row.id), row.sealed);
  const refused = async () => {
    logEvent("warn", "passkey_refused", { memberId: row.member_id });
    await notePasskeyFailure(row.member_id);
    return { problem: "refused" };
  };
  if (kept.credentialId !== response.id) return refused();
  // The device also says whose passkey it is. It must be the same person as here.
  if (Buffer.from(response.response.userHandle, "base64url").toString("utf8") !== row.member_id) return refused();
  const { rpID, origins } = passkeySite();
  let counter;
  try {
    const { verified, authenticationInfo } = await verifyAuthenticationResponse({
      response,
      expectedChallenge: (challenge) => hashToken(challenge) === expected,
      expectedOrigin: origins,
      expectedRPID: rpID,
      requireUserVerification: true,
      credential: { id: kept.credentialId, publicKey: new Uint8Array(Buffer.from(kept.publicKey, "base64url")), counter: Number(row.counter), transports: kept.transports },
    });
    if (!verified) return refused();
    counter = authenticationInfo.newCounter;
  } catch {
    return refused();
  }
  // The app asked for one member, so only that member's passkey answers. Somebody else's good one on the
  // same phone is no attack: they sign in with their password there once.
  if (asked.member_id && asked.member_id !== row.member_id) return { problem: "password-first" };
  // Checked again as it is written: two answers at once cannot both pass on one count,
  // and one that was removed a moment ago signs nobody in. The sign-in is made in the same step.
  const session = await withTransaction(async (query) => {
    await holdMember(query, row.member_id);
    const used = await query(
      `update passkeys set counter = $2, last_used_at = now()
       where id = $1 and (counter < $2 or (counter = 0 and $2 = 0)) returning id`,
      [row.id, counter]
    );
    if (!used.length) return null;
    return proofOf ? {} : createSession(row.member_id, query);
  });
  if (!session) return refused();
  const member = await findMemberById(row.member_id);
  return member ? { member, session } : { problem: "refused" };
}

/** The activity list and an email tell the member, so a passkey they did not add does not go unseen. */
export async function tellPasskeyChange(member, { added, name, theme }) {
  await recordSecurityEvent({ kind: added ? "passkey_added" : "passkey_removed", memberId: member.id, subject: member.id });
  if (!emailConfigured() || !member.email) return;
  const mail = passkeyEmailTemplate({ toName: member.name, toEmail: member.email, added, passkey: name, theme: normalizeEmailTheme(theme) });
  // Sent before the answer, so the server is not put to sleep first; but a slow mail service holds nobody up for long.
  let timer;
  await Promise.race([
    sendEmail({ to: member.email, ...mail }).catch(() => {}),
    new Promise((done) => { timer = setTimeout(done, 4000); }),
  ]);
  clearTimeout(timer);
}
