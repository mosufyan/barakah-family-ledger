import { requireMember } from "../../../lib/auth.js";
import { loadEffectiveAssistantPolicy, loadStoredAssistantPolicy } from "../../../lib/assistant/ask.js";
import { deleteLiveSession, gateOwnerLiveInbox } from "../../../lib/assistant/liveSessions.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { wrapApi } from "../../../lib/apiRoute.js";

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "owner-live-delete",
      max: 30,
      windowMs: 60 * 1000,
      extra: auth.member.id,
    });
    if (limit.setCookie) rlCookie = limit.setCookie;
    if (!limit.ok) {
      return applyCookies(
        rateLimited(limit.retryAfterSec),
        rlCookie
      );
    }

    const body = await readJson(request);
    if (!body) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    const sessionId = typeof body.sessionId === "string" ? body.sessionId.trim() : "";
    if (!sessionId) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);
    const gate = gateOwnerLiveInbox({ member: auth.member, policy });
    if (!gate.ok) return applyCookies(error(gate.status, gate.message), rlCookie);

    const deleted = await deleteLiveSession({
      sessionId,
      ownerMemberId: auth.member.id,
    });
    if (!deleted.ok) return applyCookies(error(404, "Session not found"), rlCookie);

    return applyCookies(json({ ok: true }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not delete this chat"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/owner/assistant/delete" });