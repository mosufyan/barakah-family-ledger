import { wrapApi } from "../../lib/apiRoute.js";
import { requireAppOwner } from "../../lib/appOwner.js";
import { consoleLog } from "../../lib/consoleFacts.js";
import { error, json } from "../../lib/http.js";

async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const url = new URL(request.url);
    const log = await consoleLog({ before: url.searchParams.get("before"), household: url.searchParams.get("household") });
    return json({ ok: true, log }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the log");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/log" });
