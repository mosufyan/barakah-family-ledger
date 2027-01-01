/** Every kind of sum a form can ask for, beside plain sums made with none of the app's code. */
import { describe, expect, it } from "vitest";
import { HOUSEHOLDS, into, plainBalance, plainFamily, plainSum, TODAY, walletsOf } from "./helpers/formHouseholds.js";
import { setUp } from "./helpers/formSetup.js";

const thing = (said, as = "spent_on", english = "") => ({ said, as, english });
const WHEN = [
  [{ period: "this_year" }, "2026-01-01", TODAY], [{ period: "last_year" }, "2025-01-01", "2025-12-31"], [{ period: "last_month" }, "2026-10-01", "2026-10-31"], [{ period: "last_months", n: 3 }, "2026-08-01", "2026-10-31"],
  [{ period: "range", from: "2026-03-01", to: "2026-05-31" }, "2026-03-01", "2026-05-31"], [{ period: "last_quarter" }, "2026-07-01", "2026-09-30"], [{ period: "all" }, "2000-01-01", TODAY],
];
const DAYS = [[{ period: "range", from: "2026-06-01", to: "2026-06-15" }, "2026-06-01", "2026-06-15"], [{ period: "last_days", n: 10 }, "2026-11-09", TODAY], [{ period: "this_month" }, "2026-11-01", TODAY], [{ period: "range", from: "2026-04-12" }, "2026-04-12", TODAY], [{ period: "yesterday" }, "2026-11-17", "2026-11-17"], [{ period: "last_week" }, "2026-11-09", "2026-11-15"]];
const THINGS = [["groceries", (e) => e.category === "groceries"], ["eating out", (e) => e.category === "restaurant"], ["petrol", (e) => e.category === "fuel"], ["rent", (e) => e.category === "rent"], ["school", (e) => e.category === "education"]];
const NOTES = [["Bean Yard", "shop", (e) => e.note === "Bean Yard"], ["dentist", "spent_on", (e) => e.note === "Dentist"], ["corner greens", "shop", (e) => e.note === "Corner Greens"], ["cash", "from", (e) => e.wallet === "cash"], ["maple", "from", (e) => e.wallet === "bank"]];
const SIGN = { GBP: "£", USD: "$" };
const figure = (text) => Number(String(text).replace(/[^\d.-]/g, ""));
/** The first bold figure under the line that says what was worked out. */
/** A nought is said in words: "There is no income in your Daily last month." */
const main = (answer) => /^There is (?:no|nothing) .*It may just not have been added yet\./.test(answer) ? 0 : figure(answer.slice(answer.indexOf("\n")).split("**").filter((x, i) => i % 2 && /\d/.test(x))[0]?.match(/-?[^\d-]*[\d,]+(?:\.\d+)?/)?.[0] ?? NaN);
const close = (got, want, about = 0.02) => expect(Math.abs(got - want), `${got} beside ${want}`).toBeLessThanOrEqual(about);
let forms = 0;

describe.each(HOUSEHOLDS.map((home) => [home.currency, home]))("a household in %s", (currency, home) => {
  const app = setUp(home), me = home.people[0];
  const ask = (form, who = me.id, hidden) => { forms += 1; return app.ask(who, form, hidden); };

  it.each(home.people.map((p) => [p.role, p]))("adds up the own Daily of the %s", (_, p) => {
    for (const measure of ["spending", "income", "saved", "invested", "given", "paid_off"]) for (const [when, from, to] of [...WHEN, ...DAYS]) {
      const answer = ask({ ask: "total", whose: "me", measure, when }, p.id);
      close(main(answer), plainSum(home, p, measure, { from, to }));
      expect(answer.split("\n")[0]).toMatch(/, you, |^There is no .* in your Daily /);
    }
    for (const [said, test] of THINGS) for (const [when, from, to] of DAYS) close(main(ask({ ask: "total", whose: "me", things: [thing(said)], when }, p.id)), plainSum(home, p, "spending", { from, to, test }));
    for (const [said, as, test] of NOTES) for (const [when, from, to] of WHEN.slice(0, 3)) close(main(ask({ ask: "total", whose: "me", measure: "spending", things: [thing(said, as)], when }, p.id)), plainSum(home, p, "spending", { from, to, test }));
  });

  it("adds up Family, and never a Viewer's Daily in it", () => {
    for (const measure of ["spending", "income", "saved", "given"]) for (const [when, from, to] of WHEN) {
      const answer = ask({ ask: "total", whose: "family", measure, when });
      close(main(answer), plainFamily(home, measure, { from, to }), 0.3);
      expect(answer.split("\n")[0]).toContain(", our family, ");
    }
    for (const [said, test] of THINGS) for (const [when, from, to] of WHEN) close(main(ask({ ask: "total", whose: "family", things: [thing(said)], when }, home.people.at(-1).id)), plainFamily(home, "spending", { from, to, test }), 0.2);
  });

  it("keeps to one country, in its own money", () => {
    for (const code of home.homes) for (const [when, from, to] of WHEN) {
      const unit = Object.keys(home.countryOf).find((c) => home.countryOf[c] === code);
      close(main(ask({ ask: "total", whose: "me", measure: "spending", countries: [code], when })), plainSum(home, me, "spending", { from, to, country: code, unit }));
      close(main(ask({ ask: "total", whose: "family", measure: "spending", countries: [code], when })), plainFamily(home, "spending", { from, to, country: code, unit }), 0.3);
    }
  });

  it("leaves things out, counts, and averages", () => {
    for (const [said, test] of THINGS) for (const [when, from, to] of WHEN.slice(0, 5)) {
      close(main(ask({ ask: "total", whose: "me", measure: "spending", except: [thing(said)], when })), plainSum(home, me, "spending", { from, to, test: (e) => !test(e) }));
      expect(main(ask({ ask: "count", whose: "me", things: [thing(said)], when }))).toBe(plainSum(home, me, "count", { from, to, test }));
    }
    for (const [said, test] of THINGS) close(main(ask({ ask: "average", whose: "me", by: "month", things: [thing(said)], when: { period: "last_months", n: 6 } })), plainSum(home, me, "spending", { from: "2026-05-01", to: "2026-10-31", test }) / 6);
    close(main(ask({ ask: "average", whose: "family", by: "person", measure: "spending", when: { period: "last_year" } })), plainFamily(home, "spending", { from: "2025-01-01", to: "2025-12-31" }) / home.people.length, 0.2);
    close(main(ask({ ask: "total", whose: "me", measure: "spending", amounts: [{ n: "⟦L1⟧", unit: "money", per: "", role: "over" }], when: { period: "last_year" } }, me.id, { "⟦L1⟧": `${SIGN[currency]}100` })), plainSum(home, me, "spending", { from: "2025-01-01", to: "2025-12-31", test: (e, w) => into(home, e.amount, w[e.wallet].currency) > 100 }));
  });

  it("knows what every wallet held, and net worth, on any day", () => {
    const wallets = walletsOf(me);
    for (const w of Object.values(wallets)) for (const on of [TODAY, "2026-06-30", "2025-12-31", "2025-03-15"]) close(main(ask({ ask: "balance", whose: "me", things: [thing(w.name, w.kind === "debt" ? "debt" : "wallet")], when: { period: "range", to: on } })), plainBalance(me, w.id, on) * (w.kind === "debt" ? -1 : 1));
    for (const on of [TODAY, "2026-02-28", "2025-09-10"]) close(main(ask({ ask: "balance", whose: "me", measure: "worth", when: { period: "range", to: on } })), Object.keys(wallets).reduce((n, id) => n + into(home, plainBalance(me, id, on), wallets[id].currency), 0));
  });

  it("puts two times, two things and two measures side by side", () => {
    const gap = (answer) => figure(answer.match(/\*\*([^*]*) (?:more|less)\*\*/)?.[1] ?? "0"), way = (answer) => (/\bmore\*\*/.test(answer) ? 1 : -1);
    const year = { from: "2026-01-01", to: TODAY }, old = { from: "2025-01-01", to: "2025-12-31" };
    for (const [said, test] of THINGS) for (const whose of ["me", "family"]) {
      const sum = (given) => (whose === "me" ? plainSum(home, me, "spending", given) : plainFamily(home, "spending", given)), a = ask({ ask: "compare", whose, things: [thing(said)], when: { period: "last_month" }, than_when: { period: "range", from: "2026-04-01", to: "2026-04-30" } });
      close(gap(a) * way(a), sum({ from: "2026-10-01", to: "2026-10-31", test }) - sum({ from: "2026-04-01", to: "2026-04-30", test }), 0.05);
      const b = ask({ ask: "compare", whose, things: [thing(said)], when: { period: "this_year" }, than_when: { period: "last_year" } });
      close(gap(b) * way(b), sum({ ...year, test }) - sum({ ...old, test }), 0.2);
    }
    const two = ask({ ask: "compare", whose: "me", things: [thing("groceries")], than_things: [thing("rent")], when: { period: "last_year" } });
    close(gap(two) * way(two), plainSum(home, me, "spending", { ...old, test: THINGS[0][1] }) - plainSum(home, me, "spending", { ...old, test: THINGS[3][1] }), 0.05);
    const both = ask({ ask: "compare", whose: "me", measure: "income", of: "spending", when: { period: "last_year" } });
    close(gap(both) * way(both), plainSum(home, me, "saved", old), 0.05);
  });

  it("finds the month, category and shop with the most and the least", () => {
    const months = Array.from({ length: 12 }, (_, i) => `2025-${String(i + 1).padStart(2, "0")}`);
    for (const measure of ["spending", "income", "saved"]) for (const order of ["most", "least"]) for (const whose of ["me", "family"]) {
      const sums = months.map((m) => { const given = { from: `${m}-01`, to: `${m}-31` }; return whose === "me" ? plainSum(home, me, measure, given) : plainFamily(home, measure, given); }), want = order === "most" ? Math.max(...sums) : Math.min(...sums), answer = ask({ ask: "rank", whose, measure, by: "month", order, when: { period: "last_year" } });
      close(figure(answer.match(/had the (?:most|least): \*\*([^*]+)\*\*/)[1]), want, 0.2);
    }
    const shops = new Map(); for (const e of me.entries) if (e.type === "expense" && e.date.startsWith("2025")) shops.set(e.note, (shops.get(e.note) || 0) + into(home, e.amount, walletsOf(me)[e.wallet].currency));
    const [name, most] = [...shops].sort((a, b) => b[1] - a[1])[0], top = ask({ ask: "rank", whose: "me", by: "shop", order: "most", when: { period: "last_year" } });
    expect(top).toContain(`**${name}** had the most`);
    close(figure(top.match(/had the most: \*\*([^*]+)\*\*/)[1]), most);
  });

  it("works out shares, savings rate, debts, goals and what-ifs", () => {
    const year = { from: "2025-01-01", to: "2025-12-31" }, when = { period: "last_year" }, sum = (measure, test) => plainSum(home, me, measure, { ...year, test });
    for (const [said, test] of THINGS) { close(main(ask({ ask: "share", whose: "me", things: [thing(said)], when })), (sum("spending", test) / sum("spending")) * 100, 0.06); close(main(ask({ ask: "share", whose: "me", things: [thing(said)], of: "income", when })), (sum("spending", test) / sum("income")) * 100, 0.06); }
    close(main(ask({ ask: "share", whose: "me", measure: "saved", of: "income", when })), (sum("saved") / sum("income")) * 100, 0.06);
    close(main(ask({ ask: "debt", topic: "total", whose: "me" })), -plainBalance(me, "vanloan"));
    const roof = plainBalance(me, "roof"), goal = ask({ ask: "goal", topic: "left", whose: "me", things: [thing("roof", "goal")] });
    expect(goal).toContain((9000 - roof).toLocaleString("en-US"));
    const usual = (test) => plainSum(home, me, "spending", { from: "2026-05-01", to: "2026-10-31", test }) / 6;
    for (const [said, test] of THINGS) {
      close(main(ask({ ask: "what_if", whose: "me", things: [thing(said)], change: "half" })), usual(test) / 2);
      close(main(ask({ ask: "what_if", whose: "me", things: [thing(said)], change: "less", amounts: [{ n: "20", unit: "percent", per: "", role: "change" }] })), usual(test) / 5);
      close(main(ask({ ask: "what_if", whose: "me", things: [thing(said)], change: "stop" })), usual(test));
      close(main(ask({ ask: "forecast", whose: "me", things: [thing(said)], when: { period: "next_year" } })), usual(test) * 12, 0.06);
      close(main(ask({ ask: "budget_idea", whose: "me", things: [thing(said)], amounts: [{ n: "⟦L1⟧", unit: "money", per: "month", role: "limit" }] }, me.id, { "⟦L1⟧": "1" })), usual(test) - 1);
    }
  });
});

it("covers more than 300 forms", () => expect(forms).toBeGreaterThan(300));
