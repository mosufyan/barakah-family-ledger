import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_ASSISTANT_POLICY,
  sanitizeAssistantPolicy,
} from "../lib/assistant/policy.js";
import {
  answerAssistantQuestion,
  buildAssistantStatusPayload,
  resolveAssistantVoiceLocale,
} from "../lib/assistant/ask.js";
import { runVoiceTurn } from "../lib/assistant/voiceTurn.js";
import {
  DEFAULT_VOICE_LOCALE_ID,
  VOICE_LOCALE_IDS,
  getVoiceLocale,
  listPublicVoiceLocales,
  resolveVoiceLocaleId,
  sanitizeEnabledVoiceLocales,
  sanitizeVoiceLocaleDefault,
  voiceLocaleReplyInstruction,
} from "../lib/assistant/voiceLocales.js";
import { buildLedgerVoiceInstructions } from "../lib/assistant/voiceRealtime.js";

describe("voiceLocales catalog", () => {
  it("exposes the v1 catalog ids", () => {
    expect([...VOICE_LOCALE_IDS]).toEqual([
      "en-US",
      "en-GB",
      "hi-IN",
      "te-IN",
      "kn-IN",
      "ta-IN",
      "ur-IN",
      "ar-SA",
    ]);
  });

  it("sanitizes enabled locale lists", () => {
    expect(sanitizeEnabledVoiceLocales(undefined)).toEqual([...VOICE_LOCALE_IDS]);
    expect(sanitizeEnabledVoiceLocales(["hi-IN", "nope", "te-IN", "hi-IN"])).toEqual([
      "hi-IN",
      "te-IN",
    ]);
    expect(sanitizeEnabledVoiceLocales([])).toEqual([DEFAULT_VOICE_LOCALE_ID]);
  });

  it("keeps default locale within enabled set", () => {
    expect(sanitizeVoiceLocaleDefault("en-GB", ["en-US", "en-GB"])).toBe("en-GB");
    expect(sanitizeVoiceLocaleDefault("te-IN", ["en-US", "hi-IN"])).toBe("en-US");
    expect(sanitizeVoiceLocaleDefault("", ["hi-IN"])).toBe("hi-IN");
  });

  it("resolves visitor locale against enabled list", () => {
    expect(resolveVoiceLocaleId("te-IN", ["en-US", "te-IN"], "en-US")).toBe("te-IN");
    expect(resolveVoiceLocaleId("hi-IN", ["en-US"], "en-US")).toBe("en-US");
  });

  it("builds reply instructions and STT hints", () => {
    expect(voiceLocaleReplyInstruction("hi-IN")).toMatch(/Hindi/i);
    expect(getVoiceLocale("te-IN").sttLanguage).toBe("te");
    expect(buildLedgerVoiceInstructions(voiceLocaleReplyInstruction("ar-SA"))).toMatch(/Arabic/i);
  });

  it("locks Urdu replies to Urdu script and never Hindi", () => {
    const ur = voiceLocaleReplyInstruction("ur-IN");
    expect(ur).toMatch(/Urdu/i);
    expect(ur).toMatch(/اردو/);
    expect(ur).toMatch(/never.*Hindi|not Hindi|do not.*Hindi/i);
    expect(ur).toMatch(/Devanagari|script/i);
    expect(getVoiceLocale("ur-IN").languageHint).toBe("ur");
  });
});

describe("policy + status locale wiring", () => {
  it("clamps default into enabled subset", () => {
    const clean = sanitizeAssistantPolicy({
      chatVoiceLocalesEnabled: ["hi-IN", "te-IN"],
      chatVoiceLocaleDefault: "en-US",
    });
    expect(clean.chatVoiceLocalesEnabled).toEqual(["hi-IN", "te-IN"]);
    expect(clean.chatVoiceLocaleDefault).toBe("hi-IN");
  });

  it("status returns public locale options", () => {
    const policy = sanitizeAssistantPolicy({
      ...DEFAULT_ASSISTANT_POLICY,
      chatVoiceLocalesEnabled: ["en-US", "hi-IN"],
    });
    const payload = buildAssistantStatusPayload({
      member: { id: "m1", role: "viewer" },
      policy,
    });
    expect(payload.locales).toEqual(["en-US", "hi-IN"]);
    expect(payload.localeOptions).toEqual(listPublicVoiceLocales(["en-US", "hi-IN"]));
    expect(payload.defaultLocale).toBe("en-US");
  });

  it("resolveAssistantVoiceLocale respects policy", () => {
    const policy = sanitizeAssistantPolicy({
      chatVoiceLocalesEnabled: ["en-US", "te-IN"],
      chatVoiceLocaleDefault: "te-IN",
    });
    expect(resolveAssistantVoiceLocale("hi-IN", policy)).toBe("te-IN");
    expect(resolveAssistantVoiceLocale("te-IN", policy)).toBe("te-IN");
  });
});

describe("Grok locale packs", () => {
  const ledger = {
    activeYear: "2026",
    years: {
      "2026": {
        id: "2026",
        items: [{ amount: 100, category: "groceries", label: "Food" }],
        income: [],
        usaItems: [],
        usaIncome: [{ amount: 4000, category: "salary", label: "US" }],
        indiaInvestItems: [],
        usaInvestItems: [],
        summary: { fxRate: 88 },
      },
    },
  };

  it("passes replyInstruction into Grok chat enrich", async () => {
    const grok = vi.fn().mockResolvedValue("తెలుగులో సమాధానం");
    const policy = sanitizeAssistantPolicy({
      ...DEFAULT_ASSISTANT_POLICY,
      enableChatLlm: true,
      chatVoiceLocalesEnabled: ["en-US", "te-IN"],
    });
    await answerAssistantQuestion({
      message: "Summarize this year",
      locale: "te-IN",
      ledger,
      members: [],
      policy,
      grok,
      grokApiKey: "test-key",
    });
    expect(grok.mock.calls[0][0]).toMatchObject({ locale: "te-IN" });
    expect(grok.mock.calls[0][0].replyInstruction).toMatch(/Telugu/i);
    expect(String(grok.mock.calls[0][0].grounded)).toMatch(/2026/);
  });

  it("voice turn sends STT language from locale profile", async () => {
    const fetchImpl = vi.fn(async () =>
      new Response(JSON.stringify({ text: "What is zakat due?" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      })
    );
    const policy = sanitizeAssistantPolicy({
      ...DEFAULT_ASSISTANT_POLICY,
      enableChatLlm: false,
      enableVoicePtt: true,
    });
    await runVoiceTurn({
      audio: Buffer.from("fake"),
      mimeType: "audio/webm",
      locale: "hi-IN",
      ledger,
      members: [],
      policy,
      grokApiKey: "grok_api_key_ok",
      enableCloudTts: false,
      stt: { apiKey: "grok_api_key_ok", fetchImpl },
    });
    const form = fetchImpl.mock.calls[0][1]?.body;
    expect(form).toBeTruthy();
    const languageEntry = [...form.entries()].find(([k]) => k === "language");
    expect(languageEntry?.[1]).toBe("hi");
  });
});