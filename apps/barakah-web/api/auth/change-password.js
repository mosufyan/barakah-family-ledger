import {
  createSession,
  destroyAllSessionsForMember,
  hashPassword,
  memberHasMfa,
  publicMember,
  requireMember,
} from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { household, sql } from "../../lib/db.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { passkeysLeftWords } from "../../lib/passkeys.js";
import { rememberDeviceQuietly } from "../../lib/knownDevice.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { passwordProblem, refusal, secondFactorProblem } from "../../lib/reauth.js";
import { validatePassword } from "../../lib/validate.js";
import { wrapApi } from "../../lib/apiRoute.js";

/** Signed-in password change. Re-checks the current password and signs out other devices. */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { allowOwnerMfaSetup: true });
    if (auth.error) return applyCookies(error(auth.error.status, auth.error.message), rlCookie);

    const limit = await takeToken(request, {
      label: "change-password",
      max: 8,
      windowMs: 15 * 60 * 1000,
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
    const currentPassword = String(body.currentPassword || "");
    const nextPassword = String(body.newPassword || "");
    const problem = await passwordProblem(auth.member, currentPassword, "Current password is incorrect");
    if (problem) {
      return applyCookies(refusal(problem), rlCookie);
    }
    const passwordCheck = validatePassword(nextPassword);
    if (!passwordCheck.ok) return applyCookies(error(400, passwordCheck.message), rlCookie);
    if (currentPassword === nextPassword) {
      return applyCookies(error(400, "Choose a different password"), rlCookie);
    }

    if (memberHasMfa(auth.member)) {
      const code = String(body.code || "").trim();
      if (!code) return applyCookies(error(400, "Authenticator code required"), rlCookie);
      const wrongCode = await secondFactorProblem(auth.member, code, "Incorrect authenticator code");
      if (wrongCode) return applyCookies(refusal(wrongCode), rlCookie);
    }

    await sql(
      `update household_members
       set password_hash = $1, updated_at = now()
       where household_id = $3 and id = $2`,
      [hashPassword(nextPassword), auth.member.id, household()]
    );
    await destroyAllSessionsForMember(auth.member.id);
    const session = await createSession(auth.member.id);
    const passkeys = await passkeysLeftWords(auth.member.id);
    return applyCookies(
      json(
        {
          ok: true,
          member: publicMember(auth.member),
          message: `Password updated. Other devices were signed out. ${passkeys}`.trim(),
          passkeys,
        },
        200,
        { "set-cookie": session.cookie }
      ),
      rlCookie,
      // Every other device stopped being known just above; this one, which gave the password, stays.
      await rememberDeviceQuietly(request, auth.member.id)
    );
  } catch {
    return applyCookies(error(500, "Could not change password"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/change-password" });
