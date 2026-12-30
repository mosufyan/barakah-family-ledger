import { requireMember } from "../../lib/auth.js";
import {
  buildAssistantStatusPayload,
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
} from "../../lib/assistant/ask.js";
import { effectiveAssistantCaps } from "../../lib/assistant/permissions.js";
import { peekQuota } from "../../lib/assistant/quotas.js";
import { error, json, rateLimited } from "../../lib/http.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { wrapApi } from "../../lib/apiRoute.js";

async function getHandler(request) {
  let rlCookie = "";
  try {
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "assistant-status-get",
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

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);
    const caps = effectiveAssistantCaps(auth.member, policy);
    if (!caps.ask) {
      return applyCookies(
        error(403, "You do not have permission to use the assistant."),
        rlCookie
      );
    }

    const [question, llm, live, voice, s2sSessions, s2sMinutes] = await Promise.all([
      peekQuota({ memberId: auth.member.id, kind: "question", policy }),
      peekQuota({ memberId: auth.member.id, kind: "llm", policy }),
      peekQuota({ memberId: auth.member.id, kind: "live", policy }),
      peekQuota({ memberId: auth.member.id, kind: "voice", policy }),
      peekQuota({ memberId: auth.member.id, kind: "s2s_session", policy }),
      peekQuota({ memberId: auth.member.id, kind: "s2s_minutes", policy }),
    ]);

    const payload = buildAssistantStatusPayload({
      member: auth.member,
      policy,
      remaining: {
        question: question.remaining,
        llm: llm.remaining,
        live: live.remaining,
        voice: voice.remaining,
        s2sSessions: s2sSessions.remaining,
        s2sMinutes: s2sMinutes.remaining,
      },
    });

    return applyCookies(json(payload), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not load assistant status"), rlCookie);
  }
}

export const GET = wrapApi(getHandler, { route: "/api/assistant/status" });