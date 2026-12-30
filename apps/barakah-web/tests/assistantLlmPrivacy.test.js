import { describe, expect, it, vi } from "vitest";
import {
  cloakLedgerFactsForLlm,
  prepareOutboundLlmPayload,
  redactPiiForExternalLlm,
} from "../lib/assistant/llmPrivacy.js";
import { answerAssistantQuestion } from "../lib/assistant/ask.js";
import {
  DEFAULT_ASSISTANT_POLICY,
  sanitizeAssistantPolicy,
} from "../lib/assistant/policy.js";

describe("llmPrivacy", () => {
  it("redacts emails, phones, and urls", () => {
    const out = redactPiiForExternalLlm(
      "Email owner@example.com or call +1 (415) 555-0100 — https://secret.example/x"
    );
    expect(out).toContain("[redacted-email]");
    expect(out).toContain("[redacted-phone]");
    expect(out).toContain("[redacted-url]");
    expect(out).not.toContain("owner@example.com");
    expect(out).not.toContain("https://secret.example/x");
  });

  it("cloaks currency amounts and restores them", () => {
    const { text, restore } = cloakLedgerFactsForLlm(
      "Year **2026** snapshot:\n- **Income:** $4,000\n- **Expenses:** ₹12,500"
    );
    expect(text).toContain("⟦L");
    expect(text).not.toContain("$4,000");
    expect(text).not.toContain("₹12,500");
    expect(restore(`Income ${text.match(/⟦L1⟧/)[0]} and spend ${text.match(/⟦L2⟧/)[0]}`)).toBe(
      "Income $4,000 and spend ₹12,500"
    );
  });

  it("restores mermaid pie placeholders as plain numbers (renderable)", () => {
    const { text, restore } = cloakLedgerFactsForLlm(
      "Year **2026** snapshot:\n- **Income:** $98,450.25\n- **Expenses:** $61,230.75"
    );
    const t1 = text.match(/⟦L1⟧/)[0];
    const t2 = text.match(/⟦L2⟧/)[0];
    const polished = [
      "2026 snapshot visualized below.",
      `- **Income:** ${t1}`,
      `- **Expenses:** ${t2}`,
      "```mermaid",
      "pie title 2026 Ledger",
      `  "Income" : ${t1}`,
      `  "Expenses" : ${t2}`,
      "```",
    ].join("\n");
    const out = restore(polished);
    expect(out).toContain("**Income:** $98,450.25");
    expect(out).toMatch(/```mermaid[\s\S]*"Income" : 98450\.25/);
    expect(out).toMatch(/```mermaid[\s\S]*"Expenses" : 61230\.75/);
    expect(out).not.toMatch(/```mermaid[\s\S]*\$98/);
  });

  it("hides rupee amounts completely and gives them back unchanged", () => {
    const grounded = [
      "Top categories for **2026**:",
      "- **Travel:** ₹4,12,500 (28.2%)",
      "- **Zakat:** ₹2,87,650.25 (26.4%)",
      "- **Family:** ₹75,420.5 (7.1%)",
      "- **Gold:** ₹12,34,56,789 (1%)",
      "- **Income:** $1,234,567.89",
      "Call +91 98765 43210",
      "```mermaid",
      "pie title 2026 expenses",
      '  "Travel" : 412500',
      '  "Zakat" : 287650',
      "```",
    ].join("\n");
    const out = prepareOutboundLlmPayload({ userMessage: "chart", grounded });
    const visible = out.grounded.replace(/⟦L\d+⟧/g, "");
    expect(visible.match(/\d+/g)).toEqual(["2026", "2026"]);
    expect(out.restore(out.grounded)).toBe(
      grounded.replace("+91 98765 43210", "[redacted-phone]")
    );
  });

  it("does not take money for a phone number", () => {
    const text = "I paid ₹2,87,650.00 (26.4%) and 287,650.25 (26.4%) on 2026-03-20";
    expect(redactPiiForExternalLlm(text)).toBe(text);
    for (const phone of ["415-555-0100", "+91 98765 43210", "(415) 555-0100", "4155550100"]) {
      expect(redactPiiForExternalLlm(`Call ${phone} now`)).not.toMatch(/\d{4}/);
    }
  });

  it("prepareOutboundLlmPayload redacts user email and cloaks grounded facts", () => {
    const out = prepareOutboundLlmPayload({
      userMessage: "Mail me at family@twin.homes about $500",
      grounded: "Net: $1,234\nContact owner@example.com",
    });
    expect(out.userMessage).toContain("[redacted-email]");
    expect(out.grounded).toContain("⟦L");
    expect(out.grounded).toContain("[redacted-email]");
    expect(out.grounded).not.toContain("$1,234");
  });

  it("cloaks household names and amounts in the user message, then restores them", () => {
    const out = prepareOutboundLlmPayload({
      userMessage: "How much did Ayesha spend? I think about $500 or 1250",
      grounded: "Household access:\n- **Ayesha Khan:** editor\n- **Yusuf:** owner\n- **Rate:** 88.25",
      names: ["Ayesha Khan", "Yusuf"],
    });
    const sent = `${out.userMessage}\n${out.grounded}`;
    for (const leak of ["Ayesha", "Khan", "Yusuf", "$500", "1250", "88.25"]) {
      expect(sent).not.toContain(leak);
    }
    expect(sent).toMatch(/⟦P\d+⟧/);
    expect(out.restore(out.grounded)).toBe(
      "Household access:\n- **Ayesha Khan:** editor\n- **Yusuf:** owner\n- **Rate:** 88.25"
    );
    expect(out.restore(out.userMessage)).toBe("How much did Ayesha spend? I think about $500 or 1250");
  });

  it("keeps years readable so the model can answer by year", () => {
    const out = prepareOutboundLlmPayload({ userMessage: "Summarize 2026", grounded: "Year **2026**" });
    expect(out.userMessage).toContain("2026");
    expect(out.grounded).toContain("2026");
  });
});

describe("answerAssistantQuestion privacy", () => {
  const ledger = {
    activeYear: "2026",
    years: {
      "2026": {
        id: "2026",
        items: [],
        income: [],
        usaItems: [],
        usaIncome: [{ amount: 4000, category: "salary", label: "US" }],
        indiaInvestItems: [],
        usaInvestItems: [],
        summary: { fxRate: 88 },
      },
    },
  };

  it("does not call Grok for social chitchat", async () => {
    const grok = vi.fn().mockResolvedValue("should not run");
    const { answer, usedLlm } = await answerAssistantQuestion({
      message: "hi there",
      ledger,
      members: [],
      policy: sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: true }),
      grok,
      grokApiKey: "test-key",
    });
    expect(grok).not.toHaveBeenCalled();
    expect(usedLlm).toBe(false);
    expect(answer).toMatch(/happy to help/i);
  });

  it("sends cloaked grounded context to Grok and restores amounts", async () => {
    const grok = vi.fn(async ({ grounded }) => {
      expect(grounded).toMatch(/⟦L\d+⟧/);
      expect(grounded).not.toMatch(/\$4,000|4000/);
      return grounded.replace("snapshot", "overview");
    });
    const { answer, usedLlm } = await answerAssistantQuestion({
      message: "Summarize this year",
      ledger,
      members: [],
      policy: sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: true }),
      grok,
      grokApiKey: "test-key",
    });
    expect(usedLlm).toBe(true);
    expect(grok).toHaveBeenCalled();
    expect(answer).toMatch(/overview/i);
    expect(answer).toMatch(/\$|Income/i);
    expect(answer).not.toMatch(/⟦L\d+⟧/);
  });

  it("does not send member names to Grok and restores them in the answer", async () => {
    const grok = vi.fn(async ({ grounded, userMessage }) => {
      expect(`${grounded}\n${userMessage}`).not.toMatch(/Ayesha|Yusuf/);
      return grounded;
    });
    const { answer, usedLlm } = await answerAssistantQuestion({
      message: "Who has access? Is Ayesha an editor?",
      ledger,
      members: [
        { id: "m1", name: "Yusuf", role: "owner" },
        { id: "m2", name: "Ayesha", role: "editor" },
      ],
      policy: sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: true }),
      grok,
      grokApiKey: "test-key",
    });
    expect(grok).toHaveBeenCalled();
    expect(usedLlm).toBe(true);
    expect(answer).toContain("Yusuf");
    expect(answer).toContain("Ayesha");
  });
});

describe("a question that may have nothing to do with the amounts", () => {
  const facts = { userMessage: "Who has no recovery key?", grounded: "Income 2026: $64,000. Karim has no recovery key." };
  const { restore } = prepareOutboundLlmPayload({ ...facts, amountsNeeded: false });
  it("keeps an answer without amounts", () => {
    expect(restore("One household has no recovery key.")).toBe("One household has no recovery key.");
  });
  it("still refuses an amount the model made up, or a token it broke", () => {
    for (const made of ["They earn $5,000.", "About ₹ 200", "It is 900 USD", "Income was ⟦L99⟧"]) expect(restore(made), made).toBe("");
  });
  it("elsewhere, an answer that drops the amounts is refused as before", () => {
    expect(prepareOutboundLlmPayload(facts).restore("One household has no recovery key.")).toBe("");
  });
});
