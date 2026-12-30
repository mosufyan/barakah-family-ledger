import { rejectCrossOrigin } from "../../lib/csrf.js";
import { issueAccessChallenge } from "../../lib/formChallenge.js";
import { wrapApi } from "../../lib/apiRoute.js";
import { error, json } from "../../lib/http.js";
import { takeGlobalToken, takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";

/** Per-visitor mint cap — each call inserts a form_challenges row. */
export const ACCESS_CHALLENGE_LIMIT = { max: 5, windowMs: 15 * 60 * 1000 };
/** Global mint cap so rotating IPs cannot fill the challenges table. */
export const ACCESS_CHALLENGE_GLOBAL = { max: 80, windowMs: 15 * 60 * 1000 };

/**
 * Public: mint a one-time challenge + CSRF cookie for the access request form.
 * POST only — minting creates DB rows (not a safe GET).
 */
async function postChallenge(request) {
  const cross = rejectCrossOrigin(request);
  if (cross) return cross;

  let rlCookie = "";
  try {
    const globalLimit = await takeGlobalToken({
      label: "access-challenge-global",
      max: ACCESS_CHALLENGE_GLOBAL.max,
      windowMs: ACCESS_CHALLENGE_GLOBAL.windowMs,
    });
    if (!globalLimit.ok) {
      return error(429, "Too many tries. Try again in a minute.", { retryAfterSec: globalLimit.retryAfterSec });
    }
    const limit = await takeToken(request, {
      label: "access-challenge",
      max: ACCESS_CHALLENGE_LIMIT.max,
      windowMs: ACCESS_CHALLENGE_LIMIT.windowMs,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        error(429, "Too many tries. Try again in a minute.", { retryAfterSec: limit.retryAfterSec }),
        rlCookie
      );
    }
    const issued = await issueAccessChallenge();
    return applyCookies(
      json({ ok: true, ...issued.challenge }, 200, {
        "set-cookie": issued.cookie,
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not start security check"), rlCookie);
  }
}

export const POST = wrapApi(postChallenge, { route: "/api/access-request/challenge" });
