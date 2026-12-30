import { wrapApi } from "../../lib/apiRoute.js";
import { requireMember } from "../../lib/auth.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { takeToken } from "../../lib/rateLimit.js";
import { confirmMember, refusal } from "../../lib/reauth.js";
import { applyCookies } from "../../lib/responseHeaders.js";

/** Proves it is still the signed-in person, before something hard to undo such as removing an import. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "confirm-member", max: 8, windowMs: 15 * 60 * 1000, extra: auth.member.id });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    const problem = await confirmMember(auth.member, (await readJson(request)) || {});
    if (problem) return reply(refusal(problem));
    return reply(json({ ok: true }));
  } catch {
    return error(500, "Could not check that. Try again.");
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/confirm" });
