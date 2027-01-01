import { wrapApi } from "../lib/apiRoute.js";
import { json } from "../lib/http.js";
import { maybeRunGrantReminders } from "../lib/grants.js";
import { maybeRunHandovers } from "../lib/handover.js";
import { noteUptimeProbe } from "../lib/opsStatus.js";
import { VERSION } from "../lib/version.js";

/** Anyone may ask, so the database is written to at most this often. */
const MARK_EVERY_MS = 10_000;
let markedAt = 0;

/** Cheap liveness probe for external uptime monitors. DB mark failures stay silent. */
async function getUptime() {
  const now = Date.now();
  if (now - markedAt >= MARK_EVERY_MS || process.env.VITEST === "true") {
    markedAt = now;
    await noteUptimeProbe();
    await maybeRunHandovers();
    await maybeRunGrantReminders();
  }
  return json({ ok: true, service: "barakah", version: VERSION, ts: new Date().toISOString() });
}

export const GET = wrapApi(getUptime, { route: "/api/uptime" });
