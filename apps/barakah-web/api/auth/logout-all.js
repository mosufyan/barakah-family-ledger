import {
  clearSessionCookie,
  destroyAllSessionsForMember,
  requireMember,
} from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json, rateLimited } from "../../lib/http.js";
import { clearDeviceCookie } from "../../lib/knownDevice.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { wrapApi } from "../../lib/apiRoute.js";

/** Sign out every session for the current member (this device included). */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { allowOwnerMfaSetup: true });
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "logout-all",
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

    await destroyAllSessionsForMember(auth.member.id);
    return applyCookies(
      json(
        { ok: true, message: "Signed out of all devices." },
        200,
        { "set-cookie": clearSessionCookie() }
      ),
      rlCookie,
      clearDeviceCookie()
    );
  } catch {
    return applyCookies(error(500, "Could not sign out all devices"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/logout-all" });
