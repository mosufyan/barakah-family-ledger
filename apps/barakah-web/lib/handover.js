/**
 * Handing a household to another of its members, when the Barakah admin is asked to.
 * Nothing changes for 7 days, so the household's owner sees it coming and can stop it.
 */
import { newId } from "./auth.js";
import { logConsole } from "./appOwner.js";
import { sql, withTransaction, insideHousehold, withEveryHousehold } from "./db.js";
import { columns, read } from "./personal.js";

export const HANDOVER_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

/** The open handover for a household, with the names it is between, or null. */
export async function openHandover(home) {
  const rows = await insideHousehold(home, () => sql(
    `select o.id, o.due_at, o.to_member, ${columns("member", "t", "to_")}, ${columns("member", "f", "from_")}
     from ownership_handovers o
     left join household_members t on t.id = o.to_member and t.household_id = o.household_id
     left join household_members f on f.id = o.from_member and f.household_id = o.household_id
     where o.household_id = $1 and o.done_at is null and o.stopped_at is null`,
    [home]
  ));
  const [row] = rows;
  if (!row) return null;
  return { id: row.id, due_at: row.due_at, to_member: row.to_member, to_name: read("member", row, "to_").name, from_name: read("member", row, "from_").name };
}

/** @returns {Promise<"ok" | "busy">} */
export async function startHandover(home, { fromMember, toMember, now = new Date() }) {
  try {
    await insideHousehold(home, () => sql(
      `insert into ownership_handovers (id, household_id, from_member, to_member, due_at) values ($1, $2, $3, $4, $5)`,
      [newId(), home, fromMember, toMember, new Date(now.getTime() + HANDOVER_DAYS * DAY).toISOString()]
    ));
    return "ok";
  } catch (reason) {
    if (/unique|duplicate/i.test(String(reason?.message))) return "busy";
    throw reason;
  }
}

export async function stopHandover(home) {
  const rows = await insideHousehold(home, () => sql(
    `update ownership_handovers set stopped_at = now() where household_id = $1 and done_at is null and stopped_at is null returning id`,
    [home]
  ));
  return rows.length > 0;
}

/**
 * Carries out every handover that is due. Stops one whose new owner has left the household;
 * waits while the household is paused.
 * @returns {Promise<number>} how many households changed owner
 */
export async function runDueHandovers(now = new Date()) {
  // The one look across households: which handovers are due. Each is then carried out inside its own.
  const due = await withEveryHousehold(() => sql(
    `select o.id, o.household_id, o.from_member, o.to_member, h.status,
       exists (select 1 from household_members m where m.id = o.to_member and m.household_id = o.household_id and m.status = 'active') as to_here
     from ownership_handovers o join households h on h.id = o.household_id
     where o.done_at is null and o.stopped_at is null and o.due_at <= $1`,
    [now.toISOString()]
  ));
  let done = 0;
  for (const row of due) {
    if (!row.to_here) {
      await insideHousehold(row.household_id, () => sql(`update ownership_handovers set stopped_at = now() where id = $1 and household_id = $2 and done_at is null`, [row.id, row.household_id]));
      await logConsole({ action: "handover_stopped_member_left", householdId: row.household_id });
      continue;
    }
    if (row.status !== "active") continue;
    const changed = await insideHousehold(row.household_id, () => withTransaction(async (query) => {
      const claimed = await query(
        `update ownership_handovers set done_at = now() where id = $1 and household_id = $2 and done_at is null and stopped_at is null returning id`,
        [row.id, row.household_id]
      );
      if (!claimed.length) return false;
      // Links the old owner sent end here: only the person who made one can see or stop it.
      await query(
        `update secure_shares set revoked_at = now(), body = '' where household_id = $1 and revoked_at is null
           and member_id in (select id from household_members where household_id = $1 and role = 'owner')`,
        [row.household_id]
      );
      // What the old owner let the Barakah admin see ends too, and does not come back if they are ever the owner again.
      await query(`update household_grants set revoked_at = now() where household_id = $1 and what = 'family' and revoked_at is null`, [row.household_id]);
      // One owner per household: the old owner steps down before the new one steps up.
      await query(`update household_members set role = 'editor', updated_at = now() where household_id = $1 and role = 'owner'`, [row.household_id]);
      await query(`update household_members set role = 'owner', updated_at = now() where household_id = $1 and id = $2`, [row.household_id, row.to_member]);
      await logConsole({ action: "handover_done", householdId: row.household_id, memberId: row.to_member }, query);
      return true;
    }));
    if (changed) done += 1;
  }
  return done;
}

let lastRun = 0;
/** Runs due handovers at most every 10 minutes, from requests that are happening anyway. */
export async function maybeRunHandovers(now = Date.now()) {
  if (now - lastRun < 10 * 60 * 1000) return;
  lastRun = now;
  try {
    await runDueHandovers(new Date(now));
  } catch {
    lastRun = 0;
  }
}
