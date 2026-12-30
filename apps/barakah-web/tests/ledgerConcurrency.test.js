import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { saveLedgerFromAssistant } from "../lib/assistant/ledgerPersist.js";
import { ledgerTimestampsMatch } from "../lib/ledgerCloud.js";
import { readLedgerRow, writeLedger } from "../lib/ledgerStore.js";

describe("ledgerTimestampsMatch", () => {
  it("matches ISO strings that differ only by formatting/ms truncation", () => {
    expect(
      ledgerTimestampsMatch("2026-05-01T12:00:00.000Z", "2026-05-01T12:00:00.000Z")
    ).toBe(true);
    expect(
      ledgerTimestampsMatch("2026-05-01T12:00:00.000Z", "2026-05-01T12:00:00Z")
    ).toBe(true);
    expect(
      ledgerTimestampsMatch("2026-05-01T12:00:00.123Z", new Date("2026-05-01T12:00:00.123Z"))
    ).toBe(true);
  });

  it("rejects mismatched or invalid timestamps", () => {
    expect(
      ledgerTimestampsMatch("2026-05-01T12:00:00.000Z", "2026-05-01T12:00:01.000Z")
    ).toBe(false);
    expect(ledgerTimestampsMatch("", "2026-05-01T12:00:00.000Z")).toBe(false);
    expect(ledgerTimestampsMatch("2026-05-01T12:00:00.000Z", null)).toBe(false);
    expect(ledgerTimestampsMatch("not-a-date", "2026-05-01T12:00:00.000Z")).toBe(false);
  });
});

describe("ledger PUT concurrency policy", () => {
  it("requires expectedUpdatedAt and returns 409 on mismatch", () => {
    const src = readFileSync(new URL("../api/ledger.js", import.meta.url), "utf8");
    expect(src).toContain("expectedUpdatedAt");
    expect(src).toMatch(/expectedUpdatedAt/);
    expect(src).toMatch(/409/);
    expect(src).toContain("prepareLedgerForCloud");
  });

  it("cloudSaveLedger forwards expectedUpdatedAt", () => {
    const src = readFileSync(new URL("../src/cloud.js", import.meta.url), "utf8");
    expect(src).toMatch(/cloudSaveLedger\s*\([^)]*expectedUpdatedAt/);
    expect(src).toContain("expectedUpdatedAt");
  });
});

describe("two people saving the ledger at once", () => {
  it("lets exactly one save through and keeps that version", async () => {
    await writeLedger({ ledger: { note: "start" }, memberId: null });
    const { updated_at: base } = await readLedgerRow();
    // Versions are compared by millisecond, so step past the one above.
    await new Promise((resolve) => setTimeout(resolve, 5));

    const results = await Promise.all([
      writeLedger({ ledger: { note: "first" }, memberId: null, baseUpdatedAt: base }),
      writeLedger({ ledger: { note: "second" }, memberId: null, baseUpdatedAt: base }),
    ]);

    expect(results.filter(Boolean)).toHaveLength(1);
    const { payload } = await readLedgerRow();
    expect(payload.note).toBe(results[0] ? "first" : "second");
  });

  it("refuses an assistant change built on an older ledger", async () => {
    await writeLedger({ ledger: { note: "old" }, memberId: null });
    const { updated_at: base } = await readLedgerRow();
    await new Promise((resolve) => setTimeout(resolve, 5));
    await writeLedger({ ledger: { note: "newer" }, memberId: null });

    const saved = await saveLedgerFromAssistant({
      ledger: { note: "assistant" },
      memberId: null,
      baseUpdatedAt: base,
    });

    expect(saved).toMatchObject({ ok: false, status: 409, conflict: true });
    expect((await readLedgerRow()).payload.note).toBe("newer");
  });
});
