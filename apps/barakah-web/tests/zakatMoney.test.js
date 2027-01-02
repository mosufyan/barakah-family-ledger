import { describe, expect, it } from "vitest";
import { dailySums } from "../src/daily/book.js";
import { cleanZakatMoney, zakatChoice, zakatDetail, zakatMoneyOf, zakatSpan } from "../src/daily/zakatMoney.js";

const due = { calendar: "islamic", month: 9, day: 1 };
const wallet = (id, kind, more = {}) => ({ id, name: id, kind, currency: "USD", country: "US", opening: 0, inNetWorth: true, archived: false, ...more });
const entry = (id, type, amount, on, from, more = {}) => ({ id, type, amount, wallet: from, category: type === "transfer" ? "transfer" : "c", note: "", date: on, ...more });
const book = (wallets, entries, zakat) => ({ version: 1, wallets, entries, groups: [{ id: "g", name: "G", color: "#111111", type: "expense" }], categories: [{ id: "c", name: "Pay", group: "g", icon: "x" }, { id: "transfer", name: "Transfer", group: "g", icon: "x" }], bills: [], imports: [], budget: { sections: [] }, settings: { currency: "USD", ...(zakat ? { zakat } : {}) } });
const given = (b, today, hidden) => [b, dailySums(b, { base: "USD", USD: 1, INR: 100 }, today), { year: 2027, due, hidden }];
const money = (b, today = "2027-01-01", hidden = new Set()) => zakatMoneyOf(...given(b, today, hidden));
const detail = (b, today = "2027-01-01", hidden = new Set()) => zakatDetail(...given(b, today, hidden));

describe("the year Zakat is counted over", () => {
  it("runs from 1 Ramadan to the last day of Shaban", () => expect(zakatSpan(due, 2027)).toEqual({ from: "2026-02-18", to: "2027-02-07", day: "2027-02-08" }));
  it("uses 1 Ramadan when no day was chosen", () => expect(zakatSpan(null, 2027)?.day).toBe("2027-02-08"));
  it("follows a calendar day, 29 February too", () => expect(zakatSpan({ calendar: "gregorian", month: 2, day: 29 }, 2028)).toEqual({ from: "2027-02-28", to: "2028-02-28", day: "2028-02-29" }));
});

describe("new money is what came in, less what was spent", () => {
  it("is 40,000 when 50,000 came in and 10,000 was spent", () => {
    const { US } = money(book([wallet("bank", "savings", { opening: 60000 })], [entry("a", "income", 50000, "2026-05-01", "bank"), entry("b", "expense", 10000, "2026-06-01", "bank")])).homes;
    expect([US.cash, US.flow]).toEqual([100000, { in: 50000, out: 10000, away: 0, cross: 0, fresh: 40000 }]);
  });
  it("counts the first day of the span, and not the day before or the Zakat day itself", () => {
    const at = (day, today) => money(book([wallet("bank", "savings")], [entry("a", "income", 700, day, "bank")]), today).homes.US?.flow?.fresh ?? 0;
    expect([at("2026-02-17"), at("2026-02-18"), at("2027-02-07", "2027-02-20"), at("2027-02-08", "2027-02-20")]).toEqual([0, 700, 700, 0]);
  });
  it("keeps its figures once the day is over", () => {
    const b = book([wallet("bank", "savings", { opening: 1000 })], [entry("a", "income", 500, "2027-02-07", "bank"), entry("b", "income", 9000, "2027-02-08", "bank")]);
    expect(money(b, "2027-03-01").homes.US).toMatchObject({ cash: 1500, flow: { fresh: 500 } });
  });
  it("a move between own accounts is never new money, also to another country", () => {
    const b = book([wallet("one", "spending", { opening: 5000 }), wallet("two", "savings"), wallet("far", "savings", { country: "IN", currency: "INR" })], [entry("t", "transfer", 3000, "2026-07-01", "one", { to: "two" }), entry("x", "transfer", 1000, "2026-08-01", "two", { to: "far", toAmount: 100000 })]);
    const { US, IN } = money(b).homes;
    expect([US.flow.fresh + IN.flow.fresh / 100, US.flow.away, IN.flow.away]).toEqual([0, 0, 0]);
  });
  it("takes off what went to accounts that are not counted", () => {
    const b = book([wallet("bank", "savings"), wallet("ira", "retirement")], [entry("a", "income", 1000, "2026-05-01", "bank"), entry("t", "transfer", 300, "2026-06-01", "bank", { to: "ira" })]);
    expect(money(b).homes.US.flow).toEqual({ in: 1000, out: 0, away: 300, cross: 0, fresh: 700 });
  });
  it("money in a wallet named for another country has reached it, until its person says no", () => {
    const wallets = [wallet("bank", "savings", { opening: 15000 }), wallet("out", "other", { name: "Sent to India" }), wallet("far", "savings", { country: "IN", currency: "INR", opening: 100 })];
    const moves = [entry("t", "transfer", 15000, "2026-05-01", "bank", { to: "out" })];
    expect(money(book(wallets, moves)).homes.US).toEqual({ sent: { IN: 15000 } });
    expect(money(book(wallets, moves, { share: true, sent: [{ wallet: "out", arrived: false }] })).homes.US.flow).toMatchObject({ fresh: -15000, away: 15000 });
  });
});

describe("accounts that count only when included", () => {
  const wallets = [wallet("bank", "savings", { opening: 10 }), wallet("ira", "retirement", { opening: 900, start: 700 }), wallet("kid", "children", { opening: 50 }), wallet("gift card", "spending", { opening: 5, inNetWorth: false }), wallet("life insurance", "investing", { opening: 7, inNetWorth: false })];
  it("are left out by themselves and listed by what they are", () => {
    expect(money(book(wallets, [])).homes.US).toEqual({ cash: 10 });
    expect(detail(book(wallets, [])).notCounted.map((x) => x.id)).toEqual(["retirement", "children", "insurance", "gift"]);
  });
  it("count with both figures once included, and their new money is new", () => {
    const b = book(wallets, [entry("a", "income", 100, "2026-05-01", "bank"), entry("t", "transfer", 100, "2026-06-01", "bank", { to: "ira" })], { share: true, include: ["ira"] });
    expect(money(b).homes.US).toMatchObject({ cash: 10, more: { retirement: { worth: 1000, put: 800 } }, flow: { away: 0, fresh: 100 } });
  });
});

describe("investments and debts", () => {
  it("says what was put in, what it is worth, and what is new", () => {
    const b = book([wallet("bank", "savings", { opening: 1000 }), wallet("Stocks", "investing", { invest: "stocks", opening: 1200, start: 1000 })], [entry("t", "transfer", 300, "2026-09-01", "bank", { to: "Stocks" })]);
    expect(money(b).homes.US.invest).toEqual({ stocks: { worth: 1500, put: 1300, added: 300 } });
  });
  it("says so when what was put in was never typed", () => expect(money(book([wallet("Stocks", "investing", { invest: "stocks", opening: 1200 })], [])).homes.US.invest.stocks).toEqual({ worth: 1200, put: 1200, added: 0, unsure: true }));
  it("takes a card off in full and a loan only once its payment is known", () => {
    const wallets = [wallet("Visa", "debt", { opening: -900 }), wallet("Car loan", "debt", { opening: -18000 })];
    expect(money(book(wallets, [])).homes.US.debts).toEqual({ cards: { owed: 900, off: 900 }, loans: { owed: 18000, off: 0, ask: true } });
    expect(money(book(wallets, [], { share: true, debts: [{ wallet: "Car loan", type: "loan", monthly: 450 }] })).homes.US.debts.loans).toEqual({ owed: 18000, off: 5400 });
  });
  it("a card counts the same whether it is paid off or not", () => {
    const wallets = [wallet("bank", "savings", { opening: 1000 }), wallet("Visa", "debt")];
    const spent = entry("a", "expense", 100, "2026-05-01", "Visa");
    const left = (entries) => { const { cash, flow, debts } = money(book(wallets, entries)).homes.US; return cash - flow.fresh - (debts?.cards.off ?? 0); };
    expect([left([spent]), left([spent, entry("p", "transfer", 100, "2026-06-01", "bank", { to: "Visa" })])]).toEqual([1000, 1000]);
  });
});

describe("what leaves someone's Daily", () => {
  const b = book([wallet("bank", "savings", { opening: 10 }), wallet("secret", "savings", { opening: 777 }), wallet("Visa", "debt", { opening: -5 })], [entry("a", "income", 50, "2026-05-01", "secret")]);
  it("is sums only, without private wallets", () => {
    const got = money(b, undefined, new Set(["secret"]));
    expect(JSON.stringify(got)).not.toMatch(/secret|777|bank|Visa|Pay/);
    expect([got.part, got.homes.US.flow]).toEqual([true, undefined]);
  });
  it("a private wallet is not in the details either", () => expect(JSON.stringify(detail(b, undefined, new Set(["secret"])))).not.toMatch(/secret|777/));
});

it("says the second amount in the money the page is shown in", () => {
  const b = book([wallet("bank", "savings", { opening: 10 }), wallet("far", "savings", { country: "IN", currency: "INR", opening: 500 })], []);
  const at = (shown) => { const [one, sums, rest] = given(b, "2027-01-01", new Set()); return zakatDetail(one, sums, { ...rest, shown }).cash.map((x) => x.other); };
  expect([at("USD"), at("INR")]).toEqual([["", "$5"], ["₹1,000", ""]]);
});

describe("choosing", () => {
  const b = book([wallet("bank", "savings"), wallet("ira", "retirement"), wallet("Visa", "debt"), wallet("out", "other")], [], { share: true, include: ["ira", "gone"] });
  it("keeps the other choices and forgets wallets that are gone", () => expect(zakatChoice(b, { debt: { wallet: "Visa", type: "loan", monthly: 20 } })).toEqual({ share: true, include: ["ira"], debts: [{ wallet: "Visa", type: "loan", monthly: 20 }] }));
  it("includes and takes out", () => expect(zakatChoice(b, { include: { wallets: ["ira"], on: false } })).toEqual({ share: true }));
  it("refuses what does not fit", () => {
    for (const change of [{ share: "yes" }, { include: { wallets: ["bank"], on: true } }, { include: { wallets: ["nobody"], on: true } }, { include: null }, { debt: { wallet: "ira", type: "loan" } }, { debt: { wallet: "Visa", type: "loan", monthly: -1 } }, { debt: { wallet: "Visa", type: "x" } }, { sent: { wallet: "bank", arrived: true } }]) expect(zakatChoice(b, change)).toBeNull();
  });
});

describe("what the server keeps", () => {
  const good = { year: 2027, from: "2026-02-18", to: "2027-02-07", day: "2027-02-08", on: "2027-01-01", homes: { US: { cash: 5, invest: { stocks: { worth: 3, put: 2, added: 1 } }, more: { retirement: { worth: 2, put: 1 } }, debts: { loans: { owed: 9, off: 3, ask: true } }, sent: { US: 4 }, flow: { in: 5, out: 3, away: 0, cross: 0, fresh: 2 } } } };
  it("keeps a good one whole", () => expect(cleanZakatMoney({ 2027: { m1: good } }, ["US"])).toEqual({ 2027: { m1: good } }));
  it("drops names, other countries, earlier years and impossible amounts", () => {
    const bad = { ...good, homes: { US: { cash: 1e99, wallets: ["a"], debts: { cards: { owed: 1, off: 2 } }, more: { secret: { worth: 1, put: 1 } } }, IN: { cash: 5 } } };
    expect(cleanZakatMoney({ 2027: { m1: bad, "<b>": good, m2: null }, 2026: { m1: { ...good, year: 2026 } }, 2028: { m1: good } }, ["US"])).toBeUndefined();
  });
});
