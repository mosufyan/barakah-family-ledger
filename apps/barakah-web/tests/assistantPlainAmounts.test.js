/** Every plain amount, not a sample: "$711.55" was once read as 7,110.55, because 7-Eleven is a shop. */
import { expect, it } from "vitest";
import { parseWriteRequest } from "../lib/assistant/writeParse.js";
import { readDaily } from "../lib/assistant/dailyWords.js";
import { freshBook } from "../src/daily/book.js";

const wrong = (values, say, want = (n) => n) => values.filter((n) => parseWriteRequest(say(n))?.amount !== want(n)).slice(0, 5).map(say);
const upTo = (most) => Array.from({ length: most }, (_x, i) => i + 1);
const us = (n) => n.toLocaleString("en-US");
const inr = (n) => n.toLocaleString("en-IN");

it.each([
  ["$711 for rent", (n) => `add $${n} for rent`], ["$7,711.55 for clothes", (n) => `add $${us(n)}.55 for clothes`, (n) => n + 0.55],
  ["711 rupees for tea", (n) => `add ${n} rupees for tea`], ["₹1,00,711 for rent", (n) => `add ₹${inr(100000 + n)} for rent`, (n) => 100000 + n],
  ["spent 711.05 dollars on lunch", (n) => `add expense ${n}.05 dollars on lunch`, (n) => n + 0.05], ["711 dollars for shoes", (n) => `add ${us(n)} dollars for shoes`],
])("reads every amount up to 12,000: %s", { timeout: 120_000 }, (_name, say, want) => expect(wrong(upTo(12000), say, want)).toEqual([]));

it("Daily reads them too", { timeout: 120_000 }, () => {
  const book = freshBook();
  book.wallets = [{ id: "bank", name: "Everyday bank", kind: "spending", currency: "USD", icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false }];
  const off = upTo(12000).filter((n) => readDaily(`add $${us(n)}.55 for clothes to my Daily`, { book, today: "2026-12-21", rate: () => 1 })?.entry?.amount !== n + 0.55);
  expect(off.slice(0, 5)).toEqual([]);
});

it.each([["20 dollars at 7 eleven", 20], ["7-11 snacks 20 dollars", 20], ["add 20 dollars at 7-Eleven", 20], ["add $7.11 for gum", 7.11], ["add 24 hour gym 45 dollars", 45], ["add pier 1,200 dollars", 1200]])("%s", (said, amount) =>
  expect(parseWriteRequest(/^add/.test(said) ? said : `add ${said}`)?.amount).toBe(amount));
