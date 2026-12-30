import { requireMember } from "../../../lib/auth.js";
import { loadEffectiveAssistantPolicy, loadStoredAssistantPolicy } from "../../../lib/assistant/ask.js";
import { appendLiveMessage, gateOwnerLiveInbox } from "../../../lib/assistant/liveSessions.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { alertChatToMember } from "../../../lib/pushEvents.js";
import { wrapApi } from "../../../lib/apiRoute.js";

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "owner-live-reply",
      max: 60,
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
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!sessionId || !message) {
      return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    }

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);
    const gate = gateOwnerLiveInbox({ member: auth.member, policy });
    if (!gate.ok) return applyCookies(error(gate.status, gate.message), rlCookie);

    const appended = await appendLiveMessage({
      sessionId,
      sender: "owner",
      body: message,
    });
    if (!appended.ok) {
      const status = appended.reason === "closed" ? 409 : 404;
      return applyCookies(error(status, "Could not send reply"), rlCookie);
    }

    await alertChatToMember({ owner: auth.member, memberId: appended.memberId, sessionId });
    return applyCookies(json({ ok: true, message: appended.message }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not send reply"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/owner/assistant/reply" });