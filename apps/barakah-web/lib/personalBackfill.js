/**
 * The one-time move of people's details into their sealed form, for scripts/personal.mjs.
 * Nothing here returns, logs or throws an email, a name or a reason: only counts and row ids.
 */
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { emailIndexes, isSealed, recoveryPair, serverKeys } from "./dataCrypto.js";
import { sql, withEveryHousehold, withHousehold, withTransaction } from "./db.js";
import { KINDS, normalizeEmail, read, seal } from "./personal.js";
import { useRecovery } from "./vault.js";

const LATER = join(dirname(fileURLToPath(import.meta.url)), "..", "migrations", "later");
export const PHASE_B = "041_personal_plain_dropped.sql";
export const UNDO = "040_personal_sealed_undo.sql";

/** The old columns of one row, read without naming them, so this also runs once they are gone. */
const oldColumns = (fields) => fields.map((f) => `to_jsonb(t)->>'${f}' as old_${f}`).join(", ");
const rowColumns = ({ app, index, fields }) =>
  `t.id as pid${app ? "" : ", t.household_id as phome"}, t.personal${index ? `, t.${index} as found_by` : ""}, to_jsonb(t) ? 'email' as has_old, ${oldColumns(fields)}`;

async function eachRow(kind, where, batch, visit) {
  const spec = KINDS[kind];
  let last = null;
  for (;;) {
    const rows = await sql(
      `select ${rowColumns(spec)} from ${spec.table} t
       where ${where}${last === null ? "" : " and t.id > $2"} order by t.id limit $1`,
      last === null ? [batch] : [batch, last]
    );
    if (!rows.length) return;
    last = rows.at(-1).pid;
    for (const row of rows) await visit(row);
  }
}

const oldValues = (kind, row) => Object.fromEntries(KINDS[kind].fields.map((f) => [f, String(row[`old_${f}`] ?? "")]));

/** Whether a sealed record says the same as the row's old columns, and is found by the right index. */
function agrees(kind, row, { compareOld = true } = {}) {
  const { index, fields } = KINDS[kind];
  let now;
  try {
    now = read(kind, row);
  } catch {
    return false;
  }
  if (index && !emailIndexes(now.email).includes(row.found_by)) return false;
  // A row made after the change has no old copy to compare with.
  if (!compareOld || !row.has_old || row.old_email === null) return true;
  const old = oldValues(kind, row);
  return fields.every((f) => (f === "email" ? normalizeEmail(old[f]) : old[f]) === now[f]);
}

/**
 * The key this run would seal with must be the one the server writes with. A record sealed with
 * another key would lock its owner out, so when the newest stored money record was written for
 * a different key, nothing is sealed at all.
 */
export async function keyFits() {
  const mine = serverKeys()[0].id;
  const newest = await withEveryHousehold(() => sql(
    `select payload from (
       select payload, updated_at from household_ledger where payload ? 'pq'
       union all select payload, updated_at from daily_books where payload ? 'pq'
     ) written order by updated_at desc limit 1`
  ));
  const stored = newest[0]?.payload;
  return !isSealed(stored) || stored.keys[0]?.id === mine;
}

/**
 * Seals every row that is not sealed yet, a batch at a time. Safe to stop and run again: a row
 * already sealed is left alone. Each row is opened again and compared with its old columns before
 * it is kept; one that does not agree is put back as it was.
 * @returns {Promise<Record<string, { sealed: number, failed: number }>>} counts for each kind
 */
export async function backfillPersonal({ batch = 50, only = null } = {}) {
  if (!(await keyFits())) throw new Error("This data key is not the one the stored records were written with. Nothing was changed.");
  const counts = {};
  for (const kind of Object.keys(KINDS)) {
    if (only && only !== kind) continue;
    const { table, index } = KINDS[kind];
    const count = (counts[kind] = { sealed: 0, failed: 0 });
    await eachRow(kind, "t.personal is null", batch, async (row) => {
      try {
        const made = await seal(kind, { id: row.pid, home: row.phome }, oldValues(kind, row));
        const kept = await withTransaction(async (query) => {
          const written = await query(
            `update ${table} set personal = $2${index ? ", email_index = $3" : ""} where id = $1 and personal is null returning id`,
            index ? [row.pid, made.personal, made.index] : [row.pid, made.personal]
          );
          // Sealed meanwhile by the app itself: nothing to do.
          if (!written.length) return null;
          const [again] = await query(`select ${rowColumns(KINDS[kind])} from ${table} t where t.id = $1`, [row.pid]);
          if (!agrees(kind, again)) throw new Error("does not agree");
          return true;
        });
        if (kept) count.sealed += 1;
      } catch {
        // The transaction was undone, so the row is as it was. What went wrong is not repeated: it may hold an email.
        count.failed += 1;
      }
    });
  }
  return counts;
}

/**
 * Counts only: how many rows there are, how many are sealed, and whether the sealed ones open
 * and agree with the old columns.
 * @returns {Promise<{ ready: boolean, kinds: Record<string, { total: number, sealed: number, matching: number, mismatched: number, readable: number }> }>}
 */
export async function verifyPersonal({ batch = 200 } = {}) {
  const kinds = {};
  for (const kind of Object.keys(KINDS)) {
    const count = (kinds[kind] = { total: 0, sealed: 0, matching: 0, mismatched: 0, readable: 0 });
    await eachRow(kind, "true", batch, async (row) => {
      count.total += 1;
      // Rows whose old columns still hold something a person could read.
      if (row.has_old && KINDS[kind].fields.some((f) => String(row[`old_${f}`] ?? "") !== "")) count.readable += 1;
      if (!row.personal) return;
      count.sealed += 1;
      if (agrees(kind, row)) count.matching += 1;
      else count.mismatched += 1;
    });
  }
  const ready = Object.values(kinds).every((c) => c.sealed === c.total && c.mismatched === 0);
  return { ready, kinds };
}

/**
 * Going back: writes each sealed row's details into the old columns again, so the release from
 * before this change can read every row, including the ones made since.
 * @returns {Promise<Record<string, { restored: number, failed: number }>>}
 */
export async function restorePlain({ batch = 50 } = {}) {
  const counts = {};
  for (const kind of Object.keys(KINDS)) {
    const { table, fields } = KINDS[kind];
    const count = (counts[kind] = { restored: 0, failed: 0 });
    await eachRow(kind, "t.personal is not null", batch, async (row) => {
      try {
        if (!row.has_old) throw new Error("the old columns are gone");
        const now = read(kind, row);
        await sql(
          `update ${table} set ${fields.map((f, i) => `${f} = $${i + 2}`).join(", ")} where id = $1`,
          [row.pid, ...fields.map((f) => now[f])]
        );
        count.restored += 1;
      } catch {
        count.failed += 1;
      }
    });
  }
  return counts;
}

/**
 * When the server's key was lost and nobody is signed in: with the server's new key in place, a
 * household's recovery key opens its records, and they are written again for the new key. People
 * are found by email again afterwards. The founding household's key also brings back the app's own
 * records (requests to join, start links, the Barakah admin's address).
 * @returns {Promise<{ written: number, locked: number } | null>} null when no household has this key
 */
export async function recoverWithCode(code) {
  const pair = recoveryPair(code);
  if (!pair) return null;
  const [row] = await withEveryHousehold(() => sql(`select household_id from data_recovery where key_id = $1`, [pair.id]));
  if (!row) return null;
  return withHousehold(row.household_id, () => useRecovery(code));
}

/** Runs one file of migrations/later in a single transaction. Its statements stand alone. */
export async function runLater(name, { record = false } = {}) {
  const text = (await readFile(join(LATER, name), "utf8")).replace(/^\s*--.*$/gm, "");
  const statements = text.split(";").map((s) => s.trim()).filter(Boolean);
  await withTransaction(async (query) => {
    // The app's own queries run as a role that may not change tables; this one step is the database owner's.
    await query(`set local role none`);
    for (const statement of statements) await query(statement);
    // Written down with the change itself, by the owner: the app's role may not touch this list.
    if (record) await query(`insert into schema_migrations (name) values ($1) on conflict (name) do nothing`, [`later/${name}`]);
  });
  return statements.length;
}

/** Phase B: removes the old columns, only when every row is sealed and agrees. */
export async function finishPersonal() {
  const checked = await verifyPersonal();
  if (!checked.ready) return { done: false, ...checked };
  const [list] = await sql(`select to_regclass('public.schema_migrations') is not null as there`);
  await runLater(PHASE_B, { record: list.there });
  return { done: true, ...checked };
}

/** After restorePlain, and with the earlier release running: takes the new columns away again. */
export async function undoPersonal() {
  const restored = await restorePlain();
  if (Object.values(restored).some((c) => c.failed > 0)) return { done: false, restored };
  await runLater(UNDO);
  return { done: true, restored };
}
