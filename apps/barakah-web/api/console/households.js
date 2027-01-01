import { wrapApi } from "../../lib/apiRoute.js";
import { requireAppOwner } from "../../lib/appOwner.js";
import { householdFacts } from "../../lib/consoleFacts.js";
import { NO_END, grantsEverywhere, maybeRunGrantReminders } from "../../lib/grants.js";
import { maybeRunHandovers } from "../../lib/handover.js";
import { error, json } from "../../lib/http.js";

async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    await maybeRunHandovers();
    await maybeRunGrantReminders();
    const [households, open] = await Promise.all([householdFacts(), grantsEverywhere()]);
    return json({ ok: true, households: households.map((h) => {
      const grants = open.get(h.id) || [];
      const family = grants.find((g) => g.what === "family");
      return { ...h, grant: family ? { until: family.until || NO_END } : null, access: grants.map(({ what, can, person, until }) => ({ what, can, person, until })) };
    }) }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the households");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/households" });
