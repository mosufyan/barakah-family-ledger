import { requireMember } from "../../../lib/auth.js";
import {
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
} from "../../../lib/assistant/ask.js";
import { appOf } from "../../../lib/assistant/guideAnswers.js";
import { consumeQuota, peekQuota } from "../../../lib/assistant/quotas.js";
import { resolveGrokApiKey } from "../../../lib/assistant/voiceStt.js";
import {
  gateAssistantVoiceS2s,
  runRealtimeLedgerTool,
} from "../../../lib/assistant/voiceRealtime.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { household, sql } from "../../../lib/db.js";
import { error, json, readJson, rateLimited } from "../../../lib/http.js";
import { columns, withDetails } from "../../../lib/personal.js";
import { sanitizeLedgerForCloud } from "../../../lib/ledgerCloud.js";
import { readLedgerRow } from "../../../lib/ledgerStore.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { wrapApi } from "../../../lib/apiRoute.js";
import { countingMissed } from "../../../lib/assistant/reword.js";
import { householdNames, prepareOutboundLlmPayload, redactPiiForExternalLlm } from "../../../lib/assistant/llmPrivacy.js";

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
      label: "assistant-voice-realtime-tool-post",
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

    const body = (await readJson(request)) || {};
    const toolName = typeof body.toolName === "string" ? body.toolName.trim() : "";
    const args =
      body.args && typeof body.args === "object" && !Array.isArray(body.args) ? { ...body.args } : {};
    // The same length a typed question may have.
    for (const [name, value] of Object.entries(args)) if (typeof value === "string") args[name] = value.slice(0, 4000);
    const locale = typeof body.locale === "string" ? body.locale.trim() : "";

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

    if (!toolName) {
      return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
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

    const { result, missed } = await countingMissed(() => runRealtimeLedgerTool({
      toolName,
      args,
      member: auth.member,
      policy: gate.policy,
      ledger,
      members,
      locale,
      llmQuotaAvailable,
      grokApiKey,
      today: body.today,
      place: body.place,
      country: body.country,
      before: body.before,
      pending: body.pendingWrite,
      recent: body.recent,
      aloud: body.aloud === true,
      app: appOf(request),
    }));

    let llmRemaining = null;
    for (let n = missed + (result.usedLlm ? 1 : 0); n > 0; n--) {
      const llmQuota = await consumeQuota({
        memberId: auth.member.id,
        kind: "llm",
        policy: gate.policy,
      });
      llmRemaining = llmQuota.remaining;
    }

    if (!result.ok) {
      return applyCookies(error(400, result.error || "Tool call failed"), rlCookie);
    }

    const spoken = prepareOutboundLlmPayload({
      grounded: redactPiiForExternalLlm(String(result.output || "")),
      // The Guide's steps are the same for everybody.
      names: result.guide ? [] : householdNames(members),
    });
    // The short answer has had its names taken out already, and keeps its amounts: this voice says them.
    const voiceOutput = result.spoken ? String(result.output).slice(0, 4000) : `${spoken.grounded}\nExact amounts stay on the member's screen. Do not invent figures. If a number is needed, say the summary is visible in the app.`.slice(
      0,
      4000
    );

    return applyCookies(
      json({
        ok: true,
        output: voiceOutput,
        ...(result.caption ? { caption: result.caption } : {}),
        // The voice says a short form of the caption, so the app need not show those words a second time.
        ...(result.spoken ? { spoken: true } : {}),
        ...(result.guide ? { guide: true } : {}),
        ...(result.suggestions ? { suggestions: result.suggestions } : {}),
        // For the app to send back with the next words, as the chat does. The voice service is not sent these.
        ...(result.pending ? { pendingWrite: result.pending } : {}),
        ...(result.about ? { about: result.about } : {}),
        ...(result.draft ? { draft: result.draft } : {}),
        ...(llmRemaining != null ? { remaining: { llm: llmRemaining } } : {}),
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not run live voice tool"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, {
  route: "/api/assistant/voice/realtime-tool",
});