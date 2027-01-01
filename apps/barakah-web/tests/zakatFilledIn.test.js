import { describe, expect, it } from "vitest";
import { normalizeYear } from "../src/model.js";
import { emptyYear } from "../src/seed.js";
import { resolveZakatSheet, zakatAlwaysListed, zakatFillsItself } from "../src/zakat.js";

const past = (invest, income = 0, more = {}) => ({ ...emptyYear(2025), usaIncome: [{ amount: income, category: "salary" }], usaInvestItems: invest.map(([category, amount]) => ({ category, amount, label: category })), ...more });
const all = [["401k", 40000], ["stocks", 1000], ["crypto", 500], ["term-insurance", 600]];
const sheet = (prior, year = {}, more = {}) => resolveZakatSheet({ year: { ...emptyYear(2026), ...year }, priorYears: [].concat(prior), displayCurrency: "USD", ...more });
const of = (s, category) => s.rows.find((r) => r.category === category);

describe("investments from earlier years", () => {
  it("go to their own zakat rows, so the rule for long-term shares reaches them", () => {
    const s = sheet(past([...all, ["ira", 1000], ["roth-ira", 2000]], 45100), { zakatRules: { longTerm: 25 } });
    expect([of(s, "401k").amountUsd, of(s, "ira").amountUsd, of(s, "crypto").amountUsd]).toEqual([40000, 3000, 500]);
    // Crypto is not a long-term share: all of it counts. Insurance stays where it was.
    expect([of(s, "401k").counts, of(s, "ira").counts, of(s, "crypto").counts]).toEqual([25, 25, 100]);
    expect(of(s, "investments")).toMatchObject({ label: "Other investments", amountUsd: 600, counts: 100 });
    expect(s.due).toBe(Number(((10000 + 250 + 750 + 500 + 600) * 0.025).toFixed(2)));
  });
  it("leave the total alone for a household without a rule for long-term shares", () => {
    const s = sheet(past(all, 42100));
    expect([s.total, s.due]).toEqual([42100, 1052.5]);
  });
  it("leave insurance, HSA and 529 plans as they were", () => {
    const s = sheet(past([["hsa", 100], ["529-plan", 200], ["health-insurance", 300], ["stocks", 1]], 601));
    expect(of(s, "investments").amountUsd).toBe(600);
  });
  it("are not counted twice beside an Investments value typed before they had rows", () => {
    const old = { zakatAssets: [{ id: "i1", category: "investments", amount: 41100, currency: "USD", manual: true }] };
    const s = sheet(past(all, 42100), normalizeYear({ ...emptyYear(2026), ...old }, "2026"));
    expect(s.total).toBe(42100);
    expect(of(s, "401k").amountUsd).toBe(0);
  });
  it("stay beside an Investments value typed since", () => {
    const typed = { zakatAssets: [{ id: "i1", category: "investments", amount: 700, currency: "USD", manual: true, apart: true }] };
    const s = sheet(past(all, 42100), normalizeYear({ ...emptyYear(2026), ...typed }, "2026"));
    expect(s.total).toBe(42200);
    expect(of(s, "401k").amountUsd).toBe(40000);
  });
  it("can be cleared, and are listed only when there are some", () => {
    for (const id of ["401k", "ira", "crypto"]) expect([zakatFillsItself(id), zakatAlwaysListed(id)]).toEqual([true, false]);
    expect([zakatFillsItself("cash"), zakatAlwaysListed("cash"), zakatFillsItself("debt-cards")]).toEqual([true, true, false]);
  });
});

describe("an overspent earlier year", () => {
  const gold = { zakatAssets: [{ id: "g", category: "gold", amount: 10000, currency: "USD", manual: true }] };
  const overspent = { ...emptyYear(2025), usaItems: [{ amount: 20000, category: "travel", label: "Trip" }] };
  it("never takes away from what someone owns", () => {
    for (const displayCurrency of ["USD", "INR"]) {
      const s = sheet(overspent, gold, { displayCurrency });
      expect(of(s, "cash").amount).toBe(0);
      expect(s.dueUsd).toBe(250);
    }
    expect(sheet(overspent, gold).prevNetExInvest).toBe(-20000);
  });
  it("still lowers what other years left over", () => {
    const s = sheet([{ ...past([], 30000), id: "2024" }, overspent], gold);
    expect(of(s, "cash").amountUsd).toBe(10000);
    expect(s.due).toBe(500);
  });
});
