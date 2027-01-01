/** Short replies that change one part of the question before them, and keep the rest. */
import { describe, expect, it } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { aboutWithPlace, readFollowUp } from "../lib/assistant/followUp.js";
import { answerFromLedger } from "../lib/assistant/ledgerAnswers.js";
import { withoutAmounts } from "../lib/pushEvents.js";

const next = (before, message, homes) => readFollowUp({ message, before, homes }).question;
const FOOD = "How much did we spend on groceries in December?";

describe("another country", () => {
  it.each(["what about USA?", "What about the US?", "only USA", "just the USA", "and the United States?", "USA only", "for the USA please", "show me only USA"])("%s", (message) => expect(next(FOOD, message)).toBe("How much did we spend on groceries in December in the USA?"));
  it("takes the place of the one before", () => {
    expect(next("How much did we spend in India this year?", "what about USA?")).toBe("How much did we spend this year in the USA?");
    expect(next("Compare USA spending 2025 and 2026", "and India?")).toBe("Compare spending 2025 and 2026 in India?");
    expect(next("How much did we spend in India this year?", "for all countries")).toBe("How much did we spend this year in all countries?");
    expect(next("Which country spent more this year?", "just India")).toBe("How much did we spend this year in India?");
    expect(next("How much did we earn this year?", "what about the UK?", ["US", "GB"])).toBe("How much did we earn this year in the UK?");
  });
  it("needs a question before it, and never takes the word us for a country", () => {
    expect(readFollowUp({ message: "what about USA?" }).question).toBe("what about USA?");
    expect(next(FOOD, "what about us?")).toBe("what about us?");
    expect(next(FOOD, "what about the UK?")).toBe("what about the UK?");
  });
});

describe("another figure, thing or shape", () => {
  it("keeps the country and the time", () => {
    expect(next("How much did we spend in the USA in 2025?", "what about savings?")).toBe("How much did we save in the USA in 2025?");
    expect(next("How much did we spend in India last year?", "and income?")).toBe("How much did we earn in India last year?");
    expect(next("Compare our spending in the USA in 2025 and 2026", "what about investments?")).toBe("Compare our investments in the USA in 2025 and 2026?");
    expect(next("How much did I spend this month in Daily?", "what about income?")).toBe("How much did I earn this month in Daily?");
    expect(next("How much did we spend on food in the USA this year?", "what about housing?")).toBe("How much did we spend on housing in the USA this year?");
    expect(next("How much did we spend in the USA this year?", "show a chart")).toBe("How much did we spend in the USA this year as a chart?");
    expect(next("How much did we spend in the USA this year?", "by category")).toBe("How much did we spend in the USA this year by category?");
    expect(next("How much did we spend in the USA this year?", "only 2025")).toBe("How much did we spend in the USA in 2025?");
  });
  it("leaves whole questions, other subjects and changes alone", () => {
    for (const message of ["How much zakat is due?", "what about gold?", "what about zakat?", "and thanks", "no", "add 5 dollars for coffee", "How much did we save in India?", "Show a chart of our income in India", "what about that?"]) expect(next(FOOD, message), message).toBe(message);
  });
  it("is quick on long, odd text", () => {
    const began = performance.now();
    for (const text of ["what about ".repeat(300), "only the USA ".repeat(300), "show me ".repeat(400), "in all countries ".repeat(200)]) { next(text, "what about USA?"); next(FOOD, text); }
    expect(performance.now() - began).toBeLessThan(500);
  });
});

it("every follow-up has a real answer in the right country", () => {
  const said = (before, message) => answerFromLedger(next(before, message), { ledger: LEDGER, today: "2026-12-21" })?.answer || "";
  expect(said("How much did we spend this year?", "only USA")).toContain("$45,160.37");
  expect(said("Compare our spending in 2025 and 2026", "what about India?")).toContain("₹8,25,345.5");
  expect(said("How much did we spend in the USA in 2025?", "what about income?")).toContain("$88,612.5");
  expect(said("How much did we spend in the USA this year?", "as a chart")).toMatch(/USA[\s\S]*mermaid/);
});

it("what the next reply leans on names the country that was used", () => {
  expect(aboutWithPlace("How much did we spend this year?", { ledger: LEDGER, country: "US" })).toBe("How much did we spend this year in the USA?");
  for (const about of ["How much did we spend in India?", "How much did we spend in all countries?", "How much zakat is due?"]) expect(aboutWithPlace(about, { ledger: LEDGER, country: "US" })).toBe(about);
  expect(aboutWithPlace("How much did we spend?", { ledger: LEDGER, country: "" })).toBe("How much did we spend?");
});

it("an alert never shows an amount someone typed in a name", () => {
  const said = { "Loan to Sara $5,000": "Loan to Sara", "Loan to Sara 5000": "Loan to Sara", "₹2,50,000 for the car": "for the car", "Gift 50 dollars": "Gift", "Deposit 5 lakh": "Deposit", "Bonus 12k": "Bonus", "$900": "", "401k": "401k", "7-Eleven": "7-Eleven", "2 bikes": "2 bikes", "Rent": "Rent" };
  for (const [label, kept] of Object.entries(said)) expect(withoutAmounts(label), label).toBe(kept);
});
