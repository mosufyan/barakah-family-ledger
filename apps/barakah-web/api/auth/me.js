import { householdName } from "../../lib/households.js";
import { getSessionMember, ownerMfaSetupRequired, pausedReason, publicMember } from "../../lib/auth.js";
import { sql } from "../../lib/db.js";
import { helpOf } from "../../lib/grants.js";
import { error, json } from "../../lib/http.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { wrapApi } from "../../lib/apiRoute.js";
import { isHosted } from "../../lib/hosting.js";

async function getHandler(request) {
  let rlCookie = "";
  try {
    if (isHosted()) {
      const limit = await takeToken(request, {
        label: "auth-me",
        max: 120,
        windowMs: 60 * 1000,
      });
      if (limit.setCookie) rlCookie = limit.setCookie;
      if (!limit.ok) {
        return applyCookies(error(429, "Too many tries. Try again in a minute.", { retryAfterSec: limit.retryAfterSec }), rlCookie);
      }
    }
    const member = await getSessionMember(request);
    if (!member) {
      return applyCookies(
        json({
          ok: false,
          authenticated: false,
        }),
        rlCookie
      );
    }
    const safeMember = publicMember(member);
    const [home] = await sql(`select name from households where id = $1`, [member.household_id]);
    const { grant, help } = await helpOf(member);
    return applyCookies(
      json({
        ok: true,
        authenticated: true,
        member: safeMember,
        mfaSetupRequired: ownerMfaSetupRequired(member),
        household: { name: householdName(member.household_id, home?.name), paused: pausedReason(member), grant, help },
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not load session"), rlCookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/auth/me" });
