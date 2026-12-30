import { createHash, randomBytes, randomInt } from "node:crypto";
import { newId } from "./auth.js";
import { sql } from "./db.js";
import { getCookie, setCookie } from "./http.js";
import { turnstileConfigured } from "./turnstile.js";
import { isHosted, KNOWN_ORIGINS } from "./hosting.js";

const CSRF_COOKIE = "fl_access_csrf";
const CHALLENGE_TTL_SEC = 10 * 60;
/** Stored answer when Turnstile replaces the math prompt. */
const TURNSTILE_ANSWER = "turnstile";

function sha256(value) {
  return createHash("sha256").update(String(value), "utf8").digest("hex");
}

function pruneChances(chance = 0.05) {
  if (Math.random() > chance) return;
  void sql(`delete from form_challenges where expires_at < now() - interval '1 day'`).catch(() => {});
}

/**
 * Allowed browser origins for this deployment.
 * Never trust Host / X-Forwarded-Host (spoofable) — same policy as hosted rate limits.
 * Local/dev may include request.url origin for Vite; hosted uses APP_ORIGIN + known hosts only.
 */
function allowedOrigins(request) {
  const origins = new Set();
  const add = (value) => {
    if (!value) return;
    try {
      origins.add(new URL(value).origin);
    } catch {
      // ignore
    }
  };

  const appOrigin = String(process.env.APP_ORIGIN || "").trim();
  if (appOrigin) {
    try {
      const parsed = new URL(appOrigin);
      const localHttp =
        parsed.protocol === "http:" &&
        (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
        !isHosted();
      if (parsed.protocol === "https:" || localHttp) add(parsed.origin);
    } catch {
      // ignore malformed APP_ORIGIN
    }
  }

  // The site's own public hosts only — never sibling product hostnames
  // (those would widen CSRF to other apps on the same CDN).
  for (const known of KNOWN_ORIGINS) origins.add(known);

  // Local Vite / PGlite only — do not mirror Host or X-Forwarded-* on hosted.
  if (!isHosted()) {
    try {
      add(new URL(request.url).origin);
    } catch {
      // ignore
    }
  }

  return origins;
}

/** Same-site Origin / Referer check for browser POSTs. */
export function assertSameOrigin(request) {
  const origin = (request.headers.get("origin") || "").trim();
  const referer = (request.headers.get("referer") || "").trim();
  const allowed = allowedOrigins(request);

  if (origin) {
    if (allowed.has(origin)) return { ok: true };
    return { ok: false, message: "Something went wrong sending that. Try again." };
  }

  if (referer) {
    try {
      const refOrigin = new URL(referer).origin;
      if (allowed.has(refOrigin)) return { ok: true };
    } catch {
      return { ok: false, message: "Something went wrong sending that. Try again." };
    }
    return { ok: false, message: "Something went wrong sending that. Try again." };
  }

  // Non-browser clients without Origin/Referer — reject public form posts.
  return { ok: false, message: "Missing request origin" };
}

/** Issue a short-lived CSRF challenge for the access form (math fallback or Turnstile). */
export async function issueAccessChallenge() {
  pruneChances();
  const id = newId();
  const csrf = randomBytes(24).toString("hex");
  const useTurnstile = turnstileConfigured();
  let answer;
  let prompt;
  if (useTurnstile) {
    answer = TURNSTILE_ANSWER;
    prompt = "";
  } else {
    const a = randomInt(2, 10);
    const b = randomInt(2, 10);
    answer = String(a + b);
    prompt = `What is ${a} + ${b}?`;
  }
  const expiresAt = new Date(Date.now() + CHALLENGE_TTL_SEC * 1000).toISOString();

  await sql(
    `insert into form_challenges (id, purpose, csrf_hash, answer_hash, expires_at)
     values ($1, 'access-request', $2, $3, $4)`,
    [id, sha256(csrf), sha256(answer), expiresAt]
  );

  // CSRF is cookie-only (readable, not HttpOnly) — never return the token in JSON.
  const cookie = setCookie(CSRF_COOKIE, csrf, {
    maxAgeSec: CHALLENGE_TTL_SEC,
    httpOnly: false,
  });
  return {
    challenge: {
      challengeId: id,
      prompt,
      botCheck: useTurnstile ? "turnstile" : "math",
      expiresAt,
    },
    cookie,
  };
}

/**
 * Validate CSRF header/cookie + challenge answer; consume the challenge.
 * @returns {{ ok: true } | { ok: false, message: string }}
 */
export async function consumeAccessChallenge(
  request,
  { challengeId, csrfHeader, answer, allowTurnstilePass = false }
) {
  const id = String(challengeId || "").trim();
  const headerCsrf = String(csrfHeader || "").trim();
  const cookieCsrf = String(getCookie(request, CSRF_COOKIE) || "").trim();
  const ans = String(answer || "").trim();

  if (!id || !headerCsrf || !ans) {
    return { ok: false, message: "Complete the security check and try again." };
  }
  // Require double-submit: readable CSRF cookie must match the header.
  if (!cookieCsrf || cookieCsrf !== headerCsrf) {
    return { ok: false, message: "Security check failed. Refresh and try again." };
  }

  const rows = await sql(
    `select id, csrf_hash, answer_hash, expires_at, consumed_at
     from form_challenges
     where id = $1 and purpose = 'access-request'
     limit 1`,
    [id]
  );
  const row = rows[0];
  if (!row) return { ok: false, message: "Security check expired. Refresh and try again." };
  if (row.consumed_at) return { ok: false, message: "Security check already used. Refresh and try again." };
  if (new Date(row.expires_at).getTime() < Date.now()) {
    return { ok: false, message: "Security check expired. Refresh and try again." };
  }
  if (row.csrf_hash !== sha256(headerCsrf)) {
    return { ok: false, message: "Security check failed. Refresh and try again." };
  }
  const expectedTurnstile = row.answer_hash === sha256(TURNSTILE_ANSWER);
  if (allowTurnstilePass && expectedTurnstile && ans === TURNSTILE_ANSWER) {
    // Turnstile already verified by the caller.
  } else if (row.answer_hash !== sha256(ans)) {
    return { ok: false, message: "That answer is incorrect. Try again." };
  }

  const updated = await sql(
    `update form_challenges
     set consumed_at = now()
     where id = $1 and consumed_at is null
     returning id`,
    [id]
  );
  if (!updated.length) {
    return { ok: false, message: "Security check already used. Refresh and try again." };
  }
  return { ok: true };
}

export function clearAccessCsrfCookie() {
  return setCookie(CSRF_COOKIE, "", { clear: true });
}
