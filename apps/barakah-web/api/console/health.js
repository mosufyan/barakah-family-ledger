import { wrapApi } from "../../lib/apiRoute.js";
import { logConsole, requireAppOwner } from "../../lib/appOwner.js";
import { appMetrics } from "../../lib/consoleMetrics.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json, rateLimited } from "../../lib/http.js";
import { alertFailure } from "../../lib/observability.js";
import { getOwnerOpsStatus, maybeAlertSilentUptime, noteAlertSmoke } from "../../lib/opsStatus.js";
import { takeToken } from "../../lib/rateLimit.js";

const fresh = { "cache-control": "no-store" };

/** How the app is doing and how it is used, across every household. The Barakah admin's alone. */
async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "console-health", max: 60, windowMs: 60 * 1000, extra: "app-owner" });
    if (!limit.ok) return error(429, "Too many tries. Try again in a minute.", { retryAfterSec: limit.retryAfterSec });
    await maybeAlertSilentUptime();
    const [health, metrics] = await Promise.all([getOwnerOpsStatus(), appMetrics()]);
    return json({ ok: true, health, metrics }, 200, fresh);
  } catch {
    return error(500, "Could not load how the app is doing");
  }
}

/** Sends a test alert to error tracking and Slack. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const limit = await takeToken(request, { label: "console-alert-test", max: 5, windowMs: 60 * 60 * 1000, extra: "app-owner" });
    if (!limit.ok) return rateLimited(limit.retryAfterSec);
    await alertFailure({
      message: "Test alert from the Admin console",
      status: 500,
      path: "/api/console/health",
      requestId: `smoke-${Date.now()}`,
      detail: "Sent from the Admin console to check alerts work (safe to resolve).",
    });
    await noteAlertSmoke();
    await logConsole({ action: "alert-test" });
    const to = [process.env.SENTRY_DSN?.trim() && "error tracking", process.env.SLACK_ALERT_WEBHOOK_URL?.trim() && "Slack"].filter(Boolean);
    return json({ ok: true, message: to.length ? `Test alert sent. Check ${to.join(" and ")}.` : "Test alert noted. Error tracking and Slack are not set up on this server." });
  } catch {
    return error(500, "Could not send the test alert");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/health" });
export const POST = wrapApi(postHandler, { route: "/api/console/health" });
