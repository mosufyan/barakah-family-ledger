import {
  memberHasMfa,
  requireMember,
} from "../../../lib/auth.js";
import { household, sql } from "../../../lib/db.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { passwordProblem, refusal, secondFactorProblem } from "../../../lib/reauth.js";
import { wrapApi } from "../../../lib/apiRoute.js";
import { isHosted } from "../../../lib/hosting.js";

/** Disable MFA after password + current authenticator or recovery code. */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "mfa-disable",
      max: 10,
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

    if (auth.member.role === "owner" && (isHosted() || process.env.NODE_ENV === "production")) {
      return applyCookies(
        error(403, "The household Owner must keep the authenticator on."),
        rlCookie
      );
    }
    if (!memberHasMfa(auth.member)) {
      return applyCookies(
        json({ ok: true, mfaEnabled: false, message: "Authenticator was already off." }),
        rlCookie
      );
    }

    const body = await readJson(request);
    if (!body) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    const password = String(body.password || "");
    const code = String(body.code || "").trim();
    const problem = await passwordProblem(auth.member, password);
    if (problem) return applyCookies(refusal(problem), rlCookie);

    // The same check as every other sign-in step: a code already used once is refused.
    const wrongCode = await secondFactorProblem(auth.member, code, "That authenticator or backup code is not right");
    if (wrongCode) return applyCookies(refusal(wrongCode), rlCookie);

    await sql(
      `update household_members
       set totp_secret = null,
           totp_enabled_at = null,
           totp_recovery_hashes = '[]'::jsonb,
           totp_pending_cipher = null,
           totp_pending_expires_at = null,
           updated_at = now()
       where household_id = $2 and id = $1`,
      [auth.member.id, household()]
    );

    return applyCookies(
      json({ ok: true, mfaEnabled: false, message: "Authenticator turned off." }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not turn off the authenticator. Try again."), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/mfa/disable" });
