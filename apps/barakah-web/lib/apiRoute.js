/**
 * Wrap Live App / Vite API handlers with request IDs, structured logs, and 5xx alerts.
 */

import { inRequest } from "./db.js";
import { error, json } from "./http.js";
import {
  getObsContext,
  getRequestId,
  incCounter,
  logEvent,
  resolveRequestId,
  runWithObs,
  withRequestIdHeader,
} from "./observability.js";
import { maybeAlertSilentUptime, noteDbDown, noteHttpFailure } from "./opsStatus.js";
import { initSentryServer } from "./sentry.js";

initSentryServer();

/**
 * @param {(request: Request) => Promise<Response> | Response} handler
 * @param {{ route?: string }} [opts]
 */
export function wrapApi(handler, opts = {}) {
  return async function wrappedApi(request) {
    const req =
      request instanceof Request
        ? request
        : new Request("http://local/", { method: "GET" });
    const requestId = resolveRequestId(req);
    const url = new URL(req.url || "http://local/");
    const path = opts.route || url.pathname;
    const method = (req.method || "GET").toUpperCase();
    const started = Date.now();

    return runWithObs({ requestId, path, method }, () => inRequest(async () => {
      try {
        // No real address holds a NUL character, and the database cannot store one: refuse it here,
        // once, instead of failing with a 500 in whichever query it reaches.
        const answered = /%00|\0/.test(url.search)
          ? error(400, "That address is not valid.")
          : // Pass through the original arg so handlers that ignore request keep working.
            await handler(request);
        // The limits live in the database. With it down they refuse everyone, which is an outage, not "too many tries".
        const outage = answered?.status === 429 && getObsContext()?.limiterDown;
        const response = outage ? json({ ok: false, error: "Barakah cannot be reached right now. Try again in a few minutes." }, 503, { "retry-after": "60" }) : answered;
        if (outage) await noteDbDown();
        const status = response?.status || 500;
        incCounter("http");
        if (status === 429) incCounter("http_429");
        if (status >= 500) incCounter("http_5xx");
        if (status >= 400 && status < 500) incCounter("http_4xx");
        logEvent("info", "http", {
          status,
          ms: Date.now() - started,
          requestId,
          path,
          method,
        });
        // One hard failure logs; a short streak pages. Intentional 503s stay quiet.
        if (status === 500 || status === 502 || status === 504) {
          await noteHttpFailure({ status, path });
        }
        void maybeAlertSilentUptime();
        return withRequestIdHeader(response, requestId);
      } catch (err) {
        incCounter("http");
        incCounter("http_5xx");
        const detail = err?.message || String(err);
        logEvent("error", "unhandled_api_error", {
          detail: String(detail).slice(0, 500),
          ms: Date.now() - started,
          requestId,
          path,
          method,
        });
        await noteHttpFailure({ status: 500, path });
        void maybeAlertSilentUptime();
        return withRequestIdHeader(
          error(500, "Something went wrong. Please try again."),
          requestId
        );
      }
    }));
  };
}

/** Ensure json()/error() can stamp the current request id without callers passing it. */
export function currentRequestIdHeader() {
  const id = getRequestId();
  return id ? { "x-request-id": id } : {};
}
