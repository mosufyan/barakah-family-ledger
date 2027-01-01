import { describe, expect, it, vi } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { DEFAULT_ASSISTANT_POLICY, sanitizeAssistantPolicy } from "../lib/assistant/policy.js";
import { runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { runVoiceTurn } from "../lib/assistant/voiceTurn.js";

const PEOPLE = [{ id: "o", name: "Zubaida Trial", role: "owner" }, { id: "w", name: "Wexford Plimpton", role: "editor" }];

describe("what a live call hears about people", () => {
  it.each(["make Wexford an editor"])("%s: the surname stays on screen", async (message) => {
    const { output, caption } = await runRealtimeLedgerTool({
      toolName: "ledger_propose_write", args: { message }, member: PEOPLE[0], members: PEOPLE, ledger: LEDGER,
      policy: sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: false }),
    });
    expect(caption).toMatch(/Plimpton/);
    expect(output).not.toMatch(/Plimpton|Wexford/);
  });
});

describe("what a live call hears", () => {
  const members = [{ id: "o", name: "Zubaida Trial", role: "owner" }];
  it.each([
    ["Who has access to the household ledger?", /Zubaida/],
    ["List my USA expenses", /Groceries/],
    ["What counts toward zakat?", /Gold/],
  ])("%s: names stay on the member's screen", async (question, name) => {
    const { output, caption } = await runRealtimeLedgerTool({
      toolName: "ledger_read", args: { question }, member: members[0], members, ledger: LEDGER,
      policy: sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: false }),
    });
    expect(caption).toMatch(name);
    expect(output).not.toMatch(name);
  });
});

describe("what push to talk reads aloud", () => {
  const ask = async (question, aloud = false) => {
    const ttsFetch = vi.fn(async () => new Response(Buffer.from([1]), { status: 200 }));
    const turn = await runVoiceTurn({
      audio: Buffer.from("x"), mimeType: "audio/webm", ledger: LEDGER, members: PEOPLE, member: PEOPLE[0],
      policy: sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: false }),
      aloud, enableCloudTts: true, grokApiKey: "grok_api_key_ok",
      stt: { apiKey: "grok_api_key_ok", fetchImpl: async () => new Response(JSON.stringify({ text: question }), { status: 200, headers: { "Content-Type": "application/json" } }) },
      tts: { apiKey: "grok_api_key_ok", fetchImpl: ttsFetch },
    });
    if (aloud) {
      expect(ttsFetch).not.toHaveBeenCalled();
      return { answer: turn.answer, said: turn.say };
    }
    expect(ttsFetch).toHaveBeenCalledTimes(1);
    return { answer: turn.answer, said: JSON.parse(ttsFetch.mock.calls[0][1].body).text };
  };

  it("keeps entry names on the screen", async () => {
    const { answer, said } = await ask("List my USA expenses");
    expect(answer).toMatch(/Groceries/);
    expect(said).toBe("The answer is on your screen.");
  });

  it("sends nothing to a voice service when the device reads by itself", async () => {
    expect((await ask("List my USA expenses", true)).said).toMatch(/Groceries/);
    expect((await ask("How much did we spend in the USA this year?", true)).said).toMatch(/\$/);
    expect((await ask("What will we spend next month?", true)).said).toMatch(/estimate|need/);
  });

  it.each(["How much did we spend in the USA this year?", "Add 45 dollars to groceries in Family", "make Wexford an editor"])("%s: no amount, name or change goes to a voice service", async (question) => {
    const { answer, said } = await ask(question);
    expect(answer).toMatch(/\d|Wexford/);
    expect(said).toBe("The answer is on your screen.");
  });
  it("still reads out how to do something", async () => {
    expect((await ask("How do I add a wallet?")).said).not.toBe("The answer is on your screen.");
  });
});
