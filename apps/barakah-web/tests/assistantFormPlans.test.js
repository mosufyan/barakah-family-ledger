/** What-ifs, plans and questions with two halves, over made-up families, beside plain sums made without the app's code. */
import { describe, expect, it } from "vitest";
import { currencyOf } from "../src/countries.js";
import { barakahAsks, dailySums, freshBook, moneyText } from "../src/daily/book.js";
import { applyDailySend } from "../src/daily/send.js";
import { fixedRates } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { checkDailyBook } from "../lib/dailyBook.js";
import { answerForm } from "../lib/assistant/formAnswer.js";
import { typical } from "../lib/assistant/usualMonth.js";
import { MORE } from "../lib/assistant/formMore.js";
import { ASKS, formOf } from "../lib/assistant/askForm.js";
import { add, DAY, FAMILIES, growing, held, money, monthsOf, plainUsual, SIX, usualAside, usualIncome, usualSpend } from "./helpers/formFamilies.js";

const thing = (said, as = "spent_on", english = "") => ({ said, as, english }), YEAR = ["2026-01-01", DAY];
let forms = 0;
function app(home) {
  const p = home.people[0], rates = { USD: 1, ...home.perDollar }, book = freshBook(), year = (id) => ({ id, label: id, rates: { ...home.perDollar }, summary: { fxRate: 85 } });
  book.wallets = p.wallets.map(([id, name, kind, currency, opening, goal]) => ({ id, name, kind, currency, country: home.homes.find((c) => currencyOf(c) === currency), icon: "creditcard.fill", color: "#3D7A9A", opening: Math.round(opening * 100) / 100, inNetWorth: true, archived: false, ...(goal ? { goal } : {}) }));
  book.entries = p.entries.map((e) => ({ ...e }));
  book.budget.sections = [{ id: "s1", name: "Everyday", fixed: false, country: home.homes[0], lines: [{ category: "groceries", amount: 400 }, { category: "restaurant", amount: 60 }] }];
  Object.assign(book.settings, { currency: home.currency, countries: home.homes, wallet: "current", expenseCategory: "other" });
  const checked = checkDailyBook(book);
  if (checked.problem) throw new Error(checked.problem);
  const state = normalizeState({ activeYear: "2026", onboardingDone: true, homes: home.homes, years: { 2025: year("2025"), 2026: year("2026") } }), known = Object.assign({ ...rates }, { months: {}, years: fixedRates(state, 2026) });
  const sent = applyDailySend(state, { auto: true, asks: barakahAsks(checked.book, dailySums(checked.book, known, DAY)).map((a) => ({ ...a, member: p.id, owner: true })) });
  if (!sent.ok) throw new Error(JSON.stringify(sent));
  const members = [{ id: p.id, name: p.name, role: "owner" }], all = { book: checked.book, rates: known, ledger: state, members, member: members[0], today: DAY };
  const ask = (given, hidden = {}) => { forms += 1; const form = formOf(given), more = { ...all, restore: (t) => String(t).replace(/⟦[LP]\d+⟧/g, (x) => hidden[x] ?? x) }; return Object.hasOwn(MORE, form.ask) ? MORE[form.ask](form, more) : answerForm(form, more); };
  /** Amounts as they are sent: hidden, with their role. */
  const priced = (given, ...list) => ask({ whose: "me", ...given, amounts: [...list.map(([n, role, per = "", unit = "money"], i) => (unit === "money" ? { n: `⟦L${i + 1}⟧`, unit, per, role } : { n: String(n), unit, per, role }))] }, Object.fromEntries(list.map(([n], i) => [`⟦L${i + 1}⟧`, `${home.currency} ${n}`])));
  return { p, ask, priced, say: (n, unit = home.currency) => moneyText(unit, n).replace(/[.]0+$/, "") };
}
const long = (n) => { const y = Math.floor(n / 12), m = n % 12; return [y && `${y} year${y > 1 ? "s" : ""}`, m && `${m} month${m > 1 ? "s" : ""}`].filter(Boolean).join(" and "); };
const numbers = (text) => [...String(text).matchAll(/-?\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, "")));
/** The answer has this figure somewhere, to the cent or two. */
const has = (answer, n, what = "") => expect(numbers(answer).some((x) => Math.abs(x - n) <= 0.02), `${what} ${n} in: ${answer}`).toBe(true);

describe.each(FAMILIES.map((home) => [home.currency, home]))("a family in %s", (code, home) => {
  const { p, ask, priced, say } = app(home), { rent, loan, loanPay, goal, potPay, pot } = p.about, owed = -held(p, "loan"), saved = held(p, "pot"), spend = usualSpend(home, p), income = usualIncome(home, p), left = income - spend;
  const is = (...c) => (e) => c.includes(e.category);

  it("pays a debt faster: when it ends and how much sooner", () => {
    const now = monthsOf(owed, loanPay);
    for (const factor of [1.25, 1.5, 2, 3]) {
      const pay = Math.round(loanPay * factor), months = monthsOf(owed, pay), forMe = [
        priced({ ask: "what_if", measure: "debt", things: [thing("boat loan", "debt")], change: "to" }, [pay, "change", "month"], [loanPay, "was", "month"]), priced({ ask: "what_if", measure: "debt", things: [thing("boat", "debt")], change: "to" }, [pay, "change"], [loanPay, "put"]),
        priced({ ask: "what_if", things: [thing("boat loan", "debt")], change: "more" }, [pay - loanPay, "extra", "month"]), priced({ ask: "debt", topic: "finish", things: [thing("boat loan", "debt")] }, [pay, "put", "month"]), priced({ ask: "debt", topic: "finish", things: [thing("boat loan", "debt")] }, [pay - loanPay, "extra", "month"]),
      ];
      for (const got of forMe) { expect(got, String(pay)).toContain(`Paid off in **${long(months)}**`); expect(got).toContain(`**${long(now - months)} sooner**`); expect(got).not.toMatch(/left each month, \*\*/); }
    }
    expect(ask({ ask: "what_if", whose: "me", things: [thing("boat loan", "debt")], change: "double" })).toContain(`Paid off in **${long(monthsOf(owed, loanPay * 2))}**`);
    expect(ask({ ask: "what_if", whose: "me", things: [thing("boat loan", "debt")], change: "half" })).toContain(`**${long(monthsOf(owed, loanPay / 2) - now)} later**`);
    expect(ask({ ask: "what_if", whose: "me", things: [thing("boat loan", "debt")], change: "stop" })).toMatch(/never pay it off/);
    for (const years of [1, 2, 3]) has(priced({ ask: "debt", topic: "finish", things: [thing("boat loan", "debt")] }, [years, "length", "", "years"]), Math.round((owed / (years * 12)) * 100) / 100, "each month");
    for (const lump of [Math.round(owed / 3), Math.round(owed / 2)]) { const got = priced({ ask: "debt", topic: "finish", things: [thing("boat loan", "debt")] }, [lump, "have"]), after = monthsOf(owed - lump, loanPay); has(got, Math.round((owed - lump) * 100) / 100); expect(got).toContain(long(after)); expect(got).toContain(`**${long(now - after)} sooner**`); }
    expect(loan).toBeGreaterThan(owed);
  });

  it("reaches a goal faster: when, and how much sooner", () => {
    const togo = goal - saved, now = monthsOf(togo, potPay);
    for (const factor of [1.4, 2, 2.5]) {
      const put = Math.round(potPay * factor), months = monthsOf(togo, put);
      for (const got of [
        priced({ ask: "what_if", measure: "saved", change: "to" }, [put, "change", "month"], [potPay, "was", "month"], [goal, "target"]), priced({ ask: "what_if", measure: "saved", change: "to" }, [put, "change", "month"], [potPay, "put", "month"], [goal, "target"]),
        priced({ ask: "what_if", things: [thing(pot, "goal")], change: "to" }, [put, "change", "month"]), priced({ ask: "goal", topic: "plan", things: [thing(pot, "goal")] }, [put, "put", "month"]), priced({ ask: "what_if", things: [thing(pot, "goal")], change: "more" }, [put - potPay, "change", "month"]),
      ]) { expect(got).toContain(`**${long(months)}**`); expect(got).toContain(`**${long(now - months)} sooner**`); }
    }
    for (const months of [6, 10, 24]) has(priced({ ask: "goal", topic: "plan", things: [thing(pot, "goal")] }, [months, "length", "", "months"]), Math.round((togo / months) * 100) / 100);
  });

  it("takes a new price in place of the old one", () => {
    for (const factor of [0.8, 1.1, 1.3, 1.5]) {
      const price = Math.round(rent * factor), gap = price - rent, after = left - gap;
      for (const got of [priced({ ask: "afford", things: [thing("flat", "spent_on", "rent")] }, [price, "price", "month"]), priced({ ask: "afford", things: [thing("rent")], change: "to" }, [price, "price", "month"]), priced({ ask: "afford", things: [thing("rent")], change: "to" }, [price, "change", "month"], [rent, "was", "month"])]) { has(got, Math.round(Math.abs(gap) * 100) / 100); has(got, Math.round(Math.abs(after) * 100) / 100); expect(got).toContain("in place of"); }
      const what = priced({ ask: "what_if", things: [thing("rent")], change: "to" }, [price, "change", "month"]); has(what, Math.abs(gap)); has(what, Math.abs(gap) * 12); has(what, Math.round(after * 100) / 100);
    }
    // One that comes on top stays on top.
    const top = priced({ ask: "afford", things: [thing("rent")], change: "start" }, [Math.round(left / 2), "price", "month"]); expect(top).not.toContain("in place of"); has(top, Math.round((left - Math.round(left / 2)) * 100) / 100);
  });

  it("stops a cost and invests it, and puts money aside at a rate", () => {
    for (const [said, fits] of [["filmbox", (e) => e.note === "Filmbox"], ["eating out", is("restaurant")], ["groceries", is("groceries")]]) for (const [rate, years] of [[4, 10], [6, 20], [0, 5]]) {
      const base = usualSpend(home, p, fits), got = priced({ ask: "what_if", measure: "invested", things: [thing(said, said === "filmbox" ? "shop" : "spent_on")], change: "stop" }, ...(rate ? [[rate, "rate", "year", "percent"]] : []), [years, "length", "", "years"]);
      has(got, Math.round(base * 100) / 100); has(got, Math.round(base * years * 12 * 100) / 100); if (rate) has(got, Math.round(growing(0, base, rate, years * 12) * 100) / 100, "grown");
    }
    for (const [put, rate, years] of [[100, 5, 3], [250, 7, 12]]) { const got = priced({ ask: "what_if", measure: "invested", change: "start" }, [put, "put", "month"], [rate, "rate", "year", "percent"], [years, "length", "", "years"]); has(got, Math.round(growing(0, put, rate, years * 12) * 100) / 100); has(got, put * years * 12); }
    const gold = priced({ ask: "what_if", measure: "invested", things: [thing("gold", "investment")], change: "start" }, [100, "put", "month"], [5, "rate", "year", "percent"], [2, "length", "", "years"]); has(gold, Math.round(growing(0, 100, 5, 24) * 100) / 100); has(gold, Math.round(growing(held(p, "gold"), 100, 5, 24) * 100) / 100);
    for (const part of [10, 25, 50]) for (const [said, fits] of [["groceries", is("groceries")], ["petrol", is("fuel")]]) { const base = usualSpend(home, p, fits), cut = priced({ ask: "what_if", things: [thing(said)], change: "less" }, [part, "change", "", "percent"]); has(cut, Math.round(base * part) / 100, "cut"); has(cut, Math.round((left + (base * part) / 100) * 100) / 100, "left"); }
  });

  it("does not call money put aside, or a new value, money left to spend", () => {
    const gold = held(p, "gold"), worth = priced({ ask: "what_if", measure: "worth", things: [thing("gold", "investment")], change: "less" }, [20, "change", "", "percent"]); has(worth, Math.round(gold * 80) / 100); has(worth, Math.round(gold * 20) / 100); expect(worth).not.toMatch(/left each month/i);
    const all = ask({ ask: "what_if", whose: "me", measure: "invested", change: "double" }); expect(all).not.toMatch(/left each month/i);
  });

  it("moves an exchange rate, both ways", () => {
    for (const part of [5, 10, 20]) for (const n of [100, 1500]) for (const [change, by] of [["less", 1 - part / 100], ["more", 1 + part / 100]]) {
      const now = money(home, n, code, home.far), got = priced({ ask: "what_if", topic: "exchange_rate", currency: code, countries: [home.homes[1]], change }, [n, "price"], [part, "change", "", "percent"]);
      has(got, Math.round(now * 100) / 100); has(got, Math.round(now * by * 100) / 100); has(got, Math.round(Math.abs(now - now * by) * 100) / 100);
      // The other money moves: what it costs in one's own.
      const other = priced({ ask: "what_if", topic: "exchange_rate", currency: home.far, countries: [home.homes[0]], change }, [n, "price"], [part, "change", "", "percent"]), cost = money(home, n, code, home.far); has(other, Math.round((cost / by) * 100) / 100);
    }
    expect(ask({ ask: "what_if", topic: "exchange_rate", currency: code, change: "less" })).toMatch(/By how much/);
  });

  it("says how long one named wallet lasts, and all of them", () => {
    for (const [said, id] of [[pot, "pot"], ["Tarn trip", "trip"], ["Gold", "gold"]]) for (const as of ["wallet", "goal"]) { const got = ask({ ask: "runway", whose: "me", things: [thing(said, as)] }); expect(got).toContain(`**About ${(held(p, id) / spend).toFixed(1).replace(/\.0$/, "")} months**`); has(got, Math.round(held(p, id) * 100) / 100); }
    const all = held(p, "current") + held(p, "purse") + money(home, held(p, "farbank"), home.far, code) + saved + held(p, "trip"); expect(ask({ ask: "runway", whose: "me" })).toContain(`**About ${(all / spend).toFixed(1).replace(/\.0$/, "")} months**`);
  });

  it("never counts growth in value as money to spend", () => {
    for (const got of [ask({ ask: "forecast", whose: "me", measure: "income", when: { period: "next_month" } })]) has(got, Math.round(income * 100) / 100);
    for (const n of [50, 200, Math.round(left * 0.9), Math.round(left * 1.2)]) { const got = priced({ ask: "afford", things: [thing("piano lessons")] }, [n, "price", "month"]); expect(got).toContain(n <= left ? "**Yes.**" : "**Not from what is usually left.**"); has(got, Math.round(left * 100) / 100); has(got, Math.round(Math.abs(left - n) * 100) / 100); expect(got).toContain("not money to spend"); const aside = usualAside(home, p); expect(/a month short/.test(got), `short after ${n}`).toBe(n <= left && left - n < aside); if (n <= left && left - n < aside) has(got, Math.round((aside - left + n) * 100) / 100); }
    has(ask({ ask: "forecast", whose: "me", measure: "saved", when: { period: "next_months", n: 6 } }), Math.round(left * 6 * 100) / 100);
    const total = ask({ ask: "total", whose: "me", measure: "income", when: { period: "this_year" } }); has(total, Math.round(add(home, p, "income", ...YEAR) * 100) / 100); has(total, Math.round(add(home, p, "income", ...YEAR, (e) => e.category === "profit") * 100) / 100); expect(total).toContain("not money to spend");
  });

  it("lets no odd month decide, and says which it left out", () => {
    for (const n of [6, 12, 24]) { const got = ask({ ask: "forecast", whose: "me", measure: "savings", things: [thing(pot, "goal")], when: { period: "next_months", n } }); has(got, Math.round((saved + potPay * n) * 100) / 100); expect(got).toContain("August 2026 was unusual"); }
    for (const list of [[5, 5, 5, 5, 5, 90], [10, 12, 11, 9, 10, 11], [0, 0, 300, 0, 0, 0], [100, 0, 100, 0, 100, 0], [600, 600, 600, 600, -1400, 600], [9, 10], [1, 2, 3, 4, 5, 6]]) if (list.length === 6) expect(typical(list).mean).toBeCloseTo(plainUsual(list), 8);
  });

  it("tells wallets of nearly one name apart, and banks from cards", () => {
    const sent = (id, f = YEAR) => p.entries.filter((e) => e.to === id && e.date >= f[0] && e.date <= f[1]).reduce((n, e) => n + e.amount, 0);
    const bank = ask({ ask: "total", whose: "me", measure: "moved", things: [thing("Tarn account", "to")], when: { period: "this_year" }, also: ["what_for"] }); expect(bank.split("\n")[0]).toMatch(/^Tarn Bank, you/); expect(bank).toContain(`**${say(sent("farbank"))}**`); has(bank, Math.round(add(home, p, "expense", ...YEAR, (e) => e.wallet === "farbank") * 100) / 100, "spent there");
    expect(ask({ ask: "balance", whose: "me", things: [thing("Tarn", "goal")] })).toMatch(/^Tarn trip, you/);
    const either = ask({ ask: "balance", whose: "me", things: [thing("Tarn")] }); expect(either).toMatch(/Tarn trip:/); expect(either).toMatch(/Tarn Bank:/); expect(either).toMatch(/fits Tarn \w+ and Tarn \w+/);
    const card = add(home, p, "expense", "2026-09-01", "2026-09-30", (e) => e.wallet === "card"), banks = add(home, p, "expense", "2026-09-01", "2026-09-30", (e) => ["current", "farbank"].includes(e.wallet)), all = add(home, p, "expense", "2026-09-01", "2026-09-30");
    const part = ask({ ask: "share", whose: "me", measure: "spending", of: "spending", things: [thing("credit card", "from")], than_things: [thing("bank", "from")], when: { period: "last_month" } }); for (const n of [card, banks, all]) has(part, Math.round(n * 100) / 100); expect(part).toContain(`**${((card / all) * 100).toFixed(1).replace(/\.0$/, "")}%**`);
    for (const [said, ids] of [["bank", ["current", "farbank"]], ["credit card", ["card"]], ["purse", ["purse"]]]) for (const [period, a, b] of [["this_year", ...YEAR], ["last_year", "2025-01-01", "2025-12-31"]]) has(ask({ ask: "total", whose: "me", measure: "spending", things: [thing(said, "from")], when: { period } }), Math.round(add(home, p, "expense", a, b, (e) => ids.includes(e.wallet)) * 100) / 100);
  });

  it("keeps each country to its own side", () => {
    const got = ask({ ask: "compare", whose: "me", measure: "spending", of: "moved", countries: home.homes, when: { period: "this_year" } }); has(got, Math.round(add(home, p, "expense", ...YEAR, (e) => e.wallet !== "farbank") * 100) / 100); has(got, Math.round(p.entries.filter((e) => e.to === "farbank" && e.date >= YEAR[0]).reduce((n, e) => n + e.amount, 0) * 100) / 100);
    const city = ask({ ask: "total", whose: "me", measure: "spending", things: [thing("Someplace", "place", { TR: "Turkey", LK: "Sri Lanka", MA: "Morocco", ID: "Indonesia" }[home.homes[1]])], when: { period: "this_year" } }); has(city, Math.round(p.entries.filter((e) => e.type === "expense" && e.wallet === "farbank" && e.date >= YEAR[0]).reduce((n, e) => n + e.amount, 0) * 100) / 100); expect(city).toContain("countries, not cities");
    expect(ask({ ask: "total", whose: "me", things: [thing("Someplace", "place")] })).toMatch(/^I can't tell what belongs to “Someplace”/);
  });

  it("answers why, and what for", () => {
    const months = SIX.concat([1, 2, 3, 4].map((m) => [`2026-0${m}-01`, `2026-0${m}-31`])).map(([a, b]) => [a, add(home, p, "expense", a, b)]).sort((a, b) => b[1] - a[1]), got = ask({ ask: "rank", whose: "me", measure: "spending", by: "month", order: "most", top: 1, when: { period: "this_year" }, also: ["why"] });
    has(got, Math.round(months[0][1] * 100) / 100); expect(got).toMatch(/Why January 2026:\n- \*\*Education/);
    expect(ask({ ask: "compare", whose: "me", measure: "spending", when: { period: "range", from: "2026-01-01", to: "2026-01-31" }, than_when: { period: "range", from: "2026-02-01", to: "2026-02-28" }, also: ["why"] })).toMatch(/Education:\*\* .* in February 2026/);
    expect(ask({ ask: "goal", topic: "list", whose: "me", also: ["why"] })).toMatch(/^I can't say why here/);
  });

  it("never gives a nought for what has not come, or is not there", () => {
    for (const [asked, by] of [["share", ""], ["average", "month"], ["count", ""], ["rank", "category"], ["trend", ""], ["overview", ""], ["compare", ""], ["list", ""]]) { const got = ask({ ask: asked, whose: "me", measure: asked === "overview" ? "" : "spending", by, when: { period: "next_month" } }); expect(got, asked).toContain("November 2026 has not come yet"); expect(got).not.toMatch(/\*\*(?:\D{0,4})0\*\*/); }
    const needs = ask({ ask: "share", topic: "needs", whose: "me", measure: "spending", when: { period: "range", from: "2027-01-01", to: "2027-01-31" } }); has(needs, Math.round(usualSpend(home, p, is("groceries")) * 100) / 100); has(needs, rent); expect(needs).toMatch(/January 2026 also had more of these[\s\S]*Education/);
    for (const asked of ["total", "count", "average", "list", "trend", "share"]) { const got = ask({ ask: asked, whose: "me", measure: "spending", things: [thing("fitrah")], when: { period: "last_month" } }); expect(got, asked).toContain("There is nothing for Fitrah in your Daily last month. It may just not have been added yet."); has(got, p.entries.filter((e) => e.category === "fitrah").at(-1).amount); }
    expect(ask({ ask: "what_if", whose: "me", things: [thing("fitrah")], change: "half" })).not.toMatch(/\*\*(?:\D{0,4})0 /);
  });

  it("knows when something comes next by its pattern, and only then", () => {
    const pay = ask({ ask: "bills", whose: "me", things: [thing("salary", "source")] }); expect(pay).toContain("1 November 2026"); has(pay, p.entries.find((e) => e.category === "salary").amount);
    expect(ask({ ask: "bills", whose: "me", things: [thing("rent")] })).toContain("2 November 2026"); expect(ask({ ask: "bills", whose: "me", things: [thing("groceries")] })).toMatch(/No repeating bill/);
  });

  it("answers fitrah with fitrah, not with all of zakat", () => {
    for (const english of ["", "zakat al-fitr"]) for (const whose of ["me", "family"]) { const got = ask({ ask: "zakat", topic: "paid", whose, things: [thing("fitrah", "spent_on", english)], when: { period: "this_year" } }); has(got, p.entries.filter((e) => e.category === "fitrah").at(-1).amount); expect(got).toMatch(/^Fitrah/); }
  });

  it("keeps cents, so a small overrun shows", () => { for (const [said, fits] of [["groceries", is("groceries")], ["eating out", is("restaurant")]]) { const got = ask({ ask: "budget", topic: "left", whose: "me", things: [thing(said)] }); has(got, Math.round(p.entries.filter((e) => fits(e) && e.date >= "2026-10-01" && e.wallet !== "farbank").reduce((n, e) => n + e.amount, 0) * 100) / 100); } });

  const everything = Object.keys(ASKS).filter((a) => !["help", "change", "other", "cannot", "unsure", "people", "islamic_date", "convert", "zakat", "advice"].includes(a));
  it("passes over no thing, amount, or other half", () => {
    for (const asked of everything) {
      const one = ask({ ask: asked, whose: "me", things: [thing("xylophones")] }); expect(typeof one === "string" ? one : one?.head ?? "null", asked).toMatch(/xylophones/i);
      const two = priced({ ask: asked, ...(asked === "what_if" ? { change: "half", things: [thing("groceries")] } : {}) }, [77.31, "have"], [88.47, "over"], [99.63, "target"]), text = typeof two === "string" ? two : `${two?.head} ${two?.read}`; for (const n of [77.31, 88.47, 99.63]) expect(text, `${asked} ${n}`).toMatch(new RegExp(`${String(n).replace(".", "\\.")}`));
      for (const role of ["price", "limit", "put", "extra", "change", "target", "have"]) { const got = priced({ ask: asked, things: [thing("groceries")] }, [77.31, role, "month"]); expect(typeof got === "string" ? got : `${got?.head} ${got?.read}`, `${asked} ${role}`).toMatch(/77\.31/); }
      if (!["compare", "share"].includes(asked)) { const beside = ask({ ask: asked, whose: "me", than_things: [thing("xylophones")] }); expect(typeof beside === "string" ? beside : beside?.head ?? "", `${asked} beside`).toMatch(/xylophones/i); }
      const not = ask({ ask: asked, whose: "me", ...(asked === "what_if" ? { change: "half", things: [thing("groceries")] } : {}), except: [thing("xylophones")] }); expect(typeof not === "string" ? not : not?.head ?? "", `${asked} except`).toMatch(/xylophones/i);
    }
  });
});

it("is careful about investing, and never sends it away", () => {
  const { ask } = app(FAMILIES[0]), got = ask({ ask: "advice", whose: "me", things: [thing("bitcoin", "investment")] });
  expect(got).toMatch(/can't tell you what to buy/); expect(got).toMatch(/scholars differ/); expect(got).toMatch(/Flat share/);
});
it("covers more than 300 forms", () => expect(forms).toBeGreaterThan(300));
