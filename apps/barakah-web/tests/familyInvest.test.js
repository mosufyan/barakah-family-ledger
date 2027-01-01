/** How each person's investments reach Family. Made-up people and amounts. */
import { describe, expect, it } from "vitest";
import { prepareLedgerForCloud } from "../lib/ledgerCloud.js";
import { turnYears } from "../lib/dailyBook.js";
import { barakahAsks, dailySums, freshBook } from "../src/daily/book.js";
import { feedFamily, investView, planInvest, sharedWorth } from "../src/daily/familyInvest.js";
import { applyDailySend, staleAsks } from "../src/daily/send.js";
import { fixedRates, homesOf, listFor, setListFor } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { zakatInvestNotes, zakatSheetOf } from "../src/zakatYear.js";
import { addPickedInvestments, investCandidates, investPicks } from "../src/yearInvest.js";

const TODAY = "2026-12-31";
const RATES = { INR: 90, AED: 3.67, KWD: 0.3 };
const wallet = (id, kind = "investing", more = {}) => ({ id, name: id, kind, icon: "x", color: "#3D7A9A", currency: "USD", country: "US", opening: 0, inNetWorth: true, archived: false, ...more });
const move = (id, date, amount, to, from = "bank", more = {}) => ({ id, type: "transfer", date, amount, wallet: from, to, category: "transfer", note: "", ...more });
const book = (wallets, entries, invest) => { const b = freshBook(); return { ...b, wallets, entries, settings: { ...b.settings, ...(invest ? { invest } : {}) } }; };
const typed = (id, category, amount, more = {}) => ({ id, label: id, amount, category, ...more });
const blank = (more = {}) => normalizeState({ homes: ["US", "IN"], years: { 2025: { id: "2025" }, 2026: { id: "2026" } }, ...more });
const saved = (state) => normalizeState(prepareLedgerForCloud(state));
const sumsOf = (state, b, today = TODAY) => dailySums(b, { ...RATES, years: fixedRates(state, Number(today.slice(0, 4))) }, today);
const feed = (state, b, { member = "aaa", role = "owner", today = TODAY, ...more } = {}) => { const changed = feedFamily(state, { book: b, sums: sumsOf(state, b, today), member, role, ...more }); return { state: saved(state), changed }; };
const list = (state, year = 2026, country = "US") => listFor(state.years[year], country, "invest").map((x) => [x.id.startsWith("daily-") ? `daily ${x.category}` : x.id, x.amount]).sort();
const plan = (state, b, change, { country = "US", year = 2026, ...more } = {}) => planInvest(state, { book: b, rates: { ...RATES, years: fixedRates(state, 2026) }, today: TODAY, member: "aaa", role: "owner", hidden: new Set(), ...more }, { country, year, change });
/** As it was before choices: the code every version until now ran. */
function asBefore(state, b, { member = "aaa", role = "owner" } = {}) {
  const asks = barakahAsks(b, sumsOf(state, b));
  applyDailySend(state, { auto: true, asks: [...asks, ...staleAsks(state, b, member, asks)].map((ask) => ({ ...ask, member, owner: role === "owner" })) });
  return saved(state);
}
const noTimes = (state) => JSON.parse(JSON.stringify(state, (key, x) => (["createdAt", "updatedAt", "audit", "lastSavedAt"].includes(key) ? undefined : x)));

const many = () => book([
  wallet("bank", "spending"), wallet("brokerage", "investing", { cash: 300 }), wallet("College 529", "children"), wallet("Roth", "retirement"),
  wallet("inbank", "spending", { currency: "INR", country: "IN" }), wallet("Mutual fund", "investing", { currency: "INR", country: "IN" }), wallet("dubai", "investing", { currency: "AED", country: "AE", invest: "gold" }),
], [
  move("a", "2025-03-01", 1000.55, "brokerage"), move("b", "2026-02-01", 5000, "brokerage"), move("c", "2026-03-01", 2500.25, "College 529"), move("d", "2026-04-01", 700, "Roth", "brokerage"),
  move("e", "2026-05-01", 90000, "Mutual fund", "inbank"), move("f", "2026-06-01", 300, "bank", "brokerage"), move("g", "2026-07-01", 100, "Mutual fund", "bank", { toAmount: 8800 }), move("h", "2026-08-01", 200, "dubai", "bank"), move("z", "2027-02-01", 50, "Roth"),
]);

describe("figures nobody chose to change", () => {
  const states = {
    "from Daily": () => blank(),
    "chosen in Family": () => { const s = blank({ investChosen: ["US"] }); for (const y of [2025, 2026]) setListFor(s.years[y], "US", "invest", [typed("t1", "stocks", 40), typed("pick-b", "stocks", 5000, { source: { entry: "b", amount: 5000, date: "2026-02-01" } })]); return s; },
    "both, with lines set aside and frozen rates": () => { const s = blank({ investChosen: ["IN"] }); s.years[2025].summary.fxRate = 83; s.years[2025].fxFrozen = true; s.years[2026].typedBefore = { "US:invest": [typed("old", "gold", 9)] }; setListFor(s.years[2026], "IN", "invest", [typed("t2", "ppf", 1500)]); setListFor(s.years[2025], "US", "invest", [typed("t3", "stocks", 7)]); return s; },
  };
  for (const [name, make] of Object.entries(states)) it(`stay to the cent: ${name}`, () => {
    let [now, then] = [saved(make()), saved(make())];
    for (const [member, role] of [["aaa", "owner"], ["bbb", "contributor"], ["ccc", "editor"]]) {
      then = asBefore(then, many(), { member, role });
      now = feed(now, many(), { member, role }).state;
    }
    expect(noTimes(now)).toEqual(noTimes(then));
    expect([now.investWorth, now.investKinds]).toEqual([undefined, undefined]);
    expect(feed(now, many(), { member: "ccc", role: "editor" }).changed).toBe(false);
  });

  it("stay when each person says out loud what they had", () => {
    for (const [name, make] of Object.entries(states)) for (const country of ["US", "IN"]) {
      const before = feed(saved(make()), many()).state;
      const count = before.investChosen.includes(country) ? "pick" : "all";
      const kinds = ["stocks", "529-plan", "roth-ira", "mutual-funds"];
      const made = plan(before, many(), { groups: kinds.map((kind) => ({ kind, count, show: "invested" })) }, { country });
      const after = feed(structuredClone(before), made.book).state;
      for (const year of [2025, 2026]) for (const c of homesOf(before)) expect([name, c, year, list(after, year, c)]).toEqual([name, c, year, list(before, year, c)]);
    }
  });
});

describe("only what is invested", () => {
  const b = (cash, start, entries, more = {}) => book([wallet("bank", "spending"), wallet("brokerage", "investing", { cash, opening: 9000, ...(start === null ? {} : { yearCash: [{ year: 2026, cash: start }] }), ...more })], entries, [{ country: "US", from: 2026, kind: "stocks", count: "invested" }]);
  const amount = (x) => list(feed(blank(), x).state).reduce((s, [, n]) => s + n, 0);
  const into = [move("a", "2026-02-01", 5000, "brokerage")];
  const income = (id, category, n) => ({ id, type: "income", date: "2026-05-01", amount: n, wallet: "brokerage", category, note: "" });
  it("leaves out cash that waits, and adds cash that stopped waiting", () => {
    expect(amount(b(2000, 500, into))).toBe(3500);
    expect(amount(b(500, 2000, into))).toBe(6500);
    expect(amount(b(700, 700, into))).toBe(5000);
  });
  it("does not take dividends that stayed as cash for a deposit that waits", () => {
    expect(amount(b(600, 500, [...into, income("i", "dividends", 100)]))).toBe(5000);
    expect(amount(b(1500, 500, [...into, income("i", "dividends", 100)]))).toBe(4100);
    expect(amount(b(400, 500, [...into, income("i", "dividends", 100)]))).toBe(5100);
  });
  it("counts everything, and says so, until the cash is known", () => {
    for (const x of [b(2000, null, into), b(undefined, 500, into)]) {
      const s = feed(blank(), x).state;
      expect(list(s)).toEqual([["daily stocks", 5000]]);
      expect(investView(s, { book: x, sums: sumsOf(s, x), member: "aaa", role: "owner" }, "US", 2026).groups[0].wallets[0].notes[0]).toMatch(/still counts everything moved in/);
    }
  });
  it("never calls money moved in invested while its cash is unknown, and says what to type", () => {
    const x = b(2000, null, into), s = feed(blank(), x).state;
    const [group] = investView(s, { book: x, sums: sumsOf(s, x), member: "aaa", role: "owner" }, "US", 2026).groups;
    expect([group.big.label, group.wallets[0].label, group.wallets[0].unsure]).toEqual(["Still includes cash", "Moved in, cash included", true]);
    // It had 9,000 before the year, so nobody can know what of it was cash.
    expect(group.wallets[0].cash[0].suggest).toBeUndefined();
    expect(group.wallets[0].notes[0]).toContain("Type the cash it held on 1 Jan 2026");
  });
  it("knows that a wallet new in the year held no cash as it began", () => {
    // 6,200 in, 300 out, a 200 bonus, and 6,100 waits as cash: nothing is invested yet.
    const moves = [move("a", "2026-02-01", 6200, "brokerage"), move("o", "2026-03-01", 300, "bank", "brokerage"), income("i", "dividends", 200)];
    const fresh = (choice) => { const x = b(6100, null, moves, { opening: 0 }); if (!choice) delete x.settings.invest; return x; };
    // Chosen before this was known: what it was is offered, and only a yes changes Family.
    const was = fresh(true), s = feed(blank(), was).state;
    expect(list(s)).toEqual([["daily stocks", 5900]]);
    expect(investView(s, { book: was, sums: sumsOf(s, was), member: "aaa", role: "owner" }, "US", 2026).groups[0].wallets[0].cash[0]).toMatchObject({ amount: null, suggest: 0, suggestText: "Use $0" });
    const yes = plan(s, was, { cash: [{ id: "brokerage", year: 2026, amount: 0 }] });
    expect([yes.change.asks, yes.change.beforeText, yes.change.afterText, yes.invest.groups[0].big.label]).toEqual([true, "$5,900", "$0", "What I invested"]);
    // Chosen now, for the group or the wallet: it is filled in with the choice.
    for (const change of [{ groups: [{ kind: "stocks", count: "invested" }] }, { wallets: [{ id: "brokerage", count: "invested" }] }]) {
      const made = plan(feed(blank(), fresh(false)).state, fresh(false), change);
      expect([made.change.beforeText, made.change.afterText, made.book.wallets[1].yearCash]).toEqual(["$5,900", "$0", [{ year: 2026, cash: 0 }]]);
    }
    // Valued, or its cash typed, before the year: not new either.
    for (const more of [{ worth: 900, valuedOn: "2025-11-30" }, { yearCash: [{ year: 2025, cash: 900 }] }, { start: 900 }]) {
      const known = fresh(true); Object.assign(known.wallets[1], more);
      const [first] = investView(s, { book: known, sums: sumsOf(s, known), member: "aaa", role: "owner" }, "US", 2026).groups[0].wallets[0].cash;
      expect([first.amount, first.suggest], JSON.stringify(more)).toEqual([null, undefined]);
    }
    // One line before the year, and it is not new.
    const older = fresh(false); older.entries.push(move("z", "2025-12-31", 1, "brokerage"));
    expect(plan(feed(blank(), older).state, older, { groups: [{ kind: "stocks", count: "invested" }] }).book.wallets[1].yearCash).toBeUndefined();
  });
  it("lists an archived wallet only where it still counts", () => {
    const old = (opening, today = TODAY) => {
      const x = book([wallet("bank", "spending"), wallet("brokerage"), wallet("old", "investing", { name: "Old broker", archived: true, opening })], [move("a", "2025-05-01", 700, "old"), move("b", "2025-08-01", 700, "bank", "old")]);
      return (year) => investView(blank(), { book: x, sums: sumsOf(blank(), x, today), member: "aaa", role: "owner" }, "US", year).groups.flatMap((g) => g.wallets.map((w) => w.name));
    };
    expect(old(0)(2026).some((name) => name.startsWith("Old broker"))).toBe(false);
    // It was used in 2025, so that year's figure still has it, and says what it is.
    expect(old(0)(2025)).toContain("Old broker (archived)");
    // Money is still in it, and today's worth counts that.
    expect(old(40)(2026)).toContain("Old broker (archived)");
  });
  it("says how much cash waits in this year's wallets, whatever they count as, and never for a year that is over", () => {
    const at = (count, year = 2026, cash = 800) => {
      const x = book([wallet("bank", "spending"), wallet("brokerage", "investing", { cash, yearCash: [{ year: 2026, cash: 0 }] })], [move("a", "2026-02-01", 3000, "brokerage")], [{ country: "US", from: 2025, kind: "stocks", count }]);
      const s = blank(); feed(s, x);
      return investView(s, { book: x, sums: sumsOf(s, x), member: "aaa", role: "owner" }, "US", year).groups.find((g) => g.kind === "stocks");
    };
    for (const count of ["all", "invested"]) expect(at(count)).toMatchObject({ waiting: { label: "Cash waiting to be invested", amount: 800, text: "$800" }, suggest: "invested" });
    expect(at("all").notes).toContain("Money moved in is counted here, cash included. Choose “Only what’s invested” to leave cash out.");
    expect(at("invested").big.text).toBe("$2,200");
    for (const group of [at("none"), at("all", 2025), at("all", 2026, 0), at("all", 2026, null)]) expect(group?.waiting).toBeUndefined();
  });
  it("is never below zero, and says why", () => {
    const x = b(900, 100, []);
    x.entries = [{ id: "s", type: "expense", date: "2026-01-02", amount: 1, wallet: "bank", category: "groceries", note: "" }];
    const s = feed(blank(), x).state;
    expect(list(s)).toEqual([]);
    const [group] = investView(s, { book: x, sums: sumsOf(s, x), member: "aaa", role: "owner" }, "US", 2026).groups;
    expect([group.big.text, group.notes[0]]).toEqual(["$0", "More is waiting as cash, or was taken out, than you moved in during 2026. Nothing new was invested, so this counts as $0."]);
  });
  it("follows cash that moves from one investment into another", () => {
    const x = book([wallet("bank", "spending"), wallet("brokerage", "investing", { cash: 0, yearCash: [{ year: 2026, cash: 2000 }] }), wallet("Roth", "retirement", { cash: 0, yearCash: [{ year: 2026, cash: 0 }] })], [move("a", "2026-02-01", 2000, "Roth", "brokerage")],
      ["stocks", "roth-ira"].map((kind) => ({ country: "US", from: 2026, kind, count: "invested" })));
    expect(list(feed(blank(), x).state)).toEqual([["daily roth-ira", 2000]]);
  });
  it("works in rupees and dinars", () => {
    const x = book([wallet("bank", "spending", { currency: "KWD", country: "KW" }), wallet("fund", "investing", { currency: "KWD", country: "KW", cash: 10.125, yearCash: [{ year: 2026, cash: 0 }] })], [move("a", "2026-02-01", 100.5, "fund")], [{ country: "KW", from: 2026, kind: "other", count: "invested" }]);
    expect(list(feed(blank({ homes: ["KW"] }), x).state, 2026, "KW")).toEqual([["daily other", 90.38]]);
  });
});

describe("a year", () => {
  it("that is over changes alone, and a choice for this year leaves earlier ones", () => {
    const before = feed(blank(), many()).state;
    const now = plan(before, many(), { groups: [{ kind: "stocks", count: "none" }] });
    expect([now.change.asks, now.change.years]).toEqual([true, []]);
    const after = feed(structuredClone(before), now.book).state;
    expect(list(after, 2025)).toEqual(list(before, 2025));
    expect(list(after).map(([id]) => id)).not.toContain("daily stocks");
    const old = plan(before, many(), { groups: [{ kind: "stocks", count: "none" }] }, { year: 2025 });
    const then = feed(structuredClone(before), old.book).state;
    expect([list(then, 2025), list(then)]).toEqual([[], list(before)]);
  });
  it("keeps the cash last typed when it turns, and never one typed later", () => {
    const b = book([wallet("brokerage", "investing", { cash: 800 }), wallet("bank", "spending")], []);
    expect(turnYears(b, "2026-11-01T10:00:00Z", "2026-12-31T20:00:00Z")).toBe(b);
    const turned = turnYears(b, "2026-11-01T10:00:00Z", "2027-02-01T10:00:00Z");
    expect(turned.wallets.map((w) => w.yearCash)).toEqual([[{ year: 2027, cash: 800 }], undefined]);
    turned.wallets[0].cash = 5;
    expect(turnYears(turned, "2027-02-01T10:00:00Z", "2027-03-01T10:00:00Z").wallets[0].yearCash).toEqual([{ year: 2027, cash: 800 }]);
    expect(turnYears(b, "2027-01-01T03:00:00Z", "2027-02-01T10:00:00Z").wallets[0].yearCash).toEqual([{ year: 2027, cash: 800 }]);
  });
  it("that is over keeps its figure as the next one begins", () => {
    const b = book([wallet("bank", "spending"), wallet("brokerage", "investing", { cash: 2000, yearCash: [{ year: 2026, cash: 500 }] })], [move("a", "2026-02-01", 5000, "brokerage")], [{ country: "US", from: 2026, kind: "stocks", count: "invested" }]);
    const before = feed(blank(), b).state;
    const next = turnYears(b, "2026-12-01T00:00:00Z", "2027-01-20T00:00:00Z");
    next.wallets[0].cash = 1;
    expect(list(feed(structuredClone(before), next, { today: "2027-01-20" }).state)).toEqual(list(before));
  });
});

describe("picking by hand", () => {
  it("one kind leaves older lines alone where Daily brings nothing", () => {
    const empty = book([wallet("bank", "spending")], []);
    const state = blank(); setListFor(state.years[2026], "US", "invest", [typed("old", "other", 14653)]);
    const made = plan(state, empty, { groups: [{ kind: "roth-ira", count: "pick" }] });
    expect(made.change).toMatchObject({ before: made.change.after });
    const next = feed(state, made.book).state;
    expect(list(next)).toEqual([["old", 14653]]);
    // What its person then types steps aside when they take the choice back, and the older line still stays.
    setListFor(next.years[2026], "US", "invest", [...listFor(next.years[2026], "US", "invest"), typed("new", "roth-ira", 20)]);
    const back = feed(next, plan(next, made.book, { groups: [{ kind: "roth-ira", count: "all" }] }).book).state;
    expect(list(back)).toEqual([["old", 14653]]);
  });
  const pick = (kind = "stocks") => [{ country: "US", from: 2026, kind, count: "pick" }];
  const mine = (invest) => book([wallet("bank", "spending"), wallet("brokerage"), wallet("Roth", "retirement")], [move("a", "2026-02-01", 5000, "brokerage"), move("b", "2026-03-01", 700, "Roth")], invest);
  it("is for its own group only, and nobody else's Daily clears it", () => {
    let { state } = feed(blank(), mine(pick()));
    expect(list(state)).toEqual([["daily roth-ira", 700]]);
    expect(investPicks(state, "US", 2026)).toEqual(["stocks"]);
    const offer = investCandidates(mine(pick()), "US", "2026", TODAY, [], (w) => w.id === "brokerage");
    expect(offer.map((x) => x.to)).toEqual(["brokerage"]);
    addPickedInvestments(listFor(state.years[2026], "US", "invest"), offer, offer.map((x) => x.id), { allowed: new Set(["stocks"]), stamp: "2026-12-31T00:00:00Z" });
    listFor(state.years[2026], "US", "invest").push(typed("mine", "stocks", 25));
    for (const [member, b] of [["aaa", mine(pick())], ["bbb", mine()], ["aaa", mine(pick())]]) ({ state } = feed(saved(state), b, { member }));
    expect(list(state)).toEqual([["daily roth-ira", 700], ["daily roth-ira", 700], ["daily stocks", 5000], ["mine", 25], ["pick-a", 5000]]);
    for (const [member, b] of [["aaa", mine(pick())], ["bbb", mine()]]) expect(feed(structuredClone(state), b, { member }).changed).toBe(false);
  });
  it("steps aside when Daily counts again, and comes back, each line once", () => {
    const start = blank({ investChosen: ["US"] });
    setListFor(start.years[2026], "US", "invest", [typed("pick-a", "stocks", 4800, { source: { entry: "a", amount: 5000, date: "2026-02-01" } }), typed("own", "stocks", 5), typed("gold1", "gold", 30)]);
    setListFor(start.years[2025], "US", "invest", [typed("past", "stocks", 11)]);
    const all = plan(start, mine(), { groups: [{ kind: "stocks", count: "all" }] });
    expect([all.change.before, all.change.after, all.change.notes.length]).toEqual([4835, 5030, 1]);
    let { state } = feed(saved(start), all.book);
    expect(list(state)).toEqual([["daily stocks", 5000], ["gold1", 30]]);
    expect(list(state, 2025)).toEqual([["past", 11]]);
    const back = plan(state, all.book, { groups: [{ kind: "stocks", count: "pick" }] });
    ({ state } = feed(state, back.book));
    expect(list(state)).toEqual([["gold1", 30], ["own", 5], ["pick-a", 4800]]);
    expect(feed(structuredClone(state), back.book).changed).toBe(false);
  });
  it("by a Contributor is refused, and theirs never moves lines others typed", () => {
    expect(plan(blank(), mine(), { groups: [{ kind: "stocks", count: "pick" }] }, { role: "contributor" }).problem).toMatch(/Editor/);
    const start = blank({ investChosen: ["US"] });
    setListFor(start.years[2026], "US", "invest", [typed("own", "stocks", 5)]);
    const all = plan(start, mine(), { groups: [{ kind: "stocks", count: "all" }] }, { role: "contributor" });
    expect(list(feed(saved(start), all.book, { role: "contributor" }).state)).toEqual([["daily stocks", 5000], ["own", 5]]);
  });
  it("one wallet can differ from its group", () => {
    const b = book([wallet("bank", "spending"), wallet("one"), wallet("two")], [move("a", "2026-02-01", 100, "one"), move("b", "2026-02-01", 30, "two")]);
    for (const w of b.wallets.slice(1)) w.invest = "stocks";
    const next = plan(blank(), b, { wallets: [{ id: "two", count: "none" }] });
    expect([next.change.before, next.change.after, next.invest.groups[0].mixed]).toEqual([130, 100, true]);
    const same = plan(blank(), next.book, { groups: [{ kind: "stocks", count: "all" }] });
    expect([same.change.after, same.invest.groups[0].mixed]).toEqual([130, false]);
  });
});

describe("today's worth", () => {
  const b = (invest, more = {}) => book([wallet("bank", "spending"), wallet("fund A", "children", { invest: "529-plan", opening: 500, start: 0, cash: 200, ...more }), wallet("fund B", "children", { invest: "529-plan", opening: 1000, start: 700 })],
    [move("a", "2026-02-01", 5000, "fund A"), move("b", "2026-02-01", 3500, "fund B")], invest);
  const worth = (more = {}) => [{ country: "US", from: 2026, kind: "529-plan", show: "worth", ...more }];
  it("is kept for the group alone, with the amount invested in every total", () => {
    const before = feed(blank(), b()).state;
    const { state } = feed(structuredClone(before), b(worth()));
    expect(state.investWorth).toEqual({ US: { aaa: { "529-plan": { year: 2026, worth: 10000, invested: 8500, gain: 800 } } } });
    expect(list(state)).toEqual(list(before));
    expect(JSON.stringify(state)).not.toMatch(/fund A|fund B/);
    expect(sharedWorth(state, "US", 2026)).toMatchObject([{ worthText: "$10,000", investedText: "Invested $8,500", gain: { word: "Gain", text: "$800" } }]);
    expect(sharedWorth(state, "US", 2025)).toEqual([]);
  });
  it("leaves out waiting cash when only what is invested counts, private wallets, and a gain nobody knows", () => {
    expect(feed(blank(), b(worth({ count: "invested" }))).state.investWorth.US.aaa["529-plan"].worth).toBe(9800);
    expect(feed(blank(), b(worth()), { hidden: new Set(["fund A"]) }).state.investWorth.US.aaa["529-plan"]).toMatchObject({ worth: 4500, gain: 300 });
    const { gain, worth: now } = feed(blank(), b(worth(), { start: undefined })).state.investWorth.US.aaa["529-plan"];
    expect([gain, now]).toEqual([undefined, 10000]);
  });
  it("goes at once when it is taken back, every wallet is private, or nothing counts", () => {
    const { state } = feed(blank(), b(worth()));
    for (const [book2, more] of [[b(), {}], [b(worth()), { hidden: new Set(["fund A", "fund B"]) }], [b(worth({ count: "none" })), {}]]) expect(feed(structuredClone(state), book2, more).state.investWorth).toBeUndefined();
  });
});

describe("what an independent review found", () => {
  const PICK = [{ country: "US", from: 2026, kind: "stocks", count: "pick" }];
  const WORTH = [{ country: "US", from: 2026, kind: "stocks", show: "worth" }];
  const mine = (invest, amount = 3000) => book([wallet("bank", "spending"), wallet("brok", "investing", { invest: "stocks" })], [move("m", "2026-02-01", amount, "brok")], invest);

  it("gives picking by hand no effect from someone who may not change Family, however it got into their Daily", () => {
    for (const role of ["contributor", "viewer"]) {
      let { state } = feed(blank({ years: { 2026: { id: "2026", usaInvestItems: [typed("own1", "stocks", 5000)] } } }), mine(), { member: "ownerid" });
      ({ state } = feed(state, mine(undefined, 100), { member: "other", role }));
      const before = [list(state), state.investKinds];
      ({ state } = feed(state, mine(PICK, 100), { member: "other", role }));
      expect([list(state), state.investKinds], role).toEqual(before);
    }
    // An Editor who picked and is made a Contributor: their record goes, and Daily counts for them again.
    let { state } = feed(blank(), mine(PICK), { role: "editor" });
    expect(state.investKinds["US:2026"].aaa.pick).toEqual(["stocks"]);
    ({ state } = feed(state, mine(PICK), { role: "contributor" }));
    expect([state.investKinds, list(state)]).toEqual([undefined, [["daily stocks", 3000]]]);
  });

  const old = (invest, more = {}) => book([wallet("bank", "spending"), wallet("A", "investing", { invest: "stocks" }), wallet("B", "investing", { invest: "stocks", ...more })],
    [{ id: "i", type: "income", date: "2025-01-02", amount: 20000, wallet: "bank", category: "income", note: "" }, move("a", "2025-02-01", 10000, "A"), move("b", "2025-02-01", 6000, "B")], invest);
  const zakat = (b, more) => { const start = blank(); start.years[2026].zakatRules = { investBy: "worth" }; const { state } = feed(saved(start), b, more); return { state, sheet: zakatSheetOf(state, "2026", "USD") }; };

  it("never makes Zakat smaller by leaving money out of today's worth", () => {
    for (const [name, b, more] of [
      ["shown in full", old(WORTH)],
      ["one private", old(WORTH), { hidden: new Set(["B"]) }],
      ["one not counted from now on", old([...WORTH, { country: "US", from: 2026, wallet: "B", count: "none" }])],
      ["cash left out from now on", old([{ ...WORTH[0], count: "invested" }], { cash: 6000, yearCash: [{ year: 2026, cash: 6000 }] })],
    ]) {
      const { state, sheet } = zakat(b, more);
      expect(sheet.totalUsd, name).toBe(20000);
      expect(Boolean(state.investWorth.US.aaa.stocks.part), name).toBe(name !== "shown in full");
      expect(zakatInvestNotes(state, sheet).join(" ").includes("is not shown in full"), name).toBe(name !== "shown in full");
    }
  });

  it("keeps the last worth of a year that ended, so its Zakat stays the same on 1 January", () => {
    const up = old(WORTH);
    up.entries.push({ id: "up", type: "income", date: "2026-05-01", amount: 4000, wallet: "A", category: "income", note: "" });
    const before = zakat(up);
    const later = structuredClone(up);
    later.entries.push({ id: "up2", type: "income", date: "2027-01-02", amount: 900, wallet: "A", category: "income", note: "" });
    const years = structuredClone(before.state);
    years.years[2027] = { id: "2027" };
    const { state } = feed(saved(years), later, { today: "2027-01-03" });
    expect(state.investWorth.US.aaa.stocks).toMatchObject({ year: 2027, worth: 20900, last: { year: 2026, worth: 20000 } });
    expect(zakatSheetOf(state, "2026", "USD").dueUsd).toBe(before.sheet.dueUsd);
    expect(feed(structuredClone(state), later, { today: "2027-02-03" }).state.investWorth).toEqual(state.investWorth);
    // Made private since: the kept worth goes as well.
    expect(feed(structuredClone(state), later, { today: "2027-02-03", forget: true }).state.investWorth.US.aaa.stocks.last).toBeUndefined();
  });

  it("settles after one visit when a choice is for a country Family does not have", () => {
    const { state } = feed(blank({ homes: ["US"] }), mine([{ country: "IN", from: 2026, kind: "stocks", count: "pick" }]));
    const again = feed(state, mine([{ country: "IN", from: 2026, kind: "stocks", count: "pick" }]));
    expect([again.changed, again.state.investKinds]).toEqual([false, undefined]);
  });
});
