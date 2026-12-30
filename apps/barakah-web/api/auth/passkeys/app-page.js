import { wrapApi } from "../../../lib/apiRoute.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { BAD_BODY_MESSAGE, error, json, rateLimited, readJson } from "../../../lib/http.js";
import { isPageRequest } from "../../../lib/passkeys.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";

/** The page the iPhone app opens asks whether this server really wrote the request to add a passkey. It says yes or no, and nothing else. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const limit = await takeToken(request, { label: "passkey-page", max: 60, windowMs: 15 * 60 * 1000 });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    const body = await readJson(request);
    if (!body) return reply(error(400, BAD_BODY_MESSAGE));
    return reply(isPageRequest(body.asked, body.mark) ? json({ ok: true }) : error(400, "Go back to the Barakah app and try again."));
  } catch {
    return error(500, "Could not add a passkey. Go back to the Barakah app and try again.");
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/passkeys/app-page" });
