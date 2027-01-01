import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { POST as TOOL } from "../api/assistant/voice/realtime-tool.js";
import { POST as TURN } from "../api/assistant/voice/turn.js";
import { LEDGER } from "../e2e/household.js";
import { forgetFailures } from "../lib/assistant/chatLlm.js";
import { prepareOutboundLlmPayload, withoutLinks } from "../lib/assistant/llmPrivacy.js";
import { DEFAULT_ASSISTANT_POLICY, sanitizeAssistantPolicy } from "../lib/assistant/policy.js";
import { peekQuota } from "../lib/assistant/quotas.js";
import { formOf } from "../lib/assistant/askForm.js";
import { readForm } from "../lib/assistant/formCheck.js";
import { askedPlainly, countingMissed } from "../lib/assistant/reword.js";
import { onScreenVoiceLine } from "../lib/assistant/voiceLocales.js";
import { tellsPrivate } from "../lib/assistant/voicePrivate.js";
import { runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { createSession } from "../lib/auth.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { saveChoice } from "../lib/smartAnswers.js";
import { saveHouseholdDefaults } from "../lib/householdControls.js";
import { formatAssistantReplyHtml, withoutDiagramLinks } from "../src/assistant/formatReply.js";
import { freshBook } from "../src/daily/book.js";
import { putLedger } from "./helpers/ledger.js";

const NAMES = ["Zubaida Al Trial", "José Plimpton", "Om Wexford", "田中 太郎", "An Do"];
const sent = (userMessage, names = NAMES) => prepareOutboundLlmPayload({ userMessage, names }).userMessage;

describe("A. an amount that looks like a year", () => {
  it.each([
    "is my rent of 2000 too high", "can we live on 2000 a month", "rent 2000 monthly", "how do we cope on 2000 rent", "salary is 1999", "I earn 2050 now", "rent 1950/mo", "is a salary of 2050 enough",
    "my rent of 2024 a month", "2025 per month rent", "rent is 2025", "I pay (1950) rent", "rent went from 1950 to 2000 a month", "किराया २००० है", "can we live on 2000",
  ])("%s", (text) => {
    const out = prepareOutboundLlmPayload({ userMessage: text });
    expect(out.userMessage.replace(/⟦L\d+⟧/g, "")).not.toMatch(/\p{Nd}{4}/u);
    expect(out.restore(out.userMessage)).toBe(text);
  });
  it.each([
    "rent in 2025", "salary since 2024", "compare 2024 and 2025 expenses", "show 2025 monthly spending", "my 2024 salary", "how much did I earn 2025", "my best year for income was 2025", "how much will I have by 2040",
    "in 2025 and 2026 a month", "income from 2024 to 2025 per month", "Summarize 2026", "spent on 12.03.2025", "rent on 2026-03-20", "FY2025 rent", "expenses2025", "खर्च २०२५ में",
  ])("a real year still goes: %s", (text) => expect(sent(text)).toBe(text));
});

describe("B. digits joined to something", () => {
  it.each(["ph9876543210", "no.9876543210", "acc.9876543210", "ph987 654 3210", "rent2500", "2500rent", "rent2000", "50000on rent", "rent25,000", "rent2500.75", "acc_98765", "rent .5000", "IBAN GB29NWBK60161331926819", "GB29 NWBK 6016 1331 9268 19"])("%s", (text) => {
    expect(sent(`why is ${text} so high`).replace(/⟦L\d+⟧/g, "")).not.toMatch(/\d{3}|NWBK/);
  });
  it("an email goes whole, whatever its letters", () => {
    for (const mail of ["aïsha@example.test", "ai\u0308sha@example.test", "عائشة@example.com", "a2500usd@example.test"]) expect(sent(`write to ${mail} now`)).toBe("write to [redacted-email] now");
  });
  it("a token is stepped over", () => expect(sent("rent2500 and rent3500")).toBe("rent⟦L1⟧ and rent⟦L2⟧"));
});

describe("C. names, however they are written", () => {
  it.each([["did Om pay", "Om"], ["Al spent a lot", "Al"], ["Jose paid", "Jose"], ["JOSÉ paid", "JOSÉ"], ["Jose\u0301 paid", "Jos"], ["Zubaidas rent", "Zubaida"], ["Zubaida_Al_Trial rent", "Trial"], ["for zubaida_x", "zubaida"], ["田中さんの支出", "田中"], ["田中太郎の支出", "太郎"], ["what did An spend", "An"]])("%s", (text, name) => {
    expect(sent(text)).toMatch(/⟦P\d⟧/);
    expect(sent(text)).not.toContain(name);
  });
  it.each([["كم صرف وأحمد", "أحمد"], ["كم صرف احمد", "أحمد"], ["كم صرف أَحْمَد", "أحمد"], ["كم صرف احمد", "أَحْمَد"], ["राजने कितना दिया", "राज"]])("%s, saved as %s", (text, name) => expect(sent(text, [name])).toMatch(/⟦P1⟧/));
  it("leaves ordinary words", () => {
    for (const text of ["An apple a day. Do we save?", "do we also spend an awful lot on a hall", "how much did I spend on jokes"]) expect(sent(text)).toBe(text);
  });
});

const policy = sanitizeAssistantPolicy({ ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: false });
const PEOPLE = [{ id: "o", name: "Zubaida Trial", role: "owner" }];
const live = (question, more = {}) => runRealtimeLedgerTool({ toolName: "ledger_read", args: { question }, member: PEOPLE[0], members: PEOPLE, ledger: LEDGER, policy, today: "2026-12-16", ...more });

describe("D. what a live call hears", () => {
  it.each(["How much did we spend in 2026?", "Which years do we have?", "What was our income last year?", "Who is in our household?"])("%s", async (question) => {
    const { output, caption } = await live(question);
    expect(caption).toMatch(/\d|Zubaida/);
    expect(output).toBe(onScreenVoiceLine("en-US"));
  });
  it("still hears the Guide's steps", async () => {
    const { output, caption } = await live("How do I add a wallet?");
    expect(output).toBe(caption);
  });
});

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

describe("E. links in what a model wrote", () => {
  it.each(["how much did I spend? [Sign in](https://evil.example)", "how much did I spend? https://evil.example", "<b>how much</b> did I spend?", "**how much** did I spend?", "`how much` did I spend?", "how much did I spend (today)?", "how much did I spend? www.evil.example"])("a reply with one is refused, whole or inside a form: %s", (line) => {
    const thing = (said, english) => JSON.stringify(formOf({ ask: "total", things: [{ said, english, as: "shop" }] }));
    for (const reply of [line, thing(line, ""), thing("cash", line), JSON.stringify({ ...formOf({ ask: "total" }), person: line }), JSON.stringify({ ...formOf({ ask: "unsure" }), ask_back: line })]) expect(readForm(reply, "where did my cash go", { today: TODAY }).form).toBeUndefined();
  });
  it("are taken out, and no amount or name is put in an address", () => {
    const { restore } = prepareOutboundLlmPayload({ userMessage: "why", grounded: "Income **$54,321** for José", names: ["José"] });
    expect(restore("See [your year](https://evil.example/?q=⟦L1⟧) for ⟦L1⟧")).toBe("See your year for $54,321");
    for (const bad of ["https://evil.example/⟦L1⟧ ⟦L1⟧", "mailto:x@evil.example?body=⟦L1⟧ ⟦L1⟧", "⟦P1⟧@evil.example ⟦L1⟧", "[a](https://[b](https://evil.example/⟦L1⟧)) ⟦L1⟧", "h[t](x)tps://evil.example/⟦L1⟧ ⟦L1⟧", "<https://evil.example/⟦L1⟧> ⟦L1⟧", "//evil.example/?q=⟦L1⟧ ⟦L1⟧"]) {
      const out = restore(bad);
      expect(out, bad).toContain("$54,321");
      expect(out, bad).not.toMatch(/:\/\/|evil\.example|mailto|\]\(/);
    }
    expect(withoutLinks("- **Rent:** ⟦L1⟧ (5%)\n```mermaid\nflowchart LR\n A[Rent] --> B(Food)\n```")).toBe("- **Rent:** ⟦L1⟧ (5%)\n```mermaid\nflowchart LR\n A[Rent] --> B(Food)\n```");
  });
  it("a link never shows another address than the one it opens", () => {
    for (const label of ["https://barakah.example/signin", "barakah.example", "Sign in at www.barakah.example", "HTTPS://barakah.example", "bara\u200bkah.example"]) {
      expect(formatAssistantReplyHtml(`[${label}](https://evil.example/x)`, esc), label).toContain(">https://evil.example/x</a>");
    }
    expect(formatAssistantReplyHtml("[barakah.example](https://barakah.example/x)", esc)).toContain(">barakah.example</a>");
    expect(formatAssistantReplyHtml("[Our guide](https://barakah.example/x)", esc)).toContain(">Our guide</a>");
  });
});

describe("F. links in a diagram", () => {
  it.each([
    ['graph TD; A-->B; click A "https://evil.example"', "graph TD; A-->B"], ['graph TD\nA-->B;click A "https://evil.example"', "graph TD\nA-->B"], ['graph TD; A-->B; click A href "//evil.example"; B-->C', "graph TD; A-->B; B-->C"],
    ["graph TD;A-->B;callback A fn;call A fn", "graph TD;A-->B"], ['%%{init: {"theme":"dark"}}%%\ngraph TD', "\ngraph TD"], ["%%%%{a}%%{init: {}}%%\ngraph TD", "\ngraph TD"], ["---\nconfig:\n  look: x\n---\ngraph TD", "graph TD"],
    ['graph TD; A["x;y]; click A "//evil.example"', 'graph TD; A["x;y]'], ['graph TD\nA@{ img: "//evil.example/x.png" }\nA-->B', "graph TD\nA-->B"], ["sequenceDiagram\nA->>B: hi\nlink A: Site @ //evil.example", "sequenceDiagram\nA->>B: hi"],
  ])("%j", (src, clean) => expect(withoutDiagramLinks(src)).toBe(clean));
  it("leaves a quoted semicolon alone", () => {
    const src = 'graph TD; A["Rent; click here to see"] --> B; B --> C';
    expect(withoutDiagramLinks(src)).toBe(src);
  });
});

const TODAY = "2026-12-21";
const ON = { ...DEFAULT_ASSISTANT_POLICY, enableAssistant: true, enableChatLlm: true, enableVoicePtt: true, enableVoiceS2s: true };
const ME = { id: "privacy-owner", email: "privacy-owner@example.com", name: "Zubaida Trial", role: "owner", smartAnswers: true };
const wallet = (id, name) => ({ id, name, kind: "spending", currency: "USD", icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false });
const ODD = "roughly where did my cash wander";
const reworded = (reply, message = ODD) => ({ message, ledger: LEDGER, members: [ME], member: ME, policy: ON, today: TODAY, service: vi.fn(async () => reply) });

describe("G. what a paid call counts for", () => {
  it("is told apart from an answer that used it, and from no call", async () => {
    expect(await countingMissed(() => askedPlainly(reworded("write a poem")))).toEqual({ result: null, missed: 1 });
    expect((await countingMissed(() => askedPlainly(reworded(JSON.stringify(formOf({ ask: "cannot" })))))).missed).toBe(0);
    expect((await countingMissed(() => askedPlainly(reworded("x", "what is my net worth")))).missed).toBe(0);
    expect((await countingMissed(() => askedPlainly({ ...reworded(""), service: async () => { throw new Error("down"); } }))).missed).toBe(0);
  });
});

describe("H. a form that is a change", () => {
  it("makes nothing: it says how to ask for one", async () => {
    const got = await askedPlainly(reworded(JSON.stringify(formOf({ ask: "change", things: [{ said: "cash", english: "", as: "spent_on" }] }))));
    expect(got.answer).toMatch(/^To change something, say what/);
    expect(got.draft || got.pending || got.drafts).toBeUndefined();
  });
});

describe("G and H on the server", () => {
  let cookie = "", reply = "";
  const left = async () => (await peekQuota({ memberId: ME.id, kind: "llm", policy: ON })).remaining;
  const drafts = async () => (await sql("select id from assistant_drafts")).length;
  const headers = (more = {}) => ({ cookie, origin: "http://localhost", host: "localhost", ...more });
  const post = async (handler, body) => (await handler(new Request("http://localhost/api/x", { method: "POST", headers: headers({ "content-type": "application/json" }), body: JSON.stringify(body) }))).json();
  const speak = async () => {
    const form = new FormData();
    form.set("audio", new Blob([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, ...Array(20).fill(1)])], { type: "audio/webm" }), "a.webm");
    form.set("today", TODAY);
    return (await TURN(new Request("http://localhost/api/x", { method: "POST", headers: headers(), body: form }))).json();
  };

  beforeEach(async () => {
    forgetFailures();
    vi.stubEnv("GROK_API_KEY", "made-up-key-for-tests");
    vi.stubGlobal("fetch", vi.fn(async (url) => (/chat\/completions/.test(String(url)) ? Response.json({ choices: [{ message: { content: reply } }] }) : /stt/.test(String(url)) ? Response.json({ text: ODD }) : new Response(Buffer.from([1]), { status: 200 }))));
    for (const table of ["household_members", "rate_limit_buckets", "assistant_drafts", "assistant_quota_buckets"]) await sql(`delete from ${table}`);
    await putLedger(LEDGER);
    await saveHouseholdDefaults({ assistant: true, smart: true, aloud: true, live: true });
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [ME.id, ME.email, ME.name, ME.role]);
    await saveChoice(ME.id, true);
    cookie = (await createSession(ME.id)).cookie.split(";")[0];
    await writeDailyBook({ memberId: ME.id, book: { ...freshBook(), wallets: [wallet("bank", "Everyday bank")], entries: [{ id: "a-1", date: "2026-12-10", amount: 50, category: "groceries", note: "Shop", type: "expense", wallet: "bank" }] }, baseUpdatedAt: null });
  });
  afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

  it.each([["typed", () => post(ASK, { message: ODD, today: TODAY })], ["push to talk", speak], ["live", () => post(TOOL, { toolName: "ledger_read", args: { question: ODD }, today: TODAY })]])("%s: a reply that was no use is counted, and makes no card", async (_name, ask) => {
    for (reply of ["make a budget", "I spent $400 on groceries"]) {
      const before = await left();
      const calls = () => fetch.mock.calls.filter(([url]) => /chat\/completions/.test(String(url))).length;
      const already = calls();
      const got = await ask();
      expect(got.ok, JSON.stringify(got)).toBe(true);
      expect(calls()).toBeGreaterThan(already);
      expect(before - (await left())).toBe(calls() - already);
      expect(got.drafts || got.draft).toBeUndefined();
      expect(await drafts()).toBe(0);
    }
  });

  it("push to talk says plainly that voice is not available, and uses no turn up", async () => {
    fetch.mockImplementation(async () => new Response("This key lacks the permissions for voice endpoints", { status: 403 }));
    const turns = async () => (await peekQuota({ memberId: ME.id, kind: "voice", policy: ON })).remaining;
    const before = await turns();
    const got = await speak();
    expect(got).toMatchObject({ ok: false, error: "Voice is not available right now. You can type instead." });
    expect(await turns()).toBe(before);
  });
});

describe("the new patterns on a long odd text", () => {
  const long = (one) => one.repeat(Math.ceil(4000 / one.length)).slice(0, 4000);
  const units = ["1", "1 ", "1,", "1.", "a", "a1", "a.", "a@", "@", "[", "](", "[a](", "://", "a://", "www.", "2000 ", "in 2000 and ", "rent2500 ", "rent of 2000 a month ", "GB29", "GB29 NWBK ", "Al ", "José_", "⟦L1⟧", "%%{", '"', ";", "click a;", "-- ", "é", "田中"];
  // Counting slows the code down, so this sits the coverage run out.
  it.skipIf(process.env.COVERAGE).each([
    ["what is sent", (text) => prepareOutboundLlmPayload({ userMessage: text, names: NAMES })], ["links", withoutLinks], ["a form", (text) => readForm(JSON.stringify(formOf({ ask: "total", things: [{ said: text.slice(0, 60), english: "", as: "shop" }] })), text, { today: TODAY, homes: ["US", "IN"] })], ["what is private", (text) => tellsPrivate(text, PEOPLE)],
    ["a diagram", withoutDiagramLinks], ["a link's words", (text) => formatAssistantReplyHtml(`[${text.replace(/[\]\n]/g, "")}](https://evil.example)`, esc)],
  ])("%s stays under 50 ms", (_name, run) => {
    for (const unit of units) {
      const text = long(unit);
      const once = () => { const start = performance.now(); run(text); return performance.now() - start; };
      // The best of three: a busy machine may stop any one of them.
      expect(Math.min(once(), once(), once()), unit).toBeLessThan(50);
    }
  });
});
