import { getIdentity } from "../cursor/identity.js";
import { wrapApi } from "../lib/apiRoute.js";
import { error, json } from "../lib/http.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { isHosted, onCloudRun } from "../lib/hosting.js";

/**
 * Returns the signed-in Cursor viewer for this private Live App.
 * Used by the SPA to show who is signed in and detect expired sessions.
 */
async function getHandler(request) {
  let limit = { ok: true };
  if (isHosted()) {
    limit = await takeToken(request, {
      label: "session",
      max: 120,
      windowMs: 60 * 1000,
    });
    if (!limit.ok) {
      return applyCookies(error(429, "Too many tries. Try again in a minute.", { retryAfterSec: limit.retryAfterSec }), limit.setCookie);
    }
  }

  // On Cloud Run there is no platform sign-in in front of the site: nothing sent by the caller is an identity.
  const identity = onCloudRun() ? { verified: false, reason: "household-sign-in" } : await getIdentity(request);
  if (!identity.verified) {
    // Public household apps authenticate with email/password, not Cursor SSO.
    // Treat missing Cursor identity as optional so the SPA does not show a re-login wall.
    return applyCookies(
      json({
        ok: true,
        optional: true,
        reason: identity.reason || "unauthenticated",
      }),
      limit.setCookie
    );
  }

  if (identity.kind === "key") {
    return applyCookies(
      json({
        ok: true,
        kind: "key",
        name: identity.name || "API key",
        stage: identity.stage || "production",
      }),
      limit.setCookie
    );
  }

  return applyCookies(
    json({
      ok: true,
      kind: "person",
      name: identity.name || "",
      email: identity.email || "",
      stage: identity.stage || "production",
      expiresAt: identity.expiresAt || null,
    }),
    limit.setCookie
  );
}

export const GET = wrapApi(getHandler, { route: "/api/session" });
