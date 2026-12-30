/**
 * Files shared with people outside the household. The sender's device locks the file and
 * keeps the key in the link, so this server and its database hold only the locked copy.
 * Opening it takes three things: the link, an invited address, and a code sent there.
 */
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { household, sql, withHousehold } from "./db.js";
import { columns, read } from "./personal.js";
import { validateEmail } from "./validate.js";
import { openedText, sealedText } from "./vault.js";

export const SHARE_MAX_BODY = 4_200_000;
const CODE_MINUTES = 10;
const CODE_TRIES = 5;
const CODES_PER_HOUR = 5;
/** Wrong codes in all, over every code sent, before a person is shut out. */
const MISSES = 20;
const PEOPLE = 10;
export const SHARE_HOURS = [1, 24, 72, 168, 720];
export const SHARE_OPENS = [1, 3, 10];

const place = (id) => `share:${id}`;
const hash = (...parts) => createHash("sha256").update(parts.join("\0")).digest("hex");
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const ID = /^[A-Za-z0-9_-]{22}$/;
const SECRET = /^[A-Za-z0-9_-]{43}$/;
export const isShareSecret = (value) => SECRET.test(value);

/** Locked files do not outlive their link. */
async function sweep() {
  await sql(`update secure_shares set body = '' where body <> '' and (expires_at < now() or revoked_at is not null)`);
  await sql(`delete from secure_shares where expires_at < now() - interval '30 days'`);
}

/** @returns {{ problem: string } | { share: object }} */
export function checkShare(raw) {
  const text = (value) => (typeof value === "string" ? value : "");
  if (!ID.test(text(raw?.id)) || !SECRET.test(text(raw?.token)) || !ID.test(text(raw?.salt))) return { problem: "This share is not valid" };
  const body = text(raw.body);
  if (body.length < 40 || !/^[A-Za-z0-9+/]+={0,2}$/.test(body)) return { problem: "The locked file is not valid" };
  if (body.length > SHARE_MAX_BODY) return { problem: "The file is too large to share this way. The limit is 3 MB." };
  const list = Array.isArray(raw.emails) ? raw.emails : [];
  const emails = [];
  for (const one of list) {
    const checked = validateEmail(one);
    if (!checked.ok) return { problem: checked.message };
    if (!emails.includes(checked.email)) emails.push(checked.email);
  }
  if (!emails.length) return { problem: "Add at least one email address" };
  if (emails.length > PEOPLE) return { problem: `Share with ${PEOPLE} people at most` };
  if (!SHARE_HOURS.includes(raw.hours)) return { problem: "Choose how long the link works" };
  if (!SHARE_OPENS.includes(raw.maxOpens)) return { problem: "Choose how often it can be opened" };
  const title = text(raw.title).replace(/\s+/g, " ").trim().slice(0, 120) || "Shared file";
  return { share: { id: raw.id, token: raw.token, salt: raw.salt, body, emails, title, hours: raw.hours, maxOpens: raw.maxOpens, hasPassword: raw.hasPassword === true } };
}

/** @returns {Promise<{ expiresAt: string } | null>} null when the id is taken */
export async function createShare(memberId, share) {
  await sweep();
  const rows = await sql(
    `insert into secure_shares (id, member_id, token_hash, title, body, salt, has_password, max_opens, expires_at, household_id)
     values ($1, $2, $3, $4, $5, $6, $7, $8, now() + make_interval(hours => $9::int), $10)
     on conflict (id) do nothing returning expires_at`,
    [share.id, memberId, hash("token", share.token), await sealedText(place(share.id), share.title), share.body, share.salt, share.hasPassword, share.maxOpens, share.hours, household()]
  );
  if (!rows.length) return null;
  for (const email of share.emails) {
    await sql(`insert into secure_share_people (id, share_id, email) values ($1, $2, $3)`, [randomBytes(12).toString("hex"), share.id, await sealedText(place(share.id), email)]);
  }
  return { expiresAt: rows[0].expires_at };
}

/** What this member shared, newest first. Never the file. */
export async function listShares(memberId) {
  await sweep();
  const shares = await sql(
    `select id, title, has_password, max_opens, expires_at, revoked_at, created_at, expires_at < now() as expired
     from secure_shares where member_id = $1 and household_id = $2 order by created_at desc limit 50`,
    [memberId, household()]
  );
  const people = shares.length
    ? await sql(`select share_id, email, opens, last_opened_at, misses from secure_share_people where share_id = any($1::text[]) order by id`, [shares.map((s) => s.id)])
    : [];
  return shares.map((s) => ({
    id: s.id,
    title: openedText(place(s.id), s.title),
    hasPassword: s.has_password,
    maxOpens: s.max_opens,
    expiresAt: s.expires_at,
    createdAt: s.created_at,
    status: s.revoked_at ? "stopped" : s.expired ? "expired" : "active",
    people: people
      .filter((p) => p.share_id === s.id)
      .map((p) => ({ email: openedText(place(s.id), p.email), opens: p.opens, lastOpenedAt: p.last_opened_at, blocked: p.misses >= MISSES })),
  }));
}

export async function stopShare(memberId, id) {
  const rows = await sql(
    `update secure_shares set revoked_at = coalesce(revoked_at, now()), body = '' where id = $1 and member_id = $2 and household_id = $3 returning id`,
    [String(id || ""), memberId, household()]
  );
  return rows.length > 0;
}

/** A working link, or null. Every reason a link fails looks the same from outside. */
async function live(id, token) {
  if (!ID.test(String(id || "")) || !SECRET.test(String(token || ""))) return null;
  const [share] = await sql(
    `select s.id, s.token_hash, s.salt, s.has_password, s.max_opens, s.household_id, ${columns("member", "m", "sender_")}
     from secure_shares s join household_members m on m.id = s.member_id and m.household_id = s.household_id
     where s.id = $1 and s.revoked_at is null and s.expires_at > now() and s.body <> ''`,
    [id]
  );
  return share && same(hash("token", token), share.token_hash) ? { ...share, sender: read("member", share, "sender_").name } : null;
}

async function invited(share, email) {
  const checked = validateEmail(email);
  if (!checked.ok) return null;
  const people = await sql(`select id, email from secure_share_people where share_id = $1`, [share.id]);
  // Someone outside opens this: the share's own household decides how it opens.
  const person = await withHousehold(share.household_id, async () => people.find((p) => openedText(place(share.id), p.email) === checked.email));
  return person ? { id: person.id, email: checked.email } : null;
}

/**
 * Makes a code for an invited person.
 * @returns {Promise<null | { send: null | { email: string, code: string, sender: string } }>}
 *   null when the link does not work; `send` is null when no code may go out
 */
export async function requestCode({ id, token, email }) {
  const share = await live(id, token);
  if (!share) return null;
  const person = await invited(share, email);
  if (!person) return { send: null };
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const rows = await sql(
    `update secure_share_people set
       code_hash = $2, code_expires_at = now() + make_interval(mins => $3::int), code_tries = 0,
       codes_sent = case when codes_since > now() - interval '1 hour' then codes_sent + 1 else 1 end,
       codes_since = case when codes_since > now() - interval '1 hour' then codes_since else now() end
     where id = $1 and misses < $4 and opens < $5
       and (codes_since is null or codes_since <= now() - interval '1 hour' or codes_sent < $6)
     returning id`,
    [person.id, hash("code", person.id, token, code), CODE_MINUTES, MISSES, share.max_opens, CODES_PER_HOUR]
  );
  return { send: rows.length ? { email: person.email, code, sender: share.sender } : null };
}

/**
 * The locked file, for someone with the link, an invited address and the code sent there.
 * @returns {Promise<{ gone: true } | { wrong: true } | { body: string, salt: string, hasPassword: boolean }>}
 */
export async function openShare({ id, token, email, code }) {
  const share = await live(id, token);
  if (!share) return { gone: true };
  const person = await invited(share, email);
  if (!person) return { wrong: true };
  // Counted before it is checked, so tries made at the same moment cannot share a count.
  const [row] = await sql(
    `update secure_share_people set code_tries = code_tries + 1
     where id = $1 and code_hash is not null and code_expires_at > now() and code_tries < $2 and misses < $3
     returning code_hash`,
    [person.id, CODE_TRIES, MISSES]
  );
  if (!row) return { wrong: true };
  if (!same(hash("code", person.id, token, String(code || "").replace(/\s/g, "")), row.code_hash)) {
    await sql(`update secure_share_people set misses = misses + 1 where id = $1`, [person.id]);
    return { wrong: true };
  }
  const used = await sql(
    `update secure_share_people set code_hash = null, opens = opens + 1, last_opened_at = now()
     where id = $1 and code_hash = $2 and opens < $3 returning opens`,
    [person.id, row.code_hash, share.max_opens]
  );
  if (!used.length) return { wrong: true };
  const [file] = await sql(`select body from secure_shares where id = $1 and household_id = $2 and revoked_at is null and expires_at > now() and body <> ''`, [share.id, share.household_id]);
  return file ? { body: file.body, salt: share.salt, hasPassword: share.has_password } : { gone: true };
}
