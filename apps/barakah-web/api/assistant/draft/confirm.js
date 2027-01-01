import { getSessionId, requireMember } from "../../../lib/auth.js";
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
import { DAILY_INTENT_ACTIONS, confirmDailyDraft, dailyChips, dayGiven } from "../../../lib/assistant/daily.js";
import { loadDraft } from "../../../lib/assistant/drafts.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { sanitizeLedgerForCloud } from "../../../lib/ledgerCloud.js";
import { readLedgerRow } from "../../../lib/ledgerStore.js";
import { rememberDeviceQuietly } from "../../../lib/knownDevice.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { wrapApi } from "../../../lib/apiRoute.js";
import { CHANGES_OFF, changesOn } from "../../../src/assistant/changes.js";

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
    // A card made before changes were switched off waits for nothing: it may have been read wrongly too.
    if (draftAction && !changesOn() && draftAction !== "fx_fetch") return applyCookies(error(403, CHANGES_OFF.replace(/\*\*/g, "")), rlCookie);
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
          // Signing out one's own devices leaves this one signed in.
          keepSession: await getSessionId(request),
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

    const suggestions = assistantFollowUpSuggestions({
      message: "",
      answer: String(result.summary || "Change applied."),
      policy,
      writeStage: "applied",
      draftAction,
      draft: { intent: peek.intent },
      ledger: sanitizeLedgerForCloud((await readLedgerRow()).payload || {}),
      member: auth.member,
      asked: body.recent,
      today: dayGiven(body.today),
      ...(result.daily ? { chips: ["Add another transaction to Daily", ...(await dailyChips({ member: auth.member, today: body.today, country: body.country, intent: peek.intent }))] } : {}),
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
      rlCookie,
      // Every device stopped being known; this one, still signed in, stays.
      result.keptSession ? await rememberDeviceQuietly(request, auth.member.id) : ""
    );
  } catch {
    return applyCookies(error(500, "Could not confirm assistant draft"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/assistant/draft/confirm" });