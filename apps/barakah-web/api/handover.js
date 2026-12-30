import { wrapApi } from "../lib/apiRoute.js";
import { logConsole } from "../lib/appOwner.js";
import { requireMember } from "../lib/auth.js";
import { rejectCrossOrigin } from "../lib/csrf.js";
import { household } from "../lib/db.js";
import { maybeRunHandovers, openHandover, stopHandover } from "../lib/handover.js";
import { error, json } from "../lib/http.js";

/** Everyone in the household can see a handover coming. */
async function getHandler(request) {
  try {
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);
    await maybeRunHandovers();
    const open = await openHandover(household());
    return json({
      ok: true,
      handover: open ? { due: open.due_at, toName: open.to_name || "", fromName: open.from_name || "" } : null,
    }, 200, { "cache-control": "no-store" });
  } catch {
    return error(500, "Could not load the handover");
  }
}

/** The household's owner can stop it. */
async function deleteHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);
    if (!(await stopHandover(household()))) return error(404, "There is no handover to stop");
    await logConsole({ action: "handover_stopped_by_owner", householdId: household(), memberId: auth.member.id });
    return json({ ok: true });
  } catch {
    return error(500, "Could not stop the handover");
  }
}

export const GET = wrapApi(getHandler, { route: "/api/handover" });
export const DELETE = wrapApi(deleteHandler, { route: "/api/handover" });
