import { describe, expect, it } from "vitest";
import { intentFromFields } from "../lib/assistant/writeRequest.js";
import { meantYearId } from "../lib/assistant/ledgerTools.js";
import { answerFromLedger, yearsAsked } from "../lib/assistant/ledgerAnswers.js";
import { insightNarrative, yearOverYear } from "../src/insights.js";
import { normalizeState } from "../src/model.js";

const year = (usa, income) => ({
  summary: { fxRate: 90 }, items: [], income: [],
  usaItems: usa ? [{ id: "a", label: "Rent", amount: usa, category: "rent" }] : [],
  usaIncome: income ? [{ id: "b", label: "Salary", amount: income, category: "salary" }] : [],
});
const thisYear = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Los_Angeles" }).format(new Date()).slice(0, 4);
const next = String(Number(thisYear) + 1);
/** Someone added next year and is looking at it, so it is the ledger's active year. */
const ahead = () => normalizeState({ activeYear: next, years: { [thisYear]: year(1000, 5000), [next]: year(0, 0) } });

describe("the year a member means when they name none", () => {
  it("is this year, not the one last looked at", () => {
    expect(meantYearId(ahead())).toBe(thisYear);
    expect(meantYearId(ahead(), next)).toBe(next);
    expect(meantYearId(ahead(), undefined, `${next}-01-01`)).toBe(next);
  });
  it("is the active year when this one is not in the ledger", () => {
    expect(meantYearId({ activeYear: "2024", years: { 2023: {}, 2024: {} } }, undefined, "2026-12-28")).toBe("2024");
  });
  it("makes “this year” and “last year” count from today", () => {
    const ledger = { activeYear: "2027", years: { 2025: {}, 2026: {}, 2027: {} } };
    expect(yearsAsked("how much did we spend last year", ledger, "2026-12-28")).toEqual(["2025"]);
  });
  it("puts a new expense in this year", () => {
    const made = intentFromFields({ action: "add", amount: 45, currency: "usd", country: "usa", description: "Groceries" }, { ledger: ahead(), caps: { add: true, edit: true, delete: true, categories: true, ledgerOps: true } });
    expect(made.ok, made.message).toBe(true);
    expect(made.intent.yearId).toBe(thisYear);
  });
  it("answers about this year", () => {
    expect(answerFromLedger("how much did we spend?", { ledger: ahead(), members: [] })?.answer).toContain("1,000");
  });
});

describe("comparing with the year before", () => {
  const of = (before, now) => normalizeState({ activeYear: "2026", years: { 2025: before, 2026: now } });
  it("never shows a percentage that says nothing", () => {
    const state = of(year(4, 5), year(76_000, 149_000));
    expect(yearOverYear(state, "2026").usaPct).toBeNull();
    expect(insightNarrative(state, "2026")).not.toMatch(/\d{4,}%/);
  });
  it("keeps an ordinary one", () => {
    const state = of(year(1000, 5000), year(1500, 5000));
    expect(yearOverYear(state, "2026").usaPct).toBe(50);
    expect(insightNarrative(state, "2026")).toContain("USA spend is up 50%");
  });
  it("does not call an empty new year a fall of 100%", () => {
    expect(insightNarrative(of(year(1000, 5000), year(0, 0)), "2026")).toBe("Nothing has been added to 2026 yet.");
    expect(yearOverYear(of(year(1000, 5000), year(0, 0)), "2026").spentPct).toBeNull();
  });
});
