import { requireMember } from "../../../lib/auth.js";
import {
  assistantFollowUpSuggestions,
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
} from "../../../lib/assistant/ask.js";
import { cancelDraft, loadDraft } from "../../../lib/assistant/drafts.js";
import { dailyChips, dayGiven } from "../../../lib/assistant/daily.js";
import { sanitizeLedgerForCloud } from "../../../lib/ledgerCloud.js";
import { readLedgerRow } from "../../../lib/ledgerStore.js";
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
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "assistant-draft-cancel",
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
    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!id) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);

    const peek = await loadDraft({ id, memberId: auth.member.id });
    const draftAction =
      peek.ok && peek.intent && typeof peek.intent === "object"
        ? String(peek.intent.action || "").trim()
        : "";

    const cancelled = await cancelDraft({ id, memberId: auth.member.id });
    if (!cancelled.ok) {
      return applyCookies(error(404, "Draft not found"), rlCookie);
    }

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);
    const suggestions = assistantFollowUpSuggestions({
      message: "",
      answer: "Draft cancelled.",
      policy,
      writeStage: "cancelled",
      draftAction,
      draft: { intent: peek.ok ? peek.intent : null },
      ledger: sanitizeLedgerForCloud((await readLedgerRow()).payload || {}),
      member: auth.member,
      asked: body.recent,
      today: dayGiven(body.today),
      ...(draftAction.startsWith("daily_") ? { chips: ["Add a different transaction to Daily", ...(await dailyChips({ member: auth.member, today: body.today, country: body.country, intent: peek.intent }))] } : {}),
    });

    return applyCookies(
      json({ ok: true, ...(suggestions.length ? { suggestions } : {}) }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not cancel assistant draft"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/assistant/draft/cancel" });