import { requireMember } from "../../lib/auth.js";
import {
  answerAssistantQuestion,
  assistantFollowUpSuggestions,
  gateAssistantAsk,
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
} from "../../lib/assistant/ask.js";
import { DAILY_NEXT, handleDailyRequest } from "../../lib/assistant/daily.js";
import { answerFollowUp } from "../../lib/assistant/followUp.js";
import { answerFromGuides, appOf } from "../../lib/assistant/guideAnswers.js";
import { handleWriteRequest } from "../../lib/assistant/writeRequest.js";
import { maybeAlertQuotaHit } from "../../lib/assistant/alerts.js";
import { consumeQuota, peekQuota } from "../../lib/assistant/quotas.js";
import { rejectCrossOrigin } from "../../lib/csrf.js";
import { household, sql } from "../../lib/db.js";
import { sanitizeLedgerForCloud } from "../../lib/ledgerCloud.js";
import { readLedgerRow } from "../../lib/ledgerStore.js";
import { error, json, readJson, rateLimited } from "../../lib/http.js";
import { columns, withDetails } from "../../lib/personal.js";
import { takeToken } from "../../lib/rateLimit.js";
import { applyCookies } from "../../lib/responseHeaders.js";
import { wrapApi } from "../../lib/apiRoute.js";

async function loadLedgerPayload() {
  return sanitizeLedgerForCloud((await readLedgerRow()).payload || {});
}

async function loadMemberDirectory() {
  const rows = await sql(
    `select role, ${columns("member")} from household_members where household_id = $1
     order by case role when 'owner' then 0 when 'editor' then 1 else 2 end, created_at`,
    [household()]
  );
  return rows.map((row) => withDetails("member", row)).map((r) => ({
    id: r.id,
    email: r.email,
    name: r.name || "",
    role: r.role,
  }));
}

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "assistant-ask-post",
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

    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!message) return applyCookies(error(400, "Message is required"), rlCookie);
    if (message.length > 4000) {
      return applyCookies(error(400, "Message is too long"), rlCookie);
    }

    const locale = typeof body.locale === "string" ? body.locale.trim() : "";

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);

    const preGate = gateAssistantAsk({ member: auth.member, policy });
    if (!preGate.ok) {
      return applyCookies(error(preGate.status, preGate.message), rlCookie);
    }

    const quota = await consumeQuota({
      memberId: auth.member.id,
      kind: "question",
      policy,
    });
    const gate = gateAssistantAsk({ member: auth.member, policy, quota });
    if (!gate.ok) {
      if (gate.status === 429) {
        void maybeAlertQuotaHit({
          policy,
          member: auth.member,
          kind: "question",
          quota,
        });
      }
      return applyCookies(
        error(gate.status, gate.message, { remaining: gate.remaining, retryAfterSec: quota.retryAfterSec }),
        rlCookie
      );
    }

    const [ledger, members] = await Promise.all([loadLedgerPayload(), loadMemberDirectory()]);

    let llmQuotaAvailable = true;
    if (gate.policy.enableChatLlm) {
      const llmPeek = await peekQuota({
        memberId: auth.member.id,
        kind: "llm",
        policy,
      });
      llmQuotaAvailable = llmPeek.remaining > 0;
    }

    const pending = typeof body.pendingWrite === "string" ? body.pendingWrite : "";
    const guide = answerFromGuides({ message, member: auth.member, app: appOf(request) });
    const { question, about, reply } = guide
      ? { question: message, about: "", reply: null }
      : await answerFollowUp({ message, before: body.before, pending, place: body.place, country: body.country, today: body.today, ledger, members, member: auth.member, policy });
    const daily = guide ? null : reply || await handleDailyRequest({ message: question, pending, place: body.place, country: body.country, today: body.today, ledger, member: auth.member, members, policy });
    const write = guide || daily || await handleWriteRequest({
      message: question,
      pending,
      ledger,
      member: auth.member,
      members,
      policy,
      llmQuotaAvailable,
    });
    const result =
      write ||
      (await answerAssistantQuestion({
        message: question,
        locale,
        ledger,
        members,
        member: auth.member,
        policy,
        llmQuotaAvailable,
      }));
    const { answer, usedLlm } = result;

    let llmRemaining = null;
    if (usedLlm) {
      const llmQuota = await consumeQuota({
        memberId: auth.member.id,
        kind: "llm",
        policy,
      });
      llmRemaining = llmQuota.remaining;
    }

    const drafts = write?.draft ? [write.draft] : [];

    const suggestions = result.choices?.length ? result.choices : daily && !reply ? DAILY_NEXT : assistantFollowUpSuggestions({
      message,
      answer,
      policy,
      hasDraft: drafts.length > 0,
      writeStage: drafts.length > 0 ? "awaiting_confirm" : undefined,
      draftAction: String(write?.draft?.intent?.action || ""),
    });

    return applyCookies(
      json({
        ok: true,
        answer,
        ...(drafts.length ? { drafts } : {}),
        ...(write?.pending ? { pendingWrite: write.pending } : {}),
        // What a "yes" or "break it down" will be about. The app sends it back; nothing is kept here.
        ...((write?.about || about) && !drafts.length && !write?.pending ? { about: write?.about || about } : {}),
        ...(suggestions.length ? { suggestions } : {}),
        remaining: {
          question: quota.remaining,
          ...(llmRemaining != null ? { llm: llmRemaining } : {}),
        },
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not answer assistant question"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/assistant/ask" });