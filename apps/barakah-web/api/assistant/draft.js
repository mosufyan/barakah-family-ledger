import { requireMember } from "../../lib/auth.js";
import {
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
} from "../../lib/assistant/ask.js";
import { ADMIN_INTENT_ACTIONS } from "../../lib/assistant/adminTools.js";
import {
  proposeAssistantAdminDraft,
  proposeAssistantWriteDraft,
} from "../../lib/assistant/draftFlow.js";
import { DAILY_INTENT_ACTIONS, proposeDailyDraft } from "../../lib/assistant/daily.js";
import { WRITE_INTENT_ACTIONS } from "../../lib/assistant/ledgerTools.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { wrapApi } from "../../lib/apiRoute.js";
import { CHANGES_OFF, changesOn } from "../../src/assistant/changes.js";

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "assistant-draft-post",
      max: 40,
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
    const intent = body.intent;
    if (!intent || typeof intent !== "object" || Array.isArray(intent)) {
      return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    }
    const action = String(intent.action || "").trim();
    const isAdmin = ADMIN_INTENT_ACTIONS.has(action);
    const isDaily = DAILY_INTENT_ACTIONS.has(action);
    if (!isAdmin && !isDaily && !WRITE_INTENT_ACTIONS.has(action)) {
      return applyCookies(error(400, "Unsupported draft action"), rlCookie);
    }

    // The iPhone's exchange rate page saves today's rate this way, from a button of its own. Nothing else may while changes are off.
    if (!changesOn() && action !== "fx_fetch") return applyCookies(error(403, CHANGES_OFF.replace(/\*\*/g, "")), rlCookie);

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);

    const result = isDaily
      ? await proposeDailyDraft({ member: auth.member, policy, intent })
      : isAdmin
      ? await proposeAssistantAdminDraft({
          member: auth.member,
          policy,
          intent,
        })
      : await proposeAssistantWriteDraft({
          member: auth.member,
          policy,
          intent,
        });
    if (!result.ok) {
      return applyCookies(error(result.status, result.message), rlCookie);
    }

    return applyCookies(json({ ok: true, draft: result.draft }), rlCookie);
  } catch {
    return applyCookies(error(500, "Could not propose assistant draft"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/assistant/draft" });