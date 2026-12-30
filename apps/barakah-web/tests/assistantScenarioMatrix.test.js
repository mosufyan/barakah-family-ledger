/**
 * Broad assistant scenario matrix: roles, years, ages/phrasings, quotas, tools, chrome.
 * Keeps regressions for every failure mode reported in production chat.
 */
import { describe, expect, it } from "vitest";
import {
  answerAssistantQuestion,
} from "../lib/assistant/ask.js";
import {
  extractYearIdFromMessage,
  listLedgerYearIds,
} from "../lib/assistant/ledgerTools.js";
import {
  effectiveAssistantCaps,
  memberCanProposeLedgerWrites,
} from "../lib/assistant/permissions.js";
import {
  DEFAULT_ASSISTANT_POLICY,
  sanitizeAssistantPolicy,
} from "../lib/assistant/policy.js";
import {
  buildLedgerVoiceInstructions,
  buildLedgerVoiceTools,
  planVoiceRealtimeSessionMinutes,
  usedVoiceRealtimeSessionMinutes,
} from "../lib/assistant/voiceRealtime.js";
import { renderAssistantWidgetShell } from "../src/assistant/widget.js";
import { APP_BRAND } from "../src/brand.js";

const policy = sanitizeAssistantPolicy({
  ...DEFAULT_ASSISTANT_POLICY,
  enableChatLlm: false,
  enableVoiceS2s: true,
  chatMaxVoiceRealtimeSessionsPerMember: 3,
  chatMaxVoiceRealtimeMinutesPerMember: 10,
});

const ledger = {
  activeYear: "2026",
  years: {
    "2024": {
      id: "2024",
      items: [{ amount: 10000, category: "groceries", label: "Food" }],
      income: [{ amount: 500000, category: "salary", label: "Job" }],
      usaItems: [],
      usaIncome: [],
      indiaInvestItems: [],
      usaInvestItems: [],
      summary: { fxRate: 83 },
    },
    "2025": {
      id: "2025",
      items: [{ amount: 22000, category: "groceries", label: "Food" }],
      income: [{ amount: 600000, category: "salary", label: "Job" }],
      usaItems: [],
      usaIncome: [{ amount: 12000, category: "salary", label: "US" }],
      indiaInvestItems: [],
      usaInvestItems: [],
      summary: { fxRate: 86 },
    },
    "2026": {
      id: "2026",
      items: [{ amount: 88000, category: "groceries", label: "Food" }],
      income: [],
      usaItems: [],
      usaIncome: [{ amount: 4000, category: "salary", label: "US" }],
      indiaInvestItems: [],
      usaInvestItems: [],
      summary: { fxRate: 88 },
    },
  },
};

const members = [
  { id: "o1", name: "Owner", role: "owner" },
  { id: "v1", name: "Viewer", role: "viewer" },
];

async function ask(message, member = { id: "o1", role: "owner" }) {
  const { answer } = await answerAssistantQuestion({
    message,
    locale: "en-US",
    ledger,
    members,
    member,
    policy,
    grok: null,
  });
  return answer;
}

describe("assistant scenario matrix — years (full ledger knowledge)", () => {
  it("lists every year on the ledger", () => {
    expect(listLedgerYearIds(ledger)).toEqual(["2024", "2025", "2026"]);
  });

  it.each([
    ["Summarize 2025", "2025"],
    ["What about 2024?", "2024"],
    ["twenty twenty-five ledger summary", "2025"],
    ["Oh, twenty twenty five.", "2025"],
    ["two thousand twenty four net", "2024"],
    ["2026 snapshot please", "2026"],
  ])("extracts year from %j", (msg, year) => {
    expect(extractYearIdFromMessage(msg)).toBe(year);
  });

  it("answers 2025 when asked (not active 2026)", async () => {
    const answer = await ask("Give me the 2025 ledger summary");
    expect(answer).toMatch(/Year \*?\*?2025\*?\*?/);
    expect(answer).not.toMatch(/Year \*?\*?2026\*?\*?/);
    expect(answer).toMatch(/Income:|Net:/);
  });

  it("answers spoken twenty twenty-five", async () => {
    const answer = await ask("Oh, twenty twenty five.");
    expect(answer).toMatch(/Year \*?\*?2025\*?\*?/);
  });

  it("defaults to active year when no year is named", async () => {
    const answer = await ask("Summarize this year");
    expect(answer).toMatch(/Year \*?\*?2026\*?\*?/);
  });

  it("reports missing years without silently swapping to active year", async () => {
    const answer = await ask("Summarize 2019");
    expect(answer).toMatch(/don't have figures for 2019/i);
    expect(answer).toMatch(/2024/);
    expect(answer).toMatch(/2025/);
    expect(answer).toMatch(/2026/);
    expect(answer).not.toMatch(/Year \*?\*?2026\*?\*? snapshot/);
  });
});

describe("assistant scenario matrix — roles & writes", () => {
  it("viewer cannot propose writes; owner/editor can", () => {
    expect(memberCanProposeLedgerWrites({ role: "viewer" }, policy)).toBe(false);
    expect(memberCanProposeLedgerWrites({ role: "editor" }, policy)).toBe(true);
    expect(memberCanProposeLedgerWrites({ role: "owner" }, policy)).toBe(true);
    expect(effectiveAssistantCaps({ role: "viewer" }, policy).add).toBe(false);
  });

  it("viewer write ask is refused without drafting language", async () => {
    const answer = await ask(
      "Yeah, can you add a transaction of hundred rupees for shopping?",
      { id: "v1", role: "viewer" }
    );
    expect(answer).toMatch(/viewer/i);
    expect(answer).toMatch(/owner or editor/i);
    expect(answer).not.toMatch(/drafting|On it|Year \*?\*?2026\*?\*? snapshot/i);
  });

  it("owner write-shaped ask is not blocked by viewer gate", async () => {
    const answer = await ask(
      "add a transaction of hundred rupees for shopping",
      { id: "o1", role: "owner" }
    );
    // Without structured JSON intent this falls through to grounded facts, not a viewer denial.
    expect(answer).not.toMatch(/signed in as a viewer/i);
  });

  it("live tools omit write tool for viewers", () => {
    const viewerTools = buildLedgerVoiceTools({ canWrite: false }).map((t) => t.name);
    const ownerTools = buildLedgerVoiceTools({ canWrite: true }).map((t) => t.name);
    expect(viewerTools).toEqual(["ledger_read"]);
    expect(ownerTools).toContain("ledger_propose_write");
    expect(buildLedgerVoiceInstructions("Speak English.", { canWrite: false })).toMatch(
      /read-only|viewer/i
    );
    expect(buildLedgerVoiceInstructions("Speak English.", { canWrite: true })).toMatch(
      /ledger_propose_write/
    );
  });
});

describe("assistant scenario matrix — social / ages / phrasings", () => {
  it.each([
    ["Hey, how are you?", /doing well|happy to help/i],
    ["hi", /doing well|happy to help/i],
    ["hello!", /doing well|happy to help/i],
    ["thanks", /welcome/i],
    ["thank you", /welcome/i],
    ["bye", /Take care/i],
  ])("social %j", async (msg, pattern) => {
    const answer = await ask(msg);
    expect(answer).toMatch(pattern);
    expect(answer).not.toMatch(/Income:|Net:|Savings:/);
  });

  it.each([
    // ~5-year-old
    ["what is money we have?", /Year \*?\*?2026\*?\*?|Income:|Net:/],
    ["how much did we spend on food?", /categor|groceries|Food|₹/i],
    // ~10-year-old
    ["who can see our ledger?", /Household (members|access)|owner|viewer/i],
    ["whats the dollar to rupee rate?", /USD→INR|88/],
    // adult
    ["What are my top spending categories?", /Top categories|groceries/i],
    ["How much zakat is due?", /Zakat due|zakatable/i],
    ["Who has access to the household ledger?", /Household (members|access)/i],
  ])("age/phrasing %j", async (msg, pattern) => {
    const answer = await ask(msg);
    expect(answer).toMatch(pattern);
  });

  it("empty / whitespace / junk degrade safely", async () => {
    expect(await ask("")).toMatch(/Year \*?\*?2026\*?\*?|snapshot/i);
    expect(await ask("   ")).toMatch(/Year \*?\*?2026\*?\*?|snapshot/i);
    expect(await ask("asdfghjkl")).toMatch(/Year \*?\*?2026\*?\*?|snapshot/i);
    expect(await ask("🎉🎉🎉")).toMatch(/Year 2026|snapshot/i);
  });
});

describe("assistant scenario matrix — S2S minute planning", () => {
  it("does not grant the entire daily budget to one session", () => {
    // 10 daily / 3 sessions → fair share 4 (not 10)
    expect(planVoiceRealtimeSessionMinutes(10, policy)).toBe(4);
    expect(planVoiceRealtimeSessionMinutes(4, policy)).toBe(4);
    expect(planVoiceRealtimeSessionMinutes(2, policy)).toBe(2);
    expect(planVoiceRealtimeSessionMinutes(0, policy)).toBe(0);
  });

  it("bills ceil(elapsed) minutes and refunds the rest of the prepaid window", () => {
    expect(usedVoiceRealtimeSessionMinutes(12, 4)).toBe(1); // 12s → 1 min used
    expect(usedVoiceRealtimeSessionMinutes(61, 4)).toBe(2);
    expect(usedVoiceRealtimeSessionMinutes(600, 4)).toBe(4); // capped at grant
    expect(usedVoiceRealtimeSessionMinutes(0, 4)).toBe(1); // minimum 1
  });
});

describe("assistant scenario matrix — chrome branding", () => {
  it("header has the name and no logo", () => {
    const html = renderAssistantWidgetShell({
      theme: "light",
      open: true,
      voiceEnabled: true,
      s2sEnabled: true,
    });
    expect(html).toContain(APP_BRAND);
    expect(html).not.toContain("assistant-brand-mark");
    expect(html).not.toContain("pwa-192x192.png");
    expect(html).toContain("Assistant");
    expect(html).not.toContain(">Ledger assistant<");
  });
});
