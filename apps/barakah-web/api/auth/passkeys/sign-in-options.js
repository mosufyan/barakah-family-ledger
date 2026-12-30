import { wrapApi } from "../../../lib/apiRoute.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, rateLimited, readJson } from "../../../lib/http.js";
import { knownDeviceMember } from "../../../lib/knownDevice.js";
import { PASSWORD_FIRST, startSigningIn } from "../../../lib/passkeys.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";

/** The question a device answers to sign in. It is the same for everyone and says nothing about who has an account. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    // The sign-in page asks each time it opens, so this allows more than the sign-in itself does.
    const limit = await takeToken(request, { label: "passkey-options", max: 60, windowMs: 15 * 60 * 1000 });
    const reply = (response) => applyCookies(response, limit.setCookie || "");
    if (!limit.ok) return reply(rateLimited(limit.retryAfterSec));
    const body = await readJson(request);
    if (body?.app !== true) return reply(json({ ok: true, ...(await startSigningIn()) }));
    // The iPhone app: only on a phone it has signed in on before (lib/passkeys.js says why).
    const memberId = await knownDeviceMember(request);
    return reply(memberId ? json({ ok: true, ...(await startSigningIn(memberId)) }) : error(403, PASSWORD_FIRST));
  } catch {
    return error(500, "Passkeys are not working right now. Sign in with your password.");
  }
}

export const POST = wrapApi(postHandler, { route: "/api/auth/passkeys/sign-in-options" });
