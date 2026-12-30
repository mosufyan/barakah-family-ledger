import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_ASSISTANT_POLICY,
  sanitizeAssistantPolicy,
} from "../lib/assistant/policy.js";
import { gateAssistantAsk } from "../lib/assistant/ask.js";
import {
  isVoiceSttConfigured,
  transcribeAudioWithGrok,
} from "../lib/assistant/voiceStt.js";
import {
  isVoiceTtsConfigured,
  synthesizeSpeechWithGrok,
} from "../lib/assistant/voiceTts.js";
import {
  gateAssistantVoice,
  makeVoiceFriendlyAnswer,
  runVoiceTurn,
  stripAnswerForSpeech,
} from "../lib/assistant/voiceTurn.js";
import {
  VOICE_AUDIO_MAX_BYTES,
  parseMultipartAudioFromRequest,
} from "../lib/assistant/multipartAudio.js";
import { renderVoicePttBar } from "../src/assistant/voicePtt.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const memberViewer = { id: "v1", role: "viewer", name: "V", email: "v@example.com" };
const policy = sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY);

describe("voice STT / TTS", () => {
  it("reports configuration from api key presence", () => {
    expect(isVoiceSttConfigured("")).toBe(false);
    expect(isVoiceSttConfigured("short")).toBe(false);
    expect(isVoiceSttConfigured("grok_api_key_ok")).toBe(true);
    expect(isVoiceTtsConfigured("grok_api_key_ok")).toBe(true);
  });

  it("returns error when STT key missing", async () => {
    const result = await transcribeAudioWithGrok(Buffer.from("abc"), { apiKey: "" });
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/isn't available yet/i);
  });

  it("builds Grok STT URL and transcribes on success", async () => {
    const fetchImpl = vi.fn(async (url, init) => {
      expect(String(url)).toMatch(/\/stt$/);
      expect(init?.method).toBe("POST");
      return new Response(JSON.stringify({ text: "  What is zakat due?  " }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    });
    const result = await transcribeAudioWithGrok(Buffer.from("fake-audio"), {
      apiKey: "grok_api_key_ok",
      fetchImpl,
      mimeType: "audio/webm",
      baseUrl: "https://api.x.ai/v1",
    });
    expect(result.ok).toBe(true);
    expect(result.transcript).toBe("What is zakat due?");
  });

  it("builds Grok TTS URL and returns base64 audio", async () => {
    const bytes = Buffer.from([1, 2, 3, 4]);
    const fetchImpl = vi.fn(async (url, init) => {
      expect(String(url)).toMatch(/\/tts$/);
      const body = JSON.parse(String(init?.body || "{}"));
      expect(body.voice_id).toBe("eve");
      expect(body.text).toMatch(/ledger/i);
      return new Response(bytes, { status: 200, headers: { "Content-Type": "audio/mpeg" } });
    });
    const result = await synthesizeSpeechWithGrok("Household ledger snapshot.", {
      apiKey: "grok_api_key_ok",
      fetchImpl,
      baseUrl: "https://api.x.ai/v1",
    });
    expect(result.ok).toBe(true);
    expect(result.mimeType).toBe("audio/mpeg");
    expect(result.audioBase64).toBe(bytes.toString("base64"));
  });
});

describe("gateAssistantVoice", () => {
  it("requires enableVoicePtt and configured STT", () => {
    const off = gateAssistantVoice({
      member: memberViewer,
      policy: { ...policy, enableVoicePtt: false },
      voiceQuota: { ok: true, remaining: 5 },
      questionQuota: { ok: true, remaining: 5 },
    });
    expect(off.ok).toBe(false);
    expect(off.status).toBe(503);

    const prev = process.env.GROK_API_KEY;
    delete process.env.GROK_API_KEY;
    const noKey = gateAssistantVoice({
      member: memberViewer,
      policy: { ...policy, enableVoicePtt: true },
      voiceQuota: { ok: true, remaining: 5 },
      questionQuota: { ok: true, remaining: 5 },
    });
    if (prev) process.env.GROK_API_KEY = prev;
    expect(noKey.ok).toBe(false);
    expect(noKey.status).toBe(503);
  });

  it("inherits ask gate and voice quota exhaustion", () => {
    const ask = gateAssistantAsk({
      member: memberViewer,
      policy: { ...policy, incidentMode: true },
    });
    expect(ask.ok).toBe(false);

    const voiceCap = gateAssistantVoice({
      member: memberViewer,
      policy: { ...policy, enableVoicePtt: true },
      voiceQuota: { ok: false, remaining: 0 },
      questionQuota: { ok: true, remaining: 3 },
      grokApiKey: "grok_api_key_ok",
    });
    expect(voiceCap.ok).toBe(false);
    expect(voiceCap.status).toBe(429);
    expect(voiceCap.message).toMatch(/voice/i);
  });
});

describe("runVoiceTurn", () => {
  it("orchestrates STT → ledger answer → optional TTS", async () => {
    const sttFetch = vi.fn(async () =>
      new Response(JSON.stringify({ text: "Summarize this year" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const ttsFetch = vi.fn(async () => new Response(Buffer.from([9, 9]), { status: 200 }));

    const ledger = {
      activeYear: "2026",
      years: {
        "2026": {
          id: "2026",
          items: [{ amount: 88000, category: "groceries", label: "Food" }],
          income: [],
          usaItems: [],
          usaIncome: [{ amount: 4000, category: "salary", label: "US" }],
          indiaInvestItems: [],
          usaInvestItems: [],
          summary: { fxRate: 88 },
        },
      },
    };

    const result = await runVoiceTurn({
      audio: Buffer.from("webm-bytes"),
      mimeType: "audio/webm",
      ledger,
      members: [],
      policy,
      enableCloudTts: true,
      grokApiKey: "grok_api_key_ok",
      stt: { apiKey: "grok_api_key_ok", fetchImpl: sttFetch },
      tts: { apiKey: "grok_api_key_ok", fetchImpl: ttsFetch },
    });

    expect(result.ok).toBe(true);
    expect(result.transcript).toMatch(/Summarize/i);
    expect(result.answer).toMatch(/2026|Income/i);
    // Structured answer keeps markdown newlines for captions/chat formatting.
    expect(result.answer).toMatch(/\n-/);
    expect(result.spokenAnswer).toBeTruthy();
    expect(result.spokenAnswer).not.toMatch(/\n/);
    expect(result.ttsProvider).toBe("grok");
    expect(result.audioBase64).toBeTruthy();
    expect(sttFetch).toHaveBeenCalled();
    expect(ttsFetch).toHaveBeenCalled();
  });
});

describe("voice answer speech vs caption", () => {
  it("strips mermaid fences and bold for speech but not for captions", () => {
    const raw =
      "Top categories:\n- **Food:** ₹10\n\n```mermaid\npie title Spend\n  \"Food\" : 10\n```";
    expect(stripAnswerForSpeech(raw)).not.toMatch(/mermaid|```|\*\*/);
    expect(stripAnswerForSpeech(raw)).toMatch(/Food/);
    expect(raw).toMatch(/```mermaid/);
  });

  it("speaks only a short generic intro when a diagram is present", () => {
    const raw =
      "2026 snapshot visualized below.\n- **Income:** $10\n\n```mermaid\npie title 2026 Ledger\n  \"Income\" : 10\n  \"Expenses\" : 4\n```";
    const spoken = makeVoiceFriendlyAnswer(raw);
    expect(spoken).toMatch(/here is the diagram for you to look at/i);
    expect(spoken).not.toMatch(/Income|Expenses|\$/);
    expect(spoken.length).toBeLessThan(80);
    expect(raw).toMatch(/```mermaid/);
  });
});

describe("multipart audio limits", () => {
  it("caps uploads at 3MB", () => {
    expect(VOICE_AUDIO_MAX_BYTES).toBe(3 * 1024 * 1024);
  });

  it("rejects oversize Content-Length before parsing body", async () => {
    const req = new Request("http://local/api/assistant/voice/turn", {
      method: "POST",
      headers: {
        "Content-Type": "multipart/form-data; boundary=----x",
        "Content-Length": String(VOICE_AUDIO_MAX_BYTES + 1024),
      },
      body: "------x\r\n\r\n",
    });
    await expect(parseMultipartAudioFromRequest(req)).rejects.toThrow(/too long/i);
  });

  it("rejects uploads whose bytes are not a known audio container", async () => {
    const form = new FormData();
    form.append("audio", new Blob([new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])], { type: "audio/webm" }), "utterance.webm");
    const req = new Request("http://local/api/assistant/voice/turn", {
      method: "POST",
      body: form,
    });
    await expect(parseMultipartAudioFromRequest(req)).rejects.toThrow(/kind of recording/i);
  });

  it("rejects oversize audio blobs", async () => {
    const big = new Blob([new Uint8Array(VOICE_AUDIO_MAX_BYTES + 1)]);
    const form = new FormData();
    form.append("audio", big, "utterance.webm");
    const req = new Request("http://local/api/assistant/voice/turn", {
      method: "POST",
      body: form,
    });
    await expect(parseMultipartAudioFromRequest(req)).rejects.toThrow(/too long/i);
  });
});

describe("voice turn API route", () => {
  it("enforces PTT policy, Grok key, CSRF, and voice + question quotas", () => {
    const turn = readFileSync(join(root, "api/assistant/voice/turn.js"), "utf8");
    expect(turn).toMatch(/gateAssistantVoice/);
    expect(turn).toMatch(/isVoiceSttConfigured|resolveGrokApiKey/);
    expect(turn).toMatch(/GROK_API_KEY|resolveGrokApiKey/);
    expect(turn).toMatch(/rejectCrossOrigin/);
    expect(turn).toMatch(/kind:\s*["']voice["']/);
    expect(turn).toMatch(/kind:\s*["']question["']/);
    expect(turn).toMatch(/VOICE_AUDIO_MAX_BYTES|3\s*\*\s*1024\s*\*\s*1024/);
    expect(turn).toMatch(/runVoiceTurn/);
    const parseAt = turn.indexOf("parseMultipartAudioFromRequest");
    const voiceQuotaAt = turn.indexOf('kind: "voice"');
    expect(parseAt).toBeGreaterThan(-1);
    expect(voiceQuotaAt).toBeGreaterThan(parseAt);
  });

  it("does not consume quota when multipart audio is invalid", async () => {
    const consumeQuotaMock = vi.fn(async () => ({ ok: true, remaining: 9 }));
    vi.resetModules();
    vi.doMock("../lib/assistant/quotas.js", () => ({
      consumeQuota: consumeQuotaMock,
      peekQuota: vi.fn(async () => ({ remaining: 1 })),
    }));
    vi.doMock("../lib/auth.js", () => ({
      requireMember: vi.fn(async () => ({
        member: { id: "voice-quota-skip", role: "owner", email: "o@example.com" },
      })),
    }));
    vi.doMock("../lib/csrf.js", () => ({
      rejectCrossOrigin: () => null,
    }));
    vi.doMock("../lib/rateLimit.js", () => ({
      takeToken: vi.fn(async () => ({ ok: true })),
    }));
    vi.doMock("../lib/assistant/ask.js", async (importOriginal) => {
      const actual = await importOriginal();
      return {
        ...actual,
        loadStoredAssistantPolicy: vi.fn(async () => ({
          enableVoicePtt: true,
          enableAssistant: true,
        })),
      };
    });
    vi.doMock("../lib/db.js", async (real) => ({
      ...(await real()),
      sql: vi.fn(async () => [{ payload: {} }]),
    }));

    const prevKey = process.env.GROK_API_KEY;
    process.env.GROK_API_KEY = "grok_api_key_ok";
    const { POST } = await import("../api/assistant/voice/turn.js");
    try {
      const big = new Blob([new Uint8Array(VOICE_AUDIO_MAX_BYTES + 1)]);
      const form = new FormData();
      form.append("audio", big, "utterance.webm");
      const res = await POST(
        new Request("http://local/api/assistant/voice/turn", { method: "POST", body: form })
      );
      expect(res.status).toBe(400);
      expect(consumeQuotaMock).not.toHaveBeenCalled();

      consumeQuotaMock.mockClear();
      const bad = await POST(
        new Request("http://local/api/assistant/voice/turn", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        })
      );
      expect(bad.status).toBe(400);
      expect(consumeQuotaMock).not.toHaveBeenCalled();
    } finally {
      if (prevKey === undefined) delete process.env.GROK_API_KEY;
      else process.env.GROK_API_KEY = prevKey;
      vi.doUnmock("../lib/assistant/quotas.js");
      vi.doUnmock("../lib/auth.js");
      vi.doUnmock("../lib/csrf.js");
      vi.doUnmock("../lib/rateLimit.js");
      vi.doUnmock("../lib/assistant/ask.js");
      vi.doUnmock("../lib/db.js");
      vi.resetModules();
    }
  });
});

describe("voice PTT UI", () => {
  it("renders hold-to-talk control hooks", () => {
    const html = renderVoicePttBar({ remainingVoice: 4 });
    expect(html).toContain('data-assistant-ptt="1"');
    expect(html).toContain('data-assistant-ptt-mic="1"');
    expect(html).toContain("4 turns left");
  });
});