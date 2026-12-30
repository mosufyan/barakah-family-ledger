import { describe, expect, it } from "vitest";
import { copyTxnLines, filterNewTxnLines } from "../src/model.js";

describe("copyTxnLines", () => {
  it("clones with new ids and zeros amounts by default", () => {
    const src = [{ id: "a", label: "Rent", amount: 1200, category: "housing" }];
    const out = copyTxnLines(src);
    expect(out).toHaveLength(1);
    expect(out[0].id).not.toBe("a");
    expect(out[0].label).toBe("Rent");
    expect(out[0].category).toBe("housing");
    expect(out[0].amount).toBe(0);
    expect(out[0].createdAt).toBeTruthy();
    expect(out[0].updatedAt).toBeTruthy();
  });

  it("keeps amounts when includeAmounts is true", () => {
    const out = copyTxnLines(
      [{ id: "a", label: "Rent", amount: 1200, category: "housing" }],
      { includeAmounts: true }
    );
    expect(out[0].amount).toBe(1200);
  });
});

describe("filterNewTxnLines", () => {
  it("skips case-insensitive duplicate labels", () => {
    const source = [
      { id: "1", label: "Rent", amount: 1, category: "housing" },
      { id: "2", label: "Wifi", amount: 2, category: "utilities" },
    ];
    const target = [{ id: "t", label: " rent ", amount: 9, category: "housing" }];
    const { importable, skipped } = filterNewTxnLines(source, target);
    expect(importable.map((r) => r.label)).toEqual(["Wifi"]);
    expect(skipped).toBe(1);
  });

  it("skips duplicate labels within the source list itself", () => {
    const source = [
      { id: "1", label: "Rent", amount: 1, category: "housing" },
      { id: "2", label: "RENT", amount: 2, category: "housing" },
    ];
    const { importable, skipped } = filterNewTxnLines(source, []);
    expect(importable).toHaveLength(1);
    expect(skipped).toBe(1);
  });
});
