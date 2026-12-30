/**
 * Structured logging, request correlation, in-process counters, and optional alerts.
 * Secrets: SENTRY_DSN (optional), SLACK_ALERT_WEBHOOK_URL (optional).
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { randomUUID } from "node:crypto";

const als = new AsyncLocalStorage();

/** @type {Map<string, number>} */
const counters = new Map();

export const REQUEST_ID_HEADER = "x-request-id";

/**
 * @returns {{ requestId: string, path?: string, method?: string } | undefined}
 */
export function getObsContext() {
  return als.getStore();
}

export function getRequestId() {
  return als.getStore()?.requestId || null;
}

/** Prefer inbound X-Request-Id; otherwise mint a UUID. */
export function resolveRequestId(request) {
  try {
    const inbound = String(request?.headers?.get?.(REQUEST_ID_HEADER) || "")
      .trim()
      .slice(0, 128);
    if (inbound && /^[\w\-./:+]+$/.test(inbound)) return inbound;
  } catch {
    // ignore malformed request stubs in tests
  }
  return randomUUID();
}

/**
 * Run work inside a request-scoped observability context.
 * @template T
 * @param {{ requestId: string, path?: string, method?: string }} ctx
 * @param {() => Promise<T> | T} fn
 * @returns {Promise<T>}
 */
export function runWithObs(ctx, fn) {
  return als.run({ ...ctx }, fn);
}

export function incCounter(name, by = 1) {
  const key = String(name || "unknown");
  counters.set(key, (counters.get(key) || 0) + by);
}

export function getCounters() {
  return Object.fromEntries(counters.entries());
}

/** Reset counters (tests only). */
export function resetCounters() {
  counters.clear();
}

/**
 * JSON-line log to stdout/stderr. Never throws.
 * @param {"info"|"warn"|"error"} level
 * @param {string} message
 * @param {Record<string, unknown>} [fields]
 */
export function logEvent(level, message, fields = {}) {
  const ctx = getObsContext() || {};
  const line = JSON.stringify({
    ts: new Date().toISOString(),
    level,
    msg: message,
    requestId: fields.requestId || ctx.requestId || undefined,
    path: fields.path || ctx.path || undefined,
    method: fields.method || ctx.method || undefined,
    ...fields,
    // Avoid duplicating after spread override
    ...(fields.requestId ? {} : {}),
  });
  try {
    if (level === "error") console.error(line);
    else if (level === "warn") console.warn(line);
    else console.log(line);
  } catch {
    // ignore
  }
}

/**
 * Fire-and-forget optional Sentry + Slack hooks for serious failures.
 * @param {{ message: string, status?: number, path?: string, requestId?: string, detail?: string }} evt
 */
export async function alertFailure(evt) {
  const message = String(evt?.message || "failure").slice(0, 500);
  const status = evt?.status;
  const requestId = evt?.requestId || getRequestId() || undefined;
  const path = evt?.path || getObsContext()?.path || undefined;
  const detail = evt?.detail ? String(evt.detail).slice(0, 1000) : undefined;

  logEvent("error", message, { status, path, requestId, detail, alert: true });
  incCounter("alerts");

  const jobs = [];

  // Prefer the official SDK when initialized; fall back to the legacy store POST.
  const sentryDsn = String(process.env.SENTRY_DSN || "").trim();
  let usedSdk = false;
  try {
    const {
      captureServerMessage,
      captureServerException,
      initSentryServer,
      getSentry,
    } = await import("./sentry.js");
    if (initSentryServer()) {
      if (detail) {
        captureServerException(new Error(detail), { message, status, path, requestId });
      } else {
        captureServerMessage(message, { status, path, requestId });
      }
      const sdk = getSentry();
      if (sdk?.flush) jobs.push(sdk.flush(2000).catch(() => {}));
      usedSdk = true;
    }
  } catch {
    usedSdk = false;
  }
  if (!usedSdk && sentryDsn) {
    jobs.push(
      postSentry(sentryDsn, { message, status, path, requestId, detail }).catch(() => {})
    );
  }

  const slackUrl = String(process.env.SLACK_ALERT_WEBHOOK_URL || "").trim();
  if (slackUrl && /^https:\/\//i.test(slackUrl)) {
    jobs.push(
      fetch(slackUrl, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: `[Barakah] ${message}${status ? ` (${status})` : ""}${
            path ? ` · ${path}` : ""
          }${requestId ? ` · req ${requestId}` : ""}`,
        }),
        signal: AbortSignal.timeout(4000),
      }).catch(() => {})
    );
  }

  if (jobs.length) await Promise.allSettled(jobs);
}

/** Minimal Sentry store envelope (no SDK dependency). */
async function postSentry(dsn, evt) {
  let parsed;
  try {
    parsed = new URL(dsn);
  } catch {
    return;
  }
  const publicKey = parsed.username;
  const projectId = parsed.pathname.replace(/^\//, "").split("/")[0];
  if (!publicKey || !projectId) return;
  const storeUrl = `${parsed.protocol}//${parsed.host}/api/${projectId}/store/`;
  await fetch(storeUrl, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-sentry-auth": `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=barakah/1.0`,
    },
    body: JSON.stringify({
      event_id: randomUUID().replace(/-/g, ""),
      timestamp: new Date().toISOString(),
      platform: "node",
      level: "error",
      message: evt.message,
      tags: {
        path: evt.path || "",
        status: String(evt.status || ""),
        request_id: evt.requestId || "",
      },
      extra: { detail: evt.detail },
    }),
    signal: AbortSignal.timeout(4000),
  });
}

/**
 * Attach X-Request-Id to a Response (clone headers).
 * @param {Response} response
 * @param {string} requestId
 */
export function withRequestIdHeader(response, requestId) {
  if (!response || !requestId) return response;
  if (response.headers.get(REQUEST_ID_HEADER)) return response;
  const headers = new Headers(response.headers);
  headers.set(REQUEST_ID_HEADER, requestId);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
