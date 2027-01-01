import { newId, requireMember } from "../../../lib/auth.js";
import {
  loadEffectiveAssistantPolicy,
  loadStoredAssistantPolicy,
  resolveAssistantVoiceLocale,
} from "../../../lib/assistant/ask.js";
import { getVoiceLocale, voiceLocaleReplyInstruction } from "../../../lib/assistant/voiceLocales.js";
import { consumeQuota, peekQuota, refundQuota } from "../../../lib/assistant/quotas.js";
import { resolveGrokApiKey } from "../../../lib/assistant/voiceStt.js";
import {
  buildLedgerVoiceInstructions,
  gateAssistantVoiceS2s,
  memberCanProposeLedgerWrites,
  mintGrokRealtimeClientSecret,
  planVoiceRealtimeSessionMinutes,
  usedVoiceRealtimeSessionMinutes,
} from "../../../lib/assistant/voiceRealtime.js";
import { rejectCrossOrigin } from "../../../lib/csrf.js";
import { sql } from "../../../lib/db.js";
import { error, json, JSON_BODY_MAX_BYTES, readJson, rateLimited } from "../../../lib/http.js";
import { takeToken } from "../../../lib/rateLimit.js";
import { applyCookies } from "../../../lib/responseHeaders.js";
import { wrapApi } from "../../../lib/apiRoute.js";

async function consumeS2sMinutes(memberId, policy, minutes) {
  let last = { ok: true, remaining: 0 };
  let consumed = 0;
  const n = Math.max(0, Math.floor(Number(minutes) || 0));
  for (let i = 0; i < n; i++) {
    last = await consumeQuota({ memberId, kind: "s2s_minutes", policy });
    if (!last.ok) {
      if (consumed > 0) {
        await refundQuota({ memberId, kind: "s2s_minutes", policy, count: consumed });
      }
      return { ...last, consumed: 0 };
    }
    consumed += 1;
  }
  return { ...last, consumed };
}

async function remainingS2s(memberId, policy) {
  const minutesPeek = await peekQuota({
    memberId,
    kind: "s2s_minutes",
    policy,
  });
  const sessionsPeek = await peekQuota({
    memberId,
    kind: "s2s_session",
    policy,
  });
  return {
    s2sSessions: sessionsPeek.remaining,
    s2sMinutes: minutesPeek.remaining,
  };
}

async function endS2sSession(auth, body, rlCookie) {
  const stored = await loadStoredAssistantPolicy();
  const policy = loadEffectiveAssistantPolicy(stored);
  const sessionId = typeof body?.sessionId === "string" ? body.sessionId.trim().slice(0, 64) : "";

  const rows = sessionId
    ? await sql(
        `update assistant_s2s_sessions
         set ended_at = now()
         where id = $1 and member_id = $2 and ended_at is null
         returning granted_minutes, started_at, ended_at`,
        [sessionId, auth.member.id]
      )
    : await sql(
        `update assistant_s2s_sessions
         set ended_at = now()
         where id = (
           select id from assistant_s2s_sessions
           where member_id = $1 and ended_at is null
           order by started_at desc
           limit 1
         )
         returning granted_minutes, started_at, ended_at`,
        [auth.member.id]
      );

  const row = rows[0];
  let used = 0;
  let unused = 0;
  if (row) {
    const granted = Math.max(0, Math.floor(Number(row.granted_minutes) || 0));
    const started = row.started_at instanceof Date ? row.started_at.getTime() : Date.parse(String(row.started_at));
    const ended = row.ended_at instanceof Date ? row.ended_at.getTime() : Date.parse(String(row.ended_at));
    const elapsedSeconds =
      Number.isFinite(started) && Number.isFinite(ended) ? Math.max(0, (ended - started) / 1000) : 0;
    used = usedVoiceRealtimeSessionMinutes(elapsedSeconds, granted);
    unused = Math.max(0, granted - used);
    if (unused > 0) {
      await refundQuota({
        memberId: auth.member.id,
        kind: "s2s_minutes",
        policy,
        count: unused,
      });
    }
  }

  return applyCookies(
    json({
      ok: true,
      usedMinutes: used,
      refundedMinutes: unused,
      remaining: await remainingS2s(auth.member.id, policy),
    }),
    rlCookie
  );
}

async function postHandler(request) {
  let rlCookie = "";
  try {
    const cross = rejectCrossOrigin(request);
    if (cross) return cross;
    const auth = await requireMember(request);
    if (auth.error) return error(auth.error.status, auth.error.message);

    const limit = await takeToken(request, {
      label: "assistant-voice-realtime-session-post",
      max: 20,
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

    // Checked before anything is counted or bought.
    const tooLarge = () => applyCookies(error(413, "That is too large to send."), rlCookie);
    if (Number(request.headers.get("content-length") || 0) > JSON_BODY_MAX_BYTES) return tooLarge();
    const sent = await request.arrayBuffer();
    if (sent.byteLength > JSON_BODY_MAX_BYTES) return tooLarge();
    const body = await readJson(new Request(request.url, { method: "POST", body: sent }));
    // The website and the iPhone app start a talk without naming an action.
    const action = !body || Array.isArray(body) ? "" : body.action === undefined ? "start" : typeof body.action === "string" ? body.action.trim().toLowerCase() : "";
    if (!["start", "locale", "end"].includes(action)) return applyCookies(error(400, "Something went wrong sending that. Try again."), rlCookie);
    if (action === "end") {
      return endS2sSession(auth, body, rlCookie);
    }

    const locale = typeof body.locale === "string" ? body.locale.trim() : "";

    const stored = await loadStoredAssistantPolicy();
    const policy = loadEffectiveAssistantPolicy(stored);
    const grokApiKey = resolveGrokApiKey();

    if (action === "locale") {
      const localeGate = gateAssistantVoiceS2s({
        member: auth.member,
        policy,
        grokApiKey,
      });
      if (!localeGate.ok) {
        return applyCookies(
          error(localeGate.status, localeGate.message, { remaining: localeGate.remaining }),
          rlCookie
        );
      }
      const localeId = resolveAssistantVoiceLocale(locale, localeGate.policy);
      const replyInstruction = voiceLocaleReplyInstruction(localeId);
      const canWrite = memberCanProposeLedgerWrites(auth.member, localeGate.policy);
      return applyCookies(
        json({
          ok: true,
          locale: localeId,
          instructions: buildLedgerVoiceInstructions(replyInstruction, { canWrite, daily: body.daily === true, aloud: body.aloud === true }),
          languageHint: getVoiceLocale(localeId).languageHint,
        }),
        rlCookie
      );
    }

    const preGate = gateAssistantVoiceS2s({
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

    const sessionQuota = await consumeQuota({
      memberId: auth.member.id,
      kind: "s2s_session",
      policy,
    });
    if (!sessionQuota.ok) {
      return applyCookies(
        error(429, "Live speech-to-speech session limit reached. Try again later.", {
          remaining: { s2sSessions: sessionQuota.remaining },
          retryAfterSec: sessionQuota.retryAfterSec,
        }),
        rlCookie
      );
    }

    const minutesPeek = await peekQuota({
      memberId: auth.member.id,
      kind: "s2s_minutes",
      policy,
    });
    const sessionMinutes = planVoiceRealtimeSessionMinutes(minutesPeek.remaining, policy);
    if (sessionMinutes < 1) {
      await refundQuota({ memberId: auth.member.id, kind: "s2s_session", policy });
      return applyCookies(
        error(429, "Live speech-to-speech minute limit reached. Try again later.", {
          remaining: { s2sMinutes: minutesPeek.remaining },
          retryAfterSec: minutesPeek.retryAfterSec,
        }),
        rlCookie
      );
    }

    const minutesQuota = await consumeS2sMinutes(auth.member.id, policy, sessionMinutes);
    if (!minutesQuota.ok) {
      await refundQuota({ memberId: auth.member.id, kind: "s2s_session", policy });
      return applyCookies(
        error(429, "Live speech-to-speech minute limit reached. Try again later.", {
          remaining: { s2sMinutes: minutesQuota.remaining },
          retryAfterSec: minutesQuota.retryAfterSec,
        }),
        rlCookie
      );
    }

    const localeId = resolveAssistantVoiceLocale(locale, preGate.policy);
    const replyInstruction = voiceLocaleReplyInstruction(localeId);
    const canWrite = memberCanProposeLedgerWrites(auth.member, preGate.policy);
    const sessionId = newId();

    await sql(
      `insert into assistant_s2s_sessions (id, member_id, granted_minutes)
       values ($1, $2, $3)`,
      [sessionId, auth.member.id, sessionMinutes]
    );

    const minted = await mintGrokRealtimeClientSecret({
      apiKey: grokApiKey,
      model: preGate.policy.voiceRealtimeModel || undefined,
      voice: preGate.policy.voiceTtsVoiceId || undefined,
      expiresSeconds: sessionMinutes * 60,
      replyInstruction,
      canWrite,
      daily: body.daily === true,
      aloud: body.aloud === true,
      languageHint: getVoiceLocale(localeId).languageHint,
    });

    if (!minted.ok || !minted.token) {
      await sql(`delete from assistant_s2s_sessions where id = $1`, [sessionId]);
      await refundQuota({ memberId: auth.member.id, kind: "s2s_session", policy });
      await refundQuota({
        memberId: auth.member.id,
        kind: "s2s_minutes",
        policy,
        count: sessionMinutes,
      });
      return applyCookies(
        error(502, minted.error || "Unable to start live voice session."),
        rlCookie
      );
    }

    return applyCookies(
      json({
        ok: true,
        sessionId,
        token: minted.token,
        expiresAt: minted.expiresAt,
        expiresInSeconds: sessionMinutes * 60,
        sessionMinutes,
        model: minted.model,
        voice: minted.voice,
        instructions: minted.instructions,
        tools: minted.tools,
        languageHint: minted.languageHint || getVoiceLocale(localeId).languageHint,
        wsUrl: minted.wsUrl,
        remaining: {
          s2sSessions: sessionQuota.remaining,
          s2sMinutes: minutesQuota.remaining,
        },
      }),
      rlCookie
    );
  } catch {
    return applyCookies(error(500, "Could not start live voice session"), rlCookie);
  }
}

export const POST = wrapApi(postHandler, {
  route: "/api/assistant/voice/realtime-session",
});
