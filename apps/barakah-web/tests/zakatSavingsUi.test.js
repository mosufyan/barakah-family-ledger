import { describe, expect, it } from "vitest";
import { metalSum } from "../src/zakatGoldUi.js";
import { isZakatPage, takenOff } from "../src/zakatSavingsUi.js";
import { countsPicture, freshPicture } from "../src/zakatDiagramsUi.js";

const given = { grams: "10", fresh: "", price: "120", percent: "80" };
describe("the gold window's sum", () => {
  it("is weight times price times the share counted", () => expect(metalSum(given)).toMatchObject({ problem: "", full: 1200, counts: 960, amount: 960, rate: 96 }));
  it("leaves new grams out of what is saved, and shows them only where new money counts", () => {
    expect(metalSum({ ...given, fresh: "4" })).toMatchObject({ counts: 576, amount: 576 });
    expect(metalSum({ ...given, fresh: "4", newCounts: true })).toMatchObject({ counts: 960, amount: 576 });
  });
  it("keeps the whole price without a share of it", () => expect(metalSum({ ...given, percent: "100" })).toMatchObject({ rate: null, amount: 1200 }));
  it("keeps an amount saved without a weight", () => expect(metalSum({ ...given, grams: "", kept: 700 })).toMatchObject({ problem: "", amount: 700, grams: 0 }));
  it.each([[{ grams: "" }, "weight"], [{ grams: "abc" }, "weight"], [{ grams: "-3" }, "weight"], [{ grams: "99999999" }, "weight"], [{ fresh: "11" }, "more than"], [{ price: "" }, "price"], [{ price: "0" }, "price"], [{ percent: "0" }, "1 to 100"], [{ percent: "0.5" }, "1 to 100"], [{ percent: "101" }, "1 to 100"], [{ percent: "" }, "1 to 100"]])("says what is wrong with %j", (change, words) => expect(metalSum({ ...given, ...change }).problem).toContain(words));
});
describe("the lines and pictures", () => {
  it("a line taken off has a minus, and nothing stays nothing", () => expect(["$900", "₹1,00,000", "$0", "-$5"].map(takenOff)).toEqual(["−$900", "−₹1,00,000", "$0", "+$5"]));
  it("opens only the pages there are", () => expect([isZakatPage("cash"), isZakatPage("toString"), isZakatPage("")]).toEqual([true, false, false]));
  it("draws nothing for no money, and never lets a name become code", () => {
    const none = ["in", "out", "away", "left"].map((id) => ({ id, name: id, text: "$0", color: "#111111", size: 0 }));
    expect(freshPicture(none)).toBe("");
    expect(freshPicture(none.map((x) => ({ ...x, size: x.id === "out" ? 1 : 0 })))).not.toContain("NaN");
    expect(countsPicture([{ id: "a", name: "<img>", text: "$1", color: '"><script>', from: 0, size: 1 }])).not.toMatch(/<img>|<script>/);
  });
});
