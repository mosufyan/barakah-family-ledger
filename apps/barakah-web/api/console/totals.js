import { wrapApi } from "../../lib/apiRoute.js";
import { requireAppOwner } from "../../lib/appOwner.js";
import { appTotals } from "../../lib/consoleFacts.js";
import { error, json } from "../../lib/http.js";

async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    return json({ ok: true, ...(await appTotals()) }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the totals");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/totals" });
