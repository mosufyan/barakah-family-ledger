import { wrapApi } from "../../lib/apiRoute.js";
import { clearAppCookie, endAppSession, logConsole, requireAppOwner } from "../../lib/appOwner.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json } from "../../lib/http.js";

async function postHandler(request) {
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireAppOwner(request);
    await endAppSession(request);
    if (!auth.error) await logConsole({ action: "signed_out" });
    return json({ ok: true }, 200, { "set-cookie": clearAppCookie() });
  } catch {
    return error(500, "Could not sign out");
  }
}

export const POST = wrapApi(postHandler, { route: "/api/console/logout" });
