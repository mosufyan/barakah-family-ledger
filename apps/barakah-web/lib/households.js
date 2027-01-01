import { randomBytes } from "node:crypto";
import { sql, withHousehold } from "./db.js";
import { nameToStore, openName } from "./sealing.js";

/** Today's household, from before there were many. Its data keeps its original encryption places. */
export const FOUNDING = "home-1";

/**
 * Where a household's record is encrypted. Each household has its own places, so a record
 * sealed for one can never be opened as another's.
 * @param {string} householdId
 * @param {string} place
 */
export function placeFor(householdId, place) {
  if (!householdId || typeof householdId !== "string") throw new Error("A household is required");
  return householdId === FOUNDING ? place : `${householdId}:${place}`;
}

/** Where a household's own name is sealed. */
export const householdNamePlace = (id) => placeFor(id, "household-name");
/** A household's name from its column, sealed or not. Empty when it cannot be opened. */
export const householdName = (id, stored) => (id ? openName(householdNamePlace(id), stored) : "");

/** @param {string} id */
export async function getHousehold(id, query = sql) {
  if (!id) return null;
  const [row] = await query(`select id, name, status, paused_at, created_at from households where id = $1`, [id]);
  return row ? { ...row, name: householdName(row.id, row.name) } : null;
}

/**
 * A new, empty household: its row, an empty ledger and the assistant's settings.
 * @param {{ name: string }} household
 * @returns {Promise<string>} its id
 */
export async function createHousehold({ name }, query = sql) {
  const id = `h-${randomBytes(9).toString("base64url")}`;
  await query(`insert into households (id, name) values ($1, $2)`, [id, await nameToStore(householdNamePlace(id), name, null, query)]);
  // Its first rows belong to the household, so they can only be written from inside it.
  const first = async (run) => {
    await run(`insert into household_ledger (household_id, payload) values ($1, '{}'::jsonb)`, [id]);
    await run(`insert into household_settings (household_id, key, value) values ($1, 'assistant_policy', '{}'::jsonb)`, [id]);
  };
  if (query === sql) await withHousehold(id, () => first(sql));
  else {
    // Inside a transaction the household was set when it began: step into the new one and back.
    const [{ was }] = await query(`select current_setting('app.household', true) as was`);
    await query(`select set_config('app.household', $1, true)`, [id]);
    await first(query);
    await query(`select set_config('app.household', $1, true)`, [was || ""]);
  }
  return id;
}
