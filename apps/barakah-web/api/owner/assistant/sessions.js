import { requireMember } from "../../../lib/auth.js";
import { loadEffectiveAssistantPolicy, loadStoredAssistantPolicy } from "../../../lib/assistant/ask.js";
import {
  gateOwnerLiveInbox,
  listOwnerLiveSessions,
  pollLiveSessionForOwner,
} from "../../../lib/assistant/liveSessions.js";
import { error, json, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { wrapApi } from "../../../lib/apiRoute.js";

async function getHandler(request) {
  let rlCookie = "";
  try {
    const auth = await requireMember(request, { roles: ["owner"] });
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "owner-live-sessions",
      max: 90,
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

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);
    const gate = gateOwnerLiveInbox({ member: auth.member, policy });
    if (!gate.ok) return applyCookies(error(gate.status, gate.message), rlCookie);

    const url = new URL(request.url);
    const sessionId = url.searchParams.get("sessionId") || "";
    if (sessionId) {
      const afterId = Number(url.searchParams.get("afterId") || 0);
      const polled = await pollLiveSessionForOwner({ sessionId, afterId });
      if (!polled.ok) return applyCookies(error(404, "Session not found"), rlCookie);
      return applyCookies(json({ ok: true, ...polled }), rlCookie);
    }

    const sessions = await listOwnerLiveSessions();
    return applyCookies(json({ ok: true, sessions }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not load live sessions"), rlCookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/owner/assistant/sessions" });