/** A Viewer may ask about changes; only asking for one is refused. Made-up figures. */
import { describe, expect, it } from "vitest";
import { answerAssistantQuestion } from "../lib/assistant/ask.js";
import { VIEWER_WRITE_MESSAGE } from "../lib/assistant/permissions.js";
import { DEFAULT_ASSISTANT_POLICY, sanitizeAssistantPolicy } from "../lib/assistant/policy.js";

const year = (rate) => ({ summary: { fxRate: rate }, items: [], usaItems: [{ id: "w", label: "Water bill", amount: 30, category: "water" }] });
const ledger = { activeYear: "2026", years: { 2025: year(84), 2026: year(85) } };
const ask = async (message) => {
  const reply = await answerAssistantQuestion({ message, ledger, policy: sanitizeAssistantPolicy(DEFAULT_ASSISTANT_POLICY), member: { id: "v1", role: "viewer", name: "V", email: "v@example.test" }, canWrite: false });
  return typeof reply === "string" ? reply : reply.answer;
};

describe("a Viewer", () => {
  it.each([
    "What was the change in salary from 2025 to 2026?", "change in water bill 2025 to 2026", "Is there a record of the water bill payment in 2026?",
    "Did anyone add the power bill?", "when did we enter the water bill?",
  ])("is answered: %s", async (message) => expect(await ask(message)).not.toContain(VIEWER_WRITE_MESSAGE));

  it.each([
    "add 20 dollars for groceries", "please log my salary", "change the water bill to 40", "delete the water bill payment", "record a payment of 50 for the water bill",
  ])("is refused: %s", async (message) => expect(await ask(message)).toContain(VIEWER_WRITE_MESSAGE));
});
