import { beforeEach, describe, expect, it } from "vitest";
import { checkDailyBook } from "../lib/dailyBook.js";
import { dailySums, freshBook } from "../src/daily/book.js";
import { compareWords, feeEntry, lastRate, pairOf, rateWords, rememberRate, todaysRate, TransferRate, usedMyRate } from "../src/daily/transferRate.js";

const LIVE = { INR: 93.5, JPY: 160, KWD: 0.32, EUR: 0.9 };
const made = (from, to, amount, rate) => {
  const r = new TransferRate({ mine: true });
  r.follow(from, to, amount, () => rate);
  return r;
};

// The same examples are in apps/barakah-ios/tests/main.swift ("Transfer rates").
describe("a transfer's rate", () => {
  it("reads the same way round whichever way the money goes", () => {
    expect(pairOf("USD", "INR")).toEqual({ one: "USD", more: "INR", ahead: true });
    expect(pairOf("INR", "USD")).toEqual({ one: "USD", more: "INR", ahead: false });
    expect(todaysRate(LIVE, "INR", "USD")).toBe(93.5);
    expect(rateWords(93.5, "INR", "USD")).toBe("1 USD = ₹93.50");
    expect(rateWords(3.125, "USD", "KWD")).toBe("1 KWD = $3.125");
  });

  it("links the two boxes, and a new amount keeps the rate", () => {
    const r = made("USD", "INR", 1000, 93.5);
    expect([r.rateText, r.arrivedText]).toEqual(["93.5", "93500"]);
    r.typeRate("93.1");
    expect(r.arrivedText).toBe("93100");
    r.typeArrived("93,250.50");
    expect(r.rateText).toBe("93.2505");
    r.follow("USD", "INR", 2000, () => null);
    expect([r.rateText, r.arrivedText, r.toSave(93.5)]).toEqual(["93.2505", "186501", 186501]);
    r.typeRate("");
    expect([r.arrivedText, r.problem(93.5)]).toEqual(["", "Type the rate, or the amount that arrives."]);
  });

  it("works from rupees to dollars", () => {
    const r = made("INR", "USD", 93500, 93.5);
    expect(r.arrivedText).toBe("1000");
    r.typeRate("100");
    expect(r.arrivedText).toBe("935");
    r.typeArrived("990");
    expect(r.rateText).toBe("94.4444");
    // Swapped, the rate stays and the money goes the other way.
    r.typeRate("100");
    r.follow("USD", "INR", 10, () => null);
    expect(r.arrivedText).toBe("1000");
  });

  it("rounds what arrives to the currency's own coins", () => {
    expect(made("USD", "JPY", 10.55, 160.33).toSave(160)).toBe(1691);
    expect(made("USD", "KWD", 100, 3.0977).toSave(3.125)).toBe(32.282);
    expect(made("USD", "INR", 0.33, 93.333).toSave(93.5)).toBe(30.8);
  });

  it("waits for the amount when what arrives is typed first", () => {
    const r = made("USD", "INR", null, 93.5);
    r.typeArrived("93000");
    expect(r.rateText).toBe("");
    for (const amount of [1, 10, 100, 1000]) r.follow("USD", "INR", amount, () => null);
    expect([r.rateText, r.arrivedText, r.problem(93.5)]).toEqual(["93", "93000", ""]);
  });

  it("leaves an unchanged transfer as it was, to the last digit", () => {
    const first = { amount: 1000, toAmount: 93123.456789, arrived: 93123.456789, from: "USD", to: "INR" };
    const r = new TransferRate({ first });
    r.follow("USD", "INR", 1000, () => null);
    expect([r.mode, r.rateText, r.arrivedText]).toEqual(["mine", "93.1235", "93123.46"]);
    expect(r.toSave(80)).toBe(93123.456789);
    r.follow("USD", "INR", 1001, () => null);
    expect(r.toSave(80)).toBe(93216.58);
    r.follow("USD", "INR", 1000, () => null);
    expect(r.toSave(80)).toBe(93123.456789);
    r.follow("USD", "JPY", 1000, () => 160);
    expect(r.toSave(80)).toBe(160000);
    r.follow("USD", "INR", 1000, () => null);
    expect(r.toSave(80)).toBe(93123.456789);
  });

  it("gives an old transfer no amount that arrived unless it is changed", () => {
    const r = new TransferRate({ first: { amount: 1000, arrived: 93500, from: "USD", to: "INR" } });
    r.follow("USD", "INR", 1000, () => null);
    expect([r.arrivedText, r.toSave(93.5), r.problem(null)]).toEqual(["93500", undefined, ""]);
    r.typeRate("90");
    expect(r.toSave(93.5)).toBe(90000);
  });

  it("refuses zero, negative, junk and absurd numbers, and says why", () => {
    const r = made("USD", "INR", 1000, 93.5);
    for (const text of ["0", "-5", "abc", "1.2.3"]) {
      r.typeRate(text);
      expect([text, r.problem(93.5)]).toEqual([text, "Use a number above 0."]);
    }
    r.typeRate("9350000");
    expect(r.problem(93.5)).toBe("That is very far from today's rate, 1 USD = ₹93.50. Check it.");
    r.typeRate("9000000000");
    expect(r.problem(null)).toBe("That is more than Barakah can keep.");
    expect(made("INR", "USD", 0.1, 93.5).problem(93.5)).toBe("Less than $0.01 would arrive. Check the amount and the rate.");
  });

  it("says so without today's rate, and one's own still works", () => {
    expect(todaysRate(null, "USD", "INR")).toBeNull();
    expect(todaysRate({ INR: 93.5 }, "INR", "EUR")).toBeNull();
    const r = new TransferRate();
    r.follow("USD", "INR", 1000, () => null);
    expect([r.problem(null), r.toSave(null)]).toEqual(["Today's rate is not available right now. Choose My rate and type it.", null]);
    r.choose("mine", null);
    r.typeRate("93.1");
    expect([r.problem(null), r.toSave(null)]).toEqual(["", 93100]);
  });

  it("works out today's rate", () => {
    const r = new TransferRate();
    r.follow("USD", "INR", 1000, () => null);
    expect([r.words(93.5), r.toSave(93.5)]).toEqual(["1 USD = ₹93.50 today", 93500]);
    r.choose("mine", 93.5);
    expect([r.rateText, r.words(93.5)]).toEqual(["93.5", "Same as today's rate"]);
  });

  it("compares with today's in the currencies' own words", () => {
    expect(compareWords(93.1, 93.5, "USD", "INR")).toBe("₹0.40 less per dollar than today's ₹93.50");
    expect(compareWords(94, 93.5, "INR", "USD")).toBe("₹0.50 more per dollar than today's ₹93.50");
    expect(compareWords(1.36, 1.37, "USD", "CAD")).toMatch(/0\.01 less per USD than today's /);
    expect(compareWords(93.501, 93.5, "USD", "INR")).toBe("Same as today's rate");
  });
});

const wallet = (id, currency) => ({ id, name: id, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency, opening: 5000, inNetWorth: true, archived: false });
const move = (id, date, amount, toAmount, more) => ({ id, type: "transfer", amount, wallet: "us", to: "in", ...(toAmount ? { toAmount } : {}), category: "transfer", note: "", date, ...more });
const book = () => Object.assign(freshBook(), { wallets: [wallet("us", "USD"), wallet("in", "INR"), wallet("jp", "JPY")] });

it("the last rate is the newest transfer's of that pair, either way", () => {
  const b = book();
  b.entries = [move("a", "2026-12-02", 100, 9100), move("b", "2026-12-09", 9300, 100, { wallet: "in", to: "us" }), move("c", "2026-12-20", 100), move("d", "2026-12-21", 100, 16000, { to: "jp" })];
  expect(lastRate(b, "USD", "INR")).toBe(93);
  expect(lastRate(b, "INR", "USD")).toBe(93);
  expect(lastRate(b, "INR", "JPY")).toBeNull();
});

it("a fee is a bank fee in the wallet sent from, on the same day, and the server takes both", () => {
  const b = book();
  const sent = move("t", "2026-12-20", 1000, 93100);
  const fee = feeEntry(b, sent, 3.99, "f", "groceries");
  expect(fee).toEqual({ id: "f", type: "expense", amount: 3.99, wallet: "us", category: "fees", note: "Transfer fee", date: "2026-12-20" });
  b.entries.push(sent, fee);
  expect(checkDailyBook(b).problem).toBeFalsy();
  const balances = dailySums(b, LIVE, "2026-12-31").balances();
  expect([balances.get("us"), balances.get("in")]).toEqual([5000 - 1000 - 3.99, 5000 + 93100]);
  b.categories = b.categories.filter((c) => c.id !== "fees");
  expect(feeEntry(b, { ...sent, now: true }, 1, "f", "groceries")).toMatchObject({ category: "groceries", now: true });
});

describe("on this device", () => {
  const kept = new Map();
  beforeEach(() => {
    kept.clear();
    globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, v) };
  });
  it("remembers who used their own rate", () => {
    expect(usedMyRate()).toBe(false);
    rememberRate("mine");
    expect(usedMyRate()).toBe(true);
    rememberRate("today");
    expect(usedMyRate()).toBe(false);
  });
});
