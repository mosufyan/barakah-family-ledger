import { wrapApi } from "../lib/apiRoute.js";
import { getSessionMember } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { error, json } from "../lib/http.js";
import { getCounters } from "../lib/observability.js";
import { noteDbDown, noteHealthOk } from "../lib/opsStatus.js";
import { takeToken } from "../lib/rateLimit.js";
import { applyCookies } from "../lib/responseHeaders.js";
import { isHosted } from "../lib/hosting.js";
import { within } from "../lib/within.js";

/**
 * Public readiness: DB ping only (no process counters).
 * Signed-in owners get counters for in-app ops — not the open internet.
 */
async function getHealth(request) {
  const started = Date.now();
  let rlCookie = "";
  try {
    // The database first: the limiter lives in it, so with the database down it would answer "too many
    // tries" and hide the outage.
    // An outside check waits only so long for its answer.
    await within(6, sql("select 1 as ok"));
    if (isHosted()) {
      const limit = await takeToken(request, {
        label: "health",
        max: 60,
        windowMs: 60 * 1000,
      });
      if (limit.setCookie) rlCookie = limit.setCookie;
      if (!limit.ok) {
        return applyCookies(error(429, "Too many tries. Try again in a minute.", { retryAfterSec: limit.retryAfterSec }), rlCookie);
      }
    }
    await noteHealthOk();
    const body = {
      ok: true,
      db: "up",
    };
    const member = await getSessionMember(request).catch(() => null);
    if (member?.role === "owner") {
      body.ms = Date.now() - started;
      body.counters = getCounters();
      body.ts = new Date().toISOString();
    }
    return applyCookies(json(body), rlCookie);
  } catch {
    await noteDbDown();
    return applyCookies(
      error(503, "Database unavailable", {
        ok: false,
        db: "down",
      }),
      rlCookie
    );
  }
}

export const GET = wrapApi(getHealth, { route: "/api/health" });
