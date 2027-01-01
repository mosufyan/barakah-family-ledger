/** Where encrypted records live, and the owner's recovery key that can open them all. */
import { createHmac, timingSafeEqual } from "node:crypto";
import { DataLocked, emailIndexes, isStale, keyId, newRecoveryCode, open, openText, parseText, recoveryPair, seal, sealText, serverKeys, serverMarks } from "./dataCrypto.js";
import { household, sql, withEveryHousehold, withHousehold, insideHousehold } from "./db.js";
import { FOUNDING, placeFor } from "./households.js";
import { isSealedText } from "./sealing.js";

// A mark names its household too, so a key row copied into another household is never used there.
// The founding household keeps the mark it already has.
const markOf = (pair, publicKey, home) => {
  const mac = createHmac("sha256", pair.secretKey).update("recovery key\0");
  if (home !== FOUNDING) mac.update(`${home}\0`);
  return mac.update(publicKey).digest("hex");
};
const same = (a, b) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

async function recoveryRow(home) {
  return (await insideHousehold(home, () => sql(`select key_id, public_key, mark, created_at from data_recovery where household_id = $1`, [home])))[0] || null;
}

/**
 * The recovery key a household's new records are also written for. Someone who can only reach the
 * database could put their own key there, so one this server did not mark is not used.
 */
export async function recoveryKey(home = household()) {
  const row = await recoveryRow(home);
  if (!row) return null;
  const publicKey = new Uint8Array(Buffer.from(row.public_key, "base64"));
  const maker = keyId(publicKey) === row.key_id && serverKeys().findIndex((pair) => same(markOf(pair, publicKey, home), row.mark));
  if (maker === false || maker < 0) return null;
  // Marked by the key before this one: mark it again, or it is lost when that key goes.
  if (maker > 0) await insideHousehold(home, () => sql(`update data_recovery set mark = $1 where household_id = $2 and key_id = $3`, [markOf(serverKeys()[0], publicKey, home), home, row.key_id]));
  return { id: row.key_id, publicKey };
}

/** Seals a record for the current household: its own place and its own recovery key. */
export const sealed = async (place, value) => {
  const home = household();
  return seal(placeFor(home, place), value, await recoveryKey(home));
};
export const sealedText = async (place, text) => {
  const home = household();
  return sealText(placeFor(home, place), text, await recoveryKey(home));
};
/** Opens a record of the current household. Another household's record does not open here. */
export const opened = (place, stored) => open(placeFor(household(), place), stored);
export const openedText = (place, stored) => openText(placeFor(household(), place), stored);

/** The app's own records, such as its notification key: they belong to no family's household. */
export const sealedAppText = async (place, text) => sealText(place, text, await withHousehold(FOUNDING, () => recoveryKey(FOUNDING)));
export const openedAppText = (place, stored) => openText(place, stored);

/** A profile photo, or nothing when it cannot be opened: a photo must never stop a sign-in. */
export function openAvatar(memberId, stored) {
  try {
    return openedText(`avatar:${memberId}`, stored) || null;
  } catch {
    return null;
  }
}

/** Every encrypted column: how to name a row's place, and whether it holds text. */
const COLUMNS = Object.freeze([
  { table: "household_ledger", key: "id", column: "payload", place: () => "ledger" },
  { table: "daily_books", key: "member_id", column: "payload", place: (row) => `daily:${row.key}` },
  { table: "household_members", key: "id", column: "avatar_data", text: true, place: (row) => `avatar:${row.key}` },
  { table: "assistant_live_messages", key: "id", column: "body", text: true, owner: "session_id", place: (row) => `chat:${row.owner}` },
  { table: "assistant_audit", key: "id", column: "summary", text: true, owner: "member_id", place: (row) => `audit:${row.owner}` },
  { table: "assistant_audit", key: "id", column: "meta", owner: "member_id", place: (row) => `audit:${row.owner}` },
  { table: "secure_shares", key: "id", column: "title", text: true, place: (row) => `share:${row.key}` },
  { table: "secure_share_people", key: "id", column: "email", text: true, owner: "share_id", home: "(select s.household_id from secure_shares s where s.id = secure_share_people.share_id)", place: (row) => `share:${row.owner}` },
  { table: "daily_receipts", key: "id", column: "body", owner: "member_id", place: (row) => `receipt:${row.owner}:${row.key}` },
  { table: "passkeys", key: "id", column: "sealed", text: true, owner: "member_id", home: "(select m.household_id from household_members m where m.id = passkeys.member_id)", place: (row) => `passkey:${row.owner}:${row.key}` },
  // These were readable before (lib/sealing.js). `waits`: a row that is not sealed yet is left for its own step, never sealed here.
  { table: "households", key: "id", column: "name", text: true, waits: true, home: "id", place: () => "household-name" },
  { table: "app_starts", key: "id", column: "household_name", text: true, waits: true, app: true, place: (row) => `start-name:${row.key}` },
  { table: "push_subscriptions", key: "id", column: "p256dh", text: true, waits: true, owner: "member_id", home: "(select m.household_id from household_members m where m.id = push_subscriptions.member_id)", place: (row) => `push-device:${row.owner}`, index: "endpoint", found: (value) => `idx:${serverMarks("push-endpoint", value.endpoint)[0]}` },
  { table: "household_members", key: "id", column: "totp_secret", text: true, waits: true, place: (row) => `totp:${row.key}` },
  { table: "household_members", key: "id", column: "totp_pending_cipher", text: true, waits: true, place: (row) => `totp:${row.key}` },
  { table: "app_owners", key: "id", column: "totp_secret", text: true, waits: true, app: true, place: () => "totp:console" },
  { table: "app_owners", key: "id", column: "console_totp_secret", text: true, waits: true, app: true, place: () => "totp:console" },
  { table: "app_owners", key: "id", column: "console_totp_pending_cipher", text: true, waits: true, app: true, place: () => "totp:console" },
  { table: "push_keys", key: "id", column: "private_key", text: true, app: true, place: () => "push" },
  // People's own details (lib/personal.js). `fields` are what is kept inside; `index` is the column an email is found by.
  { table: "household_members", key: "id", column: "personal", text: true, person: "member", fields: ["email", "name"], index: "email_index", place: (row) => `person:member:${row.key}` },
  { table: "household_invites", key: "id", column: "personal", text: true, person: "invite", fields: ["email", "name"], index: "email_index", place: (row) => `person:invite:${row.key}` },
  // These belong to no household: someone asking to join, a first-owner or start link, the Barakah admin, a linked account.
  { table: "access_requests", key: "id", column: "personal", text: true, app: true, person: "request", fields: ["first_name", "last_name", "email", "reason"], index: "email_index", place: (row) => `person:request:${row.key}` },
  { table: "household_bootstrap_tokens", key: "id", column: "personal", text: true, app: true, person: "bootstrap", fields: ["email"], index: "email_index", place: (row) => `person:bootstrap:${row.key}` },
  { table: "household_oauth", key: "id", column: "personal", text: true, app: true, person: "oauth", fields: ["email"], place: (row) => `person:oauth:${row.key}` },
  { table: "app_owners", key: "id", column: "personal", text: true, app: true, person: "appOwner", fields: ["email"], place: (row) => `person:appOwner:${row.key}` },
  { table: "app_starts", key: "id", column: "personal", text: true, app: true, person: "start", fields: ["email"], place: (row) => `person:start:${row.key}` },
].map((column) => Object.freeze(column)));
/** The same list, for the move to a new server: it checks each copied record is written for the new key. */
export const ENCRYPTED_COLUMNS = COLUMNS;

/**
 * Encrypts whatever is still readable, and renews what was written for other keys.
 * Each household's rows are written for that household's place and recovery key.
 * A row that someone changes meanwhile is left for the next round.
 * @param {ReturnType<typeof serverKeys>} [keys] what may open the rows
 * @param {string} [only] one household, when its recovery key changed
 * @returns {Promise<{ written: number, locked: number }>}
 */
export async function protectAll(keys = serverKeys(), only = null) {
  return withEveryHousehold(async () => {
    const homes = only ? [only] : (await sql(`select id from households order by id`)).map((r) => r.id);
    const count = { written: 0, locked: 0 };
    for (const home of homes) {
      const recovery = await recoveryKey(home);
      for (const { table, key, column, text, owner, place, home: homeOf, app, index, waits, found } of COLUMNS) {
        if (app && home !== FOUNDING) continue;
        // The app's own key belongs to no household; it is renewed once, with the founding household.
        const where = app ? "$1::text is not null" : `${homeOf || "household_id"} = $1`;
        const placed = (row) => (app ? place(row) : placeFor(home, place(row)));
        let last = null;
        for (;;) {
          const rows = await sql(
            `select ${key} as key, ${column} as stored${owner ? `, ${owner} as owner` : ""} from ${table}
             where ${where} and ${column} is not null${last === null ? "" : ` and ${key} > $2`} order by ${key} limit 50`,
            last === null ? [home] : [home, last]
          );
          if (!rows.length) break;
          last = rows.at(-1).key;
          for (const row of rows) {
            if (waits && !isSealedText(row.stored)) continue;
            const now = text ? parseText(row.stored) : row.stored;
            if (!isStale(now, recovery)) continue;
            try {
              const value = open(placed(row), now, keys);
              const next = seal(placed(row), value, recovery);
              // What an email is found by is made from the server's secret too, so it is renewed with the record.
              await sql(
                `update ${table} set ${column} = $2${text ? "" : "::jsonb"}${index ? `, ${index} = $4` : ""} where ${key} = $1 and ${column} = $3${text ? "" : "::jsonb"}`,
                [row.key, text ? `pq1:${Buffer.from(JSON.stringify(next)).toString("base64")}` : JSON.stringify(next), text ? row.stored : JSON.stringify(row.stored),
                  ...(index ? [found ? found(value) : emailIndexes(value?.email)[0] ?? null] : [])]
              );
              count.written += 1;
            } catch (reason) {
              if (!(reason instanceof DataLocked)) throw reason;
              count.locked += 1;
            }
          }
        }
      }
    }
    return count;
  });
}

let started = null;
/** Once for each running server, after it is up: data from before encryption gets encrypted. */
export function protectOnce(log = () => {}) {
  started ??= protectAll().then(log, (reason) => {
    started = null;
    log({ failed: String(reason?.message || reason).slice(0, 120) });
  });
  return started;
}

export async function recoveryStatus() {
  const home = household();
  const row = await recoveryRow(home);
  const usable = Boolean(row && (await recoveryKey(home)));
  return { ready: usable, createdAt: row?.created_at || null };
}

/** Makes a recovery key for the current household and writes its records for it. The old one stops working. */
export async function makeRecovery(memberId) {
  const home = household();
  const code = newRecoveryCode();
  const pair = recoveryPair(code);
  await sql(
    `insert into data_recovery (household_id, key_id, public_key, mark, created_by) values ($1, $2, $3, $4, $5)
     on conflict (household_id) do update set key_id = excluded.key_id, public_key = excluded.public_key,
       mark = excluded.mark, created_by = excluded.created_by, created_at = now()`,
    [home, pair.id, Buffer.from(pair.publicKey).toString("base64"), markOf(serverKeys()[0], pair.publicKey, home), memberId]
  );
  await protectAll(serverKeys(), home);
  return code;
}

/** Whether this is the current household's recovery key. */
export async function isRecoveryCode(code) {
  const pair = recoveryPair(code);
  return Boolean(pair && (await recoveryRow(household()))?.key_id === pair.id);
}

/** Opens the current household's records with its recovery key and writes them for this server's key. */
export async function useRecovery(code) {
  const home = household();
  const pair = recoveryPair(code);
  if (!pair || !(await isRecoveryCode(code))) return null;
  await sql(`update data_recovery set mark = $1 where household_id = $2 and key_id = $3`, [markOf(serverKeys()[0], pair.publicKey, home), home, pair.id]);
  return protectAll([...serverKeys(), pair], home);
}
