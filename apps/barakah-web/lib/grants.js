/**
 * What the Barakah admin may see or change in a household, and until when.
 * The household's owner gives Family and Zakat; each person gives only their own Daily.
 * A grant is checked on every look and every change, so stopping it, or its end, works at once.
 */
import { newId } from "./auth.js";
import { insideHousehold, lockFor, sql, withEveryHousehold, withTransaction } from "./db.js";
import { adminAccessEmailTemplate, emailConfigured, sendEmail } from "./email.js";
import { columns, read } from "./personal.js";

/** What an app from before the choices sends: yearly totals only. */
export const GRANT_HOURS = [1, 24, 168];
/** How long each kind of access can last, in hours, the usual one first. Only looking can have no end. */
export const GRANT_LENGTHS = { view: [24, 1, 168, 720], edit: [1, 24, 168] };
/** An ask nobody answers goes away, and after "Not now" the Barakah admin waits before asking again. */
export const ASK_DAYS = 7;
export const ASK_AGAIN_HOURS = 24;
/** Apps from before "Until I turn it off" need a date where there is none. */
export const NO_END = "2999-12-31T00:00:00.000Z";
const HOUR = 60 * 60 * 1000;

const iso = (value) => (value ? new Date(value).toISOString() : null);
const shown = (row) => ({ id: row.id, what: row.what, can: row.can, person: row.person, by: row.granted_by, since: iso(row.created_at), until: iso(row.can === "totals" ? row.expires_at : row.ends_at) });
/** Older servers read only `expires_at`, so it is the end of a totals grant alone. See migration 046. */
const OPEN = (now) => `(case when can = 'totals' then expires_at > ${now} else ends_at is null or ends_at > ${now} end)`;
/** Not stopped, not ended, and Family only while the person who gave it still owns the household. */
const LIVE = `g.revoked_at is null and (case when g.can = 'totals' then g.expires_at > $2 else g.ends_at > $2 or (g.ends_at is null and g.can = 'view') end)
  and exists (select 1 from household_members m where m.id = g.granted_by and m.household_id = g.household_id
    and (case when g.what = 'family' then m.role = 'owner' else m.id = g.person end))`;
const placeOf = (home, what, person) => `grant:${home}:${what}:${person || ""}`;

/** Every open grant of one household. */
export async function liveGrants(home, now = new Date()) {
  const rows = await insideHousehold(home, () => sql(
    `select g.* from household_grants g where g.household_id = $1 and ${LIVE} order by g.created_at desc, g.id`,
    [home, now.toISOString()]
  ));
  return rows.map(shown);
}

/** The open grant for Family, or for one person's Daily. @returns {Promise<ReturnType<typeof shown> | null>} */
export async function grantFor(home, what, person = null, now = new Date()) {
  return (await liveGrants(home, now)).find((g) => g.what === what && g.person === (person || null)) || null;
}

/** The open grant for Family, whatever it allows: every one shows at least the yearly totals. */
export const activeGrant = (home, now = new Date()) => grantFor(home, "family", null, now);

/** Every household's open grants, for the console's list. @returns {Promise<Map<string, object[]>>} */
export async function grantsEverywhere(now = new Date()) {
  const rows = await withEveryHousehold(() => sql(
    `select g.* from household_grants g where g.household_id <> $1 and ${LIVE} order by g.created_at desc, g.id`, ["", now.toISOString()]
  ));
  const all = new Map();
  for (const row of rows) all.set(row.household_id, [...(all.get(row.household_id) || []), shown(row)]);
  return all;
}

const endOpen = (query, home, what, person, now) => query(
  `update household_grants set revoked_at = $4 where household_id = $1 and what = $2 and person is not distinct from $3::text
     and revoked_at is null and ${OPEN("$4")} returning can`,
  [home, what, person, now.toISOString()]
);

/** A new grant ends the one before it and answers an open ask. The caller has checked who is giving it. */
export async function giveGrant(home, { memberId, what = "family", can = "totals", hours = null, now = new Date() }) {
  if (can === "edit" && !hours) throw new Error("Editing always has an end");
  const person = what === "daily" ? memberId : null;
  const until = hours ? new Date(now.getTime() + hours * HOUR) : null;
  await insideHousehold(home, () => withTransaction(async (query) => {
    await lockFor(query, placeOf(home, what, person));
    await endOpen(query, home, what, person, now);
    await query(
      `insert into household_grants (id, household_id, granted_by, what, can, person, created_at, expires_at, ends_at) values ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [newId(), home, memberId, what, can, person, now.toISOString(), can === "totals" ? iso(until) : now.toISOString(), can === "totals" ? null : iso(until)]
    );
    await query(
      `update grant_requests set answered_at = $4, answer = 'given' where household_id = $1 and what = $2 and person is not distinct from $3::text and answered_at is null`,
      [home, what, person, now.toISOString()]
    );
  }));
  return { until: iso(until) };
}

/** Stops it now. @returns {Promise<string>} what it allowed, or "" when nothing was open */
export async function endGrants(home, { what = "family", person = null, now = new Date() } = {}) {
  const rows = await insideHousehold(home, () => withTransaction(async (query) => {
    await lockFor(query, placeOf(home, what, person));
    return endOpen(query, home, what, person, now);
  }));
  return rows[0]?.can || "";
}

// ——— Asking ———

/** Asks still waiting for an answer. */
export async function openAsks(home, now = new Date()) {
  const rows = await insideHousehold(home, () => sql(
    `select what, can, person, asked_at from grant_requests where household_id = $1 and answered_at is null and asked_at > $2 order by asked_at desc`,
    [home, new Date(now.getTime() - ASK_DAYS * 24 * HOUR).toISOString()]
  ));
  return rows.map((r) => ({ what: r.what, can: r.can, person: r.person, at: iso(r.asked_at) }));
}

/**
 * The Barakah admin asks. It opens nothing.
 * @returns {Promise<"asked" | "waiting" | "later">}
 */
export async function askForAccess(home, { what, can, person = null, now = new Date() }) {
  return insideHousehold(home, () => withTransaction(async (query) => {
    await lockFor(query, placeOf(home, what, person));
    const [last] = await query(
      `select id, asked_at, answered_at, answer from grant_requests where household_id = $1 and what = $2 and person is not distinct from $3::text
       order by asked_at desc limit 1`,
      [home, what, person]
    );
    const since = (when) => now.getTime() - new Date(when).getTime();
    if (last && !last.answered_at) {
      if (since(last.asked_at) < ASK_DAYS * 24 * HOUR) return "waiting";
      await query(`update grant_requests set answered_at = $3, answer = 'late' where household_id = $1 and id = $2`, [home, last.id, now.toISOString()]);
    }
    if (last?.answer === "no" && since(last.answered_at) < ASK_AGAIN_HOURS * HOUR) return "later";
    await query(`insert into grant_requests (id, household_id, what, can, person, asked_at) values ($1, $2, $3, $4, $5, $6)`, [newId(), home, what, can, person, now.toISOString()]);
    return "asked";
  }));
}

/** "Not now". */
export async function declineAsk(home, { what, person = null, now = new Date() }) {
  const rows = await insideHousehold(home, () => withTransaction(async (query) => {
    await lockFor(query, placeOf(home, what, person));
    return query(
      `update grant_requests set answered_at = $4, answer = 'no' where household_id = $1 and what = $2 and person is not distinct from $3::text and answered_at is null returning id`,
      [home, what, person, now.toISOString()]
    );
  }));
  return rows.length > 0;
}

/**
 * What one signed-in person is told: the access to Family, which everyone here sees, the access to
 * their own Daily, and what they are asked for. Another person's Daily is never mentioned.
 */
export async function helpOf(member, now = new Date()) {
  const home = member.household_id;
  const [grants, asks] = await Promise.all([liveGrants(home, now), openAsks(home, now)]);
  const plain = (grant) => (grant ? { can: grant.can, since: grant.since, until: grant.until } : null);
  const family = grants.find((g) => g.what === "family");
  return {
    // The older apps read this one, and need a date in it.
    grant: family ? { until: family.until || NO_END } : null,
    help: {
      family: plain(family),
      daily: plain(grants.find((g) => g.what === "daily" && g.person === member.id)),
      asks: asks.filter((a) => (a.what === "family" ? member.role === "owner" : a.person === member.id)).map(({ what, can, at }) => ({ what, can, at })),
    },
  };
}

// ——— The monthly reminder ———

/**
 * Emails each person whose grant has no end, once a month while it is on. The turn is taken before the email
 * goes, so two servers cannot both send it, and given back when it could not be sent.
 * @returns {Promise<number>} how many were sent
 */
export async function runGrantReminders(now = new Date(), send = sendEmail) {
  const month = (when) => { const d = new Date(when); d.setUTCMonth(d.getUTCMonth() + 1); return d; };
  const rows = await withEveryHousehold(() => sql(
    `select g.id, g.household_id, g.what, g.told_at, g.created_at, ${columns("member", "o", "owner_")}
     from household_grants g join household_members o on o.id = g.granted_by and o.household_id = g.household_id
     where g.household_id <> $1 and g.can = 'view' and g.ends_at is null and ${LIVE}`,
    ["", now.toISOString()]
  ));
  let sent = 0;
  for (const row of rows) {
    if (month(row.told_at || row.created_at) > now) continue;
    const claim = (told, was) => insideHousehold(row.household_id, () => sql(
      `update household_grants set told_at = $3 where household_id = $1 and id = $2 and revoked_at is null and told_at is not distinct from $4::timestamptz returning id`,
      [row.household_id, row.id, told, was]
    ));
    const was = iso(row.told_at);
    if (!(await claim(now.toISOString(), was)).length) continue;
    try {
      const { name, email } = read("member", row, "owner_");
      const said = await send({ to: email, ...adminAccessEmailTemplate({ toName: name, toEmail: email, what: row.what, since: row.created_at }) });
      if (!said?.ok) throw new Error("not sent");
      sent += 1;
    } catch {
      await claim(was, now.toISOString()).catch(() => {});
    }
  }
  return sent;
}

let lastRun = 0;
/** Looks at most every 10 minutes, from requests that are happening anyway. */
export async function maybeRunGrantReminders(now = Date.now()) {
  if (now - lastRun < 10 * 60 * 1000 || !emailConfigured()) return;
  lastRun = now;
  try {
    await runGrantReminders(new Date(now));
  } catch {
    lastRun = 0;
  }
}
