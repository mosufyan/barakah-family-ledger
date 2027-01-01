import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { barakahAsks, dailySums, freshBook, removeWallet, shownBalance, typedValue, wantedBalance } from "../src/daily/book.js";
import { seenByOthers } from "../lib/dailyShare.js";
import { reportFigures, reportSheets } from "../src/daily/report.js";

/** A stand-in for the browser's window, so a form's own rules can be run without one. */
const seen = vi.hoisted(() => ({ form: null }));
vi.mock("../src/domCss.js", () => ({ applyDataCss: () => {} }));
vi.mock("../src/formSteps.js", () => ({
  openDialog: () => {
    const heard = {};
    const parts = { ".d-form-body": { innerHTML: "", querySelector: () => null, querySelectorAll: () => [] }, ".d-problem": { textContent: "", scrollIntoView() {} }, '[type="submit"]': { disabled: false } };
    const form = {
      elements: {}, classList: { add() {}, remove() {} }, contains: () => false, querySelector: (x) => parts[x] ?? { focus() {} }, querySelectorAll: () => [],
      addEventListener: (type, run) => (heard[type] = run),
    };
    const dialog = { querySelector: () => form, addEventListener() {}, close() {} };
    seen.form = { heard, form, body: () => parts[".d-form-body"].innerHTML, save: parts['[type="submit"]'] };
    return dialog;
  },
}));
const saved = vi.hoisted(() => ({ book: null }));
vi.mock("../src/cloud.js", () => ({
  cloudDaily: vi.fn(), cloudRates: vi.fn(async () => ({})), cloudShareDaily: vi.fn(), cloudAddReceipt: vi.fn(), cloudReceipt: vi.fn(), cloudReceipts: vi.fn(async () => []), cloudRemoveReceipt: vi.fn(),
  cloudSaveDaily: vi.fn(async (book) => { saved.book = book; return { updatedAt: "2026-12-21T12:00:00.000Z" }; }),
}));

const TODAY = "2026-12-21";
const RATES = { INR: 85 };
const DECEMBER = { start: "2026-12-01", end: "2026-12-31" };
const wallet = (id, name, currency, opening, kind = "spending") => ({ id, name, kind, icon: "creditcard.fill", color: "#3D7A9A", currency, opening, inNetWorth: true, archived: false });
const entry = (id, type, amount, from, date, more = {}) => ({ id, type, amount, wallet: from, category: type === "income" ? "salary" : type === "transfer" ? "transfer" : "groceries", note: id, date, ...more });
const made = (wallets, entries = []) => Object.assign(freshBook(), { wallets, entries });
/** One of each: a day that has passed, a later day added now, and a later day that waits. */
const three = () => made([wallet("bank", "Bank", "USD", 1000), wallet("vault", "Vault", "USD", 0, "savings")], [
  entry("Past pay", "income", 500, "bank", "2026-12-02"), entry("Pay now", "income", 50, "bank", "2026-12-30", { now: true }), entry("Later pay", "income", 9, "bank", "2026-12-30"),
  entry("Past food", "expense", 60, "bank", "2026-12-05"), entry("Now food", "expense", 40, "bank", "2026-12-28", { now: true }), entry("Later food", "expense", 7, "bank", "2026-12-29"),
  entry("Now move", "transfer", 20, "bank", "2026-12-27", { to: "vault", now: true }), entry("Later move", "transfer", 5, "bank", "2026-12-29", { to: "vault" }),
]);

beforeAll(() => {
  vi.useFakeTimers({ now: new Date(2026, 11, 21, 12), toFake: ["Date"] });
  vi.stubGlobal("document", { activeElement: null });
});
afterAll(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("one figure for one period, on every page", () => {
  it("agrees in every sum", () => {
    const book = three();
    book.budget.sections = [{ id: "s", name: "Living", fixed: false, lines: [{ category: "groceries", amount: 300 }] }];
    const sums = dailySums(book, RATES, TODAY);
    const list = sums.entriesIn(DECEMBER);
    expect(list).toHaveLength(8);
    const [spent, year, now] = [sums.totals(list), sums.year(2026, "expense"), sums.progress(DECEMBER)];
    expect(spent).toEqual({ income: 550, expenses: 100, left: 450 });
    expect(sums.running(DECEMBER)[20]).toBe(100);
    expect(sums.running(DECEMBER).at(-1)).toBe(100);
    expect(year.total).toBe(100);
    expect(year.months[11]).toBe(100);
    expect(sums.slices(list, "expense").map((x) => x.amount)).toEqual([100]);
    expect(sums.slices(list, "income").map((x) => x.amount)).toEqual([550]);
    expect([now.income, now.spent, now.sections[0].lines[0].left, now.left, now.toSavings]).toEqual([550, 100, 200, 450, 20]);
    expect(sums.balances().get("bank")).toBe(1000 + 550 - 100 - 20);
    expect(sums.sendLines("expense", "US", 2026, 12).map((x) => x.amount)).toEqual([100]);
    const report = reportFigures(book, RATES, TODAY, DECEMBER);
    expect([report.now.income, report.now.expenses, report.now.saved]).toEqual([550, 100, 20]);
    expect(report.steps.reduce((sum, x) => sum + x.expenses, 0)).toBe(100);
    expect(report.biggest.map((x) => x.note)).toEqual(["Past food", "Now food"]);
    expect(report.entries).toHaveLength(8);
    const sheet = reportSheets(report).at(-1)[1];
    expect(sheet.filter((x) => String(x[2]).endsWith("(scheduled)")).map((x) => x.at(-1))).toEqual(["", "", ""]);
    expect(sheet.slice(1).reduce((sum, x) => sum + (x[1] === "Expense" ? -Number(x.at(-1)) : 0), 0)).toBe(100);
    // What waits is still to be seen, and counts once its day comes.
    expect(sums.upcoming(45).map((x) => x.entry.note)).toEqual(["Later food", "Later move", "Later pay"]);
    const after = dailySums(book, RATES, "2026-12-31");
    expect([after.totals(after.entriesIn(DECEMBER)).expenses, after.year(2026, "expense").total, after.running(DECEMBER).at(-1), after.progress(DECEMBER).spent]).toEqual([107, 107, 107, 107]);
  });

  it("agrees with several countries together and one at a time", () => {
    const book = three();
    book.wallets.push(wallet("india", "India", "INR", 0));
    book.entries.push(entry("ip", "expense", 850, "india", "2026-12-03"), entry("in", "expense", 1700, "india", "2026-12-26", { now: true }), entry("il", "expense", 8500, "india", "2026-12-27"));
    for (const [country, amount] of [["", 130], ["IN", 2550], ["US", 100]]) {
      const sums = dailySums(book, RATES, TODAY, country);
      const figures = [sums.totals(sums.entriesIn(DECEMBER)).expenses, sums.running(DECEMBER)[20], sums.year(2026, "expense").total, sums.progress(DECEMBER).spent, sums.slices(sums.entriesIn(DECEMBER), "expense")[0].amount];
      for (const figure of figures) expect(figure, country).toBeCloseTo(amount, 6);
    }
  });

  it("puts money added now for next month in next month, and nothing scheduled there", () => {
    const book = made([wallet("bank", "Bank", "USD", 100)], [entry("a", "expense", 30, "bank", "2027-01-05", { now: true }), entry("b", "expense", 4, "bank", "2027-01-06")]);
    const sums = dailySums(book, RATES, TODAY);
    const january = { start: "2027-01-01", end: "2027-01-31" };
    expect([sums.totals(sums.entriesIn(DECEMBER)).expenses, sums.totals(sums.entriesIn(january)).expenses, sums.running(january).at(-1), sums.progress(january).spent, sums.year(2027, "expense").total]).toEqual([0, 30, 30, 30, 30]);
  });

  describe("as the pages write it", () => {
    let page, daily, view;
    beforeEach(async () => {
      const store = await import("../src/daily/store.js");
      const { cloudDaily } = await import("../src/cloud.js");
      const { dailyPage } = await import("../src/daily/views.js");
      cloudDaily.mockResolvedValue({ book: three(), updatedAt: null });
      store.closeDaily();
      await store.refreshDaily();
      daily = store.daily;
      view = { place: "overview", part: { overview: "overview", budget: "remaining" }, trail: [], flow: "expense", split: false, opened: new Set(), search: "", type: "", most: 200, year: 2026, send: {} };
      page = (part, more = {}) => dailyPage({ ...view, ...more, trail: more.trail ?? [], part: { overview: part, budget: part } });
    });

    it("shows $100 spent on Overview, Spending, Year, List and Budget", () => {
      expect(daily.sums.today).toBe(TODAY);
      expect(page("overview")).toContain("<p>Spent this month</p><strong>$100</strong>");
      expect(page("spending")).toContain("<span>Expenses</span><strong>$100</strong>");
      expect(page("spending")).toContain("5 transactions");
      expect(page("year")).toContain("<p>Spent in 2026</p><strong>$100</strong>");
      expect(page("year")).toMatch(/Groceries.{0,120}<span class="d-amount">\$100<\/span>/s);
      expect(page("list")).toContain("<span>Expenses</span><strong>$100</strong>");
      expect(page("remaining", { place: "budget" })).toContain('<span class="muted">$100.00</span>');
      expect(page("spending", { trail: ["slice:groceries"] })).toMatch(/<strong>\$100<\/strong><p>2 transactions/);
      for (const part of ["overview", "spending", "year", "list"]) expect(page(part), part).not.toContain("$107");
    });

    it("lists what was added now under Latest, and marks what waits in the list", () => {
      const latest = page("overview").split("Latest")[1].split("Coming up")[0];
      expect(latest).toContain("Pay now");
      expect(latest).toContain("Now food");
      expect(latest).not.toContain("Later");
      expect(page("overview").split("Coming up")[1]).toContain("Later food");
      const rows = page("list").split('class="d-row"').slice(1);
      const marked = (name) => rows.find((x) => x.includes(name)).includes("<small>Scheduled</small>");
      expect(["Later food", "Later move", "Later pay", "Now food", "Past food"].map(marked)).toEqual([true, true, true, false, false]);
    });
  });
});

describe("deleting a wallet", () => {
  const balance = (book, id) => dailySums(book, RATES, TODAY).balances().get(id);

  it("leaves a transfer that has not happened out of the other wallet", () => {
    for (const [gone, kept, start] of [["vault", "bank", 1000], ["bank", "vault", 0]]) {
      const book = made([wallet("bank", "Bank", "USD", 1000), wallet("vault", "Vault", "USD", 0, "savings")], [entry("t", "transfer", 300, "bank", "2026-12-28", { to: "vault" })]);
      removeWallet(book, gone, TODAY, RATES);
      expect(balance(book, kept)).toBe(start);
      expect(book.entries).toEqual([]);
    }
  });

  it("still counts one that was added now, or has passed", () => {
    for (const more of [{ date: "2026-12-28", now: true }, { date: "2026-12-01" }]) {
      const book = made([wallet("bank", "Bank", "USD", 1000), wallet("vault", "Vault", "USD", 0, "savings")], [entry("t", "transfer", 300, "bank", "2026-12-28", { to: "vault", ...more })]);
      removeWallet(book, "vault", TODAY, RATES);
      expect(balance(book, "bank")).toBe(700);
    }
  });

  it("keeps money that changed currency at what it was worth", () => {
    const book = made([wallet("bank", "Bank", "USD", 1000), wallet("india", "India", "INR", 0)], [entry("t", "transfer", 100, "bank", "2026-12-01", { to: "india" })]);
    expect(balance(book, "india")).toBe(8500);
    const shared = seenByOthers(book, { private: ["bank"] }, TODAY, RATES);
    expect(balance(shared, "india")).toBe(8500);
    removeWallet(book, "bank", TODAY, RATES);
    expect(balance(book, "india")).toBe(8500);
  });

  it("uses the amount that arrived when it is known", () => {
    const book = made([wallet("bank", "Bank", "USD", 1000), wallet("india", "India", "INR", 0)], [entry("t", "transfer", 100, "bank", "2026-12-01", { to: "india", toAmount: 8300 })]);
    expect(balance(seenByOthers(book, { private: ["bank"] }, TODAY, RATES), "india")).toBe(8300);
    removeWallet(book, "bank", TODAY, RATES);
    expect(balance(book, "india")).toBe(8300);
  });
});

describe("a comma for the decimal point", () => {
  it("reads one or two digits after a single comma as cents", () => {
    expect(["12,50", "1,5", "€12,50", "0,99", "12,50+3", "3+1,5", "1.234,56"].map((x) => typedValue(x))).toEqual([12.5, 1.5, 12.5, 0.99, 15.5, 4.5, 1234.56]);
  });
  it("still reads commas between thousands and lakhs", () => {
    expect(["1,250", "1,23,456", "12,34,567.50", "1,234,567", "1,234.5", "1,250+1,250"].map((x) => typedValue(x))).toEqual([1250, 123456, 1234567.5, 1234567, 1234.5, 2500]);
  });
});

describe("Barakah's yearly pages", () => {
  it("get money added now for a later month today", () => {
    const book = made([wallet("bank", "Bank", "USD", 1000)], [entry("n", "expense", 40, "bank", "2026-12-28", { now: true }), entry("s", "expense", 7, "bank", "2026-12-29")]);
    const sent = barakahAsks(book, dailySums(book, RATES, "2026-11-30")).filter((x) => x.type === "expense" && x.lines.length);
    expect(sent.map((x) => [x.period, x.lines.map((y) => y.amount)])).toEqual([["2026-12", [40]]]);
  });
  it("hear about every month of the year, so one that was taken out again is cleared", () => {
    const book = made([wallet("bank", "Bank", "USD", 1000)], [entry("p", "expense", 5, "bank", "2026-11-01")]);
    const asks = barakahAsks(book, dailySums(book, RATES, "2026-11-30"));
    expect(asks.find((x) => x.type === "expense" && x.period === "2026-12")?.lines).toEqual([]);
  });
});

describe("a wallet that becomes a debt", () => {
  it("saves what the form shows", () => {
    // [was, becomes, balance] and what the field shows, then what is saved: null leaves the wallet as it is.
    for (const [was, kind, now, shows, saves] of [
      ["spending", "debt", 500, 500, -500], ["spending", "debt", -500, 500, null], ["debt", "debt", -500, 500, null], ["debt", "debt", 20, -20, null],
      ["debt", "spending", -500, -500, null], ["spending", "savings", 500, 500, null], ["spending", "debt", 0, 0, null],
    ]) {
      expect(shownBalance(was, kind, now), `${was} to ${kind}, ${now}`).toBe(shows);
      expect(wantedBalance(kind, shows, now), `${was} to ${kind}, ${now}`).toBe(saves);
    }
    expect(wantedBalance("debt", 80, -500)).toBe(-80);
  });
});

describe("the forms themselves", () => {
  let forms, store;
  const open = async (book) => {
    const { cloudDaily } = await import("../src/cloud.js");
    store = await import("../src/daily/store.js");
    forms = await import("../src/daily/forms.js");
    cloudDaily.mockResolvedValue({ book, updatedAt: null });
    store.closeDaily();
    await store.refreshDaily();
    saved.book = null;
  };
  const type = (name, value) => {
    seen.form.form.elements[name].value = value;
    return seen.form.heard.input({ type: "input", target: { name, value, closest: () => null } });
  };
  const submit = async () => {
    seen.form.heard.submit({ preventDefault() {} });
    await vi.waitFor(() => expect(saved.book).not.toBeNull());
  };

  it("sets a giving goal on the category that was chosen", async () => {
    const book = made([wallet("bank", "Bank", "USD", 1000)]);
    book.budget.sections = [{ id: "g", name: "Giving", fixed: false, lines: [{ category: "charity", amount: 50 }] }];
    await open(book);
    forms.givingGoalForm();
    seen.form.form.elements = { goal: { value: "50" }, category: { value: "charity" } };
    type("category", "zakat");
    expect(seen.form.body()).toContain('<option value="zakat" selected>');
    seen.form.form.elements.goal.value = "";
    type("goal", "75");
    await submit();
    expect(saved.book.budget.sections[0].lines).toEqual([{ category: "charity", amount: 50 }, { category: "zakat", amount: 75 }]);
  });

  it("makes a wallet with 500 in it a debt of 500", async () => {
    await open(made([wallet("card", "Card", "USD", 500)]));
    forms.walletForm(store.daily.book.wallets[0]);
    const box = (checked) => ({ checked });
    seen.form.form.elements = {
      name: { value: "Card" }, kind: { value: "spending" }, country: { value: "US" }, currency: { value: "USD" }, inNetWorth: box(true), archived: box(false), color: { value: "#3D7A9A" }, icon: { value: "creditcard.fill" },
      balance: { value: "500" }, usual: box(false),
    };
    type("kind", "debt");
    expect(seen.form.body()).toContain("Still to pay");
    await submit();
    expect(saved.book.wallets[0]).toMatchObject({ kind: "debt", opening: -500 });
  });
});
