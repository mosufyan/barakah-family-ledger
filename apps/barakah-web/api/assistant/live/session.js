import { requireMember } from "../../../lib/auth.js";
import { loadEffectiveAssistantPolicy, loadStoredAssistantPolicy } from "../../../lib/assistant/ask.js";
import {
  appendLiveMessage,
  gateAssistantEscalate,
  pollLiveSession,
} from "../../../lib/assistant/liveSessions.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { alertChatToOwner } from "../../../lib/pushEvents.js";
import { wrapApi } from "../../../lib/apiRoute.js";

function sessionIdFromUrl(request) {
  const url = new URL(request.url);
  return url.searchParams.get("sessionId") || "";
}

async function getHandler(request) {
  let rlCookie = "";
  try {
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "assistant-live-poll",
      max: 120,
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

    const sessionId = sessionIdFromUrl(request);
    if (!sessionId) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    const url = new URL(request.url);
    const afterId = Number(url.searchParams.get("afterId") || 0);

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);
    const gate = gateAssistantEscalate({ member: auth.member, policy, quota: { ok: true } });
    if (!gate.ok && gate.status !== 429) {
      return applyCookies(error(gate.status, gate.message), rlCookie);
    }

    const polled = await pollLiveSession({
      sessionId,
      memberId: auth.member.id,
      afterId,
    });
    if (!polled.ok) {
      const status = polled.reason === "forbidden" ? 403 : 404;
      return applyCookies(error(status, "Live session not found"), rlCookie);
    }

    return applyCookies(json({ ok: true, ...polled }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not poll live session"), rlCookie);
  }
}

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "assistant-live-message",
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
    const gate = gateAssistantEscalate({ member: auth.member, policy, quota: { ok: true } });
    if (!gate.ok && gate.status !== 429) {
      return applyCookies(error(gate.status, gate.message), rlCookie);
    }

    const appended = await appendLiveMessage({
      sessionId,
      memberId: auth.member.id,
      sender: "member",
      body: message,
    });
    if (!appended.ok) {
      const status =
        appended.reason === "forbidden" ? 403 : appended.reason === "closed" ? 409 : 404;
      return applyCookies(error(status, "Could not send live message"), rlCookie);
    }

    await alertChatToOwner({ member: auth.member, sessionId });
    return applyCookies(json({ ok: true, message: appended.message }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not send live message"), rlCookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/assistant/live/session" });
export const POST = wrapApi(postHandler, { route: "/api/assistant/live/session" });