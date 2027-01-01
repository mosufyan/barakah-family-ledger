import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CHAT_VOICE_LOCALES, DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { allowanceFromForm, allowanceHtml, appAssistantFromForm, appAssistantHtml, assistantUseFacts, useWords } from "../src/console/assistantPage.js";

/** A small stand-in for a form: its inputs, selects and textareas, read from the HTML. */
function fakeForm(html) {
  const fields = [];
  for (const [, tag, attrs, inner] of html.matchAll(/<(input|select|textarea)\b([^>]*)>(?:([\s\S]*?)<\/\1>)?/g)) {
    const named = Object.fromEntries([...attrs.matchAll(/([\w-]+)(?:="([^"]*)")?/g)].map(([, k, v]) => [k, v ?? ""]));
    let value = named.value ?? "";
    if (tag === "select") value = inner.match(/<option value="([^"]*)" selected>/)?.[1] ?? inner.match(/<option value="([^"]*)"/)?.[1] ?? "";
    if (tag === "textarea") value = inner ?? "";
    fields.push({ name: named.name, type: named.type, value, checked: "checked" in named });
  }
  return {
    fields,
    elements: { namedItem: (name) => fields.find((f) => f.name === name) || null },
    querySelectorAll: (sel) => (sel === 'input[name="lang"]' ? fields.filter((f) => f.name === "lang") : []),
  };
}

const appView = {
  assistant: { chatProvider: "claude", chatFallbackEnabled: true, chatLlmModel: "", chatClaudeModel: "claude-next", voiceSttModel: "", voiceTtsVoiceId: "", voiceRealtimeModel: "", incidentMode: false, incidentMessage: "Something <b>broke</b>", maintenanceMode: true, maintenanceMessage: "Back soon" },
  services: { grok: true, claude: false },
  models: null,
};

describe("the Barakah admin's assistant page", () => {
  it("sends no model when none was chosen, so a choice made on another device stays", () => {
    const html = appAssistantHtml({ ...appView, assistant: { ...appView.assistant, chatLlmModel: "", chatClaudeModel: "" } });
    expect(html.match(/<option value="" selected>The usual one<\/option>/g)).toHaveLength(2);
    expect(appAssistantFromForm(fakeForm(html))).toMatchObject({ chatLlmModel: "", chatClaudeModel: "" });
  });

  it("offers both services and their models, keeps a saved model the list no longer has, and never shows a key", () => {
    const html = appAssistantHtml(appView);
    expect(html).toContain('name="chatProvider"');
    expect(html).toContain('<option value="claude" selected>');
    expect(html).toContain('<option value="claude-next" selected>claude-next (saved)</option>');
    expect(html).toContain("No key yet. Add ANTHROPIC_API_KEY");
    expect(html).toContain("once both have a key");
    expect(html).not.toMatch(/sk-|xai-/);
    const tested = appAssistantHtml(appView, { tests: { grok: { ok: false, message: "The key was not accepted." }, claude: { ok: true, message: "Working." } } });
    expect(tested).toContain('c-service--bad"><strong>Grok</strong><span>The key was not accepted.');
    expect(tested).toContain("Working.");
  });

  it("escapes the pause messages, and reads back exactly what the form holds", () => {
    const html = appAssistantHtml(appView);
    expect(html).toContain("Something &lt;b&gt;broke&lt;/b&gt;");
    expect(html).toContain('c-pause is-on');
    const read = appAssistantFromForm(fakeForm(html));
    expect(read).toMatchObject({ chatProvider: "claude", chatClaudeModel: "claude-next", chatFallbackEnabled: true, maintenanceMode: true, incidentMode: false, maintenanceMessage: "Back soon" });
  });
});

describe("what a household may have, in the console", () => {
  it("shows each feature, limit and language as it is, and reads it back", () => {
    const allowance = { assistant: true, smart: false, aloud: true, live: false, shares: true, perDay: null, limits: { questions: 12 }, languages: [CHAT_VOICE_LOCALES[0]] };
    const html = allowanceHtml(allowance, { prefix: "t" });
    expect(html).toMatch(/name="smart"\s*\/>/);
    expect(html).toMatch(/name="assistant" checked/);
    expect(html).toContain('name="limit-questions" type="number" inputmode="numeric" min="0" max="200" step="1" value="12"');
    expect(html.match(/name="lang" value="[^"]*" checked/g)).toHaveLength(1);
    const read = allowanceFromForm(fakeForm(html));
    expect(read).toEqual({ assistant: true, smart: false, aloud: true, live: false, shares: true, perDay: null, limits: { questions: 12 }, languages: [CHAT_VOICE_LOCALES[0]] });
  });

  it("reads every language ticked as no limit on languages", () => {
    const html = allowanceHtml({ ...DEFAULT_ASSISTANT_POLICY, languages: null, limits: {} });
    expect(allowanceFromForm(fakeForm(html)).languages).toBeNull();
  });

  it("keeps ids apart when two forms share a page", () => {
    const both = allowanceHtml({ limits: {} }, { prefix: "h" }) + allowanceHtml({ limits: {} }, { prefix: "d" });
    const ids = [...both.matchAll(/ id="([^"]+)"/g)].map(([, id]) => id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("how much the assistant is used, in the console", () => {
  const assistant = {
    today: 2, last30: 9, liveTalksLast30: 1,
    byKind: [{ kind: "draft_confirmed", count: 9 }, { kind: "some_new_kind", count: 3 }],
    usedToday: [{ kind: "question", count: 14 }, { kind: "voice", count: 4 }, { kind: "llm", count: 6 }, { kind: "s2s_minutes", count: 5 }, { kind: "live", count: 1 }],
  };

  it("says what each count is in plain words, never a code name", () => {
    const facts = assistantUseFacts(assistant);
    expect(facts).toEqual([
      ["Confirmed changes today", 2], ["Confirmed changes this month", 9], ["Some new kind this month", 3], ["Chats with the owner this month", 1],
      ["Questions asked today", 14], ["Questions asked aloud today", 4], ["Smart answers today", 6], ["Minutes on live voice calls today", 5],
    ]);
    expect(JSON.stringify(facts)).not.toMatch(/draft_confirmed|_|\bllm\b|s2s/);
    expect(useWords("draft_confirmed")).toBe("Confirmed changes");
  });

  it("shows zeros, not blanks, before anything has been used", () => {
    expect(assistantUseFacts({})).toEqual([["Confirmed changes today", 0], ["Confirmed changes this month", 0], ["Chats with the owner this month", 0]]);
  });

  it("is what the console page draws: the raw label is gone from its code", () => {
    const page = readFileSync(new URL("../src/console/main.js", import.meta.url), "utf8");
    expect(page).toContain("assistantUseFacts(m.assistant)");
    expect(page).not.toMatch(/k\.kind\b|assistant uses this month/);
  });
});
