import { bootstrapRequiresEmailProof } from "../../lib/bootstrapGate.js";
import { error, json } from "../../lib/http.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { turnstileConfigured, turnstileSiteKey } from "../../lib/turnstile.js";
import { wrapApi } from "../../lib/apiRoute.js";
import { isHosted } from "../../lib/hosting.js";

async function getHandler(incoming) {
  const request =
    incoming instanceof Request
      ? incoming
      : new Request("http://local/api/auth/providers", { method: "GET" });
  let limit = { ok: true };
  if (isHosted()) {
    limit = await takeToken(request, {
      label: "auth-providers",
      max: 60,
      windowMs: 60 * 1000,
    });
    if (!limit.ok) {
      return applyCookies(error(429, "Too many tries. Try again in a minute.", { retryAfterSec: limit.retryAfterSec }), limit.setCookie);
    }
  }
  // Password-only for now; Google/Apple stay off until re-enabled.
  // Do not advertise empty-household / bootstrap state, email readiness,
  // session TTL, or bot-check flags beyond what the login form needs.
  // Turnstile site keys are public by design — only return one when fully configured.
  const siteKey = turnstileConfigured() ? turnstileSiteKey() : "";
  return applyCookies(
    json({
      ok: true,
      providers: { google: false, apple: false, password: true },
      needsBootstrap: false,
      bootstrapRequiresEmailProof: bootstrapRequiresEmailProof(),
      inviteOnly: true,
      // Client treats a non-empty siteKey as "widget required"; no enabled flag.
      turnstileSiteKey: siteKey,
    }),
    limit.setCookie
  );
}

export const GET = wrapApi(getHandler, { route: "/api/auth/providers" });
