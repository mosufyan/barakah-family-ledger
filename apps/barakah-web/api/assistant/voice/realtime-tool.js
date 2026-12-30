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
import { prepareOutboundLlmPayload, redactPiiForExternalLlm } from "../../../lib/assistant/llmPrivacy.js";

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
        policy,
      });
      llmQuotaAvailable = llmPeek.remaining > 0;
    }

    const result = await runRealtimeLedgerTool({
      toolName,
      args,
      member: auth.member,
      policy,
      ledger,
      members,
      locale,
      llmQuotaAvailable,
      grokApiKey,
      today: body.today,
      aloud: body.aloud === true,
      app: appOf(request),
    });

    if (!result.ok) {
      return applyCookies(error(400, result.error || "Tool call failed"), rlCookie);
    }

    let llmRemaining = null;
    if (result.usedLlm) {
      const llmQuota = await consumeQuota({
        memberId: auth.member.id,
        kind: "llm",
        policy,
      });
      llmRemaining = llmQuota.remaining;
    }

    const spoken = prepareOutboundLlmPayload({
      grounded: redactPiiForExternalLlm(String(result.output || "")),
    });
    const voiceOutput = result.say ? spoken.grounded : `${spoken.grounded}\nExact amounts stay on the member's screen. Do not invent figures. If a number is needed, say the summary is visible in the app.`.slice(
      0,
      4000
    );

    return applyCookies(
      json({
        ok: true,
        output: voiceOutput,
        ...(result.caption ? { caption: result.caption } : {}),
        // For the member's own device to read aloud. The voice service is sent only `output`.
        ...(result.say ? { say: result.say, sayLocale: result.sayLocale } : {}),
        ...(result.guide ? { guide: true } : {}),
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