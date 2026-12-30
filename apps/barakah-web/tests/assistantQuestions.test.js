import { describe, expect, it } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { answerAssistantQuestion } from "../lib/assistant/ask.js";
import { DEFAULT_ASSISTANT_POLICY, sanitizeAssistantPolicy } from "../lib/assistant/policy.js";
import { ALL_READS, problemWith } from "./assistantQuestions.js";

/** Dates are kept when an entry is added, so the made-up ones need them too. */
const dated = JSON.parse(JSON.stringify(LEDGER), (_key, v) => (v?.date ? { ...v, createdAt: `${v.date}T20:00:00.000Z` } : v));
const policy = sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: false });
const members = [
  { id: "o", name: "Test Owner", email: "owner@example.test", role: "owner" },
  { id: "e", name: "Eman", email: "e@example.test", role: "editor" },
  { id: "v", name: "Vali", email: "v@example.test", role: "viewer" },
];

describe.each(members)("questions asked by the $role", (member) => {
  it.each(ALL_READS)("$topic: $ask", async (question) => {
    const { answer } = await answerAssistantQuestion({ message: question.ask, ledger: dated, members, member, policy, today: "2026-12-20" });
    expect(problemWith(question, answer, member.role), answer).toBe("");
  });
});
