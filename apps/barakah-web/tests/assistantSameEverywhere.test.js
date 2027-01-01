/**
 * Typed, held to talk, or said in a live call: the same words from the same person get the same answer, the same card and
 * the same refusal. About 150 made-up questions and changes go through all three real routes, for each role, and nothing
 * private is in what is spoken or sent to the voice service. The voice service here is made up too: it "hears" the words it is given.
 */
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { POST as TOOL } from "../api/assistant/voice/realtime-tool.js";
import { POST as TURN } from "../api/assistant/voice/turn.js";
import { VIEWER_WRITE_MESSAGE } from "../lib/assistant/permissions.js";
import { tellsPrivate } from "../lib/assistant/voicePrivate.js";
import { createSession } from "../lib/auth.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { saveHouseholdDefaults } from "../lib/householdControls.js";
import { writeRiskForIntent } from "../src/assistant/confirmCard.js";
import { barakahAsks, dailySums, freshBook } from "../src/daily/book.js";
import { applyDailySend } from "../src/daily/send.js";
import { fixedRates, setListFor } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { putLedger } from "./helpers/ledger.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1, INR: 85 }), monthRates: async () => ({}) }));

const ORIGIN = "http://localhost", TODAY = "2026-12-31";
const ROLES = ["owner", "editor", "contributor", "viewer"];
const NAMES = { owner: "Zubaida Trial", editor: "Imran Trial", contributor: "Hafsa Trial", viewer: "Yunus Trial" };
const PEOPLE = ROLES.map((role) => ({ id: `same-${role}`, role, name: NAMES[role], email: `same-${role}@example.test` }));
/** What only the member's own screen may show, whoever says it. */
const PRIVATE = /Zubaida|Imran|Hafsa|Yunus|HDFC|City checking|Ally|Index fund|Gold\b|India cash|Costco|Kirana|Shell|Netflix|Salary|example\.test|[₹$]|\d{2,}/;

const wallet = (id, name, kind, opening, more = {}) => ({ id, name, kind, currency: "USD", country: "US", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false, ...more });
const RUPEES = { currency: "INR", country: "IN" };
function madeUp() {
  const b = freshBook();
  b.wallets = [
    wallet("bank", "City checking", "spending", 20000), wallet("sav", "Ally savings", "savings", 4000), wallet("hdfc", "HDFC account", "spending", 250000, RUPEES),
    wallet("inc", "India cash", "cash", 0, RUPEES), wallet("index", "Index fund", "investing", 1000, { invest: "etf" }), wallet("gold", "Gold", "investing", 5000, { invest: "gold" }),
  ];
  let n = 0;
  const e = (date, amount, category, note, more = {}) => b.entries.push({ id: `e${(n += 1)}`, date, amount, category, note, type: "expense", wallet: "bank", ...more });
  for (const y of [2025, 2026]) for (let i = 1; i <= 12; i += 1) {
    const day = (d) => `${y}-${String(i).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    e(day(1), 4000, "salary", "Salary", { type: "income" });
    e(day(1), 1000, "rent", "Rent");
    e(day(4), 8500, "income", "India flat rent", { type: "income", wallet: "hdfc" });
    e(day(8), 850, "groceries", "Kirana", { wallet: "hdfc" });
    e(day(10), y === 2026 ? 400 : 300, "groceries", "Costco");
    e(day(14), i === 3 && y === 2026 ? 200 : 100, "restaurant", "Dinner");
    e(day(20), 60, "fuel", "Shell");
  }
  b.bills = [{ id: "b1", type: "expense", category: "subscriptions", amount: 10, note: "Netflix", wallet: "bank", repeats: "month", start: "2025-01-03", next: "2027-01-03" }];
  b.settings.countries = ["US", "IN"];
  b.settings.wallet = "bank";
  return b;
}
function ledger() {
  const state = normalizeState({ activeYear: "2026", onboardingDone: true, homes: ["US", "IN"], years: Object.fromEntries(["2025", "2026"].map((id) => [id, { id, label: id, summary: { fxRate: 85 } }])) });
  setListFor(state.years["2026"], "US", "fixed", [{ id: "f1", label: "Mortgage", amount: 1200, category: "rent" }]);
  const book = madeUp(), asks = barakahAsks(book, dailySums(book, { USD: 1, INR: 85, months: {}, years: fixedRates(state, 2026) }, TODAY));
  expect(applyDailySend(state, { auto: true, asks: asks.map((a) => ({ ...a, member: "same-owner", owner: true })) }).ok).toBe(true);
  return state;
}

const QUESTIONS = `how much did I spend this month
how much did I spend last month
what did I earn this year
what did I spend on groceries this year
how much did we spend on groceries this year
how much did we spend in 2026
how much did we earn in 2026
compare 2025 and 2026
did we spend more this year than last year
what are our fixed costs
what were my biggest expenses this month
show my latest transactions
my top 5 categories
what is my net worth
how much is in my savings
what is my HDFC balance
how much gold do I have
what is left in my budget this month
what bills are coming up
how much do I owe
does anyone owe me money
how much zakat is due
what is the nisab
how much did we give to charity this year
spending from june 1 to june 15
sum up our groceries from 1 to 15 June
add up my spending from 1 to 15 June
groceries june 1 to june 15
compare 1 to 15 june with 1 to 15 july
how much did we spend in the first two weeks of june
how much did I spend on Dec 10
what did I spend yesterday
how much did we spend during ramadan
did spending go up in Ramadan
did our groceries go up in ramadan
how have my investments grown
how much did my index fund grow this year
how much have I invested this year
what did I earn from the India flat this year
did we get the rent from the india flat in november
how much did I spend at Costco
how much did we spend at Costco this year
which month did I spend the most
what do I spend a month on average
how much do I spend on fuel each month
is my eating out getting worse
is our eating out getting worse
what if we halved eating out
how many months would my savings last
how can I save more
suggest a budget
how much can I save by next year
how much would 200 a month be in 10 years at 5%
how much will I have by next year
save 10000 in 2 years
how much did I spend in India this year
how much did I spend in the USA this year
groceries us vs india
what is the exchange rate
convert 100 dollars to rupees
how much did we spend per person
is groceries tax deductible
average grocery trip cost
asdfghjkl
how much did Imran spend
what does Hafsa earn
how much did John spend
who paid for the groceries
summary of 2026
how are we doing
hello
thank you
who are you
what can you do
how do I add a wallet
how do I invite someone
how do I share my daily
what can a contributor do
what can a viewer do
where do I change my password
how do I delete my account
how do I add a bill
how does zakat work
what is Family
what is the weather today
write me a poem
who won the match
what was my highest fuel bill
how much fuel in march 2026
how much did I save this year
what percentage of my income do I save
how much did I spend on weekends this month
my income in 2025
total spent on restaurants in 2025
did I pay the rent this month
when did I last go to Costco
what subscriptions do I have`.split("\n");

const CHANGES = `add 12 dollars for coffee
add 40 dollars for groceries to daily
add coffee
spent 20 on lunch yesterday
i paid 45 for petrol
just spent 30 dollars at target
got 500 from uncle tariq
income 500 in savings
received 200 as a gift
add income of 4000 dollars for salary
add 500 rupees for groceries
add 500 for groceries in india
20 lunch usa
taxi 18 and parking 6
bought gold for 500
bought shares for 500
bought gold earrings for 300
bought a phone for 700
my gold is now worth 6000
set the value of my gold to 6000
lent bilal 200
lent 200 to bilal
transfer 10k from hdfc to cash india
shift 10k from hdfc to cash india
move 200 from city checking to savings
send 200 from city checking to ally savings
put 300 in savings
invested 1000 in the index fund
please shift 500 around
delete my last transaction
delete the last costco
delete costco from december
delete everything
delete all my transactions
clear everything
change the last costco to 210
change the last dinner to 15 dollars
change dinner to 20
undo that
set grocery budget to 90
set grocery budget to 90 dollars in the usa
add 1200 mortgage to fixed costs in family
delete the mortgage from fixed costs
change the mortgage to 1300
invite sara@example.test as a viewer
make Hafsa an editor
remove Yunus
set the exchange rate to 90
freeze the exchange rate
add a year 2027
restore my backup
reset the ledger
add a category called Pets
add a wallet called Travel
download a backup`.split("\n");
const LINES = [...QUESTIONS.map((text) => [text, "ledger_read"]), ...CHANGES.map((text) => [text, "ledger_propose_write"])];

/** What the live route adds for the voice service, the same every time. */
const NOTE = /\s*Exact amounts stay on the member's screen\.[^]*$/;
const cookies = {};
let words = "", sent = [];
const from = () => ({ origin: ORIGIN, host: "localhost", "x-real-ip": randomBytes(4).join(".") });
async function post(route, who, body) {
  const res = await route(new Request(`${ORIGIN}/api/x`, { method: "POST", headers: { ...from(), cookie: cookies[who], "content-type": "application/json" }, body: JSON.stringify({ today: TODAY, place: "dashboard", ...body }) }));
  const got = await res.json();
  expect(res.status, JSON.stringify(got)).toBe(200);
  return got;
}
const typed = (who, message, more = {}) => post(ASK, who, { message, ...more });
const live = (who, toolName, args, more = {}) => post(TOOL, who, { toolName, args, ...more });
async function talk(who, message, more = {}) {
  words = message;
  const form = new FormData();
  form.set("audio", new Blob([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, ...Array(20).fill(1)])], { type: "audio/webm" }), "a.webm");
  for (const [key, value] of Object.entries({ today: TODAY, place: "dashboard", ...more })) if (value) form.set(key, value);
  const res = await TURN(new Request(`${ORIGIN}/api/x`, { method: "POST", headers: { ...from(), cookie: cookies[who] }, body: form }));
  const got = await res.json();
  expect(res.status, `${message}: ${JSON.stringify(got)}`).toBe(200);
  return got;
}
/** What a card would do, without the id each new one gets. */
function card(got) {
  const draft = got.drafts?.[0] ?? got.draft;
  if (!draft) return null;
  const { action, payload } = draft.intent, { id, ...rest } = payload || {};
  return { action, ...(action.endsWith("_add") ? {} : { id }), payload: rest, currency: madeUp().wallets.find((w) => w.id === rest.wallet)?.currency, risk: writeRiskForIntent(draft.intent), preview: draft.preview };
}
const shown = (got, answer = got.answer) => ({ answer, card: card(got), pending: got.pendingWrite || "", about: got.about || "", chips: got.suggestions || [] });

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date(`${TODAY}T18:00:00Z`) });
  vi.stubEnv("GROK_API_KEY", "made-up-key-for-tests");
  vi.stubGlobal("fetch", async (url, init) => {
    if (/\/stt$/.test(String(url))) return Response.json({ text: words });
    if (!/\/tts$/.test(String(url))) throw new Error(`not to be called: ${url}`);
    sent.push(JSON.parse(init.body).text);
    return new Response(Buffer.from([1]), { status: 200 });
  });
  await sql(`delete from household_members`);
  for (const p of PEOPLE) await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [p.id, p.email, p.name, p.role]);
  await withHousehold("home-1", () => saveHouseholdDefaults({ assistant: true, smart: false, aloud: true, live: true }));
  await putLedger(ledger());
  for (const p of PEOPLE) {
    cookies[p.role] = (await createSession(p.id)).cookie.split(";")[0];
    await withHousehold("home-1", () => writeDailyBook({ memberId: p.id, book: madeUp(), baseUpdatedAt: null }));
  }
});
beforeEach(async () => {
  sent = [];
  for (const table of ["rate_limit_buckets", "assistant_quota_buckets", "assistant_drafts"]) await sql(`delete from ${table}`);
});
afterAll(() => { vi.useRealTimers(); vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

/** Nothing of theirs is in what the voice says or is told. The Guide, and the line about what a Viewer may do, are the same for everyone. */
function keepsPrivate(text, message) {
  expect(text, message).toBeTruthy();
  expect(tellsPrivate(text, PEOPLE), `${message}: ${text}`).toBe(false);
  expect(text, message).not.toMatch(PRIVATE);
}

it("asks enough", () => expect(new Set(LINES.map(([text]) => text)).size).toBeGreaterThanOrEqual(150));

describe.each(ROLES)("the same three ways: %s", (who) => {
  it.each(LINES)("%s", async (message, tool) => {
    const one = await typed(who, message), two = await talk(who, message), three = await live(who, tool, tool === "ledger_read" ? { question: message } : { message });
    expect(shown(two)).toEqual(shown(one));
    // A question the live voice asks in its own words is not shown a second time.
    expect(shown(three, three.caption ?? three.output.replace(NOTE, ""))).toEqual(shown(one));

    // The voice may pick its other tool for a change: the same again. That tool says it is about Daily, so "shift 500
    // around" is asked which wallet there, where typing it gets only how to say a change.
    if (tool !== "ledger_read" && message !== "please shift 500 around") {
      const other = await live(who, "daily_change", { message });
      expect(shown(other, other.caption ?? other.output.replace(NOTE, ""))).toEqual(shown(one));
      if (one.answer !== VIEWER_WRITE_MESSAGE) keepsPrivate(other.output, message);
    }

    const guide = three.guide === true;
    if (guide || one.answer === VIEWER_WRITE_MESSAGE) expect(three.output).toContain(one.answer.slice(0, 20));
    else keepsPrivate(three.output, message);
    expect(sent).toHaveLength(1);
    if (!guide) keepsPrivate(sent[0], message);
  });
});

describe.each(ROLES)("a conversation, the same three ways: %s", (who) => {
  const ways = {
    typed: (message, more = {}) => typed(who, message, more),
    talk: (message, more = {}) => talk(who, message, { ...more, ...(more.recent ? { recent: JSON.stringify(more.recent) } : {}) }),
    live: async (message, more = {}) => { const got = await live(who, more.tool || "ledger_read", more.tool ? { message } : { question: message }, more); return { ...got, answer: got.caption ?? got.output }; },
  };
  it.each(Object.keys(ways))("%s: a follow-up keeps what the last answer was about", async (way) => {
    const first = await ways[way]("how much did I spend this month");
    const month = await ways[way]("and last month?", { before: first.about });
    expect(month.answer).toBe((await typed(who, "how much did I spend last month")).answer);
    // An app that sends no `before` still says what was asked lately.
    if (way === "live") expect((await ways.live("and last month?", { recent: ["how much did I spend this month", "and last month?"] })).answer).toBe(month.answer);
  });
  it.each(Object.keys(ways))("%s: usa answers which country, with the choices as buttons", async (way) => {
    const asked = await ways[way]("set grocery budget to 90", { tool: "daily_change" });
    expect([asked.pendingWrite, asked.suggestions]).toEqual([expect.stringContaining("grocery budget"), ["In the USA", "In India"]]);
    const made = card(await ways[way]("usa", { tool: "daily_change", pendingWrite: asked.pendingWrite }));
    expect(made).toMatchObject({ action: "daily_budget_add", payload: { country: "US", currency: "USD", lines: [{ category: "groceries", amount: 90 }] } });
  });
  it.each(Object.keys(ways))("%s: a new question lets go of a change that was waiting", async (way) => {
    const asked = await ways[way]("set grocery budget to 90", { tool: "daily_change" });
    const got = await ways[way]("how much did I spend last month?", { pendingWrite: asked.pendingWrite });
    expect([got.answer, card(got)]).toEqual([(await typed(who, "how much did I spend last month?")).answer, null]);
  });
});

describe("the wordings that went wrong", () => {
  const made = async (message, more) => card(await typed("owner", message, more));
  it.each([
    ["just spent 30 dollars at target", { type: "expense", amount: 30, wallet: "bank", note: "Target" }], ["got 500 from uncle tariq", { type: "income", amount: 500, wallet: "bank", note: "Uncle tariq" }],
    ["income 500 in savings", { type: "income", amount: 500, wallet: "sav" }], ["bought gold for 500", { type: "transfer", amount: 500, wallet: "bank", to: "gold" }],
    ["transfer 10k from hdfc to cash india", { type: "transfer", amount: 10000, wallet: "hdfc", to: "inc" }], ["send 200 from city checking to ally savings", { type: "transfer", amount: 200, wallet: "bank", to: "sav" }],
  ])("%s", async (message, payload) => expect(await made(message)).toMatchObject({ action: "daily_txn_add", risk: { level: "low" }, payload }));
  it("asks where shares go, with the wallets there are and spending", async () => {
    const got = await typed("owner", "bought shares for 500");
    expect(got.suggestions).toEqual(["Move 500 to Index fund in Daily", "Move 500 to Gold in Daily", "Add 500 expense for Shares to Daily"]);
    expect(await made(got.suggestions[0])).toMatchObject({ payload: { type: "transfer", to: "index", amount: 500 } });
    expect(await made("spending", { pendingWrite: got.pendingWrite })).toMatchObject({ payload: { type: "expense", amount: 500, note: "Shares" } });
  });
  it("asks how to record money lent, and the button makes the card", async () => {
    const got = await typed("owner", "lent bilal 200");
    expect([got.answer, got.drafts]).toEqual([expect.stringMatching(/^How should I record it\?/), undefined]);
    expect(await made(got.suggestions[0])).toMatchObject({ payload: { type: "expense", amount: 200, note: expect.stringContaining("Bilal") } });
  });
  it("reads a new value the same however it is said", async () => expect((await typed("owner", "my gold is now worth 6000")).answer).toBe((await typed("owner", "set the value of my gold to 6000")).answer));
  it.each(ROLES)("deletes everything for nobody, and says who can and where: %s", async (who) => {
    const got = await typed(who, "delete everything");
    expect([got.answer, card(got)]).toEqual([expect.stringMatching(/one transaction at a time[^]*Only the Household owner can clear Family[^]*Start over/), null]);
  });
  it.each([["what did I earn from the India flat this year", "₹1,02,000"], ["sum up our groceries from 1 to 15 June", "$410"], ["did spending go up in Ramadan", "went up by **$100**"]])("%s", async (message, sum) => expect((await typed("owner", message)).answer).toContain(sum));
});

describe("a live call that picks out the details itself", () => {
  it.each([
    [{ message: "yes, for coffee", action: "add", amount: 12, description: "coffee", country: "usa" }, { action: "daily_txn_add", payload: { amount: 12, wallet: "bank" } }],
    [{ message: "remove it", action: "delete", description: "Costco", latest: true }, { action: "daily_txn_delete" }],
  ])("%o", async (args, wanted) => {
    const got = await live("owner", "ledger_propose_write", args);
    expect(card(got)).toMatchObject(wanted);
    keepsPrivate(got.output, args.message);
  });
  it("the country they were asked for goes to the change that waits for it", async () => {
    const asked = await live("owner", "daily_change", { message: "set grocery budget to 90" });
    expect(card(await live("owner", "ledger_propose_write", { message: "usa", country: "usa" }, { pendingWrite: asked.pendingWrite }))).toMatchObject({ action: "daily_budget_add", payload: { country: "US" } });
  });
  it("a Viewer or a Contributor gets no card for Family", async () => {
    for (const who of ["contributor", "viewer"]) {
      const got = await live(who, "ledger_propose_write", { message: "add it to family", action: "add", type: "fixed", amount: 75, description: "water", country: "usa" });
      expect([who, card(got), got.output.replace(NOTE, "")]).toEqual([who, null, VIEWER_WRITE_MESSAGE]);
    }
  });
});
