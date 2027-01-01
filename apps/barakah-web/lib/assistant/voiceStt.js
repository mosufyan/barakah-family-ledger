const DEFAULT_BASE = "https://api.x.ai/v1";
const DEFAULT_MODEL = "grok-voice-transcribe-2.0";
const DEFAULT_TIMEOUT_MS = 20_000;

export function resolveGrokApiKey(apiKey) {
  return (
    (apiKey && String(apiKey).trim()) ||
    process.env.GROK_API_KEY?.trim() ||
    process.env.XAI_API_KEY?.trim() ||
    ""
  );
}

export function isVoiceSttConfigured(apiKey = resolveGrokApiKey()) {
  return Boolean(apiKey && apiKey.length >= 8);
}

function extensionForMime(mimeType) {
  const m = String(mimeType || "").toLowerCase();
  if (m.includes("wav")) return "wav";
  if (m.includes("mpeg") || m.includes("mp3")) return "mp3";
  if (m.includes("ogg")) return "ogg";
  if (m.includes("mp4") || m.includes("m4a")) return "m4a";
  return "webm";
}

/**
 * @param {Buffer} audio
 * @param {{
 *   apiKey?: string,
 *   modelId?: string,
 *   language?: string,
 *   timeoutMs?: number,
 *   baseUrl?: string,
 *   fetchImpl?: typeof fetch,
 *   filename?: string,
 *   mimeType?: string,
 * }} [options]
 */
export async function transcribeAudioWithGrok(audio, options = {}) {
  const started = Date.now();
  const apiKey = resolveGrokApiKey(options.apiKey);
  if (!apiKey) {
    return { ok: false, latencyMs: Date.now() - started, error: "This isn't available yet. Ask the Barakah admin." };
  }
  if (!audio?.length) {
    return { ok: false, latencyMs: Date.now() - started, error: "Empty audio payload." };
  }

  const fetchImpl = options.fetchImpl || fetch;
  const baseUrl = (options.baseUrl || process.env.GROK_API_BASE_URL || DEFAULT_BASE).replace(
    /\/$/,
    ""
  );
  const timeoutMs = Math.min(
    60_000,
    Math.max(
      3_000,
      options.timeoutMs || Number(process.env.VOICE_STT_TIMEOUT_MS) || DEFAULT_TIMEOUT_MS
    )
  );
  const modelId =
    (options.modelId || process.env.GROK_STT_MODEL || "").trim() || DEFAULT_MODEL;
  const mimeType = (options.mimeType || "audio/webm").split(";")[0].trim() || "audio/webm";
  const filename =
    (options.filename || "").trim() || `utterance.${extensionForMime(mimeType)}`;

  const form = new FormData();
  form.append("model", modelId);
  if (options.language) form.append("language", options.language);
  const blob = new Blob([new Uint8Array(audio)], { type: mimeType });
  form.append("file", blob, filename);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetchImpl(`${baseUrl}/stt`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => "");
      const permissionDenied =
        res.status === 403 &&
        /lacks the permissions|voice endpoints|does not have permission/i.test(errText);
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: permissionDenied
          ? "Grok voice APIs are not enabled on this API key. In console.x.ai, edit the key and add Voice permissions, then retry."
          : `Grok STT ${res.status}: ${errText.replace(/\s+/g, " ").slice(0, 160)}`,
      };
    }

    const body = await res.json();
    const transcript = String(body?.text || "").trim();
    if (!transcript) {
      return {
        ok: false,
        latencyMs: Date.now() - started,
        error: "Grok STT returned empty transcript.",
      };
    }

    return {
      ok: true,
      transcript: transcript.slice(0, 2000),
      latencyMs: Date.now() - started,
    };
  } catch (err) {
    const aborted = err instanceof Error && err.name === "AbortError";
    return {
      ok: false,
      latencyMs: Date.now() - started,
      error: aborted
        ? "Grok STT timed out."
        : err instanceof Error
          ? err.message
          : "Grok STT failed.",
    };
  } finally {
    clearTimeout(timer);
  }
}