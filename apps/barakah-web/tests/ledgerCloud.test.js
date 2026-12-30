import { describe, expect, it } from "vitest";
import {
  LEDGER_MAX_BYTES,
  ledgerPayloadBytes,
  prepareLedgerForCloud,
  sanitizeLedgerForCloud,
} from "../lib/ledgerCloud.js";

describe("sanitizeLedgerForCloud", () => {
  it("strips local-only secrets", () => {
    const out = sanitizeLedgerForCloud({
      ownerPassHash: "deadbeef",
      activeYear: "2026",
      years: {},
    });
    expect(out.ownerPassHash).toBeUndefined();
    expect(out.activeYear).toBe("2026");
  });

  it("returns empty object for invalid input", () => {
    expect(sanitizeLedgerForCloud(null)).toEqual({});
    expect(sanitizeLedgerForCloud([])).toEqual({});
  });
});

describe("prepareLedgerForCloud", () => {
  it("normalizes years and drops unknown top-level keys", () => {
    const out = prepareLedgerForCloud({
      activeYear: "2026",
      years: { 2026: { items: [{ label: "Rent", amount: "12.5" }] } },
      ownerPassHash: "secret",
      injected: { huge: true },
    });
    expect(out.ownerPassHash).toBeUndefined();
    expect(out.injected).toBeUndefined();
    expect(out.years["2026"].items[0].amount).toBe(12.5);
    expect(out.years["2026"].items[0].label).toBe("Rent");
  });

  it("drops junk year keys and bounds transaction labels", () => {
    const out = prepareLedgerForCloud({
      activeYear: "2026",
      years: {
        2026: { items: [{ label: `  ${"x".repeat(400)}  `, amount: 1, category: "home" }] },
        "<script>": { items: [{ label: "nope", amount: 1 }] },
      },
    });
    expect(out.years["<script>"]).toBeUndefined();
    expect(out.years["2026"].items[0].label).toHaveLength(200);
  });
});

describe("ledgerPayloadBytes", () => {
  it("measures UTF-8 JSON size under the soft cap", () => {
    const bytes = ledgerPayloadBytes({ a: 1 });
    expect(bytes).toBeGreaterThan(0);
    expect(bytes).toBeLessThan(LEDGER_MAX_BYTES);
  });
});

describe("homes that choose their investments", () => {
  it("keeps the choice through a save and drops countries that are not homes", async () => {
    const { prepareLedgerForCloud } = await import("../lib/ledgerCloud.js");
    const { LEDGER } = await import("../e2e/household.js");
    const saved = prepareLedgerForCloud({ ...structuredClone(LEDGER), investChosen: ["US", "ZZ", "US", 5] });
    expect(saved.investChosen).toEqual(["US"]);
  });
});
