/**
 * Durable rate limiter for auth endpoints.
 * Buckets live in Postgres so limits survive cold starts and multi-instance traffic.
 */

import { randomBytes } from "node:crypto";
import { quietHash } from "./dataCrypto.js";
import { sql } from "./db.js";
import { getCookie, setCookie } from "./http.js";
import { behindCloudflare } from "./cloudflare.js";
import { isHosted, onCloudRun } from "./hosting.js";
import { getObsContext, logEvent } from "./observability.js";

/** Soft cap so unauthenticated callers cannot grow the table without bound. */
const MAX_BUCKET_ROWS = 8000;
/** Anonymous visitor id when the platform omits x-real-ip on hosted apps. */
export const RATE_LIMIT_ID_COOKIE = "fl_rl_id";
const RATE_LIMIT_ID_MAX_AGE_SEC = 60 * 60 * 24 * 30;

/**
 * Client IP / visitor key for rate limiting.
 * On Cursor-hosted apps, never trust X-Forwarded-For (callers can spoof it).
 * Prefer platform x-real-ip; if missing, use a durable anonymous cookie id
 * instead of collapsing every visitor into one shared "hosted" bucket (that
 * made per-IP limits into an app-wide DoS switch).
 */
export function clientIp(request) {
  const hosted = isHosted();
  if (hosted && onCloudRun()) {
    // Google's front end appends the caller's address as the last X-Forwarded-For entry;
    // anything before it was sent by the caller and is never trusted. Behind Cloudflare that
    // entry is Cloudflare's, shared by many people, so its own word for the visitor is used.
    const last = cloudRunCaller(request);
    if (last) return sameNetwork(last);
    const anon = String(getCookie(request, RATE_LIMIT_ID_COOKIE) || "").trim();
    if (/^[a-f0-9]{32}$/.test(anon)) return `anon:${anon}`;
    return "hosted-pending";
  }
  if (hosted) {
    const realIp = (request.headers.get("x-real-ip") || "").trim();
    // Platform-injected only — ignore client XFF entirely on hosted.
    if (realIp && !/[,\s]/.test(realIp)) return realIp;
    const anon = String(getCookie(request, RATE_LIMIT_ID_COOKIE) || "").trim();
    if (/^[a-f0-9]{32}$/.test(anon)) return `anon:${anon}`;
    // First hit before cookie is set — ephemeral; response should mint fl_rl_id.
    return "hosted-pending";
  }
  const realIp = (request.headers.get("x-real-ip") || "").trim();
  if (realIp) return realIp;
  const cf = (request.headers.get("cf-connecting-ip") || "").trim();
  if (cf) return cf;
  const fwd = (request.headers.get("x-forwarded-for") || "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  // Local/dev: right-most hop is typically the proxy-appended address.
  if (fwd.length) return fwd[fwd.length - 1];
  return "local";
}

/**
 * Ensure the caller has a durable anonymous rate-limit id cookie.
 * @returns {{ id: string, setCookie?: string }}
 */
export function ensureRateLimitId(request) {
  const existing = String(getCookie(request, RATE_LIMIT_ID_COOKIE) || "").trim();
  if (/^[a-f0-9]{32}$/.test(existing)) return { id: existing };
  const id = randomBytes(16).toString("hex");
  return {
    id,
    setCookie: setCookie(RATE_LIMIT_ID_COOKIE, id, {
      maxAgeSec: RATE_LIMIT_ID_MAX_AGE_SEC,
      httpOnly: true,
    }),
  };
}

/** Hash extras so keys are fixed-length and do not store raw emails. */
export function hashExtra(extra = "") {
  return quietHash(extra);
}

/** Keep rows longer than the longest limit window (24 h), or daily caps reset early. */
async function pruneStale(chance = 0.05) {
  if (Math.random() > chance) return;
  try {
    await sql(
      `delete from rate_limit_buckets where window_started_at < now() - interval '25 hours'`
    );
  } catch {
    // cleanup is best-effort
  }
}

/**
 * Make room when the table is near the soft cap: the per-visitor windows with the fewest tries go
 * first, so a flood of new ones cannot wipe a limit someone has already reached. Never the `global:` ones:
 * they hold an account's lockout, and flooding from many addresses must not be a way to wipe it.
 * If the table is still full after that, new visitors are refused instead.
 */
async function enforceBucketCap() {
  try {
    const rows = await sql(`select count(*)::int as n from rate_limit_buckets`);
    const n = Number(rows[0]?.n) || 0;
    if (n < MAX_BUCKET_ROWS) return true;
    await sql(
      `delete from rate_limit_buckets
       where bucket_key in (
         select bucket_key from rate_limit_buckets
         where bucket_key not like 'global:%'
         order by hit_count asc, window_started_at asc
         limit $1
       )`,
      [Math.max(500, Math.floor(MAX_BUCKET_ROWS / 4))]
    );
    const after = await sql(`select count(*)::int as n from rate_limit_buckets`);
    return (Number(after[0]?.n) || 0) < MAX_BUCKET_ROWS + 500;
  } catch (err) {
    logEvent("warn", "rate_limit_unavailable", { detail: String(err?.message || err).slice(0, 180) });
    const request = getObsContext();
    if (request) request.limiterDown = true;
    // Fail closed: a limiter outage must not become an unlimited bucket.
    return false;
  }
}

async function bumpBucket(key, windowMs) {
  const windowSec = Math.max(1, Math.ceil(Number(windowMs) / 1000));
  const now = Date.now();

  void pruneStale();
  const room = await enforceBucketCap();
  if (!room) {
    // Refuse new growth under pressure — treat as rate-limited.
    return { count: Number.MAX_SAFE_INTEGER, startedMs: now };
  }

  const rows = await sql(
    `insert into rate_limit_buckets (bucket_key, window_started_at, hit_count)
     values ($1, now(), 1)
     on conflict (bucket_key) do update set
       hit_count = case
         when rate_limit_buckets.window_started_at <= now() - make_interval(secs => $2)
         then 1
         else rate_limit_buckets.hit_count + 1
       end,
       window_started_at = case
         when rate_limit_buckets.window_started_at <= now() - make_interval(secs => $2)
         then now()
         else rate_limit_buckets.window_started_at
       end
     returning hit_count, window_started_at`,
    [key, windowSec]
  );

  const row = rows[0];
  return {
    count: Number(row?.hit_count) || 0,
    startedMs: row?.window_started_at ? new Date(row.window_started_at).getTime() : now,
  };
}

/**
 * Visitor key for a rate-limit bucket (IP or anonymous cookie id).
 * Prefer a freshly minted anon id over "hosted-pending" so the first hit
 * lands in the same durable bucket as later requests with the cookie set.
 */
function visitorKey(request, mintedAnonId = "") {
  const ip = clientIp(request);
  if (mintedAnonId && (ip === "hosted-pending" || ip === "local")) {
    return `anon:${mintedAnonId}`;
  }
  return ip;
}

/**
 * Per-client IP (or anonymous id) rate limit.
 * Mint fl_rl_id when hosted without x-real-ip so visitors are not one shared bucket.
 * @returns {Promise<{ ok: true, setCookie?: string } | { ok: false, retryAfterSec: number, setCookie?: string }>}
 */
export async function takeToken(
  request,
  { label, max = 8, windowMs = 15 * 60 * 1000, extra = "" } = {}
) {
  const anon = ensureRateLimitId(request);
  // Never clone Request here — body may already be consumed (login/forgot/access).
  const key = `${label}:${visitorKey(request, anon.setCookie ? anon.id : "")}:${hashExtra(extra)}`.slice(
    0,
    320
  );
  const bumped = await bumpBucket(key, windowMs);
  if (bumped.count <= max) {
    return anon.setCookie ? { ok: true, setCookie: anon.setCookie } : { ok: true };
  }
  const retryAfterSec = Math.max(
    1,
    Math.ceil((bumped.startedMs + windowMs - Date.now()) / 1000)
  );
  return anon.setCookie
    ? { ok: false, retryAfterSec, setCookie: anon.setCookie }
    : { ok: false, retryAfterSec };
}

/**
 * App-wide rate limit (not tied to client IP) — caps rotating-IP abuse.
 * Prefer takeToken for visitor-facing caps; use this only for email-volume guards.
 * @returns {Promise<{ ok: true } | { ok: false, retryAfterSec: number }>}
 */
export async function takeGlobalToken({
  label,
  max = 30,
  windowMs = 60 * 60 * 1000,
  extra = "all",
} = {}) {
  const key = `global:${label}:${hashExtra(extra) || "all"}`.slice(0, 320);
  const bumped = await bumpBucket(key, windowMs);
  if (bumped.count <= max) return { ok: true };
  const retryAfterSec = Math.max(
    1,
    Math.ceil((bumped.startedMs + windowMs - Date.now()) / 1000)
  );
  return { ok: false, retryAfterSec };
}

/**
 * Starts one app-wide count again, for a count that only failures should fill (a known device's
 * sign-in tries, once the right password is given).
 */
export async function clearGlobalToken({ label, extra = "all" } = {}) {
  const key = `global:${label}:${hashExtra(extra) || "all"}`.slice(0, 320);
  try {
    await sql(`delete from rate_limit_buckets where bucket_key = $1`, [key]);
  } catch {
    // The count runs out by itself.
  }
}

/** Pad response time so early-exit paths do not leak membership via timing. */
export async function padMinDuration(startedAtMs, minMs = 400) {
  const elapsed = Date.now() - startedAtMs;
  const wait = Math.max(0, minMs - elapsed);
  if (wait > 0) {
    await new Promise((resolve) => setTimeout(resolve, wait));
  }
}


/**
 * One home or phone on IPv6 holds a whole /64, so its addresses count as one caller: otherwise a
 * single caller could take a new address for every try and never reach a limit.
 * @param {string} ip
 */
export function sameNetwork(ip) {
  const text = String(ip || "").toLowerCase();
  if (!text.includes(":") || text.includes(".")) return text;
  const [head, tail = ""] = text.split("::");
  const front = head ? head.split(":") : [];
  const back = text.includes("::") ? (tail ? tail.split(":") : []) : [];
  const groups = [...front, ...Array(Math.max(0, 8 - front.length - back.length)).fill("0"), ...back];
  return `${groups.slice(0, 4).map((part) => part.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

/**
 * The caller's address on Cloud Run: the last X-Forwarded-For entry, which Google's front end
 * adds. When that is Cloudflare, which stands in front of the site, the person behind it.
 * Returns "" when it is missing or not an IP address.
 * @param {Request} request
 */
export function cloudRunCaller(request) {
  const hops = String(request.headers.get("x-forwarded-for") || "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  const last = hops.at(-1) || "";
  return /^[0-9a-fA-F.:]{3,45}$/.test(last) ? behindCloudflare(last, request) : "";
}
