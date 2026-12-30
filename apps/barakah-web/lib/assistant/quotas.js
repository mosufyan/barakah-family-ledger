import { sanitizeAssistantPolicy } from "./policy.js";
import { sql } from "../db.js";

const KIND_LIMIT_KEY = {
  question: "chatMaxQuestionsPerMember",
  llm: "chatMaxLlmPerMember",
  live: "chatMaxLiveSessionsPerMember",
  voice: "chatMaxVoiceTurnsPerMember",
  s2s_session: "chatMaxVoiceRealtimeSessionsPerMember",
  s2s_minutes: "chatMaxVoiceRealtimeMinutesPerMember",
};

const VALID_KINDS = new Set(Object.keys(KIND_LIMIT_KEY));

/**
 * @param {{ memberId: string, kind: string, policy?: unknown }} params
 * @returns {Promise<{ ok: boolean, remaining: number, max?: number, first?: boolean, retryAfterSec?: number }>}
 */
export async function consumeQuota({ memberId, kind, policy } = {}) {
  const mid = String(memberId || "").trim().slice(0, 64);
  const k = String(kind || "").trim();
  if (!mid || !VALID_KINDS.has(k)) {
    return { ok: false, remaining: 0 };
  }

  const clean = sanitizeAssistantPolicy(policy);
  const limitKey = KIND_LIMIT_KEY[k];
  const max = Number(clean[limitKey]) || 0;
  if (max <= 0) return { ok: false, remaining: 0 };

  const windowHours = Number(clean.chatRateWindowHours) || 24;
  const windowSec = Math.max(3600, Math.trunc(windowHours * 3600));
  const bucketKey = `${mid}:${k}`.slice(0, 320);

  const rows = await sql(
    `insert into assistant_quota_buckets (bucket_key, count, window_start)
     values ($1, 1, now())
     on conflict (bucket_key) do update set
       count = case
         when assistant_quota_buckets.window_start <= now() - make_interval(secs => $2)
         then 1
         else assistant_quota_buckets.count + 1
       end,
       window_start = case
         when assistant_quota_buckets.window_start <= now() - make_interval(secs => $2)
         then now()
         else assistant_quota_buckets.window_start
       end,
       updated_at = now()
     returning count, window_start`,
    [bucketKey, windowSec]
  );

  const count = Number(rows[0]?.count) || 0;
  const remaining = Math.max(0, max - count);
  // `first`: the first refusal of this window, so an alert about it is sent once.
  return { ok: count <= max, remaining, max, first: count === max + 1, retryAfterSec: secondsUntilFree(rows[0]?.window_start, windowSec) };
}

/** Seconds until a window that began at `startedAt` ends: what a refused caller is told to wait. */
function secondsUntilFree(startedAt, windowSec) {
  const started = startedAt ? new Date(startedAt).getTime() : Date.now();
  const left = Math.ceil((started + windowSec * 1000 - Date.now()) / 1000);
  return Math.min(windowSec, Math.max(1, Number.isFinite(left) ? left : windowSec));
}

/**
 * Read quota usage without incrementing the bucket.
 * @param {{ memberId: string, kind: string, policy?: unknown }} params
 * @returns {Promise<{ remaining: number, used: number, max: number }>}
 */
export async function peekQuota({ memberId, kind, policy } = {}) {
  const mid = String(memberId || "").trim().slice(0, 64);
  const k = String(kind || "").trim();
  if (!mid || !VALID_KINDS.has(k)) {
    return { remaining: 0, used: 0, max: 0 };
  }

  const clean = sanitizeAssistantPolicy(policy);
  const limitKey = KIND_LIMIT_KEY[k];
  const max = Number(clean[limitKey]) || 0;
  if (max <= 0) return { remaining: 0, used: 0, max: 0 };

  const windowHours = Number(clean.chatRateWindowHours) || 24;
  const windowSec = Math.max(3600, Math.trunc(windowHours * 3600));
  const bucketKey = `${mid}:${k}`.slice(0, 320);

  const rows = await sql(
    `select count, window_start
     from assistant_quota_buckets
     where bucket_key = $1
       and window_start > now() - make_interval(secs => $2)
     limit 1`,
    [bucketKey, windowSec]
  );

  const count = Number(rows[0]?.count) || 0;
  const remaining = Math.max(0, max - count);
  return { remaining, used: count, max, retryAfterSec: secondsUntilFree(rows[0]?.window_start, windowSec) };
}

/**
 * Decrement quota usage after a failed downstream step (best-effort).
 * @param {{ memberId: string, kind: string, policy?: unknown, count?: number }} params
 */
export async function refundQuota({ memberId, kind, policy, count = 1 } = {}) {
  const mid = String(memberId || "").trim().slice(0, 64);
  const k = String(kind || "").trim();
  const steps = Math.max(1, Math.floor(Number(count) || 1));
  if (!mid || !VALID_KINDS.has(k)) {
    return { ok: false };
  }

  const clean = sanitizeAssistantPolicy(policy);
  const windowHours = Number(clean.chatRateWindowHours) || 24;
  const windowSec = Math.max(3600, Math.trunc(windowHours * 3600));
  const bucketKey = `${mid}:${k}`.slice(0, 320);

  const rows = await sql(
    `update assistant_quota_buckets set
       count = greatest(count - $3, 0),
       updated_at = now()
     where bucket_key = $1
       and window_start > now() - make_interval(secs => $2)
     returning count`,
    [bucketKey, windowSec, steps]
  );

  if (!rows[0]) return { ok: false };
  return { ok: true };
}