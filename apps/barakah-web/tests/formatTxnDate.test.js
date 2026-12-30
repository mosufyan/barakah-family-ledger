import { describe, expect, it } from "vitest";
import { formatTxnDate } from "../src/model.js";

describe("formatTxnDate", () => {
  it("shows a plain date on its own day, whatever the time zone", () => {
    expect(formatTxnDate("2026-12-16")).toBe("Dec 16, 2026");
    expect(formatTxnDate("2026-01-01")).toBe("Jan 1, 2026");
  });
});
