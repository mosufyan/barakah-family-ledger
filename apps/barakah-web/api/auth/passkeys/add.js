import { wrapApi } from "../../../lib/apiRoute.js";
import { requireMember } from "../../../lib/auth.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { failed } from "../../../lib/dataCrypto.js";
import { BAD_BODY_MESSAGE, error, json, rateLimited, readJson } from "../../../lib/http.js";
import { PASSKEYS_MOST, startAdding } from "../../../lib/passkeys.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { confirmMember, refusal } from "../../../lib/reauth.js";
import { applyCookies } from "../../../lib/responseHeaders.js";

/**
 * First half of adding a passkey: the password, and a code where the account has one, then the
 * question for the device. A stolen session alone must not be able to add an attacker's passkey.
 */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    // One count with the other places that ask for the password, so this is not a way to more guesses.
    const limit = await takeToken(request, { label: "confirm-member", max: 8, windowMs: 15 * 60 * 1000, extra: auth.member.id });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    const body = await readJson(request);
    if (!body) return reply(error(400, BAD_BODY_MESSAGE));
    const problem = await confirmMember(auth.member, body);
    if (problem) return reply(refusal(problem));
    const started = await startAdding(auth.member, { app: body.app === true });
    if (!started) return reply(error(409, `You can have up to ${PASSKEYS_MOST} passkeys. Remove one first.`));
    return reply(json({ ok: true, ...started }));
  } catch (reason) {
    return failed(reason, "Could not start adding a passkey. Try again.");
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/passkeys/add" });
