import { afterEach, describe, expect, it, vi } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { readAloud } from "../lib/assistant/aloud.js";
import { answerFromLedger } from "../lib/assistant/ledgerAnswers.js";
import { DEFAULT_ASSISTANT_POLICY, sanitizeAssistantPolicy } from "../lib/assistant/policy.js";
import { buildLedgerVoiceInstructions, runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { GrokRealtimeVoiceSession, ownVoice } from "../src/assistant/voiceS2s.js";

const owner = { id: "o", name: "Zubaida Trial", role: "owner" };
const tool = (question, more = {}) => runRealtimeLedgerTool({
  toolName: "ledger_read", args: { question }, member: owner, members: [owner], ledger: LEDGER, today: "2026-12-21", aloud: true,
  policy: sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: false }), ...more,
});

/** The made-up household with dividends by month, as Daily sends them, in two countries. */
function withDividends() {
  const ledger = structuredClone(LEDGER);
  const line = (period, amount) => ({ id: `daily-m1-USincome-div${amount}-${period}-USD`, label: `Dividends ${period}`, category: "other", amount });
  ledger.years["2026"].usaIncome.push(line("2026-07", 120), line("2026-10", 150), line("2026-10", 99.77), line("2026-11", 200));
  return ledger;
}

describe("what the member's own device reads aloud", () => {
  it("says a sentence as it is", () => expect(readAloud("**October 2026** was the highest month, with **$249.77**.").say).toBe("October 2026 was the highest month, with $249.77."));
  it("says the total first, a few rows, and how many are left", () => {
    const { say } = readAloud("Expenses in **2026**:\n- **Rent:** $10 (5%)\n- **Food:** ₹3,18,400 ($3,752.51)\n- **Fuel:** $3\n- **Books:** $2\n- **Tea:** $1\n- **Total:** $16\n\n```mermaid\npie\n \"Rent\" : 10\n```\n_Small print._");
    expect(say).toBe("Expenses in 2026. Total: $16. Rent: $10. Food: 318400 rupees. Fuel: $3. And 2 more.");
  });
  it("is nothing for a chart alone, and short for anything long", () => {
    expect(readAloud("```mermaid\npie\n```")).toBeNull();
    expect(readAloud("")).toBeNull();
    expect(readAloud("word ".repeat(900)).say.length).toBeLessThanOrEqual(421);
  });
  it("uses the call's language only for words written in it", () => {
    expect(readAloud("कुल $5", "hi-IN").sayLocale).toBe("hi-IN");
    expect(readAloud("Total $5", "hi-IN").sayLocale).toBe("en-US");
    expect(readAloud("Total $5", "en-GB").sayLocale).toBe("en-GB");
  });
});

describe("which month was the highest", () => {
  const ask = (q) => answerFromLedger(q, { ledger: withDividends(), members: [owner], member: owner, today: "2026-12-21" })?.answer;
  it.each(["In this year, which month I got the highest dividends?", "Which month in 2026 had the highest dividends?", "What was the best month for dividends?"])("%s", (q) => {
    // October's two add up to more than November's one.
    expect(ask(q)).toMatch(/^\*\*October 2026\*\* was the highest month for .* with \*\*\$249\.77\*\*\./);
  });
  it("and the lowest", () => expect(ask("Which month had the lowest dividends in 2026?")).toMatch(/^\*\*July 2026\*\* was the lowest/));
  it("says so when there is nothing with a month", () => expect(ask("Which month had the highest lottery winnings?")).toMatch(/couldn't find/));
});

describe("a live call that reads aloud", () => {
  it("tells the member, and tells the voice service nothing", async () => {
    const got = await tool("Which month in 2026 had the highest dividends?", { ledger: withDividends() });
    expect(got.say).toContain("October 2026");
    expect(got.say).toContain("$249.77");
    expect(got.output).not.toMatch(/\d|2026|on (?:the|your) screen/);
  });
  it("covers plain totals too", async () => {
    const got = await tool("How much did we spend this year?");
    expect(got.say).toMatch(/^Expenses in 2026: \$/);
    expect(got.output).not.toMatch(/\d/);
  });
  it("leaves the Guide to the voice, and an older app as it was", async () => {
    expect((await tool("How do I add a transaction?")).say).toBeUndefined();
    expect((await tool("How much did we spend this year?", { aloud: false })).say).toBeUndefined();
  });
  it("never sends the voice to a screen", () => {
    const words = buildLedgerVoiceInstructions("", { daily: true, aloud: true });
    expect(words).toContain("reads money answers aloud");
    expect(words).not.toMatch(/appear only on their screen|diagram for you/);
  });
});

describe("the website reading aloud", () => {
  afterEach(() => vi.unstubAllGlobals());
  const speech = (voices) => {
    const spoken = [];
    vi.stubGlobal("SpeechSynthesisUtterance", class { constructor(text) { this.text = text; } });
    vi.stubGlobal("speechSynthesis", { getVoices: () => voices, cancel() {}, speak(u) { spoken.push(u); } });
    return spoken;
  };
  it("only ever uses a voice that lives on the device", () => {
    speech([{ lang: "en-US", localService: false, name: "cloud" }]);
    expect(ownVoice("en-US")).toBeNull();
    speech([{ lang: "en_GB", localService: true }]);
    expect(ownVoice("en-US").lang).toBe("en_GB");
  });
  it("sends no amount, asks for no reply, and keeps the microphone silent while it reads", async () => {
    const spoken = speech([{ lang: "en-US", localService: true }]);
    const session = new GrokRealtimeVoiceSession({}, { onLedgerReadTool: async () => ({ output: "Done.", say: "October, $249.77.", sayLocale: "en-US" }) });
    const sent = [];
    vi.stubGlobal("WebSocket", { OPEN: 1 });
    session.ws = { readyState: 1, send: (m) => sent.push(m) };
    const done = session.handleMessage(JSON.stringify({ type: "response.function_call_arguments.done", name: "ledger_read", call_id: "c", arguments: "{\"question\":\"x\"}" }));
    await vi.waitFor(() => expect(spoken).toHaveLength(1));
    expect(session.reading).toBe(true);
    spoken[0].onend();
    await done;
    expect(session.reading).toBe(false);
    expect(sent.join()).not.toMatch(/249|October|response\.create/);
  });
});
