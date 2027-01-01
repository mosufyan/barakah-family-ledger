/** Private links the Barakah admin makes, each starting one new household. */
import { randomBytes } from "node:crypto";
import { hashToken, newId, normalizeEmail } from "./auth.js";
import { logConsole } from "./appOwner.js";
import { sql, withHousehold } from "./db.js";
import { publicAppOrigin } from "./email.js";
import { columns, seal, withDetails } from "./personal.js";
import { nameToStore, openName } from "./sealing.js";
import { recoveryKey } from "./vault.js";
import { FOUNDING } from "./households.js";

export const START_DAYS = 7;
const TOKEN = /^[a-f0-9]{48}$/;
/** Where the name on a start link is sealed. */
export const startNamePlace = (id) => `start-name:${id}`;
const named = (row) => (row ? { ...row, household_name: openName(startNamePlace(row.id), row.household_name) } : row);
export const isStartToken = (value) => TOKEN.test(String(value || ""));

/** @returns {Promise<{ id: string, link: string, expiresAt: string }>} the link is shown this once */
export async function makeStart({ email, householdName, request }) {
  const token = randomBytes(24).toString("hex");
  const id = newId();
  const sealed = await seal("start", { id }, { email: normalizeEmail(email) });
  const [row] = await sql(
    `insert into app_starts (id, token_hash, personal, household_name, expires_at)
     values ($1, $2, $3, $4, now() + make_interval(days => $5)) returning expires_at`,
    [id, hashToken(token), sealed.personal, await nameToStore(startNamePlace(id), householdName, await withHousehold(FOUNDING, () => recoveryKey(FOUNDING))), START_DAYS]
  );
  await logConsole({ action: "start_made", detail: { start: id } });
  return { id, link: `${publicAppOrigin(request)}/#start=${encodeURIComponent(token)}`, expiresAt: row.expires_at };
}

/** A start link that can still be used, or null. Every reason it cannot looks the same. */
export async function openStart(token) {
  if (!isStartToken(token)) return null;
  const rows = await sql(
    `select id, household_name, ${columns("start")} from app_starts
     where token_hash = $1 and used_at is null and withdrawn_at is null and expires_at > now()`,
    [hashToken(token)]
  );
  return named(withDetails("start", rows[0] || null));
}

export async function listStarts() {
  const rows = await sql(
    `select id, household_name, expires_at, used_at, withdrawn_at, created_at, expires_at < now() as expired, ${columns("start")}
     from app_starts order by created_at desc limit 100`
  );
  return rows.map((row) => named(withDetails("start", row))).map((r) => ({
    id: r.id,
    email: r.email,
    householdName: r.household_name,
    createdAt: r.created_at,
    expiresAt: r.expires_at,
    status: r.used_at ? "used" : r.withdrawn_at ? "withdrawn" : r.expired ? "expired" : "waiting",
  }));
}

export async function withdrawStart(id) {
  const rows = await sql(
    `update app_starts set withdrawn_at = now() where id = $1 and used_at is null and withdrawn_at is null returning id`,
    [String(id || "")]
  );
  if (rows.length) await logConsole({ action: "start_withdrawn", detail: { start: rows[0].id } });
  return rows.length > 0;
}
