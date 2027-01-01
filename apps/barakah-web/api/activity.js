import { buildActivity, ACTIVITY_DAYS } from "../lib/activityFeed.js";
import { wrapApi } from "../lib/apiRoute.js";
import { requireMember } from "../lib/auth.js";
import { household, sql } from "../lib/db.js";
import { error, json, rateLimited } from "../lib/http.js";
import { columns, withDetails } from "../lib/personal.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { editsFamily, ROLE_IDS } from "../src/roles.js";

/** Sign-ins, security and sharing, as the signed-in person's role allows. Reading only. */
async function getHandler(request) {
  let rlCookie = "";
  try {
    const auth = await requireMember(request, { roles: ROLE_IDS });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const me = auth.member;

    const limit = await takeToken(request, { label: "activity-get", max: 30, windowMs: 60 * 1000, extra: me.id });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(rateLimited(limit.retryAfterSec), rlCookie);
    }

    const owner = me.role === "owner";
    const since = `now() - interval '${ACTIVITY_DAYS} days'`;
    // Only this household's rows; and only the owner's queries read other people's.
    const home = household();
    const own = owner ? "" : "and member_id = $2";
    const args = owner ? [home] : [home, me.id];
    const [members, sessions, events, invites, shares, requests] = await Promise.all([
      sql(`select role, created_at, totp_enabled_at, ${columns("member")} from household_members where household_id = $1`, [home])
        .then((rows) => rows.map((row) => withDetails("member", row))),
      sql(`select member_id, created_at from household_sessions
           where member_id in (select id from household_members where household_id = $1) and created_at > ${since} ${own} order by created_at desc limit 200`, args),
      sql(`select kind, member_id, subject_hash, created_at from security_events where household_id = $1 and created_at > ${since} order by created_at desc limit 400`, [home]),
      !editsFamily(me.role)
        ? []
        : sql(`select role, invited_by, created_at, revoked_at, ${columns("invite")} from household_invites where household_id = $1 and created_at > ${since} order by created_at desc limit 100`, [home])
          .then((rows) => rows.map((row) => withDetails("invite", row))),
      sql(`select member_id, created_at, revoked_at from secure_shares where household_id = $1 and created_at > ${since} ${own} order by created_at desc limit 100`, args),
      owner
        ? sql(`select status, created_at, reviewed_at, reviewed_by from access_requests where household_id = $1 and created_at > ${since} order by created_at desc limit 100`, [home])
        : [],
    ]);

    return applyCookies(
      json({ ok: true, role: me.role, events: buildActivity({ me, members, sessions, events, invites, shares, requests }) }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not load Activity"), rlCookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/activity" });
