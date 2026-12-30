import { requireMember } from "../../../lib/auth.js";
import {
  assistantFollowUpSuggestions,
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
} from "../../../lib/assistant/ask.js";
import { ADMIN_INTENT_ACTIONS } from "../../../lib/assistant/adminTools.js";
import {
  confirmAssistantAdminDraft,
  confirmAssistantWriteDraft,
} from "../../../lib/assistant/draftFlow.js";
import { DAILY_INTENT_ACTIONS, DAILY_NEXT, confirmDailyDraft } from "../../../lib/assistant/daily.js";
import { loadDraft } from "../../../lib/assistant/drafts.js";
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
      label: "assistant-draft-confirm",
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
    const checksum = typeof body.checksum === "string" ? body.checksum.trim() : "";
    if (!id || !checksum) {
      return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    }

    const typedConfirm = typeof body.typedConfirm === "string" ? body.typedConfirm : undefined;
    const expectedUpdatedAt =
      body.expectedUpdatedAt == null ? null : String(body.expectedUpdatedAt);

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);

    const peek = await loadDraft({ id, memberId: auth.member.id });
    const draftAction =
      peek.ok && peek.intent && typeof peek.intent === "object"
        ? String(peek.intent.action || "").trim()
        : "";
    const isAdmin = ADMIN_INTENT_ACTIONS.has(draftAction);

    const result = DAILY_INTENT_ACTIONS.has(draftAction)
      ? await confirmDailyDraft({ member: auth.member, policy, id, checksum })
      : isAdmin
      ? await confirmAssistantAdminDraft({
          member: auth.member,
          policy,
          id,
          checksum,
          typedConfirm,
          expectedUpdatedAt,
        })
      : await confirmAssistantWriteDraft({
          member: auth.member,
          policy,
          id,
          checksum,
          typedConfirm,
          expectedUpdatedAt,
        });
    if (!result.ok) {
      if (result.conflict) {
        return applyCookies(
          json(
            {
              ok: false,
              error: result.message,
              conflict: true,
              ledger: result.ledger,
              updatedAt: result.updatedAt,
              updatedBy: result.updatedBy,
            },
            result.status
          ),
          rlCookie
        );
      }
      return applyCookies(error(result.status, result.message), rlCookie);
    }

    const suggestions = result.daily ? DAILY_NEXT : assistantFollowUpSuggestions({
      message: "",
      answer: String(result.summary || "Change applied."),
      policy,
      writeStage: "applied",
      draftAction: draftAction,
    });

    return applyCookies(
      json({
        ok: true,
        summary: result.summary,
        updatedAt: result.updatedAt,
        ...(result.daily ? { daily: true } : {}),
        ...(result.barakah ? { barakah: true } : {}),
        ...(suggestions.length ? { suggestions } : {}),
        ...(result.download ? { download: result.download } : {}),
        ...(result.invite ? { invite: result.invite } : {}),
        ...(result.emailed != null ? { emailed: result.emailed } : {}),
        ...(result.warning ? { warning: result.warning } : {}),
        ...(result.member ? { member: result.member } : {}),
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not confirm assistant draft"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/assistant/draft/confirm" });