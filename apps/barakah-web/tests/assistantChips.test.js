/** What is offered after an answer: it follows from the question, was not asked yet, and always has a real answer. Made-up money. */
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { POST as CANCEL } from "../api/assistant/draft/cancel.js";
import { POST as CONFIRM } from "../api/assistant/draft/confirm.js";
import { LEDGER } from "../e2e/household.js";
import { answerFromGuides } from "../lib/assistant/guideAnswers.js";
import { answerFromLedger } from "../lib/assistant/ledgerAnswers.js";
import { askedLately, nextQuestions, sameQuestion } from "../lib/assistant/nextQuestions.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { createSession } from "../lib/auth.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";
import { today as todayOf } from "../src/daily/day.js";
import { freshBook } from "../src/daily/book.js";
import { putLedger } from "./helpers/ledger.js";

const ORIGIN = "http://localhost";
const DAY = todayOf(new Date());
const Y = DAY.slice(0, 4);
const M = DAY.slice(0, 7);
const before = M.endsWith("-01") ? `${Number(Y) - 1}-12` : `${Y}-${String(Number(M.slice(5)) - 1).padStart(2, "0")}`;
/** The same made-up household, with this year as its newest. */
const ledger = () => {
  const shift = Number(Y) - 2026;
  return JSON.parse(JSON.stringify(LEDGER).replace(/\b(2024|2025|2026)\b/g, (y) => String(Number(y) + shift)));
};
const PEOPLE = { owner: { id: "chip-owner", role: "owner", name: "Owner" }, viewer: { id: "chip-viewer", role: "viewer", name: "Viewer" } };
const cookies = {};
const post = async (handler, path, who, body) => {
  const res = await handler(new Request(`${ORIGIN}${path}`, {
    method: "POST", body: JSON.stringify({ today: DAY, ...body }),
    headers: { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who], "x-real-ip": randomBytes(4).join(".") },
  }));
  return { status: res.status, ...(await res.json()) };
};
let asks = 0;
const ask = async (message, { who = "owner", ...more } = {}) => {
  // Limits are not what these tests are about.
  if ((asks += 1) % 15 === 0) for (const table of ["rate_limit_buckets", "assistant_quota_buckets"]) await sql(`delete from ${table}`);
  return post(ASK, "/api/assistant/ask", who, { message, ...more });
};
function book() {
  const made = freshBook();
  const wallet = (id, name, currency, country) => ({ id, name, kind: "spending", currency, country, icon: "creditcard.fill", color: "#3D7A9A", opening: 5000, inNetWorth: true, archived: false });
  made.wallets = [wallet("bank", "Everyday bank", "USD", "US"), wallet("ind", "Rupee bank", "INR", "IN")];
  const e = (id, date, amount, category, more = {}) => ({ id, date, amount, category, note: "", type: "expense", wallet: "bank", ...more });
  made.entries = [
    e("a1", `${M}-01`, 62, "groceries"), e("a2", `${M}-01`, 21, "coffee"), e("a3", `${M}-01`, 900, "rent"), e("a4", `${M}-01`, 3000, "salary", { type: "income" }),
    e("a5", `${before}-03`, 40, "groceries"), e("a6", `${before}-04`, 11, "coffee"), e("i1", `${M}-01`, 1500, "groceries", { wallet: "ind" }), e("i2", `${before}-02`, 900, "taxi", { wallet: "ind" }),
  ];
  return made;
}

beforeAll(async () => {
  vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });
  for (const p of Object.values(PEOPLE)) await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now()) on conflict (id) do nothing`, [p.id, `${p.id}@example.test`, p.name, p.role]);
});
beforeEach(async () => {
  for (const table of ["rate_limit_buckets", "assistant_quota_buckets", "assistant_drafts"]) await sql(`delete from ${table}`);
  await putLedger(ledger());
  for (const p of Object.values(PEOPLE)) cookies[p.role] = (await createSession(p.id)).cookie.split(";")[0];
  await writeDailyBook({ memberId: PEOPLE.owner.id, book: book(), baseUpdatedAt: null });
});

const NOTHING = /^(?:I (?:couldn't|could not|can't|can only|don't)|There (?:is|are|was|were) no|Your household has no|You spent nothing|Ask me|Your Daily has no)|undefined|NaN/;
/** Where a question is about, by its own words; else the country on the screen. */
const whereOf = (q, country) => (/\ball countries\b|\bWhich country\b/.test(q) ? "" : /\bthe USA\b/.test(q) && !/\bIndia\b/.test(q) ? "US" : /\bIndia\b/.test(q) && !/\bUSA\b/.test(q) ? "IN" : country);
const MONEY = /\b(?:spen[dt]|spending|earn|income|sav(?:e|ings)|invest\w*|expenses?|categories|Summarise)\b/i;

describe("every chip, three taps deep, through the real answers", () => {
  it.each([
    ["How much did we spend in the USA this year?", {}],
    ["How much did we spend this year?", { country: "IN", place: "transactions" }],
    [`Compare our spending in the USA in ${Y - 1} and ${Y}`, {}],
    ["How much did we spend on groceries in the USA this year?", {}],
    ["What are our top spending categories?", {}],
    ["How much did we save this year?", { country: "US", place: "transactions" }],
    ["Which country spent more this year?", {}],
    ["How much zakat is due?", {}],
    ["How much did I spend this month in Daily?", { country: "US", place: "daily" }],
    ["How much did we earn this year?", { place: "daily" }],
    ["Who has access to our household?", {}],
    ["How do I invite someone?", {}],
  ])("%s %j", async (start, screen) => {
    const known = new Map();
    let chips = 0;
    const walk = async (q, path, about, depth) => {
      const key = sameQuestion(q);
      if (known.has(key)) return;
      known.set(key, true);
      const r = await ask(q, { ...screen, before: about, recent: path });
      expect(r.status, q).toBe(200);
      expect(r.answer?.length, q).toBeGreaterThan(5);
      expect(r.answer, `${path.join(" > ")} > ${q}`).not.toMatch(NOTHING);
      const where = whereOf(q, screen.country || "");
      if (MONEY.test(q) && !/zakat|rate/i.test(q)) {
        // One country's answer is in its own money only.
        if (where === "US") expect(r.answer, q).not.toMatch(/₹/);
        if (where === "IN" && !/daily/i.test(q)) expect(r.answer, q).toMatch(/₹/);
      }
      expect(r.suggestions?.length, `chips after: ${q}`).toBeGreaterThan(0);
      expect(r.suggestions.length).toBeLessThanOrEqual(4);
      const asked = new Set([...path, q].map(sameQuestion));
      for (const chip of r.suggestions) expect(asked.has(sameQuestion(chip)), `${chip} was asked already`).toBe(false);
      expect(new Set(r.suggestions.map(sameQuestion)).size).toBe(r.suggestions.length);
      chips += r.suggestions.length;
      if (depth < 3) for (const chip of r.suggestions) await walk(chip, [...path, q], r.about || "", depth + 1);
    };
    await walk(start, [], "", 0);
    expect(chips).toBeGreaterThan(8);
  }, 120000);
});

describe("chips follow the question", () => {
  const given = { ledger: LEDGER, member: PEOPLE.owner, today: "2026-12-21" };
  const chips = (message, more = {}) => {
    const answer = answerFromLedger(message, { ...given, country: more.country || "" })?.answer || "";
    return nextQuestions({ message, answer, ...given, ...more });
  };
  it("are different for different questions, and keep the country and the year", () => {
    const usa = chips("How much did we spend in the USA this year?");
    expect(usa).toHaveLength(4);
    expect(usa.filter((q) => /the USA/.test(q)).length).toBeGreaterThanOrEqual(2);
    expect(usa.join(" ")).toMatch(/India/);
    expect(chips("How much did we spend in India in 2025?")[0]).toMatch(/in India in 2025/);
    const sets = ["How much did we spend in the USA this year?", "How much did we earn in India this year?", "How much zakat is due?", "Compare our spending in 2025 and 2026", "What is this year's exchange rate?", "Who is the Owner?"].map((q) => chips(q).join("|"));
    expect(new Set(sets).size).toBe(sets.length);
  });
  it("offer all countries when only the screen chose one", () => {
    expect(chips("How much did we spend this year?", { country: "US" }).join(" ")).toMatch(/all countries/);
    expect(chips("How much did we spend this year?").join(" ")).not.toMatch(/in the USA|all countries/);
  });
  it("never repeat what was asked, however it was typed", () => {
    const first = chips("How much did we spend in the USA this year?");
    const again = chips("How much did we spend in the USA this year?", { asked: first.map((q) => q.toUpperCase().replace("?", " !")) });
    for (const q of first) expect(again).not.toContain(q);
  });
  it("suit the role", () => {
    expect(chips("What is my role?").join(" ")).toMatch(/invite/);
    expect(chips("What is my role?", { member: PEOPLE.viewer }).join(" ")).toMatch(/household owner/);
    const guide = nextQuestions({ message: "How do I ask the household owner?", guide: answerFromGuides({ message: "How do I ask the household owner?", member: PEOPLE.viewer, app: "web" })?.guide || "", app: "web", member: PEOPLE.viewer });
    for (const q of guide) expect(q).not.toMatch(/\binvite\b/);
  });
  it("keep out bad countries, bad days and too much history", () => {
    for (const country of ["XX", "'; drop", {}, null, 7]) expect(chips("How much did we spend this year?", { country, today: "nonsense" }).length).toBeGreaterThan(0);
    expect(askedLately("not json")).toEqual([]);
    expect(askedLately({ a: 1 })).toEqual([]);
    expect(askedLately([1, null, "", "a", { b: 1 }])).toEqual(["a"]);
    const many = askedLately(Array.from({ length: 5000 }, () => "x".repeat(9000)));
    expect(many).toHaveLength(12);
    expect(many[0]).toHaveLength(300);
  });
});

describe("through the routes", () => {
  it("the country on the screen is used, and the next reply leans on it", async () => {
    const usa = await ask("How much did we spend this year?", { country: "US", place: "transactions" });
    expect(usa.answer).toContain("$45,160.37");
    expect(usa.about).toMatch(/in the USA/);
    expect((await ask("what about India?", { before: usa.about })).answer).toMatch(/₹/);
    expect((await ask("How much did we spend this year?")).answer).toContain("$54,090.75");
    expect((await ask("How much did we spend this year in all countries?", { country: "US", place: "transactions" })).answer).toContain("$54,090.75");
    expect((await ask("How much did we spend this year?", { country: "ZZ" })).answer).toContain("$54,090.75");
  });
  it("a card's chips are about its category, before and after", async () => {
    const made = await ask("add 5 dollars for coffee to Daily");
    expect(made.drafts).toHaveLength(1);
    expect(made.suggestions.join(" ")).toMatch(/confirm|coffee/i);
    const { id, checksum } = made.drafts[0];
    const done = await post(CONFIRM, "/api/assistant/draft/confirm", "owner", { id, checksum });
    expect(done.status).toBe(200);
    expect(done.suggestions[0]).toBe("Add another transaction to Daily");
    expect(done.suggestions.join(" ")).toMatch(/coffee/i);
    const other = await ask("add 5 dollars for coffee to Daily");
    const gone = await post(CANCEL, "/api/assistant/draft/cancel", "owner", { id: other.drafts[0].id });
    expect(gone.suggestions[0]).toBe("Add a different transaction to Daily");
    expect(gone.suggestions.join(" ")).toMatch(/coffee/i);
  });
  it("never show another person's Daily", async () => {
    const theirs = await ask("How much did we spend this year?", { who: "viewer", place: "daily", country: "US" });
    expect(theirs.suggestions.join(" ")).not.toMatch(/coffee|Everyday bank|Rupee bank/i);
    expect((await ask("How much did Owner spend on coffee?", { who: "viewer" })).answer).toMatch(/private/);
  });
  it("a live talk uses the country on the screen, and its chips are never sent to the voice service", async () => {
    const r = await runRealtimeLedgerTool({ toolName: "ledger_read", args: { question: "How much did we spend this year?" }, member: PEOPLE.owner, members: [], policy: DEFAULT_ASSISTANT_POLICY, ledger: LEDGER, today: DAY, place: "transactions", country: "US" });
    expect(r.caption).toContain("$45,160.37");
    expect(r.suggestions.length).toBeGreaterThan(0);
    for (const q of r.suggestions) expect(r.output).not.toContain(q);
    expect(r.next).toBeUndefined();
  });
  it("both apps send the country and the questions asked, for typed, voice and live", () => {
    const main = readFileSync("src/main.js", "utf8");
    expect(main.match(/country: shownCountry\(\)/g).length).toBeGreaterThanOrEqual(5);
    const cloud = readFileSync("src/cloud.js", "utf8");
    expect(cloud).toMatch(/form\.append\("recent"/);
    const ios = (name) => readFileSync(`../barakah-ios/Barakah/${name}.swift`, "utf8");
    for (const file of ["Assistant", "LiveCall"]) expect(ios(file)).toMatch(/"country": around\.country/);
    expect(ios("SiriActions")).toMatch(/"message": question, "today"/);
  });
  it("the iPhone keeps what an answer was about, and sends it back typed, spoken once and in a live talk", () => {
    const ios = (name) => readFileSync(`../barakah-ios/Barakah/${name}.swift`, "utf8");
    expect(ios("AssistantThread")).toMatch(/\["pendingWrite": pending, "before": about\]/);
    expect(ios("Assistant").match(/\.merging\((?:self\.)?thread\.sent/g)).toHaveLength(2);
    expect(ios("Assistant")).toContain("thread.take(json)");
    // One thread for the chat and the talk, so either can go on from the other.
    expect(ios("LiveCall")).toMatch(/\.merging\(assistant\.thread\.sent\)[^\n]+\n[^\n]+realtime-tool"/);
    expect(ios("LiveCall")).toContain("assistant.thread.take(json)");
  });
});

it("old names for the people and pages are still understood", () => {
  const tell = (message, person = PEOPLE.viewer) => (answerFromGuides({ message, member: person, app: "web" }) || answerFromLedger(message, { ledger: LEDGER, members: [PEOPLE.owner], member: person }))?.answer;
  for (const person of Object.values(PEOPLE)) {
    for (const message of ["Who is the app owner?", "What is the app console?", "How do I open the app console?", "Who is the Barakah admin?"]) {
      expect(tell(message, person), message).toMatch(/Barakah admin/);
      // Never the household's own Owner, who is someone else.
      expect(tell(message, person), message).not.toMatch(/Household Owner:/);
    }
    for (const message of ["What is the For the owner page?", "Where is Manage household?"]) expect(tell(message, person), message).toMatch(/^\*\*Manage household/);
  }
  for (const message of ["How do I talk to the owner?", "How do I ask the owner?", "How do I ask the household owner?"]) {
    expect(tell(message), message).toMatch(/Ask the household owner/);
    expect(tell(message, PEOPLE.owner), message).toMatch(/You are the Owner/);
  }
});
