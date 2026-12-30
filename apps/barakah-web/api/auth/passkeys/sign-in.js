import { wrapApi } from "../../../lib/apiRoute.js";
import { publicMember } from "../../../lib/auth.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { DataLocked } from "../../../lib/dataCrypto.js";
import { isHosted } from "../../../lib/hosting.js";
import { BAD_BODY_MESSAGE, error, json, rateLimited, readJson } from "../../../lib/http.js";
import { rememberDeviceQuietly } from "../../../lib/knownDevice.js";
import { incCounter } from "../../../lib/observability.js";
import { PASSWORD_FIRST, finishSigningIn } from "../../../lib/passkeys.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { LOGIN_LIMIT } from "../login.js";

const USE_PASSWORD = "Passkeys are not working right now. Sign in with your password.";

/**
 * Signs in with a passkey. The device checked the person as well as holding the key, so this is two
 * steps in one and no code follows. A paused person or household is told so by every route after
 * this one, exactly as after a password.
 *
 * There is no human check and no account-wide count here, unlike for a password: a signature cannot
 * be guessed, and an account-wide count would let a stranger lock someone out of their own passkey.
 */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    if (isHosted()) {
      // The same count as password sign-ins from this caller.
      const botCap = await takeToken(request, { label: "login-bot", max: 40, windowMs: LOGIN_LIMIT.windowMs });
      rlCookie = botCap.setCookie || "";
      if (!botCap.ok) return applyCookies(rateLimited(botCap.retryAfterSec), rlCookie);
    }
    const limit = await takeToken(request, { label: "passkey-sign-in", ...LOGIN_LIMIT });
    rlCookie = limit.setCookie || rlCookie;
    if (!limit.ok) return applyCookies(rateLimited(limit.retryAfterSec), rlCookie);

    const body = await readJson(request);
    if (!body) return applyCookies(error(400, BAD_BODY_MESSAGE), rlCookie);
    const { member, session, problem } = await finishSigningIn(body);
    if (problem === "late") return applyCookies(error(400, "That took too long. Try your passkey again.", { code: "passkey_late" }), rlCookie);
    if (problem === "password-first") return applyCookies(error(403, PASSWORD_FIRST), rlCookie);
    if (problem) {
      incCounter("auth_fail");
      return applyCookies(error(401, "That passkey does not work here. Sign in with your password."), rlCookie);
    }
    const safeMember = publicMember(member);
    return applyCookies(
      json({ ok: true, member: safeMember, mfaSetupRequired: Boolean(safeMember.mfaSetupRequired) }, 200, { "set-cookie": session.cookie }),
      rlCookie,
      await rememberDeviceQuietly(request, member.id)
    );
  } catch (reason) {
    return applyCookies(error(reason instanceof DataLocked ? 503 : 500, USE_PASSWORD), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/passkeys/sign-in" });
