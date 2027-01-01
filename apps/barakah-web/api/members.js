import { destroyAllSessionsForMember, getSessionId, requireMember } from "../lib/auth.js";
import { normalizeAvatarDataUrl } from "../lib/avatar.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { dropWorthOnLeaving } from "../lib/dailySync.js";
import { household, sql } from "../lib/db.js";
import { error, json, readJson, rateLimited } from "../lib/http.js";
import { rememberDeviceQuietly } from "../lib/knownDevice.js";
import { removeAllPasskeys } from "../lib/passkeys.js";
import { columns, withDetails } from "../lib/personal.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { confirmMember, refusal } from "../lib/reauth.js";
import { recordSecurityEvent } from "../lib/securityEvents.js";
import { openAvatar } from "../lib/vault.js";
import { wrapApi } from "../lib/apiRoute.js";
import { givenRole, ROLE_IDS } from "../src/roles.js";
import { changeMemberRole } from "../lib/memberRole.js";

async function getHandler(request) {
  let rlCookie = "";
  try {
    const auth = await requireMember(request, { roles: ROLE_IDS });
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "members-get",
      max: 60,
      windowMs: 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    const rows = await sql(
      `select role, created_at, totp_enabled_at, avatar_data,
              (totp_secret is not null) as has_totp_secret, ${columns("member")}
       from household_members
       where household_id = $1
       order by case role when 'owner' then 0 when 'editor' then 1 when 'contributor' then 2 else 3 end, created_at`,
      [household()]
    );
    return applyCookies(
      json({
        ok: true,
        members: rows.map((row) => withDetails("member", row)).map((r) => ({
          id: r.id,
          email: r.email,
          name: r.name || "",
          role: r.role,
          createdAt: r.created_at,
          mfaEnabled: Boolean(r.totp_enabled_at && r.has_totp_secret),
          avatarData: normalizeAvatarDataUrl(openAvatar(r.id, r.avatar_data)),
        })),
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not list members"), rlCookie);
  }
}

/**
 * Owner actions on a member:
 * - { id, action: "revoke-sessions" } — sign the member out everywhere; for the owner's own id, everywhere but here
 * - { id, role: "contributor"|"editor"|"viewer" } — change role (not for owners)
 */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, {
      label: "members-mutate",
      max: 40,
      windowMs: 60 * 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    const body = await readJson(request);
    if (!body) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    const id = String(body.id || "").trim();
    if (!id) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);

    const rows = await sql(`select role, ${columns("member")} from household_members where household_id = $2 and id = $1 limit 1`, [
      id, household(),
    ]);
    const target = withDetails("member", rows[0] || null);
    if (!target) return applyCookies(error(404, "Member not found"), rlCookie);

    const action = String(body.action || "").trim();
    if (action === "revoke-sessions") {
      const self = target.id === auth.member.id;
      await destroyAllSessionsForMember(id, { keepSession: self ? await getSessionId(request) : null });
      return applyCookies(
        json({
          ok: true,
          action: "revoke-sessions",
          message:
            self
              ? "Your other devices were signed out."
              : `Signed out all sessions for ${target.email}.`,
        }),
        rlCookie,
        // Every device stopped being known just above; this one, still signed in, stays.
        self ? await rememberDeviceQuietly(request, id) : ""
      );
    }

    // Someone who lost their phone and their recovery codes sets the authenticator up again.
    if (action === "reset-mfa") {
      if (target.id === auth.member.id || target.role === "owner") {
        return applyCookies(error(400, "The owner's authenticator can't be reset here."), rlCookie);
      }
      const problem = await confirmMember(auth.member, body);
      if (problem) return applyCookies(refusal(problem), rlCookie);
      await sql(
        `update household_members
         set totp_secret = null, totp_enabled_at = null, totp_recovery_hashes = '[]'::jsonb,
             totp_pending_cipher = null, totp_pending_expires_at = null, totp_last_step = null, updated_at = now()
         where household_id = $2 and id = $1 and role <> 'owner'`,
        [id, household()]
      );
      // The device that was lost may hold a passkey too.
      await removeAllPasskeys(id);
      await destroyAllSessionsForMember(id);
      await recordSecurityEvent({ kind: "mfa_reset_by_owner", memberId: id, subject: id });
      return applyCookies(
        json({ ok: true, action, message: `${target.email} can sign in with their password and set up a new authenticator.` }),
        rlCookie
      );
    }

    if (body.role != null) {
      if (target.role === "owner") {
        return applyCookies(error(400, "Cannot change the owner role"), rlCookie);
      }
      const role = givenRole(body.role);
      if (!role) {
        return applyCookies(error(400, "Choose Contributor, Editor or Viewer"), rlCookie);
      }
      if (role === target.role) {
        return applyCookies(
          json({ ok: true, member: { id: target.id, email: target.email, role } }),
          rlCookie
        );
      }
      const done = await changeMemberRole(target, role);
      if (!done.ok) return applyCookies(error(409, done.message), rlCookie);
      return applyCookies(
        json({ ok: true, action: "set-role", member: { id: target.id, email: target.email, role }, message: done.message }),
        rlCookie
      );
    }

    return applyCookies(error(400, "Provide action or role"), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not update member"), rlCookie);
  }
}

/** Owner removes a non-owner household member (sessions cascade). */
async function deleteHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, {
      label: "members-delete",
      max: 20,
      windowMs: 60 * 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    const url = new URL(request.url);
    const id = String(url.searchParams.get("id") || "").trim();
    if (!id) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    if (id === auth.member.id) {
      return applyCookies(error(400, "You cannot remove yourself"), rlCookie);
    }

    const rows = await sql(`select role, ${columns("member")} from household_members where household_id = $2 and id = $1 limit 1`, [
      id, household(),
    ]);
    const target = withDetails("member", rows[0] || null);
    if (!target) return applyCookies(error(404, "Member not found"), rlCookie);
    if (target.role === "owner") {
      return applyCookies(error(400, "Cannot remove the household owner"), rlCookie);
    }

    await destroyAllSessionsForMember(id);
    await dropWorthOnLeaving(id, auth.member.id);
    await sql(`delete from household_members where household_id = $2 and id = $1`, [id, household()]);
    return applyCookies(
      json({
        ok: true,
        removed: true,
        message: `Removed ${target.email} from the household.`,
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not remove member"), rlCookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/members" });
export const POST = wrapApi(postHandler, { route: "/api/members" });
export const DELETE = wrapApi(deleteHandler, { route: "/api/members" });
