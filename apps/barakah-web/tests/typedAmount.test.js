import { describe, expect, it } from "vitest";
import { MOST_TYPED, typedValue } from "../src/daily/book.js";

describe("an amount typed into Daily", () => {
  it("reads plain amounts, sums and money signs", () => {
    expect(typedValue("12.50")).toBe(12.5);
    expect(typedValue("$1,234.5")).toBe(1234.5);
    expect(typedValue("12.50+3")).toBe(15.5);
    expect(typedValue("20−5.25")).toBe(14.75);
    expect(typedValue(".5")).toBe(0.5);
    expect(typedValue("5$")).toBe(5);
  });

  it("refuses a slip instead of saving a different amount", () => {
    for (const slip of ["1.2.3", "1e12", "12abc", "..5", "5++3", "", "+", "-"]) expect(typedValue(slip), slip).toBeNull();
  });

  it("reads digits from other scripts", () => {
    expect(typedValue("١٢٫٥".replace("٫", "."))).toBe(12.5);
    expect(typedValue("１２.５０")).toBe(12.5);
    expect(typedValue("१२३")).toBe(123);
  });

  it("refuses more than ten whole digits, which no page has room for", () => {
    expect(typedValue("9999999999.99")).toBe(MOST_TYPED);
    expect(typedValue("10000000000")).toBeNull();
    expect(typedValue("1000000000000")).toBeNull();
    expect(typedValue("9999999999+1")).toBeNull();
  });
});
