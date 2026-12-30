import { wrapApi } from "../lib/apiRoute.js";
import { requireMember } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { household } from "../lib/db.js";
import { GRANT_HOURS, activeGrant, endGrants, giveGrant } from "../lib/grants.js";
import { error, json, readJson } from "../lib/http.js";
import { recordSecurityEvent } from "../lib/securityEvents.js";

/** Everyone in the household can see whether the App owner may help with money, and until when. */
async function getHandler(request) {
  try {
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    const open = await activeGrant(household());
    return json({ ok: true, grant: open ? { until: open.until } : null }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the grant");
  }
}

async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    const body = await readJson(request);
    // A number only: true, "24" or [24] would otherwise pass as one.
    const hours = typeof body?.hours === "number" ? body.hours : NaN;
    if (!GRANT_HOURS.includes(hours)) return error(400, "Choose 1 hour, 1 day or 7 days");
    const made = await giveGrant(household(), { memberId: auth.member.id, hours });
    await recordSecurityEvent({ kind: "grant_given", memberId: auth.member.id, subject: String(hours) });
    return json({ ok: true, until: made.until });
  } catch {
    return error(500, "Could not give the grant");
  }
}

async function deleteHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    if (await endGrants(household())) await recordSecurityEvent({ kind: "grant_stopped", memberId: auth.member.id });
    return json({ ok: true });
  } catch {
    return error(500, "Could not stop the grant");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/grant" });
export const POST = wrapApi(postHandler, { route: "/api/grant" });
export const DELETE = wrapApi(deleteHandler, { route: "/api/grant" });
