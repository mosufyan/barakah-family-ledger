/**
 * People's own details: an email, a name, why someone asked to join.
 *
 * They are stored sealed, exactly as the money is (lib/dataCrypto.js): one record per row, in the
 * column `personal`. An email is found without being stored readable, by its index: HMAC-SHA-256
 * of the normalised address under a key made from the server's secret (the column `email_index`).
 *
 * Every read and write of these details goes through this file. A row from before this, whose
 * `personal` is still empty, is read from its old columns until scripts/personal.mjs has sealed it.
 */
import { DataLocked, emailIndexes, normalizeEmail, openText, sealText, serverKeys } from "./dataCrypto.js";
import { sql } from "./db.js";
import { placeFor } from "./households.js";
import { withoutEmails } from "./validate.js";
import { ENCRYPTED_COLUMNS, recoveryKey, sealedAppText } from "./vault.js";

export { normalizeEmail, withoutEmails };

/** Each kind of record that holds someone's details: its table, what is inside, and whether a household owns it. */
export const KINDS = Object.freeze(Object.fromEntries(ENCRYPTED_COLUMNS.filter((c) => c.person).map((c) => [c.person, c])));

const kindOf = (kind) => {
  const found = KINDS[kind];
  if (!found) throw new Error("Not a kind of personal record");
  return found;
};

/** What an email is found by. Null when there is no address. */
export const emailIndex = (email) => emailIndexes(email)[0] ?? null;

const placeOf = (kind, id, home) => {
  const { app, place } = kindOf(kind);
  if (id === undefined || id === null || id === "") throw new Error("A personal record needs its row");
  return app ? place({ key: id }) : placeFor(home, place({ key: id }));
};

const clean = (kind, values) => Object.fromEntries(kindOf(kind).fields.map((f) => [f, String(values?.[f] ?? "")]));

/**
 * Seals someone's details for one row. `recovery` is the household's recovery key, or null.
 * @returns {{ personal: string, index: string | null }} what to store in `personal` and `email_index`
 */
export function sealWith(kind, { id, home = null }, values, recovery = null) {
  const kept = clean(kind, values);
  if ("email" in kept) kept.email = normalizeEmail(kept.email);
  return { personal: sealText(placeOf(kind, id, home), kept, recovery), index: emailIndex(kept.email) };
}

/**
 * The same, finding the recovery key itself. It reads the database, so inside a transaction
 * call it before the transaction begins.
 */
export async function seal(kind, { id, home = null }, values) {
  if (!kindOf(kind).app) return sealWith(kind, { id, home }, values, await recoveryKey(home));
  const kept = clean(kind, values);
  if ("email" in kept) kept.email = normalizeEmail(kept.email);
  return { personal: await sealedAppText(placeOf(kind, id), kept), index: emailIndex(kept.email) };
}

// Opening costs a post-quantum key step; the same sealed text opens to the same thing.
const openedOnce = new Map();
function openOnce(place, stored) {
  // Kept under the key in use, so what one key opened is never handed out under another.
  const key = `${serverKeys()[0].id}\0${place}\0${stored}`;
  if (openedOnce.has(key)) return openedOnce.get(key);
  const value = openText(place, stored);
  if (!value || typeof value !== "object") throw new Error("A personal record is not in the shape it was sealed in");
  if (openedOnce.size >= 500) openedOnce.clear();
  openedOnce.set(key, Object.freeze(value));
  return value;
}

/**
 * The columns a query selects so `read` can fill in someone's details. `from` is the table or its
 * name in the query; `prefix` keeps two people in one row apart. The old columns are only looked
 * at for a row that is not sealed yet, and are not named, so the query works once they are gone.
 */
export function columns(kind, from = kindOf(kind).table, prefix = "") {
  const { app, fields } = kindOf(kind);
  return [
    `${from}.id as ${prefix}pid`,
    ...(app ? [] : [`${from}.household_id as ${prefix}phome`]),
    `${from}.personal as ${prefix}personal`,
    ...fields.map((f) => `case when ${from}.personal is null then to_jsonb(${from})->>'${f}' end as ${prefix}${f}`),
  ].join(", ");
}

/**
 * Someone's details from a row: opened when sealed, else as the old columns have them.
 * A sealed record that does not open throws; it is never passed over for the old columns.
 * @returns {Record<string, string>} one text per field, never null
 */
export function read(kind, row, prefix = "") {
  const { fields } = kindOf(kind);
  const stored = row?.[`${prefix}personal`];
  if (stored) {
    const value = openOnce(placeOf(kind, row[`${prefix}pid`] ?? row.id, row[`${prefix}phome`] ?? row.household_id), stored);
    return Object.fromEntries(fields.map((f) => [f, String(value[f] ?? "")]));
  }
  return Object.fromEntries(fields.map((f) => [f, String(row?.[`${prefix}${f}`] ?? "")]));
}

/** The row with the details filled in, and without the sealed text. Null stays null. */
export function withDetails(kind, row) {
  if (!row) return null;
  const { personal: _sealed, email_index: _index, pid, phome: _phome, ...rest } = row;
  return { ...(rest.id === undefined && pid !== undefined ? { id: pid } : {}), ...rest, ...read(kind, row) };
}

/**
 * For the signed-in member only: when this server's key cannot open their details, they are still
 * who their session says, with the details left empty. Otherwise an owner whose server lost its
 * key could never reach the place where the recovery key is typed. Nothing is revealed by this:
 * every record that is read after it still refuses to open.
 */
export function withDetailsOrLocked(kind, row) {
  try {
    return withDetails(kind, row);
  } catch (reason) {
    if (!(reason instanceof DataLocked)) throw reason;
    const { personal: _sealed, email_index: _index, pid: _pid, phome: _phome, ...rest } = row;
    return { ...rest, ...Object.fromEntries(kindOf(kind).fields.map((f) => [f, ""])), detailsLocked: true };
  }
}

/**
 * The part of a query that finds rows by email. Rows are found by the index alone; only while
 * some row of this kind is not sealed yet is the address itself also compared, for those rows.
 * @param {number} n the number of the first free $ in the query
 * @returns {Promise<{ where: string, params: unknown[] }>} add `params` after the query's own
 */
export async function emailMatch(kind, from, email, n, query = sql) {
  const { table, index } = kindOf(kind);
  if (!index) throw new Error("This kind is not found by email");
  const byIndex = `${from}.${index} = any($${n}::text[])`;
  const indexes = emailIndexes(email);
  const [{ waiting }] = await query(`select exists (select 1 from ${table} where personal is null) as waiting`);
  if (!waiting) return { where: byIndex, params: [indexes] };
  return {
    where: `(${byIndex} or (${from}.personal is null and lower(to_jsonb(${from})->>'email') = $${n + 1}))`,
    params: [indexes, normalizeEmail(email)],
  };
}

/** The member with this email, in whichever household: an email belongs to one person only. */
export async function findMemberByEmail(email) {
  if (!normalizeEmail(email)) return null;
  const match = await emailMatch("member", "m", email, 1);
  const rows = await sql(`select m.* from household_members m where ${match.where} limit 1`, match.params);
  return withDetails("member", rows[0] || null);
}

/** Which household the member with this email is in, or null. Opens nothing. */
export async function householdOfEmail(email) {
  if (!normalizeEmail(email)) return null;
  const match = await emailMatch("member", "m", email, 1);
  const rows = await sql(`select m.household_id from household_members m where ${match.where} limit 1`, match.params);
  return rows[0]?.household_id || null;
}

/** Whether this email has an account, in any household. Opens nothing, and does not say which. */
export async function emailHasAccount(email) {
  return Boolean(await householdOfEmail(email));
}

/** Whether this email has an invite that still works, in any household. */
export async function hasOpenInvite(email) {
  if (!normalizeEmail(email)) return false;
  const match = await emailMatch("invite", "i", email, 1);
  const rows = await sql(
    `select i.id from household_invites i where ${match.where} and i.revoked_at is null and i.accepted_at is null and i.expires_at > now() limit 1`,
    match.params
  );
  return rows.length > 0;
}
