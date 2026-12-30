import { requireMember } from "../../../lib/auth.js";
import {
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
} from "../../../lib/assistant/ask.js";
import { resolveGrokApiKey } from "../../../lib/assistant/voiceStt.js";
import { gateAssistantVoiceS2s } from "../../../lib/assistant/voiceRealtime.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { appendAssistantAudit } from "../../../lib/assistant/audit.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { wrapApi } from "../../../lib/apiRoute.js";

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "assistant-voice-realtime-log-post",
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

    const body = (await readJson(request)) || {};
    const roleRaw = typeof body.role === "string" ? body.role.trim().toLowerCase() : "";
    const role =
      roleRaw === "visitor" || roleRaw === "member" || roleRaw === "user"
        ? "member"
        : roleRaw === "assistant" || roleRaw === "bot"
          ? "assistant"
          : "";
    const text = typeof body.text === "string" ? body.text.trim().slice(0, 2000) : "";

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);
    const grokApiKey = resolveGrokApiKey();

    const gate = gateAssistantVoiceS2s({
      member: auth.member,
      policy,
      grokApiKey,
    });
    if (!gate.ok) {
      return applyCookies(
        error(gate.status, gate.message, { remaining: gate.remaining }),
        rlCookie
      );
    }

    if (!role || text.length < 1) {
      return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    }

    await appendAssistantAudit({
      memberId: auth.member.id,
      action: "voice_s2s_caption",
      summary: text.slice(0, 500),
      meta: { role, chars: text.length },
    });

    return applyCookies(json({ ok: true }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not record live voice caption"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, {
  route: "/api/assistant/voice/realtime-log",
});