import { requireMember } from "../../../lib/auth.js";
import {
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
} from "../../../lib/assistant/ask.js";
import {
  createLiveSession,
  gateAssistantEscalate,
} from "../../../lib/assistant/liveSessions.js";
import { consumeQuota } from "../../../lib/assistant/quotas.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { alertChatToOwner } from "../../../lib/pushEvents.js";
import { wrapApi } from "../../../lib/apiRoute.js";

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "assistant-live-escalate",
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

    const message = typeof body.message === "string" ? body.message.trim() : "";
    const locale = typeof body.locale === "string" ? body.locale.trim() : "";
    if (!message) return applyCookies(error(400, "Message is required"), rlCookie);

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);

    const preGate = gateAssistantEscalate({ member: auth.member, policy });
    if (!preGate.ok) {
      return applyCookies(error(preGate.status, preGate.message), rlCookie);
    }

    const quota = await consumeQuota({
      memberId: auth.member.id,
      kind: "live",
      policy,
    });
    const gate = gateAssistantEscalate({ member: auth.member, policy, quota });
    if (!gate.ok) {
      return applyCookies(error(gate.status, gate.message, { retryAfterSec: quota.retryAfterSec }), rlCookie);
    }

    const created = await createLiveSession({
      member: auth.member,
      memberId: auth.member.id,
      locale,
      message,
      policy,
    });
    await alertChatToOwner({ member: auth.member, sessionId: created.sessionId });

    return applyCookies(
      json({
        ok: true,
        sessionId: created.sessionId,
        status: created.status,
        remaining: { live: quota.remaining },
        messages: created.messages,
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not start live-agent session"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/assistant/live/escalate" });