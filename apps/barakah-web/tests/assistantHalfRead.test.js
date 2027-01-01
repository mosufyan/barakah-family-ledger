/**
 * With "Understand me better" on, a question Barakah read only by half is read by its form, and what a person tells as
 * done never leaves: not "gave 200 at the mosque", nor a change with a question mark after it.
 */
import { describe, expect, it } from "vitest";
import { isChange } from "../lib/assistant/reword.js";
import { recordSaid } from "../lib/assistant/sameQuestion.js";

const TODAY = "2026-12-31";
describe("a change stays here", () => {
  it.each([
    "gave 200 at the mosque after jummah", "I gave Bilal another 300", "Bilal returned 1000 today alhamdulillah", "sent 15,000 taka to ammu through my bank", "we had 60 fuel, 35 snacks and 110 pharmacy today",
    "the shoes yesterday were 4 lakh... no sorry 400", "every month on the 5th take 120 for the gym", "80 riyal ka doodh aur sabzi liya aaj", "petrol 55 and i paid cash", "salary came in, 18500", "start a goal for a new car, 60 thousand by june 2028",
    "can you add 45 for a taxi?", "could you please delete my last coffee?", "put down 45 riyals taxi from monday", "dinner was 45 yesterday", "split 80 for dinner with Mina", "cancel the umrah goal",
  ])("%s", (said) => expect(isChange(said, TODAY)).toBe(true));
});
describe("a question that tells something first is still a question", () => {
  it.each(["we got a 5000 bonus which goal should get it", "how much was dinner yesterday", "split our spending by country for october to december", "what's sitting in the bank", "if fuel doubled could we still save", "who gave us 300", "is 1800 for groceries realistic for us"])("%s", (said) => expect(isChange(said, TODAY)).toBe(false));
});
describe("what was told, in the words a card is read from", () => {
  it.each([
    ["the shoes yesterday were 4 lakh... no sorry 400", "add 400 for shoes yesterday"], ["gave 200 at the mosque after jummah", "add 200 for mosque on friday"], ["petrol 55 and i paid cash", "add 55 for petrol from cash"],
    ["80 riyal ka doodh aur sabzi liya aaj", "add 80 riyal for milk and vegetables today"], ["we had 60 fuel, 35 snacks and 110 pharmacy yesterday", "add 60 for fuel yesterday, 35 for snacks yesterday and 110 for pharmacy yesterday"],
    // Neither a question nor a plan is ever turned into one.
    ["how much was lunch", "how much was lunch"], ["my budget was 500", "my budget was 500"], ["our income was 5000 in may", "our income was 5000 in may"], ["was dinner 45?", "was dinner 45?"],
  ])("%s", (said, wanted) => expect(recordSaid(said)).toBe(wanted));
});
