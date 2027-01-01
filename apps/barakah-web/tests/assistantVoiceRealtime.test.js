import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_ASSISTANT_POLICY, sanitizeAssistantPolicy } from "../lib/assistant/policy.js";
import {
  buildLedgerVoiceInstructions,
  buildLedgerVoiceTools,
  gateAssistantVoiceS2s,
  isVoiceRealtimeConfigured,
  mintGrokRealtimeClientSecret,
  planVoiceRealtimeSessionMinutes,
} from "../lib/assistant/voiceRealtime.js";
import { renderVoiceS2sBar } from "../src/assistant/voiceS2s.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("voiceRealtime lib", () => {
  it("reports configuration from api key presence", () => {
    expect(isVoiceRealtimeConfigured("")).toBe(false);
    expect(isVoiceRealtimeConfigured("grok_api_key_ok")).toBe(true);
  });

  it("builds ledger instructions and ledger_read / ledger_propose_write tools", () => {
    const instructions = buildLedgerVoiceInstructions();
    expect(instructions).toMatch(/Barakah, a family money app/i);
    expect(instructions).toMatch(/ledger_read/);
    expect(buildLedgerVoiceInstructions("Reply in Hindi.")).toMatch(/Reply in Hindi/);
    const tools = buildLedgerVoiceTools();
    expect(tools.map((t) => t.name)).toEqual(["ledger_read", "ledger_propose_write"]);
  });

  it("mints ephemeral client secret", async () => {
    const fetchImpl = vi.fn(async (url, init) => {
      expect(String(url)).toMatch(/\/realtime\/client_secrets$/);
      expect(init?.method).toBe("POST");
      return new Response(
        JSON.stringify({ value: "ephemeral-token-xyz", expires_at: 1_700_000_000 }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const result = await mintGrokRealtimeClientSecret({
      apiKey: "grok_api_key_ok",
      fetchImpl,
      model: "grok-voice-3.0-custom",
      voice: "ara",
    });

    expect(result.ok).toBe(true);
    expect(result.token).toBe("ephemeral-token-xyz");
    expect(result.wsUrl).toMatch(/wss:\/\/api\.x\.ai/);
    expect(result.tools?.[0]).toMatchObject({ name: "ledger_read" });
  });

  it("plans session minutes from remaining budget with a fair per-session share", () => {
    const policy = sanitizeAssistantPolicy({
      ...DEFAULT_ASSISTANT_POLICY,
      chatMaxVoiceRealtimeMinutesPerMember: 8,
      chatMaxVoiceRealtimeSessionsPerMember: 2,
    });
    expect(planVoiceRealtimeSessionMinutes(0, policy)).toBe(0);
    expect(planVoiceRealtimeSessionMinutes(3, policy)).toBe(3);
    // ceil(8/2)=4 per session, not the full daily 8
    expect(planVoiceRealtimeSessionMinutes(20, policy)).toBe(4);
  });

  it("omits write tool for read-only members", () => {
    expect(buildLedgerVoiceTools({ canWrite: false }).map((t) => t.name)).toEqual([
      "ledger_read",
    ]);
    expect(buildLedgerVoiceInstructions("", { canWrite: false })).toMatch(/look at Family but not change it/);
  });

  it("gateAssistantVoiceS2s requires enableVoiceS2s and Grok key", () => {
    const member = { id: "m1", role: "editor" };
    const off = gateAssistantVoiceS2s({
      member,
      policy: { ...DEFAULT_ASSISTANT_POLICY, enableVoiceS2s: false },
      grokApiKey: "grok_api_key_ok",
    });
    expect(off.ok).toBe(false);
    expect(off.status).toBe(503);

    const noKey = gateAssistantVoiceS2s({
      member,
      policy: { ...DEFAULT_ASSISTANT_POLICY, enableVoiceS2s: true },
      grokApiKey: "",
    });
    expect(noKey.ok).toBe(false);

    const ok = gateAssistantVoiceS2s({
      member,
      policy: { ...DEFAULT_ASSISTANT_POLICY, enableVoiceS2s: true },
      grokApiKey: "grok_api_key_ok",
    });
    expect(ok.ok).toBe(true);
  });
});

describe("voice S2S UI", () => {
  it("renders live call toggle and quota hooks", () => {
    const html = renderVoiceS2sBar({ remainingS2sMinutes: 5, remainingS2sSessions: 2 });
    expect(html).toContain('data-assistant-s2s="1"');
    expect(html).toContain('data-assistant-s2s-toggle="1"');
    expect(html).toContain('data-assistant-s2s-quota="minutes"');
    expect(html).toContain("Start live call");
  });
});

describe("realtime API routes", () => {
  it("realtime-session enforces S2S gate, Grok key, CSRF, and s2s quotas", () => {
    const route = readFileSync(join(root, "api/assistant/voice/realtime-session.js"), "utf8");
    expect(route).toMatch(/gateAssistantVoiceS2s/);
    expect(route).toMatch(/mintGrokRealtimeClientSecret/);
    expect(route).toMatch(/rejectCrossOrigin/);
    expect(route).toMatch(/kind:\s*["']s2s_session["']/);
    expect(route).toMatch(/kind:\s*["']s2s_minutes["']/);
    const mintAt = route.indexOf("await mintGrokRealtimeClientSecret");
    const consumeAt = route.indexOf('kind: "s2s_session"');
    expect(mintAt).toBeGreaterThan(-1);
    expect(consumeAt).toBeGreaterThan(-1);
    expect(consumeAt).toBeLessThan(mintAt);
    expect(route).toContain("assistant_s2s_sessions");
    expect(route).not.toMatch(/body\?\.sessionMinutes/);
  });

  it("realtime-tool delegates to runRealtimeLedgerTool", () => {
    const route = readFileSync(join(root, "api/assistant/voice/realtime-tool.js"), "utf8");
    expect(route).toContain("prepareOutboundLlmPayload");
    expect(route).toContain("Exact amounts stay on the member's screen");
    expect(route).toMatch(/runRealtimeLedgerTool/);
    expect(route).toMatch(/gateAssistantVoiceS2s/);
    expect(route).toMatch(/usedLlm/);
    expect(route).toMatch(/kind:\s*["']llm["']/);
    expect(route).toMatch(/caption/);
  });

  it("realtime-session returns a transcription language hint for the selected locale", () => {
    const route = readFileSync(join(root, "api/assistant/voice/realtime-session.js"), "utf8");
    expect(route).toMatch(/languageHint/);
  });

  it("realtime-log writes captions to assistant_audit", () => {
    const route = readFileSync(join(root, "api/assistant/voice/realtime-log.js"), "utf8");
    expect(route).toMatch(/voice_s2s_caption/);
    expect(route).toMatch(/appendAssistantAudit\(/);
  });
});