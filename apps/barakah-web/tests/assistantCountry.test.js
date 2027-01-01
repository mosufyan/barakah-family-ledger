/** Answers and charts for the one country that was named, or that is on the screen. Made-up figures only. */
import { describe, expect, it } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { answerAssistantQuestion } from "../lib/assistant/ask.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";

const policy = { ...DEFAULT_ASSISTANT_POLICY, enableAssistant: true, enableChatLlm: false };
const dated = JSON.parse(JSON.stringify(LEDGER), (_key, v) => (v?.date ? { ...v, createdAt: `${v.date}T20:00:00.000Z` } : v));
const ask = async (message, country = "", ledger = LEDGER) =>
  (await answerAssistantQuestion({ message, country, ledger, member: { id: "m1", role: "owner" }, policy, today: "2026-12-21" })).answer;
/** Both countries together, which no answer about one country may show. */
const TOGETHER = /107,695\.14|54,090\.75|45,976\.96/;

describe("one country, one year", () => {
  it.each(["Give me a chart for USA", "USA income vs expenses chart", "USA summary with a chart", "Show USA savings chart"])("%s", async (message) => {
    const answer = await ask(message);
    expect(answer).toContain("$104,250");
    expect(answer).toContain("$45,160.37");
    expect(answer).toContain("```mermaid");
    expect(answer).toContain("USA");
    expect(answer).not.toMatch(TOGETHER);
  });
  it("a chart of one figure is about that figure", async () => {
    const answer = await ask("USA investments chart");
    expect(answer).toContain("$14,653");
    expect(answer).toContain("```mermaid");
    expect(answer).not.toMatch(TOGETHER);
  });
  it("draws India in rupees", async () => {
    const pie = await ask("Show a pie chart of India spending");
    expect(pie).toContain("INR");
    expect(pie).toMatch(/"Travel & visa" : 41234[56]/);
    expect(pie).not.toContain("in dollars");
    const all = await ask("Give me a chart for India");
    expect(all).toContain("₹3,18,400");
    expect(all).toContain("INR");
  });
  it("totals of a list are in the country's own money", async () => expect(await ask("What did we spend in India in March?", "", dated)).toMatch(/Total:\*\* ₹95,000/));
});

describe("one country, several years", () => {
  it.each(["Compare USA 2025 and 2026", "Compare last year and this year in the USA", "USA income and expenses by year chart 2024 to 2026"])("%s", async (message) => {
    const answer = await ask(message);
    for (const figure of ["$104,250", "$45,160.37", "$38,386.31"]) expect(answer).toContain(figure);
    expect(answer).toContain("xychart-beta");
    expect(answer).not.toMatch(TOGETHER);
  });
  it("India's years are drawn in rupees", async () => {
    const answer = await ask("Compare India spending 2025 and 2026");
    expect(answer).toContain("₹8,25,345.5");
    expect(answer).toContain("(INR)");
    expect(answer).toContain("825345.5");
    expect(answer).toMatch(/Change 2025 to 2026:\*\* \+₹1,23,801/);
  });
  it("puts categories side by side", async () => {
    const answer = await ask("Compare top categories to last year in USA");
    expect(answer).toMatch(/Housing:\*\* \$26,520 in 2025, \$31,200 in 2026/);
    expect(answer).not.toMatch(TOGETHER);
    expect(await ask("Compare our top spending categories in 2025 and 2026")).toMatch(/Housing[^\n]*\$26,520 in 2025, \$31,200 in 2026/);
  });
  it("says which year is missing and still answers for the country", async () => {
    const answer = await ask("Compare USA 2023 and 2024");
    expect(answer).toContain("$72,975");
    expect(answer).toContain("2023");
  });
});

describe("the country on the screen", () => {
  it("is used when nothing was said about where", async () => {
    expect(await ask("How much did we spend this year?", "US")).toContain("$45,160.37");
    expect(await ask("How much did we spend this year?", "US")).toContain("USA");
    expect(await ask("Summarise this year", "IN")).toContain("₹3,18,400");
    expect(await ask("Compare 2025 and 2026", "US")).not.toMatch(TOGETHER);
    expect(await ask("What are our top spending categories?", "IN")).not.toContain("Housing");
  });
  it("gives way to a country that was named, and to all of them", async () => {
    expect(await ask("How much did we spend in India this year?", "US")).toContain("₹8,25,345.5");
    for (const all of ["How much did we spend in all countries this year?", "How much did our whole family spend this year?", "Compare 2025 and 2026 in all countries"]) expect(await ask(all, "US"), all).toMatch(TOGETHER);
    expect(await ask("Which country spent more this year?", "US")).toMatch(/India[\s\S]*USA|USA[\s\S]*India/);
  });
  it("is all countries when none is chosen or the code means nothing", async () => {
    for (const country of ["", "ZZ", "FR", "us", null, { $ne: 1 }]) expect(await ask("How much did we spend this year?", country)).toMatch(TOGETHER);
  });
  it("finds a thing kept in the other country", async () => expect(await ask("How much did we spend on wedding shopping?", "US")).toContain("₹72,000"));
});

it("never gives other countries' figures for one the household has no home in", async () => {
  for (const said of ["How much did we spend in France this year?", "What about the UK?", "Compare spending in France in 2025 and 2026"]) {
    const answer = await ask(said);
    expect(answer, said).toMatch(/no home in/);
    expect(answer, said).not.toMatch(/[$₹]\d/);
  }
});

describe("zakat", () => {
  it("is for everything the family owns, and says so when a country is named", async () => {
    const named = await ask("How much zakat is due in USA?");
    expect(named).toMatch(/Zakat due/);
    expect(named).toMatch(/every country/);
    expect(await ask("How much zakat is due?", "US")).not.toMatch(/every country/);
    expect(await ask("Compare zakat in the USA in 2025 and 2026")).toMatch(/every country/);
  });
});

describe("what is counted", () => {
  it("leaves out what they asked to leave out", async () => {
    const answer = await ask("How much did we spend in the USA excluding rent?");
    expect(answer).toContain("**$13,960.37**");
    expect(answer).toContain("$31,200");
    expect(await ask("How much did we spend in the USA excluding rent and groceries this year?")).toContain("**$4,120**");
    expect(await ask("How much did we spend in the USA except toys?")).toMatch(/nothing to leave out/);
  });
  it("counts from a month until now, and never a month that has not come", async () => {
    const since = await ask("What did we spend in India since June?", "", dated);
    expect(since).toMatch(/June to December 2026/);
    expect(since).toMatch(/Total:\*\* ₹1,32,000/);
    expect(await ask("How much did we spend next month?", "", dated)).toMatch(/couldn't find any expenses dated January 2027/);
  });
  it("knows a group from Daily by its name", async () => {
    const ledger = structuredClone(LEDGER);
    const line = (id, label, amount, category) => ({ id: `daily-US-expense-${id}`, label, amount, category, group: "Housing costs", date: "" });
    ledger.years[2026].usaItems = [line("rent-2026-11", "Flat, November 2026", 2000, "Flat"), line("power-2026-11", "Power, November 2026", 100, "Power")];
    const answer = await ask("How much did we spend on housing costs in the USA?", "", ledger);
    expect(answer).toContain("$2,100");
  });
  it("goes by the day given, so New Year's Eve and New Year's Day differ", async () => {
    const said = async (today) => (await answerAssistantQuestion({ message: "What are our top spending categories?", ledger: LEDGER, member: { id: "m1", role: "owner" }, policy, today })).answer;
    expect(await said("2025-12-31")).toContain("**2025**");
    expect(await said("2026-01-01")).toContain("**2026**");
  });
});

describe("words Family cannot answer to the day, or only in part", () => {
  it.each(["How much did our family spend today?", "What did our family spend this week?", "How much did our family spend yesterday?", "What did we spend last week?"])("%s", async (message) => {
    const answer = await ask(message);
    expect(answer).toMatch(/total(?:s)? (?:for each|a) month/i);
    expect(answer).not.toMatch(TOGETHER);
  });
});
