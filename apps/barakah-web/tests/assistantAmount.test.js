import { describe, expect, it } from "vitest";
import { formatTxnAmount } from "../lib/assistant/ledgerWrite.js";
import { kindFor } from "../src/homes.js";

describe("amounts on the assistant's confirm card", () => {
  const us = kindFor("US", "expense"), india = kindFor("IN", "expense");
  it("shows cents in full, never half a number", () => {
    expect(formatTxnAmount(us, 12.5)).toBe("$12.50");
    expect(formatTxnAmount(us, 1234.5)).toBe("$1,234.50");
    expect(formatTxnAmount(us, 0.05)).toBe("$0.05");
  });
  it("keeps whole amounts short", () => {
    expect(formatTxnAmount(us, 12)).toBe("$12");
    expect(formatTxnAmount(us, 1200)).toBe("$1,200");
  });
  it("groups rupees the Indian way", () => {
    expect(formatTxnAmount(india, 258000)).toBe("₹2,58,000");
    expect(formatTxnAmount(india, 99.5)).toBe("₹99.50");
  });
  it("treats a missing amount as nothing", () => {
    expect(formatTxnAmount(us, undefined)).toBe("$0");
  });
});
