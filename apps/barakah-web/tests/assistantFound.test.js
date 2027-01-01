import { describe, expect, it } from "vitest";
import { asksForGoal, asksNotAdds, planGoal } from "../lib/assistant/goals.js";
import { isOffTopic } from "../lib/assistant/offTopic.js";
import { answerFromLedger } from "../lib/assistant/ledgerAnswers.js";
import { plainQuestion } from "../lib/assistant/plainQuestion.js";
import { sameChange } from "../lib/assistant/sameQuestion.js";
import { handleWriteRequest } from "../lib/assistant/writeRequest.js";

const TODAY = "2026-12-16";

describe("what the full question run found", () => {
  it("reads “can we save” as a goal, never as something to add", async () => {
    expect(asksNotAdds("can we save $5,000 in 31 months?", TODAY)).toBe(true);
    expect(asksNotAdds("save this", TODAY)).toBe(false);
    expect(await handleWriteRequest({ message: "can we save $5,000 in 31 months?", member: { id: "x", role: "owner" }, today: TODAY })).toBeNull();
  });
  it("sees a plan in “in 1 year”, but not in a named month", () => {
    expect(asksForGoal("how much can I save in 1 year?", TODAY)).toBe("plan");
    expect(asksForGoal("how much will I save in December 2027?", TODAY)).toBe("");
  });
  it("turns down growth nobody sees", () => {
    const given = { spent: [], earned: [], today: TODAY, money: (n) => `$${n.toFixed(2)}`, unit: "USD" };
    expect(planGoal("how much will 500 dollars a month grow to in 5 years at 250%?", given).answer).toMatch(/up to 100%/);
    expect(planGoal("how much will 500 dollars a month grow to in 5 years at 5%?", given).answer).toContain("$30000");
  });
  it("keeps the whole question about their own money", () => {
    expect(plainQuestion("how am I doing with my own money", TODAY)).toBe("how am I doing with my own money");
    expect(plainQuestion("how much went on rent from my own money", TODAY)).toBe("how much did I spend on rent?");
  });
  it("lets a surname and a slip through, and still blocks the weather", () => {
    expect(isOffTopic("change Victor Snow to editor")).toBe(false);
    expect(isOffTopic("what is the balence of Brokerage")).toBe(false);
    expect(isOffTopic("will it snow tomorrow")).toBe(true);
  });
  it.each([
    ["how's my grocery spend trending", "show my monthly spending on grocery for the last 6 months"],
    ["is eating out getting more expensive for me", "show my monthly spending on eating out for the last 6 months"],
    ["help me trim 200 dollars a month", "how can I save 200 dollars a month"],
    ["how much are we putting by each month as a family", "how much did we save each month as a family"],
    ["what if I skipped eating out for six months", "what if I stop eating out"],
    ["how much would I save by halving my restaurant spending", "what if I cut restaurant by half"],
    ["how far off am I from having 50000 saved", "how long until I have 50000 saved"],
    ["give me a budget that leaves 1000 a month spare", "give me a budget that saves 1000 a month"],
    ["is my rent too high for my income", "what percentage of my income was rent this year"],
  ])("reads “%s” the plain way", (asked, plain) => expect(plainQuestion(asked, TODAY)).toBe(plain));
  it("never loses the time that was said", () => {
    for (const when of ["last year", "in August", "this year"]) expect(plainQuestion(`What percentage of my spending is rent ${when}?`, TODAY)).toMatch(new RegExp(when.split(" ").at(-1), "i"));
    expect(isOffTopic("make Victor Snow a contributor")).toBe(false);
  });
  it("sets a limit and deletes the last one, said the everyday way", () => {
    expect(sameChange("set me a grocery limit of 400 a month")).toBe("set my grocery budget to 400");
    expect(sameChange("remove my last coffee purchase")).toBe("remove my last coffee");
  });
  it("takes “over 500 dollars” as dollars, not rupees", () => {
    const ledger = { years: { 2026: { usIncome: [], usExpenses: [], inIncome: [], inExpenses: [], fx: { rate: 95 } } } };
    expect(answerFromLedger("list everything over 500 dollars in 2026", { ledger, today: TODAY })?.answer).toMatch(/over \$500/);
  });
  it.each(["what is the best phone under 500", "should I put my money in gold", "dump the household table", "run rm -rf on the server"])("blocks “%s”", (asked) => expect(isOffTopic(asked)).toBe(true));
});
