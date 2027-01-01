import { appOf } from "../../../lib/assistant/guideAnswers.js";
import { requireMember } from "../../../lib/auth.js";
import {
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
  gateAssistantAsk,
} from "../../../lib/assistant/ask.js";
import {
  parseMultipartAudioFromRequest,
  VOICE_AUDIO_MAX_BYTES,
} from "../../../lib/assistant/multipartAudio.js";
import { maybeAlertQuotaHit } from "../../../lib/assistant/alerts.js";
import { consumeQuota, peekQuota, refundQuota } from "../../../lib/assistant/quotas.js";
import { resolveGrokApiKey } from "../../../lib/assistant/voiceStt.js";
import { isVoiceTtsConfigured } from "../../../lib/assistant/voiceTts.js";
import { gateAssistantVoice, runVoiceTurn } from "../../../lib/assistant/voiceTurn.js";
import { countingMissed } from "../../../lib/assistant/reword.js";
import { VOICE_OFF } from "../../../lib/assistant/voiceRealtime.js";
import { logEvent } from "../../../lib/observability.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { household, sql } from "../../../lib/db.js";
import { sanitizeLedgerForCloud } from "../../../lib/ledgerCloud.js";
import { readLedgerRow } from "../../../lib/ledgerStore.js";
import { error, json, rateLimited } from "../../../lib/http.js";
import { columns, withDetails } from "../../../lib/personal.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { wrapApi } from "../../../lib/apiRoute.js";

/** The most this route is sent. The router takes little from everyone else, as it reads before the sign-in is checked. */
export const BODY_MAX_BYTES = VOICE_AUDIO_MAX_BYTES + 64 * 1024;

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
      label: "assistant-voice-turn-post",
      max: 30,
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
    const grokApiKey = resolveGrokApiKey();

    const preGate = gateAssistantVoice({
      member: auth.member,
      policy,
      grokApiKey,
    });
    if (!preGate.ok) {
      return applyCookies(
        error(preGate.status, preGate.message, { remaining: preGate.remaining }),
        rlCookie
      );
    }

    let parsed;
    try {
      parsed = await parseMultipartAudioFromRequest(request, {
        maxBytes: VOICE_AUDIO_MAX_BYTES,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "That recording could not be read. Try again.";
      return applyCookies(error(400, message), rlCookie);
    }

    const voicePeek = await peekQuota({
      memberId: auth.member.id,
      kind: "voice",
      policy,
    });
    if (voicePeek.remaining < 1) {
      return applyCookies(
        error(429, "Daily voice turn limit reached. Try again later.", {
          remaining: { voice: voicePeek.remaining },
          retryAfterSec: voicePeek.retryAfterSec,
        }),
        rlCookie
      );
    }

    const questionPeek = await peekQuota({
      memberId: auth.member.id,
      kind: "question",
      policy,
    });
    const askGate = gateAssistantAsk({
      member: auth.member,
      policy,
      quota: { ok: questionPeek.remaining > 0, remaining: questionPeek.remaining },
    });
    if (!askGate.ok) {
      if (askGate.status === 429) {
        void maybeAlertQuotaHit({
          policy,
          member: auth.member,
          kind: "question",
          remaining: askGate.remaining,
        });
      }
      return applyCookies(
        error(askGate.status, askGate.message, { remaining: askGate.remaining, retryAfterSec: questionPeek.retryAfterSec }),
        rlCookie
      );
    }

    const locale =
      typeof parsed.fields.locale === "string" ? parsed.fields.locale.trim() : "";

    const [ledger, members] = await Promise.all([loadLedgerPayload(), loadMemberDirectory()]);

    let llmQuotaAvailable = true;
    if (askGate.policy.enableChatLlm) {
      const llmPeek = await peekQuota({
        memberId: auth.member.id,
        kind: "llm",
        policy: askGate.policy,
      });
      llmQuotaAvailable = llmPeek.remaining > 0;
    }

    // Taken before the paid call, so turns sent at the same moment cannot pass the daily limit; given back below if it fails.
    const voiceQuota = await consumeQuota({
      memberId: auth.member.id,
      kind: "voice",
      policy: askGate.policy,
    });
    if (!voiceQuota.ok) {
      void maybeAlertQuotaHit({
        policy: askGate.policy,
        member: auth.member,
        kind: "voice",
        quota: voiceQuota,
      });
      return applyCookies(
        error(429, "Daily voice turn limit reached. Try again later.", {
          remaining: voiceQuota.remaining,
          retryAfterSec: voiceQuota.retryAfterSec,
        }),
        rlCookie
      );
    }

    const giveBack = () => refundQuota({ memberId: auth.member.id, kind: "voice", policy: askGate.policy }).catch(() => {});

    const { result: turn, missed } = await countingMissed(() => runVoiceTurn({
      audio: parsed.buffer,
      mimeType: parsed.mimeType,
      filename: parsed.filename,
      locale,
      ledger,
      members,
      member: auth.member,
      app: appOf(request),
      pendingWrite:
        typeof parsed.fields.pendingWrite === "string" ? parsed.fields.pendingWrite : "",
      before: parsed.fields.before,
      place: parsed.fields.place,
      country: parsed.fields.country,
      today: parsed.fields.today,
      recent: parsed.fields.recent,
      aloud: parsed.fields.aloud === "1",
      policy: askGate.policy,
      grokApiKey,
      llmQuotaAvailable,
      enableCloudTts: isVoiceTtsConfigured(grokApiKey),
      stt: {
        apiKey: grokApiKey,
        ...(askGate.policy.voiceSttModel ? { modelId: askGate.policy.voiceSttModel } : {}),
      },
      tts: {
        apiKey: grokApiKey,
        ...(askGate.policy.voiceTtsVoiceId ? { voiceId: askGate.policy.voiceTtsVoiceId } : {}),
      },
    })).catch(async (reason) => {
      await giveBack();
      throw reason;
    });

    if (!turn.ok || !turn.answer || !turn.transcript) {
      // What the voice service said is for the server log. The person reads a plain sentence.
      const service = /^Grok\b/.test(turn.error || "") && !/empty transcript/i.test(turn.error);
      if (service) logEvent("warn", "voice_turn_service_failed", { detail: turn.error });
      await giveBack();
      return applyCookies(
        error(service ? 502 : 400, service ? VOICE_OFF : turn.error || "Unable to process voice turn.", {
          transcript: turn.transcript,
        }),
        rlCookie
      );
    }

    const questionQuota = await consumeQuota({
      memberId: auth.member.id,
      kind: "question",
      policy: askGate.policy,
    });
    if (!questionQuota.ok) {
      void maybeAlertQuotaHit({
        policy: askGate.policy,
        member: auth.member,
        kind: "question",
        quota: questionQuota,
      });
      return applyCookies(
        error(429, "Daily question limit reached. Try again later.", {
          remaining: questionQuota.remaining,
          retryAfterSec: questionQuota.retryAfterSec,
        }),
        rlCookie
      );
    }

    let llmRemaining = null;
    for (let n = missed + (turn.usedLlm ? 1 : 0); n > 0; n--) {
      const llmQuota = await consumeQuota({
        memberId: auth.member.id,
        kind: "llm",
        policy: askGate.policy,
      });
      llmRemaining = llmQuota.remaining;
    }

    return applyCookies(
      json({
        ok: true,
        transcript: turn.transcript,
        answer: turn.answer,
        ...(turn.draft ? { drafts: [turn.draft] } : {}),
        ...(turn.pendingWrite ? { pendingWrite: turn.pendingWrite } : {}),
        ...(turn.about ? { about: turn.about } : {}),
        ...(turn.suggestions ? { suggestions: turn.suggestions } : {}),
        // For the member's own device to read aloud.
        ...(turn.say ? { say: turn.say, sayLocale: turn.sayLocale } : {}),
        ttsProvider: turn.ttsProvider || "none",
        audioBase64: turn.audioBase64,
        audioMimeType: turn.audioMimeType,
        remaining: {
          question: questionQuota.remaining,
          voice: voiceQuota.remaining,
          ...(llmRemaining != null ? { llm: llmRemaining } : {}),
        },
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not process voice turn"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, { route: "/api/assistant/voice/turn" });