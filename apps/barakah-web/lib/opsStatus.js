/**
 * Durable ops marks, 5xx / database-down streaks, and owner status snapshots.
 * Never stores emails, tokens, DSNs, or webhook URLs.
 */

import { householdName } from "./households.js";
import { newId } from "./auth.js";
import { sql } from "./db.js";
import { alertFailure, logEvent } from "./observability.js";
import { within } from "./within.js";

export const HTTP_5XX_STREAK = 3;
export const DB_DOWN_STREAK = 2;
export const STREAK_WINDOW_MS = 5 * 60 * 1000;
export const UPTIME_SILENCE_MS = 15 * 60 * 1000;

const STREAK_KINDS = {
  http_5xx: {
    threshold: HTTP_5XX_STREAK,
    message: "The server keeps failing",
    path: "/api",
  },
  db_down: {
    threshold: DB_DOWN_STREAK,
    message: "The database keeps not answering",
    path: "/api/health",
  },
};

let lastSilenceCheckAt = 0;

/**
 * The same counts kept in this server's memory, for when the database cannot take them: an outage of
 * the database is exactly when they matter. The window is longer than the outside monitor's 5 minutes.
 */
const MEMORY_WINDOW_MS = 12 * 60 * 1000;
const memory = new Map();

/** Alerts are waited for: Cloud Run may pause this server the moment it has answered. */
async function countInMemory(kind, rule, { status, path }) {
  const now = Date.now();
  const seen = memory.get(kind) || { times: [], paged: false };
  seen.times = seen.times.filter((at) => now - at < MEMORY_WINDOW_MS);
  if (!seen.times.length) seen.paged = false;
  seen.times.push(now);
  if (seen.times.length > 50) seen.times.shift();
  memory.set(kind, seen);
  if (seen.times.length >= rule.threshold && !seen.paged) {
    seen.paged = true;
    await alertFailure({
      message: rule.message,
      status: Number(status) || 500,
      path: path || rule.path,
      detail: `At least ${rule.threshold} failures in ${MEMORY_WINDOW_MS / 60000} minutes, counted without the database.`,
    });
  }
  return seen.times.length;
}

function iso(value) {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export async function markOps(key) {
  const mark = String(key || "").trim().slice(0, 40);
  if (!mark) return;
  try {
    await sql(
      `insert into ops_marks (key, updated_at)
       values ($1, now())
       on conflict (key) do update set updated_at = now()`,
      [mark]
    );
  } catch (err) {
    logEvent("warn", "ops_mark_write_failed", {
      key: mark,
      detail: String(err?.message || err).slice(0, 180),
    });
  }
}

async function readMarks() {
  try {
    const rows = await sql(`select key, updated_at from ops_marks`);
    return Object.fromEntries(rows.map((row) => [row.key, iso(row.updated_at)]));
  } catch {
    return {};
  }
}

async function recordFailure(kind, { status = 500, path = "" } = {}) {
  const failureKind = String(kind || "").trim().slice(0, 40);
  const rule = STREAK_KINDS[failureKind];
  if (!rule) return { count: 0 };
  try {
    // A database that has gone silent must not hold up the alert about it: then it is counted in memory.
    await within(2, sql(
      `insert into ops_failures (id, kind, path, status)
       values ($1, $2, $3, $4)`,
      [newId(), failureKind, String(path || "").slice(0, 120), Number(status) || 500]
    ));
    await sql(`delete from ops_failures where created_at < now() - interval '7 days'`);
    const rows = await sql(
      `select count(*)::int as n
       from ops_failures
       where kind = $1
         and created_at > now() - interval '5 minutes'`,
      [failureKind]
    );
    const count = Number(rows[0]?.n) || 0;
    if (count === rule.threshold) {
      await alertFailure({
        message: rule.message,
        status: Number(status) || 500,
        path: path || rule.path,
        detail: `At least ${rule.threshold} failures in ${STREAK_WINDOW_MS / 60000} minutes.`,
      });
    }
    return { count };
  } catch (err) {
    logEvent("warn", "ops_failure_write_failed", {
      kind: failureKind,
      detail: String(err?.message || err).slice(0, 180),
    });
    return { count: await countInMemory(failureKind, rule, { status, path }) };
  }
}

/** Record a hard server failure. One blip logs; a short streak pages. */
export async function noteHttpFailure({ status = 500, path = "" } = {}) {
  const code = Number(status) || 500;
  if (code !== 500 && code !== 502 && code !== 504) return { count: 0 };
  return recordFailure("http_5xx", { status: code, path });
}

export async function noteDbDown() {
  // Written if the database can; nobody waits for it, because it is most likely down.
  void markOps("last_health_fail");
  return recordFailure("db_down", { status: 503, path: "/api/health" });
}

export async function noteHealthOk() {
  await markOps("last_health_ok");
}

export async function noteUptimeProbe() {
  await markOps("last_uptime_probe");
}

export async function noteAlertSmoke() {
  await markOps("last_alert_smoke");
}

/**
 * If an uptime monitor has been seen and then goes quiet, page once.
 * A never-seen monitor is shown on the owner card and does not page.
 */
export async function maybeAlertSilentUptime() {
  const now = Date.now();
  if (now - lastSilenceCheckAt < 60_000) return;
  lastSilenceCheckAt = now;
  try {
    const marks = await readMarks();
    const lastProbe = marks.last_uptime_probe ? Date.parse(marks.last_uptime_probe) : 0;
    if (!lastProbe) return;
    if (now - lastProbe < UPTIME_SILENCE_MS) return;
    const lastAlert = marks.last_uptime_silence_alert
      ? Date.parse(marks.last_uptime_silence_alert)
      : 0;
    if (lastAlert && lastAlert >= lastProbe) return;
    await markOps("last_uptime_silence_alert");
    await alertFailure({
      message: "The uptime check has gone quiet",
      status: 503,
      path: "/api/uptime",
      detail: `No uptime check for at least ${UPTIME_SILENCE_MS / 60000} minutes.`,
    });
  } catch (err) {
    logEvent("warn", "uptime_silence_check_failed", {
      detail: String(err?.message || err).slice(0, 180),
    });
  }
}

/**
 * Recent security events, newest first. With `household`, only that household's; without, every
 * household's with its name, for the Barakah admin. Who an event was about is never sent, only its kind.
 */
export async function listOwnerSecurityEvents({ limit = 40, household = null, hours = 24 } = {}) {
  const cap = Math.min(Math.max(Number(limit) || 40, 1), 200);
  const span = Math.min(Math.max(Number(hours) || 24, 1), 24 * 30);
  try {
    const rows = await sql(
      `select e.kind, e.member_id, e.created_at, e.household_id, h.name as household_name
       from security_events e left join households h on h.id = e.household_id
       where e.created_at > now() - ($3::int * interval '1 hour')
         and ($2::text is null or e.household_id = $2)
       order by e.created_at desc
       limit $1`,
      [cap, household, span]
    );
    return rows.map((row) => ({
      kind: String(row.kind || ""),
      memberId: row.member_id || null,
      createdAt: iso(row.created_at),
      ...(household ? {} : { householdId: row.household_id || null, householdName: householdName(row.household_id, row.household_name) }),
    }));
  } catch (err) {
    logEvent("warn", "security_event_list_failed", {
      detail: String(err?.message || err).slice(0, 180),
    });
    return [];
  }
}

async function countFailures(kind, hours) {
  try {
    const rows = await sql(
      `select count(*)::int as n
       from ops_failures
       where kind = $1
         and created_at > now() - ($2::int * interval '1 hour')`,
      [kind, hours]
    );
    return Number(rows[0]?.n) || 0;
  } catch {
    return 0;
  }
}

export async function getOwnerOpsStatus() {
  const marks = await readMarks();
  const [recent5xx, recentDbDown, securityEvents] = await Promise.all([
    countFailures("http_5xx", 24),
    countFailures("db_down", 24),
    listOwnerSecurityEvents(),
  ]);
  return {
    sentryConfigured: Boolean(String(process.env.SENTRY_DSN || "").trim()),
    slackConfigured: Boolean(String(process.env.SLACK_ALERT_WEBHOOK_URL || "").trim()),
    lastUptimeProbe: marks.last_uptime_probe || null,
    lastHealthOk: marks.last_health_ok || null,
    lastHealthFail: marks.last_health_fail || null,
    lastAlertSmoke: marks.last_alert_smoke || null,
    recent5xx,
    recentDbDown,
    securityEvents,
  };
}

/** Tests only. */
export function resetOpsStatusTimers() {
  lastSilenceCheckAt = 0;
  memory.clear();
}
