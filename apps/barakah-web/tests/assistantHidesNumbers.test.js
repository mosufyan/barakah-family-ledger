/**
 * With "Understand me better" on, no amount may leave: every number in the person's words, in digits or in letters, is
 * hidden unless it is clearly a date or a count. When one is still not clear, the whole message stays here.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LEDGER } from "../e2e/household.js";
import { formOf } from "../lib/assistant/askForm.js";
import { amountNumber, householdNames, prepareOutboundLlmPayload } from "../lib/assistant/llmPrivacy.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { askedPlainly } from "../lib/assistant/reword.js";
import { sql } from "../lib/db.js";

const strict = (userMessage, names = []) => prepareOutboundLlmPayload({ userMessage, names, change: true, strict: true });
const bare = (text) => text.replace(/⟦[LP]\d+⟧/g, " ");
const policy = { ...DEFAULT_ASSISTANT_POLICY, enableAssistant: true, enableChatLlm: true };
/** What the made-up service was sent for a message, or "" when it was asked nothing. */
async function sentFor(message, more = {}) {
  const service = vi.fn(async () => JSON.stringify(formOf({ ask: "cannot" })));
  const found = await askedPlainly({ service, message, ledger: LEDGER, members: [{ id: "w", name: "Wexford Plimpton", role: "editor" }], member: { id: "m", role: "owner", smartAnswers: true }, policy, today: "2026-12-31", ...more });
  return { found, sent: service.mock.calls.map(([call]) => call.messages.at(-1).content).join("\n"), system: service.mock.calls[0]?.[0].messages[0].content || "" };
}

/** The message, and the pieces of it that are an amount. */
const AMOUNTS = [
  ["does fifty cover groceries this month", ["fifty"]], ["would three fifty a week be sensible for food", ["three", "fifty"]], ["is my spending of fifty on eggs okay compared to others", ["fifty"]],
  ["can I spend 25 may be more", ["25"]], ["my savings hit 2025 is that good", ["2025"]],
  // Said in English words
  ["is two fifty ok for eggs", ["two", "fifty"]], ["is a grand enough for a trip", ["grand"]], ["would twenty do for lunch", ["twenty"]], ["could we manage on ninety five each", ["ninety", "five"]], ["is seventy-five steep for a haircut", ["seventy", "five"]],
  ["does one fifty sound right for shoes", ["fifty"]], ["is twelve too much for a sandwich", ["twelve"]], ["what if I put aside forty every friday", ["forty"]], ["are we fine with eighty or ninety on fuel", ["eighty", "ninety"]], ["would sixty to seventy cover it", ["sixty", "seventy"]],
  ["is a hundred daft for trainers", ["hundred"]], ["is a couple hundred enough for eid", ["hundred"]], ["does five thousand last us", ["five", "thousand"]], ["is thirty more a week doable", ["thirty"]], ["would fivty cover it", ["fivty"]], ["is fiftyfive on lunch a lot", ["fiftyfive"]], ["would fiftyish do", ["fiftyish"]], ["would nineteen ninety nine do for a lamp", ["nineteen", "ninety"]], ["does fifteen hundred cover it", ["fifteen", "hundred"]],
  // Digits, joined digits, ranges and short forms
  ["is 45 daft for lunch", ["45"]], ["would 10-15 cover snacks", ["10", "15"]], ["can we live on 25", ["25"]], ["is 50ish fine for a gift", ["50"]], ["does rent50 look right", ["50"]], ["would 30 to 40 be fair for a taxi", ["30", "40"]], ["is 5k mad for a sofa", ["5k"]],
  ["would 2.5k do for a laptop", ["2.5"]], ["is 3 lakh sensible for a wedding", ["3", "lakh"]], ["would 1.5 crore buy us a house", ["1.5", "crore"]], ["is two lakh okay for the roof", ["two", "lakh"]], ["does 50 more a month hurt us", ["50"]], ["is 50 month ok for a gym", ["50"]],
  // Like a date
  ["is 12 may be too much for tea", ["12"]], ["may 25 be enough for shoes", ["25"]], ["in june 25 on eggs is that a lot", ["25"]], ["can I manage 5/12 for tea", ["5", "12"]], ["would 20 march us past our limit", ["20"]], ["is 2010 on food a lot", ["2010"]], ["is a phone for 2025 a waste", ["2025"]],
  // Like a year
  ["is 2025 too much for a phone", ["2025"]], ["we earn 2024 is that decent", ["2024"]], ["is my 2025 rent too steep", ["2025"]], ["could we cut spending by 2025", ["2025"]], ["we bring in 2025 is that healthy", ["2025"]], ["rent went from 2015 to 2025 is that normal", ["2015", "2025"]],
  ["would twenty twenty five buy a phone", ["twenty", "five"]], ["is more than 2025 on food silly", ["2025"]], ["does 2030 a month sound right for a flat", ["2030"]], ["is anything between 10 and 23 fair for lunch", ["10", "23"]], ["how much is 23 times 45", ["23", "45"]],
  // Hindi, Urdu and Arabic, in digits and in words, and Hindi in English letters
  ["क्या पचास में काम चल जाएगा", ["पचास"]], ["क्या ५० ठीक है दूध के लिए", ["५०"]], ["क्या पच्चीस हज़ार ज़्यादा है", ["पच्चीस", "हज़ार"]], ["क्या 2025 से ज़्यादा ठीक है", ["2025"]], ["کیا پچاس کافی ہے", ["پچاس"]], ["کیا ۵۰ کافی ہے", ["۵۰"]], ["کیا دو لاکھ ٹھیک ہے", ["لاکھ"]],
  ["هل خمسون كثير على الغداء", ["خمسون"]], ["هل ٥٠ كثير على الغداء", ["٥٠"]], ["هل خمسة وعشرون تكفي", ["خمسة", "وعشرون"]], ["kya pachas kaafi hai doodh ke liye", ["pachas"]], ["kya bees theek hai chai ke liye", ["bees"]], ["kya dhai sau zyada hai", ["dhai"]],
];
describe("an amount never leaves", () => {
  beforeEach(async () => { await sql("delete from assistant_drafts"); });
  it("the list is long enough", () => expect(AMOUNTS.length).toBeGreaterThanOrEqual(45));
  it.each(AMOUNTS)("%s", async (message, pieces) => {
    const out = strict(message);
    const { sent } = await sentFor(message);
    for (const text of [out.userMessage, sent]) for (const piece of pieces) expect(bare(text), text).not.toMatch(new RegExp(`(?<![\\p{L}\\p{M}])${piece}(?![\\p{L}\\p{M}])`, "iu"));
    // It is either hidden and can be put back, or kept here whole.
    if (out.unclear) expect([out.userMessage, sent]).toEqual(["", ""]);
    else expect(out.restore(out.userMessage)).toBe(message);
  });
});

describe("a date, a year or a count still goes, or the question loses its meaning", () => {
  it.each([
    "where did it all go in 2025", "has petrol crept up since 3 May", "roughly how were we placed on 25 December", "how did things look since 2024", "are we better off than in March 2025", "did it creep up between 2024 and 2025", "how did we do from 2024 to 2025",
    "will we own the flat by 2030", "compare 2024 and 2025 for me", "how did our 2025 spending look", "what went wrong with our expenses for 2025", "roughly how bad were the last 3 months", "how were the past 12 months for us", "what crept up over the last two weeks", "how did the last six months feel",
    "which 5 categories grew most", "what are our top 3 leaks", "how do 5 people like us compare", "can we hold out 5 to 10 days", "how was it on the 5th", "how did we do on 12.03.2025", "how did we do on 2025-03-12", "which one is the worst", "is half of it going on food", "how was may 2025 for us", "how did it look until 25 may",
    "2025 में हाल कैसा था", "पिछले 3 महीने कैसे रहे", "25 दिसंबर को क्या हुआ था", "پچھلے تین مہینے کیسے رہے", "كيف كانت آخر ثلاثة أشهر", "كيف كان الحال في 2025", "pichle 3 mahine kaise rahe", "do we eat out more on sat",
    "what happened between 10 and 23 may", "how bad was it from May 10 to May 23 2026", "did it go up more in 2026 than 2025",
  ])("%s", (text) => expect(strict(text)).toMatchObject({ userMessage: text, unclear: false }));
  it("and the amount beside it does not", () => {
    expect(strict("did 45 on 3 May 2025 look odd").userMessage).toBe("did ⟦L1⟧ on 3 May 2025 look odd");
    expect(strict("is fifty a week over the last 3 months too much").userMessage).toBe("is ⟦L1⟧ a week over the last 3 months too much");
  });
  it("a hidden number in words can still be worked with, unless it can be read two ways", () => {
    expect(["fifty", "ninety five", "पचास", "پچاس", "خمسون", "pachas"].map(amountNumber)).toEqual([50, 95, 50, 50, 50, 50]);
    expect(["three fifty", "two fifty"].map(amountNumber)).toEqual([null, null]);
  });
});

describe("a member with no name saved", () => {
  const noName = { id: "y", name: "", email: "yusuf.k92@example.test", role: "viewer" };
  it("is hidden by the name the app shows, whole or in part", async () => {
    expect(householdNames([{ name: "Amina Rahman", email: "a@example.test" }, noName, { name: null, email: "" }, null])).toEqual(["Amina Rahman", "yusuf.k92", "yusuf"]);
    for (const said of ["how come yusuf uses so much on fuel", "how come Yusuf.k92 uses so much on fuel"]) {
      const { sent } = await sentFor(said, { members: [noName] });
      expect(sent).toBe("how come ⟦P1⟧ uses so much on fuel");
    }
  });
});

describe("what Barakah reads as a change itself", () => {
  beforeEach(async () => { await sql("delete from assistant_drafts"); });
  it.each(["can you put down 80 for petrol?", "can you put down 80 dollars for petrol?", "can you put 45 dollars for lunch?", "can you put in 90 for groceries?", "could you put 60 dollars under fuel?", "could you insert 45 dollars for lunch?", "we got a 5000 bonus which goal should get it"])("is never sent, a card or a question back alike: %s", async (said) => {
    expect(await sentFor(said)).toMatchObject({ sent: "", found: null });
    // Finding out left no card behind.
    expect(await sql("select id from assistant_drafts")).toEqual([]);
  });
});
