import { FORM_SCHEMA, formOf } from "../lib/assistant/askForm.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chatCompletion, chatOrder, forgetFailures, testChatServices } from "../lib/assistant/chatLlm.js";
import { askedPlainly } from "../lib/assistant/reword.js";
import { DEFAULT_ASSISTANT_POLICY, publicAssistantStatus, sanitizeAssistantPolicy } from "../lib/assistant/policy.js";

const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const grokSays = (text) => json(200, { choices: [{ message: { content: text } }] });
const claudeSays = (text, stop_reason = "end_turn") => json(200, { id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5-5", stop_reason, usage: { input_tokens: 1, output_tokens: 1 }, content: [{ type: "thinking", thinking: "", signature: "x" }, { type: "text", text }] });

const messages = [{ role: "system", content: "Rules" }, { role: "user", content: "Hello" }];
const policy = (over = {}) => sanitizeAssistantPolicy({ enableChatLlm: true, ...over });
let calls;
let grok;
let claude;

beforeEach(() => {
  forgetFailures();
  calls = [];
  grok = () => grokSays("from grok");
  claude = () => claudeSays("from claude");
  vi.stubEnv("GROK_API_KEY", "grok-test");
  vi.stubEnv("ANTHROPIC_API_KEY", "claude-test");
  vi.stubEnv("GROK_API_BASE", "https://grok.test/v1");
  vi.stubEnv("ANTHROPIC_BASE_URL", "https://claude.test");
  vi.stubEnv("CLAUDE_CHAT_MODEL", "");
  vi.stubGlobal("fetch", async (url, init) => {
    const name = String(url).startsWith("https://grok.test") ? "grok" : "claude";
    calls.push({ name, headers: new Headers(init.headers), body: JSON.parse(init.body) });
    return (name === "grok" ? grok : claude)(init);
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});
const asked = () => [...new Set(calls.map((c) => c.name))];

describe("assistant chat backup", () => {
  it("asks only the owner's first choice while it works", async () => {
    expect(await chatCompletion({ messages, policy: policy() })).toBe("from grok");
    expect(await chatCompletion({ messages, policy: policy({ chatProvider: "claude" }) })).toBe("from claude");
    expect(calls.map((c) => c.name)).toEqual(["grok", "claude"]);
  });

  it.each([401, 402, 403, 404, 429, 500, 503])("turns to Claude when Grok answers %i", async (status) => {
    grok = () => json(status, { error: { message: "no" } });
    expect(await chatCompletion({ messages, policy: policy() })).toBe("from claude");
  });

  it("turns to Claude when Grok cannot be reached, says nothing, or talks nonsense", async () => {
    for (const reply of [() => { throw new TypeError("fetch failed"); }, () => grokSays("  "), () => new Response("<html>")]) {
      forgetFailures();
      grok = reply;
      expect(await chatCompletion({ messages, policy: policy() })).toBe("from claude");
    }
  });

  it("stops waiting for a service that hangs", async () => {
    const short = vi.spyOn(AbortSignal, "timeout").mockImplementation(() => {
      const stop = new AbortController();
      setTimeout(() => stop.abort(new DOMException("late", "TimeoutError")), 20);
      return stop.signal;
    });
    grok = (init) => new Promise((_, no) => init.signal.addEventListener("abort", () => no(init.signal.reason)));
    expect(await chatCompletion({ messages, policy: policy() })).toBe("from claude");
    expect(short.mock.calls[0][0]).toBeLessThan(15_000);
    short.mockRestore();
  });

  it("turns to Grok when Claude fails, declines or is cut off", async () => {
    for (const reply of [() => json(400, { type: "error", error: { type: "invalid_request_error", message: "no" } }), () => claudeSays("part", "max_tokens"), () => claudeSays("", "refusal")]) {
      forgetFailures();
      claude = reply;
      expect(await chatCompletion({ messages, policy: policy({ chatProvider: "claude" }) })).toBe("from grok");
    }
  });

  it("never asks the other one when the backup is off", async () => {
    grok = () => json(500, {});
    await expect(chatCompletion({ messages, policy: policy({ chatFallbackEnabled: false }) })).rejects.toThrow();
    expect(asked()).toEqual(["grok"]);
  });

  it("uses whichever has a key", () => {
    vi.stubEnv("GROK_API_KEY", "");
    expect(chatOrder(policy())).toEqual(["claude"]);
    expect(chatOrder(policy({ chatFallbackEnabled: false }))).toEqual([]);
    vi.stubEnv("ANTHROPIC_API_KEY", " ");
    expect(chatOrder(policy())).toEqual([]);
  });

  it("asks the working one first for a minute after a failure, then goes back", async () => {
    grok = () => json(500, {});
    await chatCompletion({ messages, policy: policy() });
    expect(chatOrder(policy())).toEqual(["claude", "grok"]);
    expect(chatOrder(policy(), undefined, Date.now() + 61_000)).toEqual(["grok", "claude"]);
  });

  it("sends Claude the chosen model, the rules apart, and its key only to Claude", async () => {
    await chatCompletion({ messages, policy: policy({ chatProvider: "claude", chatClaudeModel: "claude-haiku-5-5" }) });
    const [{ body, headers }] = calls;
    expect(body).toMatchObject({ model: "claude-haiku-5-5", system: "Rules", messages: [{ role: "user", content: "Hello" }] });
    expect(body).not.toHaveProperty("temperature");
    expect(body).not.toHaveProperty("fallbacks");
    expect(headers.get("authorization")).toBe("Bearer claude-test");
    expect(JSON.stringify([...headers])).not.toContain("grok-test");
    await chatCompletion({ messages, policy: policy({ chatProvider: "claude" }) });
    expect(calls[1].body).toMatchObject({ model: "claude-opus-5-5", fallbacks: "default" });
  });

  it("hides names, amounts and emails from the backup too, and puts them back", async () => {
    grok = () => json(500, {});
    claude = () => claudeSays(JSON.stringify(formOf({ ask: "convert", person: "⟦P1⟧", amounts: [{ n: "⟦L1⟧", unit: "money", per: "", role: "price" }] })));
    const member = { id: "o", role: "owner", smartAnswers: true };
    const reply = await askedPlainly({ message: "would pat@example.com and Pat Lee say 9,876 dollars is ok for a car", ledger: { years: {}, activeYear: "2026" }, policy: { ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: true }, member, members: [{ id: "p", name: "Pat Lee", email: "pat@example.com", role: "viewer" }], today: "2026-12-16" });
    expect(asked()).toEqual(["grok", "claude"]);
    for (const { body } of calls) {
      expect(JSON.stringify(body)).toContain("⟦L1⟧");
      for (const secret of ["pat@example.com", "9,876", "Pat Lee"]) expect(JSON.stringify(body)).not.toContain(secret);
    }
    expect(reply.answer).toContain("9,876");
    expect(reply.answer).not.toMatch(/⟦/);
  });

  it("asks both services for JSON of the same shape, and again without it when a model takes none", async () => {
    const bad = (body) => Boolean(body.response_format || body.output_config?.format);
    grok = () => (bad(calls.at(-1).body) ? json(400, {}) : json(500, {}));
    claude = () => (bad(calls.at(-1).body) ? json(422, {}) : claudeSays("{}"));
    expect(await chatCompletion({ messages, policy: policy(), schema: FORM_SCHEMA })).toBe("{}");
    expect(calls.map((c) => c.name)).toEqual(["grok", "grok", "claude", "claude"]);
    expect(calls[0].body.response_format).toEqual({ type: "json_schema", json_schema: { name: "answer", strict: true, schema: FORM_SCHEMA } });
    expect(calls[2].body.output_config).toEqual({ effort: "low", format: { type: "json_schema", schema: FORM_SCHEMA } });
    expect(calls[3].body.output_config).toEqual({ effort: "low" });
  });

  it("tells the owner what is wrong with each key, never the key", async () => {
    grok = () => json(401, { error: { message: "bad key grok-test" } });
    const results = await testChatServices(policy());
    expect(results).toEqual({ grok: { ok: false, message: "The key was not accepted." }, claude: { ok: true, message: "Working." } });
    vi.stubEnv("ANTHROPIC_API_KEY", "");
    expect((await testChatServices(policy())).claude.message).toBe("No key on the server.");
  });

  it("keeps the choice from members and refuses unknown services", () => {
    const shown = publicAssistantStatus(policy({ chatProvider: "claude", chatClaudeModel: "claude-opus-5-5" }));
    for (const key of ["chatProvider", "chatFallbackEnabled", "chatClaudeModel"]) expect(shown).not.toHaveProperty(key);
    expect(policy({ chatProvider: "evil", chatClaudeModel: "../x y" })).toMatchObject({ chatProvider: "grok" });
    expect(policy({ chatClaudeModel: "../x y" }).chatClaudeModel).not.toMatch(/[/ ]/);
  });
});
