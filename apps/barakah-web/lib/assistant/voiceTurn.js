import { heard } from "./heard.js";
import { hasDiagramFence } from "./diagramFence.js";
import { readAloud } from "./aloud.js";
import { gateAssistantAsk, resolveAssistantVoiceLocale } from "./ask.js";
import { answerMember } from "./oneAnswer.js";
import { sanitizeAssistantPolicy } from "./policy.js";
import {
  isVoiceSttConfigured,
  resolveGrokApiKey,
  transcribeAudioWithGrok,
} from "./voiceStt.js";
import { diagramVoiceIntro, getVoiceLocale, onScreenVoiceLine } from "./voiceLocales.js";
import { tellsPrivate } from "./voicePrivate.js";
import {
  isVoiceTtsConfigured,
  synthesizeSpeechWithGrok,
} from "./voiceTts.js";

/**
 * Strip fences/markup that should not be spoken aloud (keep UI answer intact).
 * @param {string} text
 */
export function stripAnswerForSpeech(text) {
  return String(text || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/`([^`\n]+)`/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Flatten + truncate for TTS only. Do not use this for captions/chat HTML —
 * those need newlines, lists, and mermaid fences intact.
 * @param {string} text
 */
export function makeVoiceFriendlyAnswer(text, localeId) {
  const raw = String(text || "");
  if (hasDiagramFence(raw)) {
    return diagramVoiceIntro(localeId);
  }
  const normalized = stripAnswerForSpeech(text);
  if (normalized.length <= 420) return normalized;
  const sentences = normalized.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || [normalized];
  let out = "";
  for (const sentence of sentences) {
    const next = `${out}${sentence}`.trim();
    if (out && next.length > 420) break;
    out = next;
    if (out.length >= 320) break;
  }
  if (!out) return `${normalized.slice(0, 419).trimEnd()}…`;
  return out;
}

/**
 * @param {{
 *   member: { id?: string, role?: string },
 *   policy: unknown,
 *   voiceQuota?: { ok?: boolean, remaining?: number },
 *   questionQuota?: { ok?: boolean, remaining?: number },
 *   grokApiKey?: string,
 * }} params
 */
export function gateAssistantVoice({
  member,
  policy,
  voiceQuota,
  questionQuota,
  grokApiKey,
} = {}) {
  const askGate = gateAssistantAsk({ member, policy, quota: questionQuota });
  if (!askGate.ok) return askGate;

  const clean = askGate.policy || sanitizeAssistantPolicy(policy);
  if (!clean.enableVoicePtt) {
    return {
      ok: false,
      status: 503,
      message: "Push-to-talk voice is turned off for this household.",
    };
  }

  const key = resolveGrokApiKey(grokApiKey);
  if (!isVoiceSttConfigured(key)) {
    return {
      ok: false,
      status: 503,
      message: "This isn't available yet. Ask the Barakah admin.",
    };
  }

  if (voiceQuota && voiceQuota.ok === false) {
    return {
      ok: false,
      status: 429,
      message: "You have used today's voice questions. Try again tomorrow.",
      remaining: Math.max(0, Number(voiceQuota.remaining) || 0),
    };
  }

  return { ok: true, caps: askGate.caps, policy: clean };
}

/**
 * @param {{
 *   audio: Buffer,
 *   mimeType: string,
 *   filename?: string,
 *   locale?: string,
 *   ledger: Record<string, unknown>,
 *   members?: Array<Record<string, unknown>>,
 *   member?: { id?: string, role?: string },
 *   aloud?: boolean, the voice says the short answer with its amounts; without it, only that the answer is on the screen
 *   pendingWrite?: string,
 *   before?: string,
 *   recent?: unknown, what they asked lately, never offered again
 *   policy: unknown,
 *   app?: "web" | "ios" | "",
 *   enableCloudTts?: boolean,
 *   grokApiKey?: string,
 *   llmQuotaAvailable?: boolean,
 *   stt?: Record<string, unknown>,
 *   tts?: Record<string, unknown>,
 * }} options
 */
export async function runVoiceTurn(options) {
  const grokKey = resolveGrokApiKey(options.grokApiKey);
  if (!isVoiceSttConfigured(options.stt?.apiKey ?? grokKey)) {
    return { ok: false, error: "This isn't available yet. Ask the Barakah admin." };
  }

  const localeId = resolveAssistantVoiceLocale(options.locale, options.policy);
  const localeProfile = getVoiceLocale(localeId);

  const stt = await transcribeAudioWithGrok(options.audio, {
    ...options.stt,
    mimeType: options.mimeType,
    filename: options.filename,
    language: options.stt?.language ?? localeProfile.sttLanguage,
  });
  if (!stt.ok || !stt.transcript) {
    return {
      ok: false,
      error: stt.error || "Unable to transcribe audio.",
      sttLatencyMs: stt.latencyMs,
    };
  }

  const transcript = heard(stt.transcript);
  // "UK" and "5" are whole answers to a question that is waiting for one.
  if (transcript.length < (String(options.pendingWrite || "").trim() ? 1 : 3)) {
    return {
      ok: false,
      transcript,
      error: "Please speak a longer question (at least a few words).",
      sttLatencyMs: stt.latencyMs,
    };
  }

  const said = await answerMember({
    message: transcript,
    before: options.before,
    pending: options.pendingWrite,
    recent: options.recent,
    place: options.place,
    country: options.country,
    today: options.today,
    app: options.app,
    ledger: options.ledger,
    members: options.members || [],
    member: options.member || null,
    policy: options.policy,
    grokApiKey: grokKey,
    llmQuotaAvailable: options.llmQuotaAvailable !== false,
  });

  // The screen keeps the whole answer with its charts; only the spoken words are made shorter.
  const answer = String(said.answer || "").trim(), guide = said.kind === "guide";
  // The voice service says the short answer, amounts included, in one voice. Nobody's name goes, nor the full answer.
  const short = options.aloud && !guide ? readAloud(said.speak || answer, localeId, [...(options.members || []), options.member]) : null;
  // A guide is the same for every household. For an app from before that, anything else stays on the screen.
  const onScreen = said.local || (!guide && (said.draft || tellsPrivate(answer, options.members)));
  const spokenAnswer = short ? short.say : onScreen ? onScreenVoiceLine(localeId) : makeVoiceFriendlyAnswer(answer, localeId);

  let audioBase64;
  let audioMimeType;
  let ttsProvider = "none";
  let ttsLatencyMs;

  if (
    options.enableCloudTts !== false &&
    isVoiceTtsConfigured(options.tts?.apiKey ?? grokKey)
  ) {
    const tts = await synthesizeSpeechWithGrok(spokenAnswer, {
      ...options.tts,
      apiKey: options.tts?.apiKey ?? grokKey,
      language: options.tts?.language ?? (short ? getVoiceLocale(short.sayLocale) : localeProfile).ttsLanguage,
    });
    ttsLatencyMs = tts.latencyMs;
    if (tts.ok && tts.audioBase64) {
      audioBase64 = tts.audioBase64;
      audioMimeType = tts.mimeType || "audio/mpeg";
      ttsProvider = "grok";
    }
  }

  return {
    ok: true,
    transcript,
    answer,
    spokenAnswer,
    usedLlm: said.usedLlm,
    ...(said.draft ? { draft: said.draft } : {}),
    ...(said.pending ? { pendingWrite: said.pending } : {}),
    ...(said.about ? { about: said.about } : {}),
    ...(said.suggestions.length ? { suggestions: said.suggestions } : {}),
    audioBase64,
    audioMimeType,
    ttsProvider,
    sttLatencyMs: stt.latencyMs,
    ttsLatencyMs,
  };
}