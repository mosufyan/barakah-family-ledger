import { beforeAll, describe, expect, it, vi } from "vitest";
import { sql } from "../lib/db.js";
import { confirmAssistantWriteDraft } from "../lib/assistant/draftFlow.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { runRealtimeLedgerTool } from "../lib/assistant/voiceRealtime.js";
import { runVoiceTurn } from "../lib/assistant/voiceTurn.js";
import { digitsFromSpokenNumbers, parseWriteRequest } from "../lib/assistant/writeParse.js";
import { isTypo } from "../lib/assistant/typo.js";
import { handleWriteRequest } from "../lib/assistant/writeRequest.js";
import { intentWithEdits } from "../src/assistant/confirmCard.js";
import { emptyYear } from "../src/seed.js";
import { putLedger, savedLedger } from "./helpers/ledger.js";

const policy = DEFAULT_ASSISTANT_POLICY;
const owner = { id: "own-write", role: "owner" };
const row = (id, label, amount, category = "other") => ({ id, label, amount, category });

function ledger() {
  return {
    activeYear: "2026",
    years: {
      2025: { ...emptyYear(2025), items: [row("old", "Gym", 900)] },
      2026: {
        ...emptyYear(2026),
        items: [row("tea1", "Tea", 12), row("tea2", "Tea", 40), row("fees", "School fees", 186000, "education")],
        usaItems: [row("rent", "Rent", 900, "housing"), row("net", "Netflix", 15, "subscriptions")],
        usaIncome: [row("sal", "Salary", 4000, "salary")],
      },
    },
  };
}

async function seed() {
  await putLedger(ledger());
  await sql(
    `insert into household_members (id, email, name, password_hash, role)
     values ($1, $2, $3, 'x', 'owner') on conflict (id) do nothing`,
    [owner.id, "own-write@test.local", "Owner"]
  );
}
const saved = async () => (await savedLedger()).years["2026"];
const ask = (message, more = {}) => handleWriteRequest({ message, ledger: ledger(), member: owner, policy, ...more });
const confirm = (draft) =>
  confirmAssistantWriteDraft({ member: owner, policy, id: draft.id, checksum: draft.checksum });

describe("spoken numbers", () => {
  it.each([
    ["two thousand five hundred rupees", "2500 rupees"],
    ["five hundred and fifty rupees", "550 rupees"],
    ["twenty-five dollars", "25 dollars"],
    ["1.5 lakh", "150000"],
    ["₹5k", "₹5000"],
    ["two lakh fifty thousand", "250000"],
    ["a hundred dollars", "100 dollars"],
    ["1,23,456.78 rupees", "123456.78 rupees"],
    ["the one for 200", "the one for 200"],
    ["five dollars", "5 dollars"],
  ])("%s", (said, want) => {
    expect(digitsFromSpokenNumbers(said)).toBe(want);
  });

  it.each([
    ["a 25k car", "a 25000 car"],
    ["25k", "25000"],
    ["A 2.5k laptop", "A 2500 laptop"],
    ["2.5k", "2500"],
    ["an 8k phone", "an 8000 phone"],
    ["a $25k car", "a $25000 car"],
    ["1.2m", "1200000"],
    ["a 1.2m house", "a 1200000 house"],
    ["$1.2m", "$1200000"],
    ["paid $1.2m for it", "paid $1200000 for it"],
    ["five k", "5000"],
    ["a five k loan", "a 5000 loan"],
    ["3 lakh", "300000"],
    ["a 3 lakh car", "a 300000 car"],
    ["1 crore", "10000000"],
    ["a 1 crore house", "a 10000000 house"],
    ["a 25 thousand car", "a 25000 car"],
    ["a house and a 25k car", "a house and a 25000 car"],
    ["a twenty-five thousand car", "a 25000 car"],
    ["An 1.5 lakh bike and a 40k phone", "An 150000 bike and a 40000 phone"],
  ])("reads the short amount in %s", (said, want) => {
    expect(digitsFromSpokenNumbers(said)).toBe(want);
  });

  it.each([
    ["a 10-15k car", "a 00 car"],
    ["a couple of thousand", "00"],
    ["half a lakh", "50000"],
    ["a lakh", "100000"],
    ["a 1.2m cable", "a 1.2m cable"],
    ["a 5m rope", "a 5m rope"],
    ["my 401k", "my 401k"],
    ["a 5 star hotel", "a 5 star hotel"],
  ])("does not guess at %s", (said, want) => {
    expect(digitsFromSpokenNumbers(said)).toBe(want);
  });

  it("adds a 25k car as 25,000", () => {
    expect(parseWriteRequest("add a 25k car to my USA expenses").amount).toBe(25000);
    expect(parseWriteRequest("I bought a 3 lakh car").amount).toBe(300000);
  });
});

describe("plain-language requests", () => {
  beforeAll(seed);

  it.each([
    ["Add 500 rupees for groceries", "expense", "Groceries", 500],
    ["Can you please add a transaction of five hundred rupees for groceries?", "expense", "Groceries", 500],
    ["I spent 45 dollars on dinner with friends", "usa-expense", "Dinner with friends", 45],
    ["Add India grocery expense 500 INR", "expense", "Grocery", 500],
    ["Add USA salary income 2000 USD", "usa-income", "Salary", 2000],
    ["log $19.99 for Spotify", "usa-expense", "Spotify", 19.99],
    ["Add a new expense, petrol, 2000 rupees.", "expense", "Petrol", 2000],
    ["add an expense of 1.5 lakh for school fees", "expense", "School fees", 150000],
    ["I received 300 dollars cashback", "usa-income", "Cashback", 300],
    ["add 5000 rupees mutual fund investment", "india-invest", "Mutual fund", 5000],
    ["add $500 to my 401k", "usa-invest", "401k", 500],
    ["Add flight to India 700 dollars", "usa-expense", "Flight to India", 700],
    ["Okay, add two thousand rupees for electricity in India", "expense", "Electricity", 2000],
    ["add a fixed cost of 70 dollars for internet", "usa-fixed", "Internet", 70],
  ])("%s", async (message, kind, label, amount) => {
    const res = await ask(message);
    expect(res?.draft?.intent, res?.answer).toMatchObject({
      action: "txn_add", kind, yearId: "2026", payload: { label, amount },
    });
    expect(res.answer).toMatch(/tap Confirm/);
  });

  it("uses the category and year that were named", async () => {
    const res = await ask("add 800 rupees for shoes under shopping in 2025");
    expect(res.draft.intent).toMatchObject({ yearId: "2025", payload: { label: "Shoes", category: "shopping" } });
  });

  it.each([
    ["delete the Netflix transaction", "txn_delete", "usa-expense", { id: "net" }],
    ["remove tea for 40 rupees", "txn_delete", "expense", { id: "tea2" }],
    ["delete gym from 2025", "txn_delete", "expense", { id: "old" }],
    ["change Netflix to 20 dollars", "txn_edit", "usa-expense", { id: "net", amount: 20 }],
    ["Update the amount of school fees to 2 lakh", "txn_edit", "expense", { id: "fees", amount: 200000 }],
    ["change the tea amount from 12 to 15", "txn_edit", "expense", { id: "tea1", amount: 15 }],
    ["rename Netflix to Netflix family plan", "txn_edit", "usa-expense", { id: "net", label: "Netflix family plan" }],
    ["change the category of school fees to family support", "txn_edit", "expense", { id: "fees", category: "family" }],
  ])("%s", async (message, action, kind, payload) => {
    const res = await ask(message);
    expect(res?.draft?.intent, res?.answer).toMatchObject({ action, kind, payload });
  });

  it.each([
    "How do I add a transaction?", "What did I spend on groceries?", "Show my top categories",
    "Add up my expenses", "Who can delete transactions?", "Summarize this year", "hello",
    "delete this chat", "I got a question about zakat", "Set me a reminder", "make a chart of expenses",
  ])("leaves questions alone: %s", async (message) => {
    expect(await ask(message)).toBeNull();
  });

  it("asks for what is missing, then uses the short answer", async () => {
    const money = await ask("add 50 for coffee");
    expect(money.draft).toBeUndefined();
    expect(money.answer).toMatch(/rupees.*dollars/);
    const done = await ask("dollars", { pending: money.pending });
    expect(done.draft.intent).toMatchObject({ kind: "usa-expense", payload: { label: "Coffee", amount: 50 } });

    const which = await ask("delete tea");
    expect(which.answer).toMatch(/found 2/);
    expect((await ask("the one for 40", { pending: which.pending })).draft.intent.payload.id).toBe("tea2");
    expect(await ask("what is zakat?", { pending: which.pending })).toBeNull();
  });

  it("says what is wrong instead of blaming permissions", async () => {
    expect((await ask("delete the yacht")).answer).toMatch(/couldn't find “yacht”/);
    expect((await ask("add 500 rupees for tea in 2019")).answer).toMatch(/no 2019/);
    expect((await ask("add year 2031")).answer).toMatch(/their own page/);
  });

  it("names permission only when that is the reason", async () => {
    const editor = await ask("delete Netflix", { member: { id: "e", role: "editor" } });
    expect(editor.answer).toMatch(/can't delete/);
    const viewer = await ask("add 500 rupees for tea", { member: { id: "v", role: "viewer" } });
    expect(viewer.answer).toMatch(/not change it/);
    expect(viewer.draft).toBeUndefined();
  });

  it("is read by Barakah alone: no words of a change go to an AI service, in any language", async () => {
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    vi.stubEnv("GROK_API_KEY", "made-up-key-for-tests");
    const yes = { member: { ...owner, smartAnswers: true }, policy: { ...policy, enableChatLlm: true } };
    for (const said of ["किराना के लिए 500 रुपये जोड़ो", "أضف خمسة وعشرين درهم للشاي", "add 500 rupees for tea", "delete Netflix"]) await ask(said, yes);
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    expect(fetched).not.toHaveBeenCalled();
  });

  it.each([
    ["Add 7 dollars for coffee to USA expenses", "coffee", "usa"],
    ["Add 500 rupees for milk to my India fixed expenses", "milk", "india"],
    ["Add 300 dollars for flight to India to USA expenses", "flight to India", "usa"],
    ["add 900 dollars flight to India", "flight to India", "usa"],
  ])("keeps the list's name out of the description: %s", (message, description, country) => {
    expect(parseWriteRequest(message)).toMatchObject({ description, country });
  });

  it("parses without a ledger", () => {
    expect(parseWriteRequest("")).toBeNull();
  });
});

describe("all three assistants save only after Confirm", () => {
  it("text: add, correct on the card, confirm, edit, delete", async () => {
    await seed();
    const added = await ask("add 500 rupees for groceries");
    expect((await saved()).items).toHaveLength(3);
    expect(added.draft.details.form.map((f) => [f.name, f.value])).toEqual([
      ["label", "Groceries"], ["amount", 500], ["kind", "expense"], ["category", "groceries"],
    ]);
    const corrected = intentWithEdits(added.draft, { amount: "650", kind: "usa-expense", category: "shopping" });
    expect(corrected).toMatchObject({ kind: "usa-expense", payload: { label: "Groceries", amount: 650, category: "shopping" } });

    expect((await confirm(added.draft)).ok).toBe(true);
    expect((await saved()).items.at(-1)).toMatchObject({ label: "Groceries", amount: 500 });

    const edited = await ask("change rent to 950 dollars");
    expect(edited.draft.details.rows[1]).toEqual({ label: "Amount", value: "$950", was: "$900" });
    expect((await confirm(edited.draft)).ok).toBe(true);
    // An edit to the amount leaves the category alone.
    expect((await saved()).usaItems[0]).toMatchObject({ amount: 950, category: ledger().years[2026].usaItems[0].category });

    const deleted = await ask("delete Netflix");
    expect(deleted.draft.details.form).toBeUndefined();
    expect((await confirm(deleted.draft)).ok).toBe(true);
    expect((await saved()).usaItems.map((r) => r.id)).toEqual(["rent"]);
  });

  it("push-to-talk: an owner's spoken request becomes a card", async () => {
    await seed();
    const stt = vi.fn(async () => Response.json({ text: "Add two thousand rupees for petrol." }));
    const turn = await runVoiceTurn({
      audio: Buffer.from("x"), mimeType: "audio/webm", ledger: ledger(), policy, member: owner,
      enableCloudTts: false, grokApiKey: "grok_api_key_ok", stt: { apiKey: "grok_api_key_ok", fetchImpl: stt },
    });
    expect(turn.ok).toBe(true);
    expect((await confirm(turn.draft)).ok).toBe(true);
    expect((await saved()).items.at(-1)).toMatchObject({ label: "Petrol", amount: 2000 });
  });

  it("live call: works from structured details and from words alone", async () => {
    await seed();
    const call = (args) =>
      runRealtimeLedgerTool({ toolName: "ledger_propose_write", args, member: owner, policy, ledger: ledger() });
    const full = await call({
      message: "put in 500 for groceries", action: "add", amount: 500, country: "india", description: "groceries",
    });
    expect(full.draft.intent.payload).toMatchObject({ label: "Groceries", amount: 500 });
    expect((await confirm(full.draft)).ok).toBe(true);
    expect((await saved()).items.at(-1).label).toBe("Groceries");

    expect((await call({ message: "add 500 rupees for groceries" })).draft).toBeTruthy();
    expect((await call({ message: "remove it", action: "delete", description: "Netflix" })).draft.intent.payload.id).toBe("net");
    expect((await call({ message: "make rent 950", action: "edit", description: "rent", amount: 950 })).draft).toBeTruthy();
    const vague = await call({ message: "add 500 for groceries", action: "add", amount: 500, description: "groceries" });
    expect(vague.output).toMatch(/rupees.*dollars/);
    expect(vague.output).not.toMatch(/permission/i);
  });
});

describe("what was invested", () => {
  it.each([
    ["Invested 5000 rupees in mutual funds, add it as an investment", 5000, /^mutual funds$/i],
    ["I invested 300 dollars in 401k", 300, /401k/i],
    ["Invested 40 dollars in save that tree fund", 40, /^save that tree fund$/i],
  ])("%s", (said, amount, name) => {
    const got = parseWriteRequest(said);
    expect(got).toMatchObject({ action: "add", type: "investment", amount });
    expect(got.description || got.label).toMatch(name);
  });
});

describe("a slip in the name of an entry", () => {
  beforeAll(seed);
  it.each(["Change netflx to 18 dollars", "Change Netlfix to 18 dollars"])("%s means Netflix", async (said) => {
    const got = await ask(said);
    expect(got.draft.intent ?? got.draft).toMatchObject({ payload: { id: "net", amount: 18 } });
    expect(JSON.stringify(got.draft)).toContain("Netflix");
  });
  it.each([["tea", "sea"], ["rent", "rant"], ["salary", "celery"], ["school", "spool"], ["groceries", "gas"], ["20245", "20246"]])("keeps %s and %s apart", (a, b) => {
    expect(isTypo(a, b)).toBe(false);
  });
});
