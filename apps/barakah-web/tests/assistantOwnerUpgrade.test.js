import { describe, expect, it } from "vitest";
import { DEFAULT_ASSISTANT_POLICY as D } from "../lib/assistant/policy.js";
import { upgradedAllowances } from "../lib/assistantUpgrade.js";
import { appOwnerSettings, householdPart, withinAppOwner } from "../lib/householdControls.js";

const effective = (defaults, own) => {
  const settings = { ...defaults, ...own, limits: { ...defaults.limits, ...(own.limits || {}) } };
  return withinAppOwner({ ...D }, settings, D);
};

describe("the assistant's features and limits are the Barakah admin's", () => {
  it("keeps what every household had on the day of the change", () => {
    const next = upgradedAllowances({
      defaults: { assistant: true, smart: true, aloud: true, live: true, shares: true, perDay: null, limits: {}, languages: null },
      households: [
        { id: "a", own: {}, stored: {} },
        { id: "b", own: {}, stored: { enableChatLlm: true, chatMaxQuestionsPerMember: 12 } },
        { id: "c", own: { smart: false }, stored: { enableChatLlm: true } },
      ],
    });
    // Paid features stay off where the household had them off, even though the Barakah admin allowed them.
    const a = effective(next.defaults, next.own.a);
    expect([a.enableAssistant, a.enableChatLlm, a.enableVoicePtt, a.enableVoiceS2s]).toEqual([true, false, false, false]);
    expect(a.chatMaxQuestionsPerMember).toBe(D.chatMaxQuestionsPerMember);
    const b = effective(next.defaults, next.own.b);
    expect([b.enableChatLlm, b.chatMaxQuestionsPerMember]).toEqual([true, 12]);
    expect(effective(next.defaults, next.own.c).enableChatLlm).toBe(false);
  });

  it("ignores a household owner's attempt to change features, limits or languages", () => {
    const patch = householdPart({ enableVoiceS2s: true, chatMaxQuestionsPerMember: 999, chatVoiceLocalesEnabled: ["en-US"], chatRateWindowHours: 1, chatShowSuggestions: false, roleDefaults: {} });
    expect(patch).toEqual({ chatShowSuggestions: false, roleDefaults: {} });
  });

  it("gives a household the Barakah admin's numbers, whatever it stored before", () => {
    const out = withinAppOwner({ ...D, chatMaxQuestionsPerMember: 3, enableChatLlm: false }, { smart: true, assistant: true, limits: { questions: 25 }, perDay: null, languages: null }, D);
    expect([out.chatMaxQuestionsPerMember, out.enableChatLlm]).toEqual([25, true]);
  });

  it("starts a new install with the paid features off", async () => {
    expect(typeof appOwnerSettings).toBe("function");
    const fresh = upgradedAllowances({ defaults: {}, households: [] }).defaults;
    expect([fresh.smart, fresh.aloud, fresh.live]).toEqual([false, false, false]);
  });

  it("reads a feature the Barakah admin never set as allowed, as the old rule did", () => {
    const stored = { enableAssistant: true, enableChatLlm: true, enableVoicePtt: true, enableVoiceS2s: true };
    const next = upgradedAllowances({ defaults: { limits: { questions: 40 } }, households: [{ id: "h1", own: {}, stored }] });
    expect(next.defaults).toMatchObject({ assistant: true, smart: false, aloud: false, live: false });
    expect(next.own.h1).toMatchObject({ smart: true, aloud: true, live: true });
  });
});
