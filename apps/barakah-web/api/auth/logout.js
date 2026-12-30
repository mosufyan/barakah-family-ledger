import { clearSessionCookie, destroySession } from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json } from "../../lib/http.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { wrapApi } from "../../lib/apiRoute.js";
import { isHosted } from "../../lib/hosting.js";

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    if (isHosted()) {
      const limit = await takeToken(request, {
        label: "logout",
        max: 30,
        windowMs: 15 * 60 * 1000,
      });
      if (limit.setCookie) rlCookie = limit.setCookie;
      if (!limit.ok) {
        return applyCookies(error(429, "Too many tries. Try again in a minute.", { retryAfterSec: limit.retryAfterSec }), rlCookie);
      }
    }
    await destroySession(request);
  } catch {
    // ignore
  }
  return applyCookies(
    json({ ok: true }, 200, { "set-cookie": clearSessionCookie() }),
    rlCookie
  );
}

export const POST = wrapApi(postHandler, { route: "/api/auth/logout" });
