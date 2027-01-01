import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { answerFromGuides, appOf } from "../lib/assistant/guideAnswers.js";
import { GUIDE_FILMS } from "../lib/assistant/guideFilms.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { buildLedgerVoiceInstructions, buildLedgerVoiceTools, runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { runVoiceTurn } from "../lib/assistant/voiceTurn.js";
import { guidesFor } from "../src/guides.js";
import { ALL_READS } from "./assistantQuestions.js";

const APPS = ["web", "ios"], ROLES = ["owner", "editor", "viewer"];
const say = (message, role = "owner", app = "web") => answerFromGuides({ message, member: { id: "m", role }, app })?.answer ?? null;
const heading = (answer) => answer?.match(/^\*\*(.+?)\*\*/)?.[1] ?? null;
const all = [...new Map(APPS.flatMap((app) => ROLES.flatMap((role) => guidesFor(app, role))).map((g) => [g.id, g])).values()];

describe("the assistant knows the Guide", () => {
  it.each(APPS.flatMap((app) => ROLES.map((role) => [app, role])))("finds every guide by its title, with that app's steps (%s, %s)", (app, role) => {
    for (const g of guidesFor(app, role)) {
      const answer = say(`How do I ${g.title.toLowerCase()}?`, role, app);
      expect(heading(answer), g.id).toBe(g.title);
      g.steps.forEach((s, i) => expect(answer, g.id).toContain(`${i + 1}. ${s.words}`));
      expect(answer).toContain("How to use Barakah");
    }
  });

  it("gives no steps to a role that cannot do it, in either app", () => {
    let limits = 0;
    for (const g of all) for (const role of ["editor", "viewer"]) {
      if (APPS.some((app) => guidesFor(app, role).some((x) => x.id === g.id))) continue;
      limits += 1;
      const answer = say(`How do I ${g.title}?`, role);
      expect(answer, `${g.id} ${role}`).toMatch(/is something only the Household owner(?:, an Editor or a Contributor| or an Editor)? can do/);
      for (const app of APPS) for (const s of guidesFor(app, "owner").find((x) => x.id === g.id)?.steps ?? []) expect(answer).not.toContain(s.words);
    }
    expect(limits).toBeGreaterThan(25);
  });

  it("has nothing for someone without a household role, the Barakah admin's console included", () => {
    for (const role of ["", "admin", "app_owner"]) expect(say("How do I use Siri?", role)).toBeNull();
    expect(answerFromGuides({ message: "How do I use Siri?" })).toBeNull();
    for (const ask of ["How do I suspend a household?", "What is the Barakah admin console?"]) for (const role of ROLES) expect(say(ask, role)).toBeNull();
  });

  it("explains freezing a year's zakat, and never offers to do it", () => {
    for (const ask of ["What does freezing zakat do?", "Freeze my zakat for 2026", "Can you unfreeze zakat?"]) for (const role of ROLES) expect(say(ask, role)).toMatch(/only the Household owner can freeze or unfreeze[\s\S]*I can't freeze or unfreeze it for you/);
  });

  it.each([
    ["How do I add an expense?", "Add everyday spending"], ["how to set a budget", "Plan your budget"],
    ["How do I set this year's exchange rate?", "Set the year's exchange rates"], ["What are widgets?", "Add Barakah widgets"],
    ["What is the recovery key?", "Make the household's recovery key"], ["How do I invite my wife?", "Invite someone"],
    ["How do I share my Daily with my husband?", "Choose who sees your Daily"], ["How do I invite another household member?", "Invite someone"],
    ["How does zakat work?", "See what zakat is due"], ["How do I add a wallet?", "Know your balances"],
    ["Hey, can you show me how to turn on Face ID?", "Lock the app with Face ID"], ["How do I back up?", "Export everything, and bring it back"],
  ])("understands “%s”", (ask, title) => expect(heading(say(ask))).toBe(title));

  it("says where to do it when it is only in the other app, and gives both when the app is not known", () => {
    expect(say("How do I use Siri?", "viewer", "web")).toContain("In the iPhone app:\n1. ");
    expect(say("How do I make a category?", "editor", "web")).toContain("In the iPhone app:\n1. ");
    const both = say("How do I add a year?", "owner", "");
    expect(both).toContain("On the website:\n1. ");
    expect(both).toContain("In the iPhone app:\n1. ");
    const from = (agent) => appOf(new Request("https://x.test", { headers: agent ? { "user-agent": agent } : {} }));
    expect(from("Barakah/12 CFNetwork/3860 Darwin/27.3.0")).toBe("ios");
    expect(from("Mozilla/5.0 (iPhone; CPU iPhone OS 27_0 like Mac OS X)")).toBe("web");
    expect(from("")).toBe("");
  });

  it("promises a video only where the iPhone app has one", () => {
    const films = new URL("../../barakah-ios/Barakah/Films/", import.meta.url);
    const there = existsSync(films) ? readdirSync(films).filter((f) => /^guide-.+(?<!-dark)\.mp4$/.test(f)).map((f) => f.slice(6, -4)).sort() : [];
    expect([...GUIDE_FILMS].sort(), "copy the names of the films into lib/assistant/guideFilms.js").toEqual(there);
    for (const g of guidesFor("ios", "owner")) expect(/short video/.test(say(`How do I ${g.title}?`, "owner", "ios")), g.id).toBe(GUIDE_FILMS.has(g.id));
  });

  it("leaves questions about money, and requests, as they were", () => {
    // Safety and privacy are questions about the app, so the guides answer them.
    const help = /^How do I (?:add|invite|export)\b|\bsafe\b/;
    for (const { ask } of ALL_READS) if (!help.test(ask)) for (const role of ROLES) expect(say(ask, role), ask).toBeNull();
    for (const ask of [
      "how much did I spend on zakat", "What is zakat due?", "what is my zakat this year", "How do I see how much I spent?", "What is in the Travel wallet?",
      "How is my Daily this month?", "How does today's rate change our spending?", "How do we compare to last year?", "Where do we spend the most?",
      "add 500 rupees for milk", "Add an investment", "invite sara as a viewer", "Set the exchange rate to 93.5", "Export 2026 as PDF",
      "How do I change the year?", "How do I change my password?", "How do I cook rice?", "How do I constructor?", "hello",
    ]) for (const role of ROLES) expect(say(ask, role), ask).toBeNull();
  });
});

describe("by voice", () => {
  const base = { policy: { ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: false }, ledger: { years: {} }, app: "web" };
  const ask = "How do I invite someone?";

  it("the live call's model gets the same answer, by role", async () => {
    const heard = (role) => runRealtimeLedgerTool({ ...base, toolName: "ledger_read", args: { question: ask, role: "owner" }, member: { id: "m", role } });
    for (const role of ROLES) {
      const { ok, output, caption, usedLlm } = await heard(role);
      expect({ ok, usedLlm }).toEqual({ ok: true, usedLlm: false });
      expect(output).toBe(say(ask, role));
      expect(caption).toBe(output);
    }
    expect((await heard("viewer")).output).not.toContain("1. ");
    expect(buildLedgerVoiceInstructions()).toMatch(/how to do something in the app/);
    expect(buildLedgerVoiceTools({ canWrite: false })[0].description).toMatch(/how to use a feature/);
  });

  it("a held-to-talk question does too", async () => {
    for (const role of ROLES) {
      const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ text: ask }), { status: 200, headers: { "Content-Type": "application/json" } }));
      const turn = await runVoiceTurn({ ...base, audio: Buffer.from("a"), mimeType: "audio/webm", member: { id: "m", role }, grokApiKey: "grok_api_key_ok", enableCloudTts: false, stt: { fetchImpl, apiKey: "grok_api_key_ok" } });
      expect(turn.answer).toBe(say(ask, role));
      expect(turn.usedLlm).toBe(false);
    }
  });

  it("every way in uses the signed-in member, never the request", () => {
    const read = (file) => readFileSync(new URL(`../${file}`, import.meta.url), "utf8");
    expect(read("lib/assistant/oneAnswer.js")).toContain("answerFromGuides({ message, member, app })");
    for (const file of ["api/assistant/ask.js", "api/assistant/voice/turn.js", "api/assistant/voice/realtime-tool.js"]) expect(read(file)).toMatch(/member: auth\.member,[\s\S]*app: appOf\(request\)|app: appOf\(request\),[\s\S]*member: auth\.member/);
  });
});
