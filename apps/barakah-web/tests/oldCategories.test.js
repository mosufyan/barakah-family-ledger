/** Family's own categories, offered to Daily: what is offered, where each goes, and that nothing is lost or changed. */
import { lineSymbol } from "../src/yearList.js";
import { describe, expect, it } from "vitest";
import { addOldCategories, oldCategories, oldCategoriesRow } from "../src/daily/oldCategories.js";
import { freshBook } from "../src/daily/book.js";
import { checkDailyBook } from "../lib/dailyBook.js";
import { normalizeState } from "../src/model.js";
import { emptyYear } from "../src/seed.js";

const own = (id, label) => ({ id, label });
const books = () => normalizeState({
  activeYear: "2026",
  years: { 2026: { ...emptyYear(2026), items: [{ id: "a", label: "Cat food", amount: 500, category: "custom-pet-care" }, { id: "b", label: "Vet", amount: 900, category: "custom-pet-care" }] } },
  customCategories: {
    expense: [own("custom-pet-care", "Pet care"), own("custom-groceries", "groceries"), own("custom-masjid", "Masjid fund")],
    income: [own("custom-tutoring", "Tutoring")], invest: [own("custom-land", "Land")], fixed: [own("custom-old", "Old club")], zakat: [own("custom-owed", "Owed to me")],
  },
});
const group = (book, name) => book.groups.find((g) => g.id === book.categories.find((c) => c.name === name)?.group)?.name;

describe("Family's own categories in Daily", () => {
  it("offers each one Daily has none of, and how often it is used; Zakat's stay with Zakat", () => {
    expect(oldCategories(books(), freshBook()).map((x) => [x.name, x.used])).toEqual([["Pet care", 2], ["Masjid fund", 0], ["Tutoring", 0], ["Land", 0]]);
  });
  it("puts each in the group it fits, and the server accepts the book", () => {
    const book = freshBook();
    addOldCategories(book, oldCategories(books(), book));
    expect(["Pet care", "Masjid fund", "Tutoring", "Land"].map((name) => group(book, name))).toEqual(["Everything else", "Giving", "Income", "Savings and transfers"]);
    expect(checkDailyBook(structuredClone(book)).problem).toBeUndefined();
    expect(oldCategories(books(), book)).toEqual([]);
  });
  it("adds nothing twice, and changes nothing that was there", () => {
    const book = freshBook(), list = oldCategories(books(), book), before = JSON.stringify(book.categories);
    addOldCategories(book, list);
    addOldCategories(book, list);
    expect(book.categories).toHaveLength(JSON.parse(before).length + 4);
    expect(JSON.stringify(book.categories.slice(0, -4))).toBe(before);
  });
  it("leaves Family as it was", () => {
    const state = books(), before = JSON.stringify(state);
    addOldCategories(freshBook(), oldCategories(state, freshBook()));
    expect(JSON.stringify(state)).toBe(before);
  });
  it("does not bring back one that was hidden in Daily", () => {
    const book = freshBook();
    book.categories.push({ id: "mine", name: "PET CARE", group: "misc", icon: "tag.fill", removed: true });
    expect(oldCategories(books(), book).map((x) => x.name)).not.toContain("Pet care");
  });
  it("refuses to go past what Daily can keep", () => {
    const book = freshBook();
    while (book.categories.length < 498) book.categories.push({ id: `c${book.categories.length}`, name: `c${book.categories.length}`, group: "misc", icon: "tag.fill" });
    const before = book.categories.length;
    expect(() => addOldCategories(book, oldCategories(books(), book))).toThrow(/500 categories/);
    expect(book.categories).toHaveLength(before);
  });
  it("is offered only to someone who may change Family, in their own Daily, until they hide it", () => {
    const given = { state: books(), book: freshBook(), mayEdit: true, own: true, hidden: false };
    expect(oldCategoriesRow(given)).toHaveLength(4);
    for (const off of [{ mayEdit: false }, { own: false }, { hidden: true }, { state: null }]) expect(oldCategoriesRow({ ...given, ...off })).toEqual([]);
  });

  it("picks an icon from whole words, so Pet care is no car and Parents no rent", () => {
    const icon = (label) => lineSymbol({ label }, "custom");
    expect(["Pet care", "Tutoring", "Parents", "Heating", "Car wash", "Cars", "Rent", "Supermarket"].map(icon))
      .toEqual(["pawprint.fill", "graduationcap.fill", "tag.fill", "tag.fill", "car.fill", "car.fill", "house.fill", "cart.fill"]);
  });
});
