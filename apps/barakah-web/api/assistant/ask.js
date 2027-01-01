import { heard } from "../../lib/assistant/heard.js";
import { answerMember } from "../../lib/assistant/oneAnswer.js";
import { countingMissed } from "../../lib/assistant/reword.js";
import { requireMember } from "../../lib/auth.js";
import {
  gateAssistantAsk,
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
} from "../../lib/assistant/ask.js";
import { appOf } from "../../lib/assistant/guideAnswers.js";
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

    if (typeof body.message === "string" && body.message.trim().length > 4000) {
      return applyCookies(error(400, "Message is too long"), rlCookie);
    }
    const message = typeof body.message === "string" ? heard(body.message) : "";
    if (!message) return applyCookies(error(400, "Message is required"), rlCookie);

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
        policy: gate.policy,
      });
      llmQuotaAvailable = llmPeek.remaining > 0;
    }

    const { result, missed } = await countingMissed(() => answerMember({
      message,
      before: body.before,
      pending: body.pendingWrite,
      recent: body.recent,
      place: body.place,
      country: body.country,
      today: body.today,
      app: appOf(request),
      ledger,
      members,
      member: auth.member,
      policy: gate.policy,
      llmQuotaAvailable,
    }));

    let llmRemaining = null;
    // A question the service put another way to no use was still paid for.
    for (let n = missed + (result.usedLlm ? 1 : 0); n > 0; n--) {
      const llmQuota = await consumeQuota({
        memberId: auth.member.id,
        kind: "llm",
        policy: gate.policy,
      });
      llmRemaining = llmQuota.remaining;
    }

    return applyCookies(
      json({
        ok: true,
        answer: result.answer,
        ...(result.draft ? { drafts: [result.draft] } : {}),
        ...(result.pending ? { pendingWrite: result.pending } : {}),
        // What a "yes" or "break it down" will be about. The app sends it back; nothing is kept here.
        ...(result.about ? { about: result.about } : {}),
        ...(result.suggestions.length ? { suggestions: result.suggestions } : {}),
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