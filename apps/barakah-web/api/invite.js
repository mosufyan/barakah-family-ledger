import { findOpenInviteByToken, normalizeEmail } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../lib/http.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { validateToken } from "../lib/validate.js";
import { wrapApi } from "../lib/apiRoute.js";

async function invitePayload(token) {
  const invite = await findOpenInviteByToken(token);
  if (!invite) return null;
  return {
    email: normalizeEmail(invite.email),
    role: invite.role,
    name: invite.name || "",
    expiresAt: invite.expires_at,
  };
}

/** Validate an invite token for the register screen (no auth). Token in JSON body. */
async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;

    const limit = await takeToken(request, {
      label: "invite-validate",
      max: 30,
      windowMs: 15 * 60 * 1000,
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
    const tokenCheck = validateToken(body.token);
    if (!tokenCheck.ok) return applyCookies(error(400, "This invite has expired or was already used. Ask for a new one."), rlCookie);
    const invite = await invitePayload(tokenCheck.token);
    if (!invite) {
      return applyCookies(error(404, "This invite has expired or was already used. Ask for a new one."), rlCookie);
    }
    return applyCookies(json({ ok: true, invite }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not load invite"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/invite" });
