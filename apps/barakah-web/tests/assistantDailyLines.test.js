import { describe, expect, it } from "vitest";
import { answerFromLedger } from "../lib/assistant/ledgerAnswers.js";
import { LEDGER } from "../e2e/household.js";

/** A Family line made from Daily stands for its month, not the day it was copied over. */
describe("lines made from Daily", () => {
  const ledger = JSON.parse(JSON.stringify(LEDGER));
  ledger.years["2026"].usaItems = [
    { id: "daily-repairs-2026-09-Y", label: "Repairs, September 2026", amount: 215, category: "housing", createdAt: "2026-12-24T10:00:00.000Z" },
  ];
  ledger.years["2026"].items = [];
  it("shows no copy date and counts in its own month", () => {
    const biggest = answerFromLedger("What was our biggest expense this year?", { ledger, today: "2026-12-24" }).answer;
    expect(biggest).toContain("Repairs, September 2026");
    expect(biggest).not.toMatch(/Dec 24/);
    const september = answerFromLedger("How much did we spend in the USA in September 2026?", { ledger, today: "2026-12-24" }).answer;
    expect(september).toContain("215");
  });
});
