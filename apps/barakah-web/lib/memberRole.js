import { freshBook } from "../src/daily/book.js";
import { ROLES, feedsFamily } from "../src/roles.js";
import { destroyAllSessionsForMember } from "./auth.js";
import { readDailyBook } from "./dailyBook.js";
import { keepBarakahCurrent } from "./dailySync.js";
import { household, sql } from "./db.js";

/**
 * Gives a member another role, signs them out so it holds at once, and brings Family in line: a Daily that starts
 * to count goes in, and one that stops counting is taken out. Their own Daily is never touched.
 * The caller has checked that an owner asked, and that `role` is one that can be given.
 * @returns {Promise<{ ok: boolean, message: string }>}
 */
export async function changeMemberRole(target, role) {
  const changed = await sql(
    `update household_members set role = $2, updated_at = now() where household_id = $3 and id = $1 and role <> 'owner' returning id`,
    [target.id, role, household()]
  );
  if (!changed.length) return { ok: false, message: "That role could not be changed." };
  await destroyAllSessionsForMember(target.id);
  let note = "";
  if (feedsFamily(role) !== feedsFamily(target.role)) {
    const starts = feedsFamily(role);
    const { book } = starts ? await readDailyBook(target.id) : { book: { ...freshBook(), wallets: [], entries: [] } };
    // Taking out is done as the role they had: a Viewer's Daily never writes to Family.
    if (book) await keepBarakahCurrent({ member: { id: target.id, role: starts ? role : target.role }, book, tell: (text) => { note = text; } });
    if (note) note = starts ? " Family could not take in all of their Daily yet." : " Family could not be updated just now, so what their Daily added is still there.";
  }
  return { ok: true, message: `${target.email} is now ${ROLES[role].a}. They will need to sign in again.${note}` };
}
