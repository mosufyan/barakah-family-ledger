import { describe, expect, it } from "vitest";
import { resolveGivingCategory } from "../src/calc.js";
import { guessCategory } from "../src/categories.js";
import { freshBook } from "../src/daily/book.js";

const from = (label, group) => resolveGivingCategory({ category: "other", label: `${label}, December 2026`, group });

describe("which lines from Daily are giving", () => {
  it("a clear name counts in any group", () => {
    for (const [name, id] of [["Mosque donation", "mosque"], ["Zakat", "zakat"], ["Sadaqah", "sadaqah"], ["Fitrah", "fitrah"], ["Donations", "donations"], ["Charity", "donations"]]) {
      for (const group of ["Everyday life", "Giving", "Family", undefined]) expect(from(name, group), `${name} in ${group}`).toBe(id);
    }
  });
  it("a word with two meanings counts only in a giving group", () => {
    for (const name of ["Face mask", "Charity shop clothes"]) {
      expect(from(name, "Shopping"), name).toBeNull();
      expect(from(name, "Religion and giving"), name).not.toBeNull();
    }
  });
  it("other things never do", () => {
    for (const group of ["Shopping", "Gifts and donations", undefined]) expect(from("Groceries", group)).toBeNull();
    for (const name of ["Saddle", "Sad movie", "Fitness", "Outfit", "Sadak toll"]) expect(from(name, undefined), name).toBeNull();
  });
  it("everything kept in a giving group does, whatever its name", () => {
    for (const name of ["Qurbani", "Khurbani", "Orphan care", "Lillah"]) expect(from(name, "Giving"), name).toBe("donations");
    expect(resolveGivingCategory({ category: "custom-qurbani", label: "Qurbani, 2026", group: "Giving" })).toBe("donations");
  });
  it("knows the ways people spell them", () => {
    for (const name of ["Sadaqah", "Sadaqa", "Sadaqha", "Sadqa", "Sadqah", "Sadqha", "Sadka", "Sadkha", "Sadaka"]) {
      expect(from(name, "Everyday life"), name).toBe("sadaqah");
      expect(guessCategory(name), name).toBe("sadaqah");
    }
    for (const name of ["Zakat", "Zakaat", "Zakah"]) expect(from(name, undefined), name).toBe("zakat");
    for (const name of ["Fitrah", "Fitra", "Fithra", "Fitrana"]) expect(from(name, undefined), name).toBe("fitrah");
  });
  it("a new book starts with them under Giving", () => {
    expect(freshBook().categories.filter((c) => c.group === "giving").map((c) => c.name)).toEqual(["Zakat", "Sadaqah", "Mosque", "Fitrah", "Qurbani", "Charity"]);
  });
});
