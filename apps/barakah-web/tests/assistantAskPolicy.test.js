import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_ASSISTANT_POLICY,
  sanitizeAssistantPolicy,
} from "../lib/assistant/policy.js";
import {
  answerAssistantQuestion,
  assistantAskSuggestions,
  assistantFollowUpSuggestions,
  gateAssistantAsk,
} from "../lib/assistant/ask.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const askRoute = readFileSync(join(root, "api/assistant/ask.js"), "utf8");
const statusRoute = readFileSync(join(root, "api/assistant/status.js"), "utf8");

const memberViewer = { id: "v1", role: "viewer", name: "V", email: "v@example.com" };

describe("assistant ask API routes", () => {
  it("ask route enforces caps, incident lockdown, CSRF, and quotas", () => {
    expect(askRoute).toMatch(/gateAssistantAsk/);
    expect(askRoute).toMatch(/consumeQuota/);
    expect(askRoute).toMatch(/peekQuota/);
    expect(askRoute).toMatch(/rejectCrossOrigin/);
    expect(askRoute).toMatch(/gateAssistantAsk/);
    expect(askRoute).toMatch(/loadStoredAssistantPolicy/);
    expect(askRoute).toMatch(/readLedgerRow\(/);
    expect(askRoute).toMatch(/assistantFollowUpSuggestions/);
  });

  it("status route is ask-cap gated and rate limited", () => {
    expect(statusRoute).toMatch(/effectiveAssistantCaps/);
    expect(statusRoute).toMatch(/takeToken/);
    expect(statusRoute).toMatch(/peekQuota/);
  });
});

describe("gateAssistantAsk", () => {
  const policy = sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY);

  it("incident mode → 503", () => {
    const gate = gateAssistantAsk({
      member: memberViewer,
      policy: { ...policy, incidentMode: true },
    });
    expect(gate.ok).toBe(false);
    expect(gate.status).toBe(503);
    expect(gate.message).toMatch(/being fixed/i);
  });

  it("viewer without ask override → 403", () => {
    const gate = gateAssistantAsk({
      member: memberViewer,
      policy: {
        ...policy,
        memberOverrides: { v1: { ask: false } },
      },
    });
    expect(gate.ok).toBe(false);
    expect(gate.status).toBe(403);
  });

  it("quota exhausted → 429", () => {
    const gate = gateAssistantAsk({
      member: memberViewer,
      policy,
      quota: { ok: false, remaining: 0 },
    });
    expect(gate.ok).toBe(false);
    expect(gate.status).toBe(429);
  });
});

describe("answerAssistantQuestion", () => {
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

  it("chart and list percentages agree when there are more than six categories", async () => {
    const names = ["travel", "zakat", "education", "shopping", "family", "jewellery", "health", "food"];
    const { answer } = await answerAssistantQuestion({
      message: "What are my top spending categories?",
      ledger: {
        activeYear: "2026",
        years: {
          2026: {
            id: "2026",
            items: names.map((category, i) => ({
              id: category,
              category,
              label: category,
              amount: 80000.25 - i * 9000,
            })),
            summary: { fxRate: 92 },
          },
        },
      },
      policy: sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, chatEnableLlm: false }),
      member: memberViewer,
    });
    const chart = [...answer.matchAll(/^ {2}"([^"]+)" : (\d+)$/gm)].map((m) => Number(m[2]));
    const shares = [...answer.matchAll(/^- .*\(([\d.]+)%\)$/gm)].map((m) => Number(m[1]));
    const total = chart.reduce((a, b) => a + b, 0);
    expect(answer).toContain("**Everything else:**");
    expect(chart).toHaveLength(7);
    expect(shares).toHaveLength(7);
    chart.forEach((n, i) => expect(Math.abs((n / total) * 100 - shares[i])).toBeLessThan(0.1));
  });

  it("answers category questions from ledger tools without network", async () => {
    const { answer } = await answerAssistantQuestion({
      message: "What are my top spending categories?",
      locale: "en-US",
      ledger,
      members: [],
      policy: sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY),
      grok: null,
    });
    expect(answer).toMatch(/groceries/i);
  });

  it("answers greetings without dumping the year snapshot", async () => {
    const { answer } = await answerAssistantQuestion({
      message: "Hey, how are you?",
      locale: "en-US",
      ledger,
      members: [],
      policy: sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY),
      grok: null,
    });
    expect(answer).toMatch(/doing well|happy to help/i);
    expect(answer).not.toMatch(/Net:|Income:|Savings:/i);
  });

  it("still returns a year snapshot for vague ledger asks", async () => {
    const { answer } = await answerAssistantQuestion({
      message: "Summarize this year",
      locale: "en-US",
      ledger,
      members: [],
      policy: sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY),
      grok: null,
    });
    expect(answer).toMatch(/2026/);
    expect(answer).toMatch(/Net:|Income:|Savings:/i);
  });

  it("chart asks include a mermaid pie with plain numeric values", async () => {
    const { answer } = await answerAssistantQuestion({
      message: "can you explain me with charts",
      locale: "en-US",
      ledger,
      members: [],
      policy: sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY),
      grok: null,
    });
    expect(answer).toMatch(/```mermaid/);
    expect(answer).toMatch(/pie title/);
    // The slices divide the income, so income itself is never one of them.
    expect(answer).toMatch(/"Expenses" : \d/);
    expect(answer).not.toMatch(/"Income" :/);
    expect(answer).not.toMatch(/```mermaid[\s\S]*\$\d/);
  });

  it("LLM quota exhausted → grounded only, no Grok call", async () => {
    const grok = vi.fn().mockResolvedValue("Grok polish.");
    const { answer, usedLlm } = await answerAssistantQuestion({
      message: "Summarize this year",
      locale: "en-US",
      ledger,
      members: [],
      policy: sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: true }),
      grok,
      grokApiKey: "test-key",
      llmQuotaAvailable: false,
    });
    expect(grok).not.toHaveBeenCalled();
    expect(usedLlm).toBe(false);
    expect(answer).toMatch(/2026/);
  });

  it("optional Grok enrich is mocked in tests", async () => {
    const grok = vi.fn(async ({ grounded }) => grounded);
    const { answer, usedLlm } = await answerAssistantQuestion({
      message: "Summarize this year",
      locale: "en-US",
      ledger,
      members: [],
      policy: sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: true }),
      grok,
      grokApiKey: "test-key",
    });
    expect(grok).toHaveBeenCalled();
    expect(usedLlm).toBe(true);
    expect(answer).toMatch(/2026/);
    expect(answer).toMatch(/Income/i);
  });

  it("exposes default suggestions when enabled", () => {
    const policy = sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY);
    expect(assistantAskSuggestions(policy).length).toBeGreaterThan(0);
    const off = assistantAskSuggestions(
      sanitizeAssistantPolicy({ ...policy, chatShowSuggestions: false })
    );
    expect(off).toEqual([]);
  });

  it("returns contextual follow-ups after a topic ask", () => {
    const policy = sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY);
    const zakat = assistantFollowUpSuggestions({
      message: "How much zakat is due?",
      answer: "Estimated zakatable wealth for 2026: $10. Zakat due (2.5%): $0.25.",
      policy,
    });
    expect(zakat.length).toBeGreaterThanOrEqual(3);
    expect(zakat.length).toBeLessThanOrEqual(4);
    expect(zakat.join(" ").toLowerCase()).toMatch(/zakat/);
    expect(zakat.map((s) => s.toLowerCase())).not.toContain("how much zakat is due?");

    const draft = assistantFollowUpSuggestions({
      message: "Add groceries 2450 INR",
      answer: "I've drafted that expense.",
      policy,
      hasDraft: true,
      writeStage: "awaiting_confirm",
      draftAction: "txn_add",
    });
    expect(draft.some((s) => /confirm|similar|draft/i.test(s))).toBe(true);
    expect(draft.join(" ").toLowerCase()).not.toMatch(/add another similar expense/);

    const applied = assistantFollowUpSuggestions({
      message: "",
      answer: "Change applied.",
      policy,
      writeStage: "applied",
      draftAction: "txn_add",
    });
    expect(applied.some((s) => /another|after that change|income/i.test(s))).toBe(true);

    const cancelled = assistantFollowUpSuggestions({
      message: "",
      answer: "Draft cancelled.",
      policy,
      writeStage: "cancelled",
      draftAction: "txn_add",
    });
    expect(cancelled.some((s) => /again|different|write actions/i.test(s))).toBe(true);
  });
});

describe("cloud assistant ask helpers", () => {
  it("expose status and ask fetch helpers", () => {
    const cloud = readFileSync(join(root, "src/cloud.js"), "utf8");
    expect(cloud).toMatch(/export async function cloudGetAssistantStatus/);
    expect(cloud).toMatch(/export async function cloudAssistantAsk/);
    expect(cloud).toMatch(/\.\/api\/assistant\/status/);
    expect(cloud).toMatch(/\.\/api\/assistant\/ask/);
  });
});