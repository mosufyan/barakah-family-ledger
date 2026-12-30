/**
 * Hundreds of questions, made from templates over every year, home, measure and category of the
 * made-up household, asked by the owner, an editor and a viewer. Each expected figure is added up
 * here from the raw entries. Every question and answer is also written out for a person to read.
 */
import { afterAll, describe, expect, it } from "vitest";
import { mkdirSync, writeFileSync } from "node:fs";
import { LEDGER } from "../e2e/household.js";
import { answerAssistantQuestion } from "../lib/assistant/ask.js";
import { DEFAULT_ASSISTANT_POLICY, sanitizeAssistantPolicy } from "../lib/assistant/policy.js";
import { facts, problemWith } from "./assistantQuestions.js";
import { readDaily } from "../lib/assistant/dailyWords.js";
import { freshBook } from "../src/daily/book.js";

const dated = JSON.parse(JSON.stringify(LEDGER), (_key, v) => (v?.date ? { ...v, createdAt: `${v.date}T20:00:00.000Z` } : v));
const policy = sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: false });
const members = [
  { id: "o", name: "Test Owner", email: "owner@example.test", role: "owner" },
  { id: "e", name: "Eman", email: "e@example.test", role: "editor" },
  { id: "v", name: "Vali", email: "v@example.test", role: "viewer" },
];
const sum = (list, pick = () => true) => list.filter(pick).reduce((s, r) => s + r.amount, 0);
const YEARS = ["2024", "2025", "2026"];
const when = (y) => [`in ${y}`, ...(y === "2026" ? ["this year"] : []), ...(y === "2025" ? ["last year"] : [])];

const QUESTIONS = [];
const add = (topic, ask, figures) => QUESTIONS.push({ topic, ask, figures });

for (const y of YEARS) {
  const f = facts(y);
  const scopes = [
    ["all homes", "", { income: f.income, spent: f.spent, invest: f.invest, saved: f.saved }],
    ["USA", " in the USA", { income: f.usIncome, spent: f.usSpent, invest: f.usInvest, saved: f.usSaved }],
    ["India", " in India", { income: f.inIncome, spent: f.inSpent, invest: f.inInvest, saved: f.inSaved }],
  ];
  for (const at of when(y)) {
    for (const [scope, where, v] of scopes) {
      add(`income, ${scope}`, `How much did we earn${where} ${at}?`, [v.income]);
      add(`income, ${scope}`, `What was our income${where} ${at}?`, [v.income]);
      add(`spending, ${scope}`, `How much did we spend${where} ${at}?`, [v.spent]);
      add(`spending, ${scope}`, `What were our expenses${where} ${at}?`, [v.spent]);
      add(`investments, ${scope}`, `How much did we invest${where} ${at}?`, [v.invest]);
      add(`savings, ${scope}`, `How much did we save${where} ${at}?`, [v.saved]);
    }
  }
  const year = LEDGER.years[y];
  for (const [home, list] of [["USA", year.usaItems], ["India", year.items]]) {
    for (const category of new Set(list.map((x) => x.category))) {
      const total = sum(list, (x) => x.category === category);
      add(`category, ${home}`, `How much did we spend on ${category} in ${home === "USA" ? "the USA" : "India"} in ${y}?`, [total]);
    }
  }
}

/* Daily: one person's own book, four months of made-up spending across many categories. */
const TODAY = "2026-12-21";
const MONTHS = [["09", "September"], ["10", "October"], ["11", "November"], ["12", "December"]];
const CATS = [["groceries", 62.4], ["coffee", 5.75], ["restaurant", 48], ["fuel", 39.9], ["rent", 1650], ["phone", 45], ["internet", 70], ["clothes", 88.5]];
function dailyBook() {
  const made = freshBook();
  made.wallets = [{ id: "bank", name: "Everyday bank", kind: "spending", currency: "USD", icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false }];
  made.entries = MONTHS.flatMap(([mm], m) => [
    ...CATS.map(([category, amount], c) => ({ id: `${mm}-${category}`, date: `2026-${mm}-${String(3 + c).padStart(2, "0")}`, amount: Math.round(amount * (1 + m / 10) * 100) / 100, category, note: "", type: "expense", wallet: "bank" })),
    { id: `${mm}-pay`, date: `2026-${mm}-01`, amount: 5200, category: "salary", note: "", type: "income", wallet: "bank" },
  ]);
  return made;
}
const BOOK = dailyBook();
const DAILY = [];
for (const [mm, month] of MONTHS) {
  const inMonth = BOOK.entries.filter((e) => e.date.startsWith(`2026-${mm}`) && e.type === "expense");
  DAILY.push({ topic: "Daily, a month", ask: `How much did I spend in ${month} in Daily?`, figures: [sum(inMonth)] });
  for (const [category] of CATS) {
    DAILY.push({ topic: "Daily, a category", ask: `How much did I spend on ${category} in ${month} in Daily?`, figures: [sum(inMonth, (e) => e.category === category)] });
  }
}
for (const [category] of CATS) {
  DAILY.push({ topic: "Daily, the year", ask: `How much did I spend on ${category} this year in Daily?`, figures: [sum(BOOK.entries, (e) => e.type === "expense" && e.category === category)] });
}

const rows = [];
describe("Daily questions", () => {
  it.each(DAILY)("$topic: $ask", (question) => {
    const reply = readDaily(question.ask, { book: dailyBook(), today: TODAY, rate: 85 });
    const answer = reply?.message || JSON.stringify(reply);
    const problem = problemWith({ figures: question.figures }, answer, "owner");
    rows.push({ role: "Daily (own book)", ...question, answer, problem });
    expect(problem, answer).toBe("");
  });
});
describe.each(members)("sweep asked by the $role", (member) => {
  it.each(QUESTIONS)("$topic: $ask", async (question) => {
    const { answer } = await answerAssistantQuestion({ message: question.ask, ledger: dated, members, member, policy, today: "2026-12-20" });
    const problem = problemWith({ figures: question.figures }, answer, member.role);
    rows.push({ role: member.role, ...question, answer, problem });
    expect(problem, answer).toBe("");
  });
});

afterAll(() => {
  const dir = process.env.ASSISTANT_REVIEW_DIR;
  if (!dir) return;
  mkdirSync(dir, { recursive: true });
  const line = (r) => `| ${r.role} | ${r.ask} | ${r.figures.map((n) => n.toLocaleString("en-US")).join(", ")} | ${String(r.answer).replace(/\s+/g, " ").replace(/\|/g, "/").slice(0, 400)} | ${r.problem ? `❌ ${r.problem}` : "✅"} |`;
  writeFileSync(`${dir}/assistant-answers.md`, `# Assistant answers, checked against the data\n\n${rows.length} answers, ${rows.filter((r) => r.problem).length} wrong.\n\n| Role | Question | Expected figure | Answer | Result |\n|---|---|---|---|---|\n${rows.map(line).join("\n")}\n`);
});
