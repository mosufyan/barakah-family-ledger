import { wrapApi } from "../../lib/apiRoute.js";
import { requireMember } from "../../lib/auth.js";
import { household } from "../../lib/db.js";
import { error, json } from "../../lib/http.js";
import { listOwnerSecurityEvents } from "../../lib/opsStatus.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";

/** Failed sign-ins and other security events in this household only, for its owner. */
async function getHandler(request) {
  try {
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "owner-sign-ins", max: 60, windowMs: 60 * 1000, extra: auth.member.id });
    if (!limit.ok) return applyCookies(error(429, "Too many tries. Try again in a minute.", { retryAfterSec: limit.retryAfterSec }), limit.setCookie || "");
    // Never fall back to every household's events.
    const own = household();
    if (!own) return error(403, "No household");
    const events = await listOwnerSecurityEvents({ household: own, hours: 24 * 7, limit: 60 });
    return applyCookies(json({ ok: true, events }, 200, { "cache-control": "no-store" }), limit.setCookie || "");
  } catch {
    return error(500, "Could not load sign-in activity");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/owner/sign-ins" });
