import { sql, withTransaction } from "../../lib/db.js";

/**
 * Tests only: one statement as the database's owner, outside the app's limited role and its row
 * rules. For setting a test up in ways the app itself may not (emptying a table it never empties,
 * ageing a row it never edits). The app has no such door: it always runs as barakah_app.
 */
export const asOwner = (text, params = []) => withTransaction(async (query) => {
  await query(`select set_config('role', 'none', true), set_config('app.household', '*', true)`);
  return query(text, params);
});

/** A made-up member of a household, for code that only needs the member to exist. */
export async function madeUpMember(id, household = "home-1") {
  await sql(
    `insert into household_members (id, email, name, password_hash, role, household_id) values ($1, $2, 'Made-up', 'x', 'viewer', $3) on conflict (id) do nothing`,
    [id, `${id}@example.test`, household]
  );
  return id;
}
