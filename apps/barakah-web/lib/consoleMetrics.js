/**
 * Everything the Barakah admin needs to see how the app is used and how it is doing, across every
 * household. Counts only: never a household's money, entries, notes or the words anyone typed.
 */
import { householdName } from "./households.js";
import { withEveryHousehold, sql } from "./db.js";

const n = (value) => Number(value) || 0;

export async function appMetrics() {
  return withEveryHousehold(async () => {
    const [row] = await sql(`
      select
        (select count(*)::int from households) as households,
        (select count(*)::int from households where status = 'paused' or paused_at is not null) as households_paused,
        (select count(*)::int from households where created_at > now() - interval '30 days') as households_new_30,
        (select count(*)::int from household_members) as members,
        (select count(*)::int from household_members where role = 'owner') as owners,
        (select count(*)::int from household_members where role = 'editor') as editors,
        (select count(*)::int from household_members where role = 'contributor') as contributors,
        (select count(*)::int from household_members where role = 'viewer') as viewers,
        (select count(*)::int from household_members where created_at > now() - interval '30 days') as members_new_30,
        (select count(*)::int from household_members where totp_enabled_at is not null) as with_mfa,
        (select count(*)::int from household_sessions where created_at > now() - interval '1 day') as sign_ins_1,
        (select count(*)::int from household_sessions where created_at > now() - interval '7 days') as sign_ins_7,
        (select count(*)::int from household_sessions where created_at > now() - interval '30 days') as sign_ins_30,
        (select count(distinct member_id)::int from household_sessions where created_at > now() - interval '7 days') as active_7,
        (select count(distinct member_id)::int from household_sessions where created_at > now() - interval '30 days') as active_30,
        (select count(*)::int from security_events where kind in ('login_failed', 'mfa_failed', 'passkey_failed', 'password_failed') and created_at > now() - interval '1 day') as failed_1,
        (select count(*)::int from security_events where kind in ('login_failed', 'mfa_failed', 'passkey_failed', 'password_failed') and created_at > now() - interval '7 days') as failed_7,
        (select count(*)::int from assistant_audit where created_at > now() - interval '1 day') as assistant_1,
        (select count(*)::int from assistant_audit where created_at > now() - interval '30 days') as assistant_30,
        (select count(*)::int from assistant_live_sessions where created_at > now() - interval '30 days') as live_30,
        (select count(*)::int from daily_books) as daily_people,
        (select count(*)::int from daily_books where updated_at > now() - interval '7 days') as daily_active_7,
        (select count(*)::int from daily_receipts) as receipts,
        (select count(*)::int from push_subscriptions) as push_devices,
        (select count(*)::int from secure_shares where revoked_at is null and (expires_at is null or expires_at > now())) as shares_open,
        (select count(*)::int from household_invites where accepted_at is null and revoked_at is null and expires_at > now()) as invites_open,
        (select count(*)::int from access_requests where status = 'pending') as requests_pending`);
    const usage = await sql(`
      select action, count(*)::int as n from assistant_audit
      where created_at > now() - interval '30 days' group by action order by n desc limit 12`);
    // What each person has used of the day's allowance: questions, spoken turns and the rest. Counts
    // by kind only; the key's first part, the person, is never read out.
    const used = await sql(`
      select substring(bucket_key from '[^:]+$') as kind, sum(count)::int as n from assistant_quota_buckets
      where window_start > now() - interval '1 day' group by 1 order by n desc limit 12`);
    const homes = await sql(`
      select h.id, h.name, h.status, h.paused_at,
        (select count(*)::int from household_members m where m.household_id = h.id) as members,
        (select count(*)::int from household_sessions s join household_members m on m.id = s.member_id
           where m.household_id = h.id and s.created_at > now() - interval '7 days') as sign_ins_7,
        (select max(s.created_at) from household_sessions s join household_members m on m.id = s.member_id
           where m.household_id = h.id) as last_seen,
        (select count(*)::int from assistant_audit a where a.household_id = h.id and a.created_at > now() - interval '30 days') as assistant_30,
        (select count(*)::int from daily_books d where d.household_id = h.id) as daily_people,
        (select count(*)::int from security_events e where e.household_id = h.id and e.kind in ('login_failed', 'mfa_failed', 'passkey_failed', 'password_failed')
           and e.created_at > now() - interval '7 days') as failed_7
      from households h order by h.created_at, h.id`);
    return {
      households: { total: n(row.households), paused: n(row.households_paused), newLast30: n(row.households_new_30) },
      people: {
        total: n(row.members), owners: n(row.owners), editors: n(row.editors), contributors: n(row.contributors), viewers: n(row.viewers),
        newLast30: n(row.members_new_30), withAuthenticator: n(row.with_mfa), activeLast7: n(row.active_7), activeLast30: n(row.active_30),
      },
      signIns: { today: n(row.sign_ins_1), last7: n(row.sign_ins_7), last30: n(row.sign_ins_30), failedToday: n(row.failed_1), failedLast7: n(row.failed_7) },
      assistant: { today: n(row.assistant_1), last30: n(row.assistant_30), liveTalksLast30: n(row.live_30), byKind: usage.map((u) => ({ kind: String(u.action), count: n(u.n) })), usedToday: used.map((u) => ({ kind: String(u.kind), count: n(u.n) })) },
      daily: { people: n(row.daily_people), activeLast7: n(row.daily_active_7), receipts: n(row.receipts) },
      other: { alertDevices: n(row.push_devices), openShares: n(row.shares_open), openInvites: n(row.invites_open), pendingRequests: n(row.requests_pending) },
      byHousehold: homes.map((h) => ({
        id: h.id, name: householdName(h.id, h.name), paused: h.status === "paused" || Boolean(h.paused_at), members: n(h.members), signInsLast7: n(h.sign_ins_7),
        lastSeen: h.last_seen ? new Date(h.last_seen).toISOString() : null, assistantLast30: n(h.assistant_30), dailyPeople: n(h.daily_people), failedLast7: n(h.failed_7),
      })),
    };
  });
}
