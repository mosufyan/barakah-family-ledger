/**
 * Cloudflare Turnstile verification for login + access-request.
 * Site key is public (served via /api/auth/providers). Secret stays server-only.
 * On hosted / production apps, Turnstile is required (fail closed if keys missing).
 */

import { cleanSecret } from "./email.js";
import { isHostedApp } from "./totpCrypto.js";
import { onCloudRun } from "./hosting.js";
import { cloudRunCaller } from "./rateLimit.js";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

export function turnstileSiteKey() {
  return cleanSecret(process.env.TURNSTILE_SITE_KEY || "");
}

export function turnstileSecretKey() {
  return cleanSecret(process.env.TURNSTILE_SECRET_KEY || "");
}

/** True when both site + secret keys are configured. */
export function turnstileConfigured() {
  return Boolean(turnstileSiteKey() && turnstileSecretKey());
}

/** Hosted / production must not fall back to math-only bot checks. */
export function turnstileRequired() {
  return isHostedApp();
}

/**
 * Verify a Turnstile response token.
 * @returns {Promise<{ ok: true } | { ok: false, message: string }>}
 */
export async function verifyTurnstileToken(token, { remoteIp } = {}) {
  const secret = turnstileSecretKey();
  if (!secret) {
    return { ok: false, message: "This isn't available yet. Ask the Barakah admin." };
  }
  const response = String(token || "").trim();
  if (!response || response.length > 2048) {
    return { ok: false, message: "Complete the human verification and try again." };
  }

  try {
    const body = new URLSearchParams();
    body.set("secret", secret);
    body.set("response", response);
    if (remoteIp) body.set("remoteip", String(remoteIp));

    const res = await fetch(SITEVERIFY, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body,
    });
    if (!res.ok) {
      return { ok: false, message: "Human verification failed. Try again." };
    }
    const data = await res.json().catch(() => ({}));
    if (data?.success === true) return { ok: true };
    return { ok: false, message: "Human verification failed. Try again." };
  } catch {
    return { ok: false, message: "Human verification unavailable. Try again." };
  }
}

/** Visitor IP from the hosting proxy (same source rate limits trust). */
export function visitorIp(request) {
  if (onCloudRun()) return cloudRunCaller(request);
  const real = (request.headers.get("x-real-ip") || "").split(",")[0].trim();
  return real || "";
}
