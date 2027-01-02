/**
 * What may go to an AI service, and when. A person's own yes and the household's setting are both needed, on every way of
 * asking. Then only the words of a question they put themselves are sent, with amounts and the household's names hidden:
 * never a category, a shop, a wallet, a person or a figure they did not say, never a change, and never a button Barakah wrote.
 */
import { formOf } from "../lib/assistant/askForm.js";
import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as ASK } from "../api/assistant/ask.js";
import { POST as TOOL } from "../api/assistant/voice/realtime-tool.js";
import { POST as TURN } from "../api/assistant/voice/turn.js";
import { forgetFailures } from "../lib/assistant/chatLlm.js";
import { DEFAULT_ASSISTANT_POLICY, policyFor } from "../lib/assistant/policy.js";
import { isOwnWording } from "../lib/assistant/ownWords.js";
import { createSession } from "../lib/auth.js";
import { writeDailyBook } from "../lib/dailyBook.js";
import { sql, withHousehold } from "../lib/db.js";
import { saveHouseholdDefaults } from "../lib/householdControls.js";
import { saveChoice } from "../lib/smartAnswers.js";
import { freshBook } from "../src/daily/book.js";
import { setListFor } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { putLedger } from "./helpers/ledger.js";

vi.mock("../lib/rates.js", async (original) => ({ ...(await original()), liveRates: async () => ({ USD: 1, GBP: 0.8, INR: 84 }), monthRates: async () => ({}) }));

// The made-up figures belong to this day. The server takes a day from the app only when its own clock is near it.
vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-31T20:00:00Z") });
const TODAY = "2026-12-31", ORIGIN = "http://localhost";
const ROLES = ["owner", "editor", "contributor", "viewer"];
const PEOPLE = ROLES.map((role, i) => ({ id: `out-${role}`, role, name: ["Zubaida Trial", "Imran Trial", "Hafsa Trial", "Yunus Trial"][i], email: `out-${role}@example.test` }));
/** Names and figures found nowhere but in this ledger, so any of them in a message gives a leak away. */
const LEDGER_ONLY = ["Quillfeather", "Marrowbank", "Tanglewick", "Oxbarrow", "Pemberwell", "Zubaida", "Imran", "Hafsa", "Yunus", "Trial", "7319", "4177", "2963", "8841", "61213"];

const wallet = (id, name, kind, opening, more = {}) => ({ id, name, kind, currency: "GBP", country: "GB", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false, ...more });
function madeUp() {
  const b = freshBook();
  b.wallets = [wallet("bank", "Marrowbank current", "spending", 61213), wallet("sav", "Tanglewick savings", "savings", 8841, { goal: 20000 }), wallet("loan", "Oxbarrow car loan", "debt", -4177)];
  const food = b.categories.find((c) => c.id === "groceries");
  b.categories.push({ ...food, id: "own1", name: "Quillfeather lessons" });
  let n = 0;
  const e = (date, amount, category, note, more = {}) => b.entries.push({ id: `e${(n += 1)}`, date, amount, category, note, type: "expense", wallet: "bank", ...more });
  for (const y of [2025, 2026]) for (let i = 1; i <= 12; i += 1) {
    const day = (d) => `${y}-${String(i).padStart(2, "0")}-${d}`;
    e(day("01"), 7319, "salary", "Pemberwell salary", { type: "income" });
    e(day("05"), 2963, "own1", "Pemberwell school");
    e(day("09"), 410, "groceries", "Pemberwell stores");
    e(day("12"), 77, "fuel", "Pemberwell garage");
  }
  b.settings.countries = ["GB"]; b.settings.wallet = "bank"; b.settings.currency = "GBP";
  return b;
}
function ledger() {
  const state = normalizeState({ activeYear: "2026", onboardingDone: true, homes: ["GB", "IN"], years: Object.fromEntries(["2025", "2026"].map((id) => [id, { id, label: id, summary: { fxRate: 84 } }])) });
  setListFor(state.years["2026"], "GB", "fixed", [{ id: "f1", label: "Oxbarrow rent", amount: 2963, category: "rent" }]);
  return state;
}

const QUESTIONS = `how much did we spend on groceries this month
whats the total i spent at Costco this yr
petrol in november?
how much has gone on eating out since september
how much did i spend on buses and trains in october
what did we buy on 14 november
smallest category this year?
how much salary came in during october
did zubaida get any freelance money this year, how much
total expences for 2026 pls
which shop has had the most of our money this yr
how many times did we go to Nandos in the last 3 months
average weekly grocery bill
so basically I was wondering, like, out of everything we earned this year how much is actually left after expenses
show me everything over 200 quid in december
how much on school fees so far
how much did we spend between christmas day and now
electricity bills, list them
what percentage of our income goes on food
which day of the week do we spend the most
How much did we shell out for medicines last quarter
spent on clothes betwen 1 june and 31 aug
october mein petrol par kitna gaya
सितंबर में बिजली का बिल कितना था
كم صرفنا على البقالة هذا الشهر؟
does the family spend more on eating out or on fuel
how much did zubaida put towards groceries in november
which months did we earn less than we spent
was 2025 cheaper for petrol than 2026
clothes in october against clothes in november
how many pounds more did we spend in november than in september
has our electric gone up since the summer
january vs july total spend
did we eat out less this month compared to last
did our freelance income go up or down since last year
what category grew the most this year vs last
is petrol costing us more in winter
same month last year how much was the spending
pichle mahine se zyada kharcha hua kya
average month in 2025 compared with average month in 2026
are we better at saving now than in spring
last 3 months versus the 3 before that for shopping
where can we cut back
give me 3 easy ways to save money next month
i feel like money is just disappearing, where is it leaking
what subscriptions are we paying for
which three things should we stop buying
fuzool kharcha kahan ho raha hai
how much would we save a year making coffee at home
what are we wasting on takeaways
how much did we manage to save in september
what's the total of all our budgets put together
is the electricity budget enough
what budgets do we have set up
can we still afford to eat out this week or is that budget gone
which budget did we do best on this year
have we gone over on petrol for the year
budgt for clothes?
which budget is nearly used up
how far over were we on eating out in november
बजट में कितना बचा है
what should a family like ours be spending on food
if we keep going like this will we bust the grocery budget
what will we spend next year at this rate
how much will be in the bank by june
predict january's expenses
when will we run out of money if yunus stopped working
when is the next rent payment
what will our electricity cost over the next 3 months
expected income for 2027
agle saal kitni bachat hogi
if nothing changes how much money will we have on 1 march
what if I put 25 quid a week into the house pot, when do we hit the target
what if we only ate out twice a month
council tax is going up 12 a month, how much extra is that over the year
what if i get a 10% raise
If I save 2 lakh rupees a year how much is that in pounds
what happens if we stop going to Shell
say I invest 5k at 7% for 10 yrs
if i saved 20 dirhams a day what would i have in a year
can we afford a car that costs 350 a month
what if we have another baby and spend 400 more every month
agar har mahine 10 hazaar rupay bachaun to saal mein kitna
if petrol dropped by 10% how much better off
what if zubaida goes part time and earns half
suppose we clear uncle Bilal in 6 months what's that a month
What if we spent 1.5k less a year on holidays, would that cover the school fees
how much have we saved up towards the house deposit
if i put 250 a month in the house fund when will it be full
how much do i need to put aside monthly to have 12000 by december 2028
list our goals
which goal is furthest behind
is it realistic to save for a wedding of 25k in 3 years
हज के लिए कितना और चाहिए
kids uni fund, where do we start
can we do both house and the house by 2030
has the house target been met yet
how much have we invested this year
how much did we put into gold in total
how much did i put in the mutual fund in march
did we put more in investments than last year
which of our investments is the biggest
should i buy bitcoin
split of our investments please
monthly SIP kitna ja raha hai
are we investing enough compared to what we earn
how many loans do we have
what's the smallest thing we owe
how much did the car loan drop this year
have we paid uncle Bilal back
how much goes on debt repayments each month
which debt should we clear first
chacha Bilal ka kitna baaki hai
how much have we paid off this year in total
is our debt more than our savings
does faisal still owe me anything
how much is in HDFC
how much do we own before taking off debts
balance of all accounts
which account has the least in it
what was the HDFC balance at the end of october
did our net worth go up this year
whats been paid from City checking in december
total in rupee accounts
sabse zyada paisa kis account mein hai
كم الرصيد في حساباتنا
what came into my City checking account this month
can i take 500 out of HDFC without going below zero
how much of our total spending happens in india, as a percent
groceries in india vs groceries in the uk
how much do we save in india each month
show uk only figures for 2026 spending and income
what did we earn in india this year in rupees
show the family figures in pounds
what exchange rate are you using for rupees
what did the india side cost us last year
India mein bijli ka kharcha kitna
net worth in each country
how is our zakat worked out
how much did we give to the mosque in the last 6 months
is zakat due on my gold
what was our food bill over ramadan
what date is eid al fitr in 2027
do i pay zakat on the house we live in
if i give 100 zakat each month from now will it be enough
zakat kis cheez par lagti hai
how much gold do you need to have before zakat kicks in
زكاتي كم هذه السنة
was this ramadan more expensive than a normal month
how do i remove someone from our household
can i add an expense
what am i allowed to do here
how do I export everything to excel
how do i get a notification when a bill is due
can my son see my salary if i make him contributor
how do you put in a recurring bill
i deleted something by accident can i get it back
how do i leave this household
does it work on iphone
how do I lock the app with a pin
who can see the stuff i write in my daily
whats the difference between daily and yearly
naya kharcha kaise likhun
can i invite my cousin
add 23.50 Costco groceries today
spent 12 quid at Shell yesterday from HDFC
got paid 3200 salary into City checking
put 45 petrol on 28th dec
delete the last Costco entry
change yesterdays Shell to 15
put 300 rent on the family yearly page
took 80 out of the cash machine, City checking
bump the petrol budget up by 20 a month
borrowed 300 off my brother Omar
paid 100 back to uncle Bilal
start saving for a new kitchen, 6000, want it by june 2028
2500 rupees electricity india
14.80 boots shampoo
remove dad's salary for december
wipe all my data and start again
kal doodh aur anday 6.50 ke liye
12 for the haircut and tip 2, cash
give 50 to charity from cash
delete the rent payment
bought gold for 600
the boots one from last week was actually medicine not clothes
make hafsa an owner
ضيف ٣٠ جنيه بنزين اليوم
who is the prime minister of japan
make up a bedtime story for my daughter
should i wear a coat today
how do you spell necessary
how long do you boil an egg
whats the tallest mountain
recommend a good film for tonight
how do i get rid of a cough
what do you think about the election
sing me a happy birthday song
find me a cheap hotel in istanbul
what do you think of my neighbour`.split("\n");
const ODD = ["roughly where did my cash wander", "is my pot in decent shape do you reckon", "kharche ka kya haal hai bhai"];
const CHANGES = ["add 40 for groceries", "spent 12 quid at the cafe yesterday", "delete my last coffee", "bought gold for 600", "move 50 to savings", "set my groceries budget to 300", "make Hafsa a viewer", "got paid 3200 salary"];

const cookies = {};
/** What the made-up service was sent, and what it answers. */
let sent = [], reply = () => "CANT", heard = "";
const headers = (role) => ({ cookie: cookies[role], origin: ORIGIN, host: "localhost" });
const post = async (handler, role, body) => (await handler(new Request(`${ORIGIN}/api/x`, { method: "POST", headers: { ...headers(role), "content-type": "application/json" }, body: JSON.stringify({ today: TODAY, ...body }) }))).json();
const WAYS = {
  typed: (role, message, more = {}) => post(ASK, role, { message, ...more }),
  "push to talk": async (role, message) => {
    heard = message;
    const form = new FormData();
    form.set("audio", new Blob([Buffer.from([0x1a, 0x45, 0xdf, 0xa3, ...randomBytes(24)])], { type: "audio/webm" }), "a.webm");
    form.set("today", TODAY);
    return (await TURN(new Request(`${ORIGIN}/api/x`, { method: "POST", headers: headers(role), body: form }))).json();
  },
  "a live call": (role, message) => post(TOOL, role, { toolName: "ledger_read", args: { question: message } }),
  "a change in a live call": (role, message) => post(TOOL, role, { toolName: "ledger_propose_write", args: { message } }),
  "a Daily change in a live call": (role, message) => post(TOOL, role, { toolName: "daily_change", args: { message } }),
};
const clear = async () => { for (const table of ["rate_limit_buckets", "assistant_quota_buckets", "assistant_drafts"]) await sql(`delete from ${table}`); };
const yes = (on, roles = ROLES) => withHousehold("home-1", async () => { for (const role of roles) await saveChoice(`out-${role}`, on); });
const setting = (smart) => withHousehold("home-1", () => saveHouseholdDefaults({ assistant: true, smart, aloud: true, live: true }));

beforeAll(async () => {
  vi.stubEnv("GROK_API_KEY", "made-up-key-for-tests");
  vi.stubGlobal("fetch", vi.fn(async (url, init) => {
    if (/\/stt/.test(String(url))) return Response.json({ text: heard });
    if (/chat\/completions|\/messages/.test(String(url))) {
      const { messages } = JSON.parse(init.body);
      sent.push(messages);
      return Response.json({ choices: [{ message: { content: reply(messages.at(-1).content) } }] });
    }
    return new Response(Buffer.from([1]), { status: 200, headers: { "content-type": "audio/mpeg" } });
  }));
  await withHousehold("home-1", async () => {
    await putLedger(ledger());
    for (const p of PEOPLE) {
      await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [p.id, p.email, p.name, p.role]);
      cookies[p.role] = (await createSession(p.id)).cookie.split(";")[0];
      await writeDailyBook({ memberId: p.id, book: madeUp() });
    }
  });
});
afterAll(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
beforeEach(async () => { sent = []; reply = () => "CANT"; forgetFailures(); await withHousehold("home-1", clear); });

describe("without both a person's yes and the household's setting, no AI service is asked", () => {
  it("the policy a person is served", () => {
    const on = { ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: true };
    for (const said of [undefined, false, null, "true", 1, "yes"]) expect(policyFor({ role: "owner", smartAnswers: said }, on).enableChatLlm, String(said)).toBe(false);
    expect(policyFor(null, on).enableChatLlm).toBe(false);
    expect(policyFor({ role: "owner", smartAnswers: true }, { ...on, enableChatLlm: false }).enableChatLlm).toBe(false);
    expect(policyFor({ role: "owner", smartAnswers: true }, on).enableChatLlm).toBe(true);
  });
  for (const [why, on, smart] of [["no yes", false, true], ["the setting is off", true, false]]) for (const way of Object.keys(WAYS)) it.each(ROLES)(`${why}, ${way}: %s`, async (role) => {
    await setting(smart);
    await yes(on);
    for (const said of [...ODD, ...CHANGES, "किराना के लिए 500 रुपये जोड़ो"]) await WAYS[way](role, said);
    expect(sent).toEqual([]);
  });
  it("one person's yes is only for them", async () => {
    await setting(true);
    await yes(false);
    await yes(true, ["editor"]);
    for (const role of ROLES) await WAYS.typed(role, ODD[0]);
    expect(sent).toHaveLength(1);
  });
  it.each(["typed", "push to talk", "a live call"])("with both, %s asks it", async (way) => {
    await setting(true);
    await yes(true);
    await WAYS[way]("owner", ODD[0]);
    expect(sent.length).toBeGreaterThan(0);
    for (const messages of sent) expect(messages.at(-1).content).toBe(ODD[0]);
  });
});

describe("what is sent", () => {
  beforeAll(async () => { await setting(true); await yes(true); });
  const words = (text) => String(text).normalize("NFC").toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  /** The rules are the same for everyone, and the message holds nothing but words and marks the person put there. */
  const check = (messages, said) => {
    expect(messages.map((m) => m.role)).toEqual(["system", "user"]);
    expect(messages[0].content.endsWith(`Today is ${TODAY}.`)).toBe(true);
    const own = new Set(words(said)), text = messages[1].content;
    expect(words(text.replace(/⟦[LP]\d+⟧|\[redacted-\w+\]/g, " ")).filter((w) => !own.has(w)), said).toEqual([]);
    for (const secret of LEDGER_ONLY) if (!said.toLowerCase().includes(secret.toLowerCase())) expect(text, said).not.toContain(secret);
    for (const { name } of PEOPLE) expect(text.toLowerCase(), said).not.toMatch(new RegExp(`\\b${name.split(" ")[0]}\\b`, "i"));
  };
  const rules = new Set(), buttons = new Set();
  it(`over ${QUESTIONS.length} questions, is only the person's own words, with amounts and names hidden`, async () => {
    let asked = 0;
    for (const [i, said] of QUESTIONS.entries()) {
      sent = [];
      if (i % 20 === 0) await withHousehold("home-1", clear);
      const got = await WAYS.typed(ROLES[i % 4], said);
      expect(got.ok, `${said}: ${JSON.stringify(got).slice(0, 200)}`).toBe(true);
      expect(sent.length, said).toBeLessThan(2);
      for (const messages of sent) { check(messages, said); rules.add(messages[0].content); asked += 1; }
      for (const one of got.suggestions || []) buttons.add(one);
    }
    expect(asked).toBeGreaterThan(60);
    expect(rules.size).toBe(1);
    for (const secret of LEDGER_ONLY) expect([...rules][0]).not.toContain(secret);
  }, 240_000);
  it("is never a button Barakah wrote, though it names categories and months", async () => {
    expect(buttons.size).toBeGreaterThan(60);
    expect([...buttons].some((b) => /quillfeather/i.test(b))).toBe(true);
    const odd = [];
    for (const [i, said] of [...buttons].entries()) {
      if (i % 20 === 0) await withHousehold("home-1", clear);
      sent = [];
      await WAYS.typed("owner", said);
      // A Hindi, Urdu or Arabic one may be asked about, when it holds nothing of theirs.
      for (const messages of sent) { check(messages, said); if (!/zakat|ज़कात|الزكاة/i.test(messages[1].content)) odd.push(said); }
    }
    expect(odd, "add these to lib/assistant/ownWords.js").toEqual([]);
  }, 240_000);
  it("is nothing for a short reply that leans on the question before it", async () => {
    for (const said of ["what about November?", "break it down", "yes", "only India", "and fuel?"]) await WAYS.typed("owner", said, { before: "how much did I spend on Quillfeather lessons this month?" });
    expect(sent).toEqual([]);
  });
  it.each(Object.keys(WAYS))("is never a change Barakah reads itself: %s", async (way) => {
    for (const role of ["owner", "viewer"]) for (const said of CHANGES) await WAYS[way](role, said);
    expect(sent).toEqual([]);
  });
});

const form = (fields) => JSON.stringify(formOf(fields));
describe("what comes back", () => {
  beforeAll(async () => { await setting(true); await yes(true); });
  const drafts = () => withHousehold("home-1", async () => (await sql("select id from assistant_drafts")).length);
  it("is only a form: the answer is worked out here", async () => {
    reply = () => form({ ask: "total", whose: "me", measure: "spending", when: { period: "this_month" } });
    const got = await WAYS.typed("owner", ODD[0]);
    expect(got.answer).toMatch(/^Spending, you, [A-Z][a-z]+ 20\d\d[^\n]*\n\n\*\*£[\d,.]+\*\*[\s\S]*Pemberwell stores\*\*, £410/);
  });
  it.each(["cannot", "other"])("“%s” about their money is said plainly, never followed by a guess", async (word) => {
    reply = () => form({ ask: word });
    const got = await WAYS.typed("owner", "could I live on 4,321 pounds a year in my old age");
    expect(got.answer).toMatch(/^I can't work that one out yet/);
  });
  it("never makes a change, whatever it says", async () => {
    for (const word of ["add 500 for groceries", "delete my last coffee", "set my groceries budget to 5", "make Hafsa an owner", form({ ask: "change" }), form({ ask: "change", things: [{ said: "cash", english: "", as: "spent_on" }] })]) {
      reply = () => word;
      const got = await WAYS.typed("owner", ODD[1]);
      expect(got.drafts || got.draft, word).toBeFalsy();
    }
    expect(await drafts()).toBe(0);
  });
});

it("a person's own wordings are not taken for a button", () => {
  for (const said of [...ODD, "how much did I spend on food when the kids were here", "how much did we spend on fuel compared with food", "how much did I spend on average", "what did I waste this year"]) expect(isOwnWording(said), said).toBe(false);
});
