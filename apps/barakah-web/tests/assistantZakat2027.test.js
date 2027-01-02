/** What the assistant says about Zakat from 2027 on. Made-up amounts. */
import { describe, expect, it } from "vitest";
import { answerFromGuides } from "../lib/assistant/guideAnswers.js";
import { ledgerZakatDue } from "../lib/assistant/ledgerTools.js";
import { answerFromLedger } from "../lib/assistant/ledgerAnswers.js";
import { normalizeState } from "../src/model.js";

const gold = { id: "g", category: "gold", label: "Gold", amount: 800, currency: "USD", country: "US", manual: true, grams: 10, liveRatePerGram: 80, karat: "24", notes: "" };
const ledger = (newMoney) => normalizeState({ homes: ["US"], activeYear: "2027", years: { 2026: { zakatAssets: [gold] }, 2027: { zakatRules: { nisab: "silver", pricePerGram: 1, ...(newMoney ? { newMoney } : {}) } } },
  zakatMoney: { 2027: { m1: { year: 2027, from: "2026-02-18", to: "2027-02-07", day: "2027-02-08", on: "2027-01-01", homes: { US: { cash: 20000, debts: { cards: { owed: 500, off: 500 } }, flow: { in: 9000, out: 4000, away: 0, cross: 0, fresh: 5000 } } } } } } });
const ask = (message, state) => answerFromLedger(message, { ledger: state, member: { role: "owner", name: "Made Up" }, members: [], today: "2027-01-02" })?.answer ?? "";
const told = (message) => answerFromGuides({ message, member: { role: "owner" } });

describe("the assistant on Zakat from 2027", () => {
  it("has the page's figures, and the household's choice about new money", () => {
    expect(ledgerZakatDue(ledger(), "2027")).toMatchObject({ totalUsd: 15300, dueUsd: 382.5, newMoney: "out", newUsd: 5000 });
    expect(ledgerZakatDue(ledger("count"), "2027")).toMatchObject({ totalUsd: 20300, dueUsd: 507.5, newMoney: "count", newUsd: 5000 });
    expect(ledgerZakatDue(ledger(), "2026")).toMatchObject({ newMoney: null, newUsd: 0 });
  });
  it("explains the sum with the choice that was made", () => {
    expect(ask("How is zakat calculated for 2027?", ledger())).toMatch(/new money\*\* is left out.*\$5,000/s);
    expect(ask("How is zakat calculated for 2027?", ledger("count"))).toMatch(/counts \*\*this year's new money\*\* too/);
    expect(ask("How is zakat calculated for 2026?", ledger())).not.toMatch(/new money/);
  });
  it("lists what counts with where it comes from, and gold that was carried over", () => {
    const said = ask("What counts towards zakat in 2027?", ledger());
    expect(said).toMatch(/Cash[^\n]*\$20,000[^\n]*from Daily/);
    expect(said).toMatch(/Gold[^\n]*\$800[^\n]*carried over from 2026/);
    expect(said).toMatch(/New money of this year:\*\* minus \$5,000/);
    expect(said).not.toMatch(/earlier years/);
  });
  it.each(["Does new money count for zakat?", "Is the money I saved this year included in zakat?", "Why is this year's income not part of my zakat?"])("says the household chooses: %s", (q) => {
    expect(told(q)?.answer).toMatch(/household chooses.*Many count all you have on your Zakat day/s);
  });
  it("says who sees the accounts behind it", () => expect(told("Who can see my accounts in zakat?")?.answer).toMatch(/Only you see your accounts/));
  it("keeps a question about an amount for the figures", () => expect(told("How much zakat is due on the money I saved this year?")?.answer ?? "").not.toMatch(/household chooses/));
});
