/** What may be said to a voice service outside Barakah: never an amount, a date or a name. Made-up people. */
import { describe, expect, it } from "vitest";
import { tellsPrivate, withoutSaid } from "../lib/assistant/voicePrivate.js";

const PEOPLE = [
  { name: "Zubaida Trial", email: "zubaida@example.test" }, { name: "Renée O'Sample" }, { name: "राज नमूना" }, { name: "ज़ैनब" }, { name: "أحمد التجربة" }, { name: "سارة" },
  { name: "" }, { name: null }, {}, null,
];

describe("what tells something private", () => {
  it.each([
    ["an amount", "That is 500"], ["an amount with a sign", "It came to $12.50"], ["a money sign alone", "Is it in ₹ or £?"], ["a count", "You have 3 wallets"],
    ["Devanagari digits", "वह ५०० रुपये है"], ["Arabic digits", "المبلغ ٥٠٠"], ["Persian digits", "مبلغ ۵۰۰"], ["wide digits", "It is ５００"], ["a fraction", "about ½ of it"],
    ["a date", "It was on 2026-12-20"], ["a date in words with its day", "It was on 20 December"], ["a year", "All of 2026"], ["an email", "Ask someone@example.test"],
  ])("%s", (_, text) => {
    expect(tellsPrivate(text, [])).toBe(true);
  });

  it.each([
    ["Latin", "Should Zubaida be an editor?"], ["Latin in capitals", "SHOULD ZUBAIDA GO?"], ["a last name alone", "Is that the Trial family?"], ["a name before an apostrophe", "Is that Zubaida’s?"],
    ["a name with an accent", "Is that Renée?"], ["the part after an apostrophe", "Is that Sample?"],
    ["Devanagari", "क्या राज को हटाना है?"], ["Devanagari, the last name", "नमूना परिवार?"], ["Devanagari with a dot below", "क्या यह ज़ैनब है?"],
    ["Arabic", "هل تقصد أحمد؟"], ["Arabic, the last name", "هل هي عائلة التجربة؟"], ["Arabic beside a comma", "سارة، هل هذا صحيح؟"],
  ])("a member's name in %s", (_, text) => {
    expect(tellsPrivate(text, PEOPLE)).toBe(true);
    // It is the name that counts: the same words are fine in a household without that person.
    expect(tellsPrivate(text, [{ name: "Wexford" }])).toBe(false);
  });

  it("the name shown for somebody who saved none, which comes from their email", () => {
    const people = [{ name: "", email: "yusuf.trial@example.test" }];
    expect(tellsPrivate("Should Yusuf be an editor?", people)).toBe(true);
    expect(tellsPrivate("Should Yusuf be an editor?", [{ name: "Wexford", email: "yusuf.trial@example.test" }])).toBe(false);
  });

  it.each(["What was it for?", "Check the card, then tap Confirm.", "वह किस लिए था?", "ما هو الغرض؟", "Is that a trialled one?", "", null, undefined])("not %s", (text) => {
    expect(tellsPrivate(text, PEOPLE)).toBe(false);
  });
});

describe("a question that repeats what was just said", () => {
  const told = (text, amount, members = []) => tellsPrivate(withoutSaid(text, { amount }), members);

  it.each([
    ["Is that 500 rupees or dollars?", 500], ["Is that 500 rupees or dollars?", "500"], ["Is ₹1,50,000 in rupees or dollars?", 150000], ["Is $12.50 for Family?", 12.5], ["Is that 500.00 in all?", 500],
    ["Is 500 in rupees, or is 500 in dollars?", 500],
  ])("%s may be asked aloud", (text, amount) => {
    expect(told(text, amount)).toBe(false);
  });

  it.each([
    ["another amount beside it", "Is it 500, or the 600 from before?", 500], ["another amount alone", "Is it 600?", 500], ["a longer number that starts the same", "Is it 5000?", 500], ["a longer number that ends the same", "Is it 1500?", 500],
    ["the same digits with a decimal", "Is it 500.25?", 500], ["a date beside it", "Is it 500 on 2026-12-20?", 500], ["the same amount in digits not sent", "Is it ५००?", 500],
    ["no question", "It is 500.", 500], ["a list", "Which one?\n- Rent 500", 500], ["a long reply", `Is it 500? ${"Tell me more. ".repeat(12)}`, 500],
    ["no amount sent", "Is it 500?", undefined], ["zero sent", "Is it 0?", 0], ["a negative amount sent", "Is it -5?", -5], ["words sent as the amount", "Is it 500?", "lots"],
  ])("%s stays on the screen", (_, text, amount) => {
    expect(told(text, amount)).toBe(true);
  });

  it("still keeps a name on the screen, and copes with nothing", () => {
    expect(told("Is that 500 for Zubaida?", 500, PEOPLE)).toBe(true);
    expect(told("क्या 500 राज के लिए है?", 500, PEOPLE)).toBe(true);
    expect(told("هل 500 هذه من أحمد ?", 500, PEOPLE)).toBe(true);
    expect([withoutSaid(null, { amount: 5 }), withoutSaid(undefined), withoutSaid("Is it 5?", null)]).toEqual(["", "", "Is it 5?"]);
  });
});

describe("a name joined to other letters, or spelled another way", () => {
  it.each([
    ["Arabic and", "هل تقصد وأحمد؟", "أحمد"], ["Arabic for", "هل هذا لأحمد؟", "أحمد"], ["vowel marks", "هل تقصد أَحْمَد؟", "أحمد"], ["no hamza", "هل تقصد احمد؟", "أحمد"], ["marks only in the saved name", "هل تقصد احمد؟", "أَحْمَد"],
    ["a Hindi ending", "क्या राजने दिया?", "राज"], ["a separate accent", "Is that Jose\u0301?", "José"], ["a separate accent in the saved name", "Is that José?", "Jose\u0301"], ["no accent", "Is that Jose?", "José"],
    ["one character", "是王吗？", "王"], ["one character of a full name", "是王吗？", "王 小明"], ["wide letters", "Is that Ｏｍａｒ?", "Omar"], ["a hidden character", "Is that O\u200bmar?", "Omar"], ["a Telugu ending", "ఇది రాముకు?", "రాము"],
  ])("%s", (_, text, name) => {
    expect(tellsPrivate(text, [{ name }])).toBe(true);
    expect(tellsPrivate(text, [{ name: "Wexford" }])).toBe(false);
  });
  it("is not found inside another Latin word", () => expect(tellsPrivate("Is that a trialled one?", [{ name: "Al Trial" }])).toBe(false));
});

describe("amounts and dates in words", () => {
  it.each(["five hundred rupees", "Is it five hundred?", "पाँच सौ", "क्या यह पचास है?", "خمسمائة ريال", "It was fifty", "a dozen of them", "half a lakh", "third of March", "Was it on the third?", "It was in December", "on Friday", "मार्च में", "in May", "twenty-first of the month"])("%s", (text) => expect(tellsPrivate(text, [])).toBe(true));
  it.each(["Which one was it for?", "What do you want to do?", "You may type instead.", "Was it in rupees or dollars?", "Say the first name.", "क्या यह एक बिल है?"])("not %s", (text) => expect(tellsPrivate(text, [])).toBe(false));
});

describe("only the very same amount may be repeated", () => {
  it.each(["Rent on 5 May?", "Is that 5 lakh?", "Is that 5k?", "Is that 5%?", "Is it 5/5?", "Is it 5:5?", "Is it May 5?", "Is it for 5 days?", "Is it -5?", "Is that 5 हज़ार?", "Is that 5 thousand rupees?", "Is it 5-5?", "Is it A5?", "Is it 5th?", "Is it on the 5?", "Is that 5½?", "Is that 5 crore?", "Is that 5 million?"])("%s stays on the screen", (text) => expect(tellsPrivate(withoutSaid(text, { amount: 5 }), [])).toBe(true));
  it.each([["Is that 5 rupees or dollars?", 5], ["Is it 5?", 5], ["Is that $5 for Family?", 5], ["Is ₹1,50,000 right?", 150000], ["Is that 1,5 dollars?", 15]])("%s for %s", (text, amount) => expect(tellsPrivate(withoutSaid(text, { amount }), [])).toBe(amount === 15));
});
