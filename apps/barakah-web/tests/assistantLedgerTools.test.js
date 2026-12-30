import { describe, expect, it } from "vitest";
import {
  ledgerCategoryBreakdown,
  ledgerFxStatus,
  ledgerMemberRoles,
  ledgerYearSummary,
  ledgerZakatDue,
  resolveLedgerYearId,
} from "../lib/assistant/ledgerTools.js";

function fixtureLedger() {
  return {
    activeYear: "2026",
    years: {
      "2025": {
        id: "2025",
        label: "2025",
        items: [{ amount: 83500, category: "groceries", label: "Food" }],
        income: [{ amount: 250000, category: "salary", label: "Salary" }],
        usaItems: [{ amount: 1200, category: "utilities", label: "Power" }],
        usaIncome: [{ amount: 5000, category: "salary", label: "US salary" }],
        indiaInvestItems: [],
        usaInvestItems: [],
        summary: { fxRate: 83.5 },
      },
      "2026": {
        id: "2026",
        label: "2026",
        items: [{ amount: 167000, category: "groceries", label: "Food" }],
        income: [{ amount: 500000, category: "salary", label: "Salary" }],
        usaItems: [{ amount: 2400, category: "utilities", label: "Power" }],
        usaIncome: [{ amount: 10000, category: "salary", label: "US salary" }],
        indiaInvestItems: [{ amount: 50000, category: "stocks", label: "MF" }],
        usaInvestItems: [{ amount: 3000, category: "stocks", label: "401k" }],
        summary: { fxRate: 88.0, fxSource: "manual" },
        fxFrozen: true,
      },
    },
  };
}

describe("ledgerTools read helpers", () => {
  const ledger = fixtureLedger();

  it("resolves active year by default", () => {
    expect(resolveLedgerYearId(ledger)).toBe("2026");
    expect(resolveLedgerYearId(ledger, "2025")).toBe("2025");
  });

  it("summarizes year metrics in USD", () => {
    const summary = ledgerYearSummary(ledger, "2026");
    expect(summary.yearId).toBe("2026");
    expect(summary.incomeUsd).toBeGreaterThan(0);
    expect(summary.expensesUsd).toBeGreaterThan(0);
    expect(summary.savings).toBeTypeOf("number");
    expect(summary.fxRate).toBe(88);
  });

  it("breaks down India expense categories", () => {
    const rows = ledgerCategoryBreakdown(ledger, "2026");
    expect(rows[0].id).toBe("groceries");
    expect(rows[0].amount).toBe(167000);
  });

  it("reports zakat due from zakatable sheet", () => {
    const z = ledgerZakatDue(ledger, "2026");
    expect(z.yearId).toBe("2026");
    expect(z.dueUsd).toBeGreaterThanOrEqual(0);
    expect(z.totalUsd).toBeTypeOf("number");
  });

  it("describes FX without leaking secrets", () => {
    const fx = ledgerFxStatus(ledger, "2026");
    expect(fx.fxRate).toBe(88);
    expect(fx.frozen).toBe(true);
    expect(fx.source).toBe("manual");
  });

  it("lists member roles without emails or MFA secrets", () => {
    const members = ledgerMemberRoles([
      {
        id: "o1",
        email: "owner@example.com",
        name: "Owner",
        role: "owner",
        mfaEnabled: true,
        totp_secret: "secret",
      },
      { id: "v1", email: "v@example.com", name: "Viewer", role: "viewer" },
    ]);
    expect(members).toEqual([
      { id: "o1", name: "Owner", role: "owner" },
      { id: "v1", name: "Viewer", role: "viewer" },
    ]);
  });
});
describe("zakat uses the years ticked on the Zakat page", () => {
  it("drops a prior year that is not selected", async () => {
    const { ledgerZakatDue } = await import("../lib/assistant/ledgerTools.js");
    const prior = (id) => ({ id, usaIncome: [{ id: `${id}-a`, label: "Salary", amount: 10000 }] });
    const ledger = (ids) => ({
      activeYear: "2026",
      years: {
        2024: prior("2024"),
        2025: prior("2025"),
        2026: { id: "2026", zakatPriorYearIds: ids },
      },
    });
    expect(ledgerZakatDue(ledger(null), "2026").totalUsd).toBe(20000);
    expect(ledgerZakatDue(ledger(["2025"]), "2026").totalUsd).toBe(10000);
  });
});
