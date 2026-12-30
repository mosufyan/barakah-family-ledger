import { wrapApi } from "../../lib/apiRoute.js";
import { requireAppOwner } from "../../lib/appOwner.js";
import { householdFacts } from "../../lib/consoleFacts.js";
import { maybeRunHandovers } from "../../lib/handover.js";
import { error, json } from "../../lib/http.js";

async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    await maybeRunHandovers();
    return json({ ok: true, households: await householdFacts() }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the households");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/households" });
