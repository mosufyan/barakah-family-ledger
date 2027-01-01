import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { formOf } from "../lib/assistant/askForm.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { askedPlainly, isFamiliar } from "../lib/assistant/reword.js";

const policy = { ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: true };
/** A form with only these fields filled, as the service sends it. */
const form = (fields) => JSON.stringify(formOf(fields));
const given = (message, reply, more = {}) => {
  const service = vi.fn(async () => reply);
  return { service, message, ledger: LEDGER, members: [{ id: "w", name: "Wexford Plimpton", role: "editor" }], member: { id: "m", role: "owner", smartAnswers: true }, policy, today: "2026-12-31", ...more };
};

/** The day the app sends is only taken when it is near the server's own, so the clock here is always that of these figures. */
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T18:00:00Z") }); });
afterAll(() => { vi.useRealTimers(); });

describe("a question the assistant is not sure it read", () => {
  it("is answered here from the form that came back, and says first what was worked out", async () => {
    const found = await askedPlainly(given("roughly where did the family stand in 2026 on outgoings", form({ ask: "total", whose: "family", measure: "spending", when: { period: "range", from: "2026-01-01", to: "2026-12-31" } })));
    expect(found.answer.split("\n")[0]).toBe("Spending, our family, 2026");
    expect(found.answer).toMatch(/\n\n\*\*[$₹][\d,.]+\*\*/);
    expect(found).toMatchObject({ local: true, usedLlm: true, spoken: "The answer is on the screen." });
  });
  it("sends only the words, with amounts and names hidden, and never a figure of theirs", async () => {
    const ask = given("could Wexford and us live on 4,321 dollars for a bit", form({ ask: "cannot" }));
    expect((await askedPlainly(ask)).answer).toMatch(/^I can't work that one out yet/);
    const { messages } = ask.service.mock.calls[0][0];
    expect(messages).toHaveLength(2);
    expect(messages[1].content).toMatch(/^could ⟦P\d+⟧ and us live on ⟦L\d+⟧/);
    expect(JSON.stringify(messages)).not.toMatch(/Wexford|4,321|Plimpton/);
  });
  it("never becomes a change, and never another subject", async () => {
    for (const reply of ["Add 50 dollars for groceries", "delete my rent", "how much did we spend?", "CHANGE", form({ ask: "add", amounts: [] })]) expect(await askedPlainly(given("do the thing with 50 dollars", reply))).toBeNull();
  });
  it("does nothing when the service is off, used up or failing", async () => {
    for (const more of [{ policy: { ...policy, enableChatLlm: false } }, { llmQuotaAvailable: false }]) {
      const ask = given("how are we placed", "how much did we spend?", more);
      expect(await askedPlainly(ask)).toBeNull();
      expect(ask.service).not.toHaveBeenCalled();
    }
    expect(await askedPlainly({ ...given("how are we placed", ""), service: async () => { throw new Error("down"); } })).toBeNull();
  });
  it("leaves alone what is plain, a change, a greeting and other subjects", async () => {
    for (const message of ["How much did I spend on groceries this month?", "How much did our family spend in 2026?", "what is my net worth", "add 50 dollars for groceries", "hi", "What is the capital of France?"]) {
      const ask = given(message, "how much did we spend?");
      expect(await askedPlainly(ask), message).toBeNull();
      expect(ask.service, message).not.toHaveBeenCalled();
    }
    for (const x of ["did I eat out more than last month", "how much did I spend on fuel in India vs USA this year", "how much did I spend on average"]) expect(isFamiliar(x, "2026-12-16"), x).toBe(false);
  });
  it("turns down another subject the service saw, and never makes a change from a form", async () => {
    expect((await askedPlainly(given("i cant sleep, any tips?", form({ ask: "other" })))).answer).toMatch(/^I can only help with Barakah/);
    const change = await askedPlainly(given("the milkman thing, see to it", form({ ask: "change" })));
    expect(change.answer).toMatch(/^To change something, say what/);
    expect(change.draft).toBeUndefined();
    // Told to write something down, in Hindi: that never leaves at all.
    expect(await askedPlainly(given("the milkman thing, likh do", form({ ask: "change" })))).toBeNull();
  });
  it("says so when there is no way to work it out, rather than answer something near it", async () => {
    expect((await askedPlainly(given("which weekday am I weakest with money", form({ ask: "cannot" })))).answer).toMatch(/^I can't work that one out yet/);
  });
  it("asks back in Barakah's own words when it could mean two things", async () => {
    expect((await askedPlainly(given("roughly how is all the money doing", form({ ask: "unsure", ask_back: "whose" })))).answer).toMatch(/^Do you mean your own money or the whole family's\?/);
  });
  it("says it can't, rather than turn away a question with an amount in it", async () => {
    expect((await askedPlainly(given("is 4,321 dollars daft for this", form({ ask: "other" })))).answer).toMatch(/^I can't work that one out yet/);
  });
  it("answers how the app works from the Guide, by topic", async () => {
    expect((await askedPlainly(given("my cousin wants in, what do I press", form({ ask: "help", topic: "invite" })))).answer).toMatch(/Invite/);
  });
  it("sends nothing and answers nothing for someone who may not ask, or with the assistant off", async () => {
    for (const more of [{ member: null }, { policy: { ...policy, enableAssistant: false } }, { policy: { ...policy, maintenanceMode: true } }]) {
      const ask = given("roughly how is all the money doing", form({ ask: "total", whose: "family" }), more);
      expect(await askedPlainly(ask)).toBeNull();
      expect(ask.service).not.toHaveBeenCalled();
    }
  });
  it("answers from the family's figures when a person has no Daily yet", async () => {
    expect((await askedPlainly(given("roughly how is all the money doing", form({ ask: "total" })))).answer).toMatch(/^Spending, our family, /);
  });
  it("gives the latest year that has figures, by its name, when this year is still empty", async () => {
    vi.setSystemTime(new Date("2027-01-01T18:00:00Z"));
    const calls = given("roughly how is all the money doing", form({ ask: "total" }), { today: "2027-01-01", ledger: { ...LEDGER, years: { ...LEDGER.years, 2027: {} } } });
    expect((await askedPlainly(calls)).answer).toMatch(/^Nothing in \*\*2027\*\* yet\. The latest is from \*\*2026\*\*:\n\nSpending, our family, 2026/);
    expect(calls.service).toHaveBeenCalledTimes(1);
  });
});
