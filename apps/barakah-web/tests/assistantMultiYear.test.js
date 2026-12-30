import { describe, expect, it } from "vitest";
import { answerAssistantQuestion } from "../lib/assistant/ask.js";
import { extractYearIdsFromMessage } from "../lib/assistant/ledgerTools.js";
import { DEFAULT_ASSISTANT_POLICY, sanitizeAssistantPolicy } from "../lib/assistant/policy.js";
import { shortenLedgerReadForVoiceModel } from "../lib/assistant/voiceRealtime.js";

const AVAILABLE = ["2024", "2025", "2026"];

function year(id, { spend, income, usIncome = 0, fx }) {
  return {
    id,
    items: [{ amount: spend, category: "groceries", label: "Food" }],
    income: [{ amount: income, category: "salary", label: "Job" }],
    usaItems: [],
    usaIncome: usIncome ? [{ amount: usIncome, category: "salary", label: "US" }] : [],
    indiaInvestItems: [],
    usaInvestItems: [],
    summary: { fxRate: fx },
  };
}

const ledger = {
  activeYear: "2026",
  years: {
    2024: year("2024", { spend: 10000, income: 500000, fx: 83 }),
    2025: year("2025", { spend: 22000, income: 600000, usIncome: 12000, fx: 86 }),
    2026: year("2026", { spend: 88000, income: 700000, usIncome: 4000, fx: 88 }),
  },
};

const policy = sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: false });

async function ask(message) {
  const { answer } = await answerAssistantQuestion({ message, ledger, members: [], policy });
  return answer;
}

describe("extractYearIdsFromMessage", () => {
  it.each([
    ["zakat from 2024 to 2026", ["2024", "2025", "2026"]],
    ["zakat 2024-2026", ["2024", "2025", "2026"]],
    ["between 2024 and 2025", ["2024", "2025"]],
    ["2024 through 2026", ["2024", "2025", "2026"]],
    ["compare 2024, 2025 and 2026", ["2024", "2025", "2026"]],
    ["2026 vs 2024", ["2024", "2026"]],
    ["zakat over the years", AVAILABLE],
    ["show all years", AVAILABLE],
    ["every year so far", AVAILABLE],
    ["year over year income", AVAILABLE],
    ["last two years", ["2025", "2026"]],
    ["past 3 years", AVAILABLE],
    ["twenty twenty four to twenty twenty six", AVAILABLE],
    ["zakat for 2025", ["2025"]],
    ["how much zakat is due", []],
  ])("%s", (message, expected) => {
    expect(extractYearIdsFromMessage(message, AVAILABLE)).toEqual(expected);
  });

  it("keeps an explicitly named missing year so the answer can say so", () => {
    expect(extractYearIdsFromMessage("compare 2023 and 2025", AVAILABLE)).toEqual(["2023", "2025"]);
  });
});

describe("multi-year answers", () => {
  it("answers zakat for every year in a range in one reply, with a chart", async () => {
    const answer = await ask("Give me the summary of zakat from 2024 to 2026");
    for (const y of AVAILABLE) expect(answer).toContain(`**${y}:**`);
    expect(answer).not.toMatch(/only for 2024|don't have/i);
    expect(answer).toMatch(/```mermaid\s*\nxychart-beta/);
    expect(answer).toMatch(/x-axis \["2024", "2025", "2026"\]/);
  });

  it("answers 'over the years' with all ledger years", async () => {
    const answer = await ask("zakat over the years");
    for (const y of AVAILABLE) expect(answer).toContain(`**${y}:**`);
  });

  it("compares yearly summaries with income and expenses per year", async () => {
    const answer = await ask("Compare income and expenses for 2024, 2025 and 2026");
    for (const y of AVAILABLE) expect(answer).toContain(`**${y}:**`);
    expect(answer).toMatch(/xychart-beta/);
    expect(answer).toMatch(/bar \[/);
    // Mermaid overlays bar series, so expenses ride on a line rather than hiding inside the income bar.
    expect(answer).toMatch(/line \[/);
    expect(answer).toMatch(/y-axis "USD" 0 -->/);
  });

  it("shows the FX rate per year", async () => {
    const answer = await ask("FX rate for 2024 to 2026");
    expect(answer).toMatch(/2024[\s\S]*83/);
    expect(answer).toMatch(/2025[\s\S]*86/);
    expect(answer).toMatch(/2026[\s\S]*88/);
  });

  it("compares spending by year", async () => {
    const answer = await ask("spending 2024 vs 2026");
    expect(answer).toContain("**2024:**");
    expect(answer).toContain("**2026:**");
    expect(answer).not.toContain("**2025:**");
  });

  it.each(["Show a bar chart of India spend by year", "Show India income by year", "India expenses for every year"])("charts every year: %s", async (question) => {
    const answer = await ask(question);
    for (const y of AVAILABLE) expect(answer).toContain(`**${y}:**`);
    expect(answer).toMatch(/xychart-beta[\s\S]*x-axis \["2024", "2025", "2026"\][\s\S]*bar \[/);
  });

  it("draws no empty chart", async () => {
    const answer = await ask("Show investments by year");
    for (const y of AVAILABLE) expect(answer).toContain(`**${y}:** $0`);
    expect(answer).not.toContain("mermaid");
  });

  it("names a missing year but still answers the others", async () => {
    const answer = await ask("zakat for 2023 and 2025");
    expect(answer).toContain("**2025**");
    expect(answer).toMatch(/2023/);
    expect(answer).toMatch(/no figures for/i);
  });

  it("still answers a single year the old way", async () => {
    const answer = await ask("How much zakat is due for 2025?");
    expect(answer).toMatch(/Zakat for \*\*2025\*\*/);
  });

  it("voice gets only the short diagram intro for a multi-year chart", async () => {
    const answer = await ask("zakat from 2024 to 2026");
    expect(shortenLedgerReadForVoiceModel(answer, "en-US")).toMatch(/Here is the diagram/);
  });
});

describe("comparison analysis", () => {
  it("compares the last two years with a change line and chart", async () => {
    const answer = await ask("compare the last two years");
    expect(answer).toContain("**2025:**");
    expect(answer).toContain("**2026:**");
    expect(answer).not.toContain("**2024:**");
    expect(answer).toMatch(/[📈📉➖] \*\*Income 2025→2026:\*\*/u);
    expect(answer).toMatch(/xychart-beta/);
  });

  it("compares 2024 and 2025 zakat with a percent change", async () => {
    const answer = await ask("compare zakat 2024 and 2025");
    expect(answer).toMatch(/\*\*Zakat due 2024→2025:\*\*/);
  });
});

describe("which-year questions", () => {
  it("compares every year and names the highest", async () => {
    const answer = await ask("Which year had the highest expenses?");
    for (const y of AVAILABLE) expect(answer).toContain(`**${y}:**`);
    expect(answer).toMatch(/🏆 \*\*Highest (?:spending|expenses):\*\* 2026/);
  });

  it("names the lowest zakat year", async () => {
    const answer = await ask("What year had the lowest zakat?");
    expect(answer).toMatch(/🏆 \*\*Lowest zakat due:\*\* 2024/);
  });

  it("answers income vs expenses with the year snapshot, not categories", async () => {
    const answer = await ask("Income vs expenses this year");
    expect(answer).toMatch(/income/i);
    expect(answer).not.toMatch(/Top categories/);
  });
});
