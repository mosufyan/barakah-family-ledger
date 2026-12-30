import { randomBytes } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { LEDGER } from "../e2e/household.js";
import { readFollowUp, withoutEach } from "../lib/assistant/followUp.js";
import { readDetails } from "../lib/assistant/dailyWords.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { buildLedgerVoiceInstructions, runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { createSession } from "../lib/auth.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { freshBook } from "../src/daily/book.js";
import { putLedger } from "./helpers/ledger.js";

const TODAY = "2026-12-21";
const Q = "How much did we spend on groceries in December?";
const entry = (id, date, amount, category, note = "") => ({ id, date, amount, category, note, type: "expense", wallet: "bank" });
function book() {
  const made = freshBook();
  made.wallets = [{ id: "bank", name: "Everyday bank", kind: "spending", currency: "USD", icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false }];
  made.entries = [
    entry("shop-0", "2026-11-09", 40, "groceries", "Corner shop"), entry("shop-1", "2026-12-04", 62, "groceries"), entry("shop-2", "2026-12-13", 65, "groceries", "Weekly **shop**"),
    entry("coffee-1", "2026-12-19", 6, "coffee"), entry("dinner-1", "2026-12-14", 52, "restaurant", "Dinner out"),
  ];
  return made;
}

describe("what a short reply leans on", () => {
  it.each(["yes", "Yes please", "yeah, go ahead", "ok", "sure", "drill down", "yes, break it down", "show me the details", "Show each transaction", "can you give me more details on that?"])("%s asks for what is behind the last answer", (message) => {
    expect(readFollowUp({ message, before: Q })).toEqual({ question: Q, details: true });
  });
  it("another time keeps the subject", () => {
    expect(readFollowUp({ message: "what about November?", before: Q }).question).toBe("How much did we spend on groceries in November?");
    expect(readFollowUp({ message: "and last month", before: Q }).question).toBe("How much did we spend on groceries last month?");
    expect(readFollowUp({ message: "how about 2025?", before: "How much did we spend on groceries?" }).question).toBe("How much did we spend on groceries in 2025?");
  });
  it("leaves everything else, and an unfinished change, alone", () => {
    for (const message of ["How much zakat is due?", "add 5 dollars for coffee", "yesterday I spent 5 dollars on tea", "what about gold?", "no"]) expect(readFollowUp({ message, before: Q }), message).toEqual({ question: message, details: false });
    expect(readFollowUp({ message: "yes", before: Q, pending: "add groceries" })).toEqual({ question: "yes", details: false });
    expect(readFollowUp({ message: "yes" })).toEqual({ question: "yes", details: false });
    expect(readFollowUp({ message: "yes", before: { $ne: 1 } })).toEqual({ question: "yes", details: false });
    expect(readFollowUp({ message: "yes", before: "x".repeat(9000) }).question).toHaveLength(500);
  });
  it("keeps what and when out of the asking words", () => expect(withoutEach("Show each groceries transaction in December 2026")).toMatch(/^Show groceries in December 2026$/));
  it.skipIf(process.env.COVERAGE)("stays quick on long, odd text", () => {
    const began = performance.now();
    for (const text of ["yes ".repeat(1000), "each the my ".repeat(300), "what about ".repeat(300), "in detail ".repeat(400)]) { readFollowUp({ message: text, before: Q }); withoutEach(text); }
    expect(performance.now() - began).toBeLessThan(500);
  });
});

describe("what is behind a total", () => {
  const read = (text, more = {}) => readDetails(text, { book: book(), today: TODAY, rate: 85, ...more });
  it("lists that month's transactions, newest first, and they add up", () => {
    const { message } = read(Q);
    expect(message).toContain("2 transactions in your Daily");
    expect(message.indexOf("Dec 13")).toBeLessThan(message.indexOf("Dec 4"));
    expect(message).toContain("- **Total:** $127.00");
    // A note cannot break the list's own marks.
    expect(message).toContain("- **Weekly shop, ");
  });
  it("means the whole year in Family when no time was said", () => expect(read("How much did we spend on groceries?", { year: "2026" }).message).toContain("$167.00"));
  it("shows every category when nothing was named", () => expect(read("how much did I spend in December").message).toMatch(/by category:[\s\S]*Total:\*\* \$185\.00/));
  it("is nothing when there is nothing", () => expect(read("How much did we spend on toys in December?")).toBeNull());
});

describe("through the real answers", () => {
  const ORIGIN = "http://localhost";
  const people = { owner: { id: "fu-owner", role: "owner", name: "owner" }, other: { id: "fu-other", role: "viewer", name: "other" } };
  const cookies = {};
  const ask = async (who, message, before) => {
    const res = await ASK(new Request(`${ORIGIN}/api/assistant/ask`, {
      method: "POST", body: JSON.stringify({ message, before, today: TODAY }),
      headers: { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who], "x-real-ip": randomBytes(4).toString("hex") },
    }));
    return res.json();
  };
  beforeEach(async () => {
    for (const table of ["household_members", "rate_limit_buckets", "assistant_audit", "assistant_drafts"]) await sql(`delete from ${table}`);
    await putLedger(LEDGER);
    for (const [name, { id, role }] of Object.entries(people)) {
      await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [id, `${id}@test.local`, name, role]);
      cookies[name] = (await createSession(id)).cookie.split(";")[0];
    }
    await writeDailyBook({ memberId: people.owner.id, book: book(), baseUpdatedAt: null });
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error("Daily must never leave the server"); }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("a yes shows the transactions, not the same total again", async () => {
    const first = await ask("owner", Q);
    expect(first.about).toBe(Q);
    const second = await ask("owner", "yes", first.about);
    expect(second.answer).toContain("2 transactions in your Daily");
    const third = await ask("owner", "what about November?", second.about);
    expect(third.about).toBe("How much did we spend on groceries in November?");
    const fourth = await ask("owner", "break it down", third.about);
    expect(fourth.answer).toContain("Corner shop");
    expect(fourth.answer).not.toContain("Dec 13");
  });
  it("never shows one person another's transactions", async () => {
    const said = await ask("other", "yes", Q);
    expect(said.answer).toContain("Family keeps one total a month");
    expect(said.answer).not.toMatch(/Weekly|Corner|Dec 13/);
  });
  it("a yes to zakat breaks the wealth down", async () => expect((await ask("owner", "yes", "How much zakat is due?")).answer).toMatch(/zakat/i));
  it("a live talk hears only that they are on the screen", async () => {
    const got = await runRealtimeLedgerTool({ toolName: "ledger_read", args: { question: "Show each groceries transaction in December 2026" }, member: people.owner, policy: DEFAULT_ASSISTANT_POLICY, ledger: LEDGER, members: Object.values(people), today: TODAY });
    expect(got.caption).toContain("Dec 13");
    expect(got.output).not.toMatch(/\d/);
    expect(buildLedgerVoiceInstructions("", { daily: true })).toContain("never repeat a total");
  });
});
