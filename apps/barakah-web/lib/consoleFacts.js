/**
 * What the Barakah admin sees about households: facts, never money, words or emails.
 * The only sealed record opened here is the owner's name; sizes come from the database without reading them.
 */
import { sql, withEveryHousehold } from "./db.js";
import { householdName } from "./households.js";
import { columns, read } from "./personal.js";

/** @returns {Promise<Array<object>>} one fact sheet per household */
export async function householdFacts() {
  return withEveryHousehold(async () => {
    const rows = await sql(`
      select h.id, h.name, h.status, h.created_at,
        ${columns("member", "o", "owner_")},
        (select count(*)::int from household_members m where m.household_id = h.id) as members,
        (select max(s.created_at) from household_sessions s join household_members m on m.id = s.member_id where m.household_id = h.id) as last_used_at,
        (select count(*)::int from household_sessions s join household_members m on m.id = s.member_id
           where m.household_id = h.id and s.created_at > now() - interval '7 days') as sign_ins_7,
        (select count(*)::int from security_events e
           where e.household_id = h.id and e.kind in ('login_failed', 'mfa_failed') and e.created_at > now() - interval '14 days') as failed_14,
        coalesce((select sum(pg_column_size(l.payload)) from household_ledger l where l.household_id = h.id), 0)
          + coalesce((select sum(pg_column_size(d.payload)) from daily_books d where d.household_id = h.id), 0)
          + coalesce((select sum(pg_column_size(r.body)) from daily_receipts r where r.household_id = h.id), 0) as storage_bytes,
        exists (select 1 from data_recovery r where r.household_id = h.id) as recovery_key,
        (select max(g.expires_at) from household_grants g where g.household_id = h.id and g.revoked_at is null and g.expires_at > now()) as grant_until,
        (select o.due_at from ownership_handovers o where o.household_id = h.id and o.done_at is null and o.stopped_at is null limit 1) as handover_due
      from households h
      left join household_members o on o.household_id = h.id and o.role = 'owner'
      order by h.created_at, h.id`);
    return rows.map((r) => ({
      id: r.id,
      name: householdName(r.id, r.name),
      status: r.status,
      owner: { name: read("member", r, "owner_").name },
      members: r.members,
      createdAt: r.created_at,
      lastUsedAt: r.last_used_at,
      storageBytes: Number(r.storage_bytes) || 0,
      signInsLast7: r.sign_ins_7,
      failedSignInsLast14: r.failed_14,
      recoveryKey: r.recovery_key,
      grant: r.grant_until ? { until: r.grant_until } : null,
      handover: r.handover_due ? { due: r.handover_due } : null,
    }));
  });
}

/** Totals across the whole app. */
export async function appTotals() {
  return withEveryHousehold(async () => {
    const [row] = await sql(`
      select (select count(*)::int from households) as households,
        (select count(*)::int from household_members) as members,
        (select count(*)::int from household_sessions where created_at > now() - interval '7 days') as sign_ins_7,
        (select count(*)::int from assistant_audit where created_at > now() - interval '30 days') as assistant_30`);
    return { households: row.households, members: row.members, signInsLast7: row.sign_ins_7, assistantUseLast30: row.assistant_30 };
  });
}

/** The console log, newest first, 100 at a time. */
export async function consoleLog({ before = null, household = null } = {}) {
  const when = before && !Number.isNaN(Date.parse(before)) ? new Date(before).toISOString() : null;
  const rows = await sql(
    `select l.id, l.at, l.action, l.household_id, h.name as household_name
     from app_console_log l left join households h on h.id = l.household_id
     where ($1::timestamptz is null or l.at < $1) and ($2::text is null or l.household_id = $2)
     order by l.at desc, l.id desc limit 100`,
    [when, household || null]
  );
  return rows.map((r) => ({ id: r.id, at: r.at, action: r.action, householdId: r.household_id, householdName: householdName(r.household_id, r.household_name) }));
}
