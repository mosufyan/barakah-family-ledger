/**
 * A question that names a category gets that category: "utilities" is the one called Utilities,
 * not Electricity and Water added in as well. Made-up figures.
 */
import { describe, expect, it } from "vitest";
import { answerFromLedger } from "../lib/assistant/ledgerAnswers.js";

const item = (id, label, amount, category) => ({ id, label, amount, category, date: "2026-03-05" });
const household = (items) => ({ years: { 2026: { summary: { fxRate: 85 }, usaItems: items, items: [] } } });
const ALL = [
  item("a", "Gas bill", 40, "utilities"), item("b", "Trash pickup", 25, "utilities"),
  item("c", "Power bill", 90, "electricity"), item("d", "Water bill", 30, "water"), item("e", "Sofa", 700, "home"),
];
const ask = (message, items = ALL) => answerFromLedger(message, { ledger: household(items), today: "2026-12-21" }).answer;

describe("a question that names a category", () => {
  it.each([
    "How much did we spend on utilities in 2026?",
    "what did we spend on utilities this year",
    "utilities in 2026?",
  ])("counts only the category with that name: %s", (message) => {
    const answer = ask(message);
    expect(answer).toContain("**Total:** $65");
    expect(answer).not.toMatch(/Power bill|Water bill|Sofa/);
    // And says what it left out, so nothing is hidden.
    expect(answer).toContain("Only the category named **Utilities** is counted.");
    expect(answer).toMatch(/\*\*Electricity\*\*, \*\*Water\*\* and \*\*Home & utilities\*\* are like it but not counted/);
  });

  it("gives a monthly figure from that category alone", () => {
    expect(ask("how much did we spend on utilities per month in 2026")).toMatch(/\$65 over 12 months[\s\S]*Only the category named \*\*Utilities\*\*/);
  });

  it("says so when no category has that name and several are like it", () => {
    const answer = ask("How much did we spend on utilities in 2026?", ALL.filter((x) => x.category !== "utilities"));
    expect(answer).toContain("**Total:** $820");
    expect(answer).toContain("No category has exactly that name, so this counts 3 that are like it: **Electricity**, **Water** and **Home & utilities**.");
  });

  it("adds no note when only one category matches", () => {
    expect(ask("how much on electricity in 2026")).toBe("In **2026**:\n- **Power bill:** $90, USA");
    expect(ask("How much did we spend on utilities in 2026?", ALL.slice(0, 2))).not.toMatch(/counted|like it/);
  });
});

describe("a named category in harder questions", () => {
  const water = [...ALL, item("f", "Water filter", 300, "home"), item("g", "Travel bag", 60, "shopping")];
  it("keeps a transaction that says the word itself, whatever category it is in", () => {
    const answer = ask("How much did we spend on water in 2026?", water);
    expect(answer).toContain("**Total:** $330");
    expect(answer).toContain("Water filter");
  });

  it("counts the same thing in every year it compares", () => {
    const ledger = { years: {
      2025: { summary: { fxRate: 85 }, items: [], usaItems: [item("a", "Gas bill", 40, "utilities"), item("b", "Power bill", 90, "electricity")] },
      2026: { summary: { fxRate: 85 }, items: [], usaItems: [item("c", "Power bill", 90, "electricity"), item("d", "Water bill", 30, "water"), item("e", "Sofa", 300, "home")] },
    } };
    const answer = answerFromLedger("utilities in 2025 vs 2026", { ledger, today: "2026-12-21" }).answer;
    expect(answer).toContain("$40");
    expect(answer).not.toMatch(/\$420|950/);
    expect(answer).toContain("are like it but not counted");
  });

  it.each(["how many utilities expenses in 2026?", "biggest utilities expense in 2026", "utilities expenses over $10 in 2026", "utilities expenses in March 2026"])("says what it left out: %s", (message) => {
    expect(ask(message, ALL.map((x) => ({ ...x, createdAt: "2026-03-05T12:00:00.000Z" })))).toContain("Only the category named **Utilities**");
  });
});
