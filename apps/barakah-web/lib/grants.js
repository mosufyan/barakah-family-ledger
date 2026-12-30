/**
 * A household owner can let the App owner see the household's money totals for a while.
 * Checked on every look, so taking it back works at once.
 */
import { newId } from "./auth.js";
import { insideHousehold, sql as everywhere } from "./db.js";

/** Grants are a household's own rows: each query runs inside that household. */
const rowsOf = (householdId, text, params) => insideHousehold(householdId, () => everywhere(text, params));

export const GRANT_HOURS = [1, 24, 168];

/** @returns {Promise<{ id: string, until: string } | null>} */
export async function activeGrant(householdId, now = new Date()) {
  const rows = await rowsOf(householdId,
    `select id, expires_at from household_grants
     where household_id = $1 and revoked_at is null and expires_at > $2
     order by expires_at desc limit 1`,
    [householdId, now.toISOString()]
  );
  return rows[0] ? { id: rows[0].id, until: new Date(rows[0].expires_at).toISOString() } : null;
}

/** A new grant replaces any open one. */
export async function giveGrant(householdId, { memberId, hours }) {
  await endGrants(householdId);
  const [row] = await rowsOf(householdId,
    `insert into household_grants (id, household_id, granted_by, expires_at) values ($1, $2, $3, now() + make_interval(hours => $4)) returning expires_at`,
    [newId(), householdId, memberId, hours]
  );
  return { until: new Date(row.expires_at).toISOString() };
}

export async function endGrants(householdId) {
  const rows = await rowsOf(householdId,
    `update household_grants set revoked_at = now() where household_id = $1 and revoked_at is null and expires_at > now() returning id`,
    [householdId]
  );
  return rows.length;
}
