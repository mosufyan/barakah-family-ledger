import { describe, expect, it } from "vitest";
import { heard, HEARD_MOST } from "../lib/assistant/heard.js";

describe("what was typed or said", () => {
  it("keeps ordinary words as they are", () => {
    for (const text of ["Add 1,200.50 for rent - paid today...", "one\n\n- two\n- three", "कितना खर्च हुआ?"]) expect(heard(text)).toBe(text);
  });
  it("cuts long runs of nothing, and very long messages", () => {
    expect(heard(`how much${" ".repeat(900)}did I spend${".".repeat(900)}`)).toBe("how much    did I spend...");
    expect(heard("a".repeat(5000))).toHaveLength(HEARD_MOST);
    expect(heard(undefined)).toBe("");
  });
});
