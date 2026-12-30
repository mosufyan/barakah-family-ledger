import { describe, expect, it } from "vitest";
import { freshBook } from "../src/daily/book.js";
import { applyDailySend } from "../src/daily/send.js";
import { addPickedInvestments, cleanInvestChosen, investCandidates, investChosen, investMonths, pickedId, pickedNote, setInvestSource } from "../src/yearInvest.js";
import { fromDaily } from "../src/daily/send.js";
import { setListFor } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { listFor } from "../src/homes.js";
import { LEDGER } from "../e2e/household.js";

// Made-up wallets and amounts only.
const wallet = (id, kind, currency = "USD", more = {}) => ({ id, name: id, kind, icon: "creditcard.fill", color: "#3D7A9A", currency, opening: 0, inNetWorth: true, archived: false, ...more });
const move = (id, from, to, amount, date, more = {}) => ({ id, type: "transfer", amount, wallet: from, to, category: "transfer", note: "", date, ...more });
function book() {
  const b = freshBook();
  b.wallets = [wallet("Checking", "spending"), wallet("Broker one", "investing"), wallet("Roth IRA", "retirement"), wallet("529", "children"), wallet("Savings", "savings"), wallet("Rupees", "spending", "INR"), wallet("NPS", "retirement", "INR", { invest: "nps" }), wallet("Broker two", "investing"), wallet("Old IRA", "retirement")];
  b.entries = [
    move("t1", "Checking", "Roth IRA", 500, "2026-03-02"),
    move("t2", "Checking", "Broker one", 4000, "2026-04-10"),
    move("t3", "Broker one", "Checking", 3500, "2026-05-01"),
    move("t4", "Broker one", "Roth IRA", 100, "2026-05-02"),
    move("t5", "Checking", "Savings", 900, "2026-05-03"),
    move("t6", "Checking", "529", 250, "2025-12-30"),
    move("t7", "Rupees", "NPS", 5000, "2026-06-01"),
    move("t8", "Checking", "529", 300, "2026-12-30"),
    move("t9", "Broker two", "Broker one", 2000, "2026-06-05"),
    move("t10", "Old IRA", "Roth IRA", 700, "2026-06-06"),
  ];
  return b;
}

describe("investments a home chooses", () => {
  it("offers money moved in from any other kind of wallet, a brokerage too, in the home's own money and year, newest first", () => {
    const found = investCandidates(book(), "US", "2026", "2026-12-24");
    expect(found.map((x) => [x.entryId, x.to, x.amount, x.type, x.period])).toEqual([
      ["t4", "Roth IRA", 100, "roth-ira", "2026-05"],
      ["t2", "Broker one", 4000, "stocks", "2026-04"],
      ["t1", "Roth IRA", 500, "roth-ira", "2026-03"],
    ]);
    expect(investCandidates(book(), "US", "2025", "2026-12-24").map((x) => [x.entryId, x.type])).toEqual([["t6", "529-plan"]]);
    expect(investCandidates(book(), "IN", "2026", "2026-12-24").map((x) => [x.entryId, x.type])).toEqual([["t7", "nps"]]);
  });

  it("marks what was already added, so nothing goes in twice", () => {
    const found = investCandidates(book(), "US", "2026", "2026-12-24", [{ id: pickedId("t1") }]);
    expect(found.find((x) => x.entryId === "t1").added).toBe(true);
    expect(found.find((x) => x.entryId === "t2").added).toBe(false);
  });

  it("says when a picked transfer was changed or deleted in Daily, and nothing when it still matches", () => {
    const b = book();
    const line = { id: pickedId("t1"), amount: 500, source: { entry: "t1", amount: 500, date: "2026-03-02" } };
    expect(pickedNote(line, b)).toBe("");
    b.entries.find((e) => e.id === "t1").amount = 600;
    expect(pickedNote(line, b)).toBe("Changed in Daily");
    b.entries = b.entries.filter((e) => e.id !== "t1");
    expect(pickedNote(line, b)).toBe("Deleted in Daily");
    expect(pickedNote({ id: "x", amount: 1 }, b)).toBe("");
  });

  it("keeps only real homes in the setting", () => {
    expect(cleanInvestChosen(["US", "US", "XX", 3, null])).toEqual(["US"]);
    expect(cleanInvestChosen("US")).toEqual([]);
  });

  it("never lets Daily send investments for a home that chooses its own, and still sends the rest", () => {
    const state = normalizeState(structuredClone(LEDGER));
    state.investChosen = ["US"];
    const year = Object.keys(state.years)[0];
    const lines = [{ category: "invest-stocks", name: "Stocks", group: "", icon: "chart.line.uptrend.xyaxis", amount: 999 }];
    const asks = [{ country: "US", type: "invest", period: year, lines, member: "m1", owner: true, replaceTyped: true },
      { country: "IN", type: "invest", period: year, lines, member: "m1", owner: true, replaceTyped: true }];
    applyDailySend(state, { asks, auto: true });
    expect(investChosen(state, "US")).toBe(true);
    expect(listFor(state.years[year], "US", "invest").some((x) => String(x.id).startsWith("daily-"))).toBe(false);
    expect(listFor(state.years[year], "IN", "invest").some((x) => String(x.id).startsWith("daily-"))).toBe(true);
  });

  it("keeps a picked line's source and the setting when the ledger is saved and read back", () => {
    const state = normalizeState(structuredClone(LEDGER));
    state.investChosen = ["US"];
    const year = Object.values(state.years)[0];
    year.usaInvestItems = [{ id: "pick-t1", label: "Roth IRA", amount: 500, category: "roth-ira", period: "2026-03", source: { entry: "t1", amount: 500, date: "2026-03-02" } },
      { id: "bad", label: "Bad", amount: 1, category: "other", source: { entry: "<script>", amount: 1 } }];
    const back = normalizeState(JSON.parse(JSON.stringify(state)));
    expect(back.investChosen).toEqual(["US"]);
    const [good, bad] = Object.values(back.years)[0].usaInvestItems;
    expect(good.source).toEqual({ entry: "t1", amount: 500, date: "2026-03-02" });
    expect(bad.source).toBeUndefined();
  });
});

describe("changing investments, the same on the website and the iPhone", () => {
  it("choosing removes only the lines Daily worked out, in every year, and choosing Daily again keeps typed lines", () => {
    const state = normalizeState(structuredClone(LEDGER));
    const years = Object.values(state.years);
    setListFor(years[0], "US", "invest", [{ id: "daily-a", label: "Stocks", amount: 10 }, { id: "typed", label: "401(k)", amount: 20 }]);
    const removed = setInvestSource(state, "US", true, { listFor, setListFor, fromDaily });
    expect(removed).toBeGreaterThanOrEqual(1);
    expect(investChosen(state, "US")).toBe(true);
    expect(listFor(years[0], "US", "invest").map((x) => x.id)).toEqual(["typed"]);
    setInvestSource(state, "US", false, { listFor, setListFor, fromDaily });
    expect(investChosen(state, "US")).toBe(false);
    expect(listFor(years[0], "US", "invest").map((x) => x.id)).toEqual(["typed"]);
  });

  it("adds ticked transfers once, keeps their source, and falls back to Other for an unknown type", () => {
    const offer = investCandidates(book(), "US", "2026", "2026-12-24");
    const list = [];
    const allowed = new Set(["stocks"]);
    expect(addPickedInvestments(list, offer, offer.map((x) => x.id), { allowed, stamp: "now" })).toBe(3);
    expect(list.map((x) => [x.category, x.amount, x.source.entry])).toEqual([["other", 100, "t4"], ["stocks", 4000, "t2"], ["other", 500, "t1"]]);
    expect(addPickedInvestments(list, offer, offer.map((x) => x.id), { allowed, stamp: "now" })).toBe(0);
    expect(addPickedInvestments(list, offer, ["not-offered"], { allowed, stamp: "now" })).toBe(0);
  });

  it("repeats monthly only up to this month, or December in a past year, and never past it", () => {
    expect(investMonths("2026", "2026-12-24", 10, true)).toEqual([10, 11, 12]);
    expect(investMonths("2025", "2026-06-10", 11, true)).toEqual([11, 12]);
    expect(investMonths("2026", "2026-06-10", 3, true)).toEqual([3, 4, 5, 6]);
    expect(investMonths("2026", "2026-06-10", 9, true)).toEqual([9]);
    expect(investMonths("2026", "2026-06-10", 4, false)).toEqual([4]);
    expect(investMonths("2026", "2026-06-10", 40, false)).toEqual([12]);
  });

  it("keeps picked ids short enough to stay the same after saving", () => {
    const id = pickedId("x".repeat(200));
    expect(id.length).toBeLessThanOrEqual(64);
    expect(normalizeState({ ...structuredClone(LEDGER) }) && id).toBe(id);
  });
});
