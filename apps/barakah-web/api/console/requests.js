import { wrapApi } from "../../lib/apiRoute.js";
import { logConsole, requireAppOwner } from "../../lib/appOwner.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { sql } from "../../lib/db.js";
import { error, json, readJson } from "../../lib/http.js";
import { withDetails } from "../../lib/personal.js";
import { makeStart } from "../../lib/starts.js";
import { validateName } from "../../lib/validate.js";

/** Requests to join from the public page, which belong to no household yet. */
async function getHandler(request) {
  try {
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const rows = (await sql(
      `select * from access_requests
       where household_id is null and status = 'pending' order by created_at desc limit 100`
    )).map((row) => withDetails("request", row));
    return json({
      ok: true,
      requests: rows.map((r) => ({ id: r.id, name: `${r.first_name || ""} ${r.last_name || ""}`.trim(), email: r.email, reason: r.reason, createdAt: r.created_at })),
    }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the requests");
  }
}

/** Answers one request: a start link for a new household, or no. */
async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const body = await readJson(request);
    const action = body?.action === "start" ? "start" : body?.action === "dismiss" ? "dismiss" : "";
    if (!action) return error(400, "Choose start or dismiss");
    const [row] = (await sql(
      `update access_requests set status = $2, reviewed_at = now()
       where id = $1 and household_id is null and status = 'pending' returning *`,
      [String(body?.id || ""), action === "start" ? "invited" : "dismissed"]
    )).map((claimed) => withDetails("request", claimed));
    if (!row) return error(404, "That request is already answered");
    if (action === "dismiss") {
      await logConsole({ action: "request_dismissed", detail: { request: row.id } });
      return json({ ok: true });
    }
    const name = validateName(body?.householdName);
    const made = await makeStart({ email: row.email, householdName: name.ok && name.name ? name.name : "New household", request });
    await logConsole({ action: "request_started", detail: { request: row.id, start: made.id } });
    return json({ ok: true, ...made }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not answer the request");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/console/requests" });
export const POST = wrapApi(postHandler, { route: "/api/console/requests" });
