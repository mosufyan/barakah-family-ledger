import { getRequestId } from "./observability.js";
import { isHosted } from "./hosting.js";

/** Default JSON body cap for auth / form endpoints (bytes). */
export const JSON_BODY_MAX_BYTES = 64 * 1024;
/** For a household's whole books, which may come in one save or from a backup. */
export const JSON_BODY_MAX_LEDGER_BYTES = 25_000_000;

/**
 * Baseline security headers for API JSON responses.
 * CSP is intentionally tight for JSON APIs (no HTML rendering).
 */
export function securityHeaders(extra = {}) {
  const requestId = getRequestId();
  return {
    "cache-control": "private, no-store",
    "x-content-type-options": "nosniff",
    "x-frame-options": "DENY",
    "referrer-policy": "strict-origin-when-cross-origin",
    "permissions-policy":
      extra["permissions-policy"] ||
      "camera=(), microphone=(), geolocation=(), payment=(), publickey-credentials-get=(), publickey-credentials-create=()",
    "cross-origin-opener-policy": "same-origin",
    "cross-origin-resource-policy": "same-origin",
    ...(requestId ? { "x-request-id": requestId } : {}),
    ...(isHosted() || process.env.NODE_ENV === "production"
      ? { "strict-transport-security": "max-age=31536000; includeSubDomains" }
      : {}),
    ...extra,
  };
}

/** HTML documents may use the microphone for Talk / live voice, and passkeys, for this site alone. APIs stay locked. */
export const DOCUMENT_PERMISSIONS_POLICY =
  "camera=(), microphone=(self), geolocation=(), payment=(), publickey-credentials-get=(self), publickey-credentials-create=(self)";

export function json(data, status = 200, headers = {}) {
  return Response.json(data, {
    status,
    headers: {
      ...securityHeaders(),
      ...headers,
    },
  });
}

/** Plain words for a count: plural(1, "minute") → "1 minute"; plural(2, "minute") → "2 minutes". */
export function plural(n, one, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

/** What a person sees when a rate limit stops them. */
export function tooManyTries(retryAfterSec) {
  const mins = Math.max(1, Math.ceil(Number(retryAfterSec || 60) / 60));
  return mins <= 1
    ? "Too many tries. Try again in a minute."
    : `Too many tries. Try again in ${plural(mins, "minute")}.`;
}

/** A save lost a race with someone else's save. */
export const CONFLICT_MESSAGE = "Someone else just saved a change. Try again.";

/** A feature the server has not been set up for yet. */
export const NOT_SET_UP_MESSAGE = "This isn't available yet. Ask the Barakah admin.";

/** The request body could not be read. */
export const BAD_BODY_MESSAGE = "Something went wrong sending that. Try again.";

export function error(status, message, extra = {}) {
  // Never leak driver / stack details to the client on server failures.
  const safeMessage =
    status >= 500
      ? String(message || "Something went wrong. Please try again.").slice(0, 160)
      : message;
  const clientMessage =
    status >= 500 && /relation|constraint|syntax|ECONN|postgres|pglite|stack|at\s+\//i.test(String(message || ""))
      ? "Something went wrong. Please try again."
      : safeMessage;
  // A refusal for asking too often always says how long to wait, in seconds, for scripts and apps.
  const { retryAfterSec, ...rest } = extra;
  const headers = status === 429 ? { "retry-after": retryAfterHeader(retryAfterSec) } : {};
  return json({ ok: false, error: clientMessage, ...rest }, status, headers);
}

/** Whole seconds for a Retry-After header: at least 1, a minute when the wait is not known, a day at most. */
export function retryAfterHeader(retryAfterSec) {
  const sec = Math.ceil(Number(retryAfterSec));
  return String(Number.isFinite(sec) && sec > 0 ? Math.min(sec, 86_400) : 60);
}

/** The answer when a limit is reached: 429, plain words, and a Retry-After header with the seconds left. */
export function rateLimited(retryAfterSec) {
  return error(429, tooManyTries(retryAfterSec), { retryAfterSec });
}

/** Names that would turn data into behaviour: String(x) throws on {"toString": "x"}, and __proto__ can reach a prototype. */
const UNSAFE_KEYS = new Set(["__proto__", "toString", "valueOf"]);

/**
 * JSON.parse reviver for request bodies: drops keys that change how a value behaves, and the NUL
 * character, which Postgres cannot store in text or jsonb. Without this, either one is a 500.
 */
function safeJsonValue(key, value) {
  if (UNSAFE_KEYS.has(key)) return undefined;
  return typeof value === "string" && value.includes("\u0000") ? value.replaceAll("\u0000", "") : value;
}

/**
 * Read JSON with a hard body-size limit (Content-Length + actual bytes).
 * @param {Request} request
 * @param {{ maxBytes?: number }} [opts]
 * @returns {Promise<object|null>} parsed object, or null if invalid / too large
 */
export async function readJson(request, { maxBytes = JSON_BODY_MAX_BYTES } = {}) {
  try {
    const declared = Number(request.headers.get("content-length") || 0);
    if (Number.isFinite(declared) && declared > maxBytes) {
      return null;
    }

    const buf = await request.arrayBuffer();
    if (buf.byteLength > maxBytes) {
      return null;
    }
    if (buf.byteLength === 0) {
      return null;
    }

    const text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
    const parsed = JSON.parse(text, safeJsonValue);
    if (parsed === null || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * On the live site every cookie name carries the __Host- prefix: the browser then takes it only over HTTPS,
 * only from this exact site (never a subdomain), and only for the whole site.
 */
export function cookieName(name) {
  return process.env.NODE_ENV === "production" || isHosted() ? `__Host-${name}` : name;
}

export function getCookie(request, given) {
  const name = cookieName(given);
  const raw = request.headers.get("cookie") || "";
  const parts = raw.split(";").map((p) => p.trim());
  for (const part of parts) {
    const i = part.indexOf("=");
    if (i === -1) continue;
    if (part.slice(0, i) !== name) continue;
    // A broken value is treated as no cookie, never as a failed request.
    try {
      return decodeURIComponent(part.slice(i + 1));
    } catch {
      return null;
    }
  }
  return null;
}

export function setCookie(given, value, { maxAgeSec, clear = false, httpOnly = true, sameSite = "Lax" } = {}) {
  const secure = process.env.NODE_ENV === "production" || isHosted();
  const name = cookieName(given);
  const parts = [
    `${name}=${clear ? "" : encodeURIComponent(value)}`,
    "Path=/",
    `SameSite=${sameSite === "Strict" ? "Strict" : "Lax"}`,
  ];
  // CSRF double-submit cookies must be readable by JS (httpOnly: false).
  if (httpOnly) parts.push("HttpOnly");
  if (secure) parts.push("Secure");
  if (clear) parts.push("Max-Age=0");
  else if (Number.isFinite(maxAgeSec)) parts.push(`Max-Age=${Math.max(0, Math.floor(maxAgeSec))}`);
  return parts.join("; ");
}
