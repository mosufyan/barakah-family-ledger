import { describe, expect, it } from "vitest";
import {
  findDuplicateLabels,
  pushAudit,
  validateAmount,
} from "../src/model.js";

describe("validateAmount", () => {
  it("rejects non-finite and negative amounts", () => {
    expect(validateAmount(Number.NaN)).toMatch(/valid/i);
    expect(validateAmount(-1)).toMatch(/negative/i);
    expect(validateAmount(0)).toBeNull();
    expect(validateAmount(12.5)).toBeNull();
  });
});

describe("findDuplicateLabels", () => {
  it("finds case-insensitive duplicates", () => {
    expect(
      findDuplicateLabels([
        { label: "Tea" },
        { label: "tea" },
        { label: "Coffee" },
      ])
    ).toEqual(["tea"]);
  });
});

describe("pushAudit", () => {
  it("prepends and caps audit entries", () => {
    const state = { audit: [] };
    for (let i = 0; i < 210; i++) pushAudit(state, `m${i}`);
    expect(state.audit).toHaveLength(200);
    expect(state.audit[0].message).toBe("m209");
  });
});
