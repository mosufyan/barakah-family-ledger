/** Fixed costs left Family, so the assistant says where that is done now, and never lists or changes the old ones. */
import { describe, expect, it } from "vitest";
import { asksFamilyFixed, FIXED_GONE } from "../lib/assistant/familyFixed.js";
import { answerMember } from "../lib/assistant/oneAnswer.js";
import { answerFromLedger } from "../lib/assistant/ledgerAnswers.js";
import { handleWriteRequest } from "../lib/assistant/writeRequest.js";
import { runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { normalizeState } from "../src/model.js";
import { emptyYear } from "../src/seed.js";

const row = (id, label, amount, category = "fixed") => ({ id, label, amount, category });
const ledger = normalizeState({ activeYear: "2026", years: { 2026: { ...emptyYear(2026), usaFixed: [row("a", "Zzmortgage", 7431)], indiaFixed: [row("b", "Zzmaintenance", 2850)], items: [row("c", "School", 90000, "education")], usaItems: [row("d", "Internet", 840, "fixed")] } } });
const policy = { ...DEFAULT_ASSISTANT_POLICY, enableAssistant: true, enableChatLlm: false };
const today = "2026-12-31";
const member = (role) => ({ id: "", role });

const ABOUT = ["what are our fixed costs", "What are our fixed expenses?", "List my USA fixed costs", "India fixed costs", "USA fixed expenses", "what are my family's recurring costs?", "show the household's recurring expenses",
  "Add a fixed cost of 48 dollars for gym", "add 1200 mortgage to fixed costs in family", "delete the mortgage from fixed costs", "Add a fixed cost", "how do I add a fixed cost", "copy fixed costs from last year", "what's the difference between Daily and fixed costs", "where did my fixed costs go?"];
const NOT = ["how much did we spend this year", "what bills are coming up?", "what repeats in my Daily?", "how do I let bills add themselves?", "what is left in my budget", "how much are the fixed costs in my budget?", "is the exchange rate fixed?", "add 200 for getting the laptop fixed", "what are my recurring bills in Daily", "how much is in my fixed deposit"];

describe("what is about Family's fixed costs", () => {
  it.each(ABOUT)("%s", (said) => expect(asksFamilyFixed(said)).toBe(true));
  it.each(NOT)("not: %s", (said) => expect(asksFamilyFixed(said)).toBe(false));
  it("says it in two sentences at most, with the steps", () => {
    expect(FIXED_GONE.split(/(?<=\.)\s+/)).toHaveLength(2);
    expect(FIXED_GONE).toMatch(/\*\*Repeating\*\*.*\*\*Daily tools\*\*/);
  });
});

describe.each(["owner", "editor", "contributor", "viewer"])("typed by %s", (role) => {
  it.each(ABOUT)("%s", async (message) => {
    const got = await answerMember({ message, ledger, member: member(role), members: [], policy, today, app: "web" });
    expect(got.answer).toBe(FIXED_GONE);
    expect(got.draft).toBeNull();
  });
});

describe("never the old lines", () => {
  it.each(["find Zzmortgage", "How much is Zzmaintenance?", "how many transactions do we have?", "list everything in 2026", "show all our transactions", "how much on internet?"])("%s", (message) => {
    const { answer } = answerFromLedger(message, { ledger, member: member("owner"), today, policy }) || { answer: "" };
    expect(answer.replace(/“[^”]*”/g, "")).not.toMatch(/Zz|7,?431|2,?850|fixed costs/i);
  });
  it.each([{ action: "add", type: "fixed", amount: 75, description: "water", country: "usa" }, { action: "add_category", category: "Gym", category_type: "fixed" }, { action: "delete", type: "fixed", description: "Zzmortgage" }])("no card for %o", async (fields) => {
    const got = await handleWriteRequest({ message: "do it in family", fields, ledger, member: member("owner"), policy, today });
    expect(got.answer).toBe(FIXED_GONE);
    expect(got.draft).toBeUndefined();
  });
  it("in a live call, where the voice may say it", async () => {
    const got = await runRealtimeLedgerTool({ toolName: "ledger_read", args: { question: "What are our fixed costs?" }, member: member("owner"), policy, ledger, members: [], today });
    expect(got.output).toBe(FIXED_GONE);
    expect(JSON.stringify(got)).not.toMatch(/Zz/);
  });
});
