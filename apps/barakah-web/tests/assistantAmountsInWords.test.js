/** Amounts said in words, and bare small numbers, stay on this server and come back as the right number or as a question. */
import { beforeAll, describe, expect, it, vi } from "vitest";
import { amountNumber, prepareOutboundLlmPayload } from "../lib/assistant/llmPrivacy.js";
import { parseWriteRequest } from "../lib/assistant/writeParse.js";
import { handleWriteRequest } from "../lib/assistant/writeRequest.js";
import { DEFAULT_ASSISTANT_POLICY } from "../lib/assistant/policy.js";
import { emptyYear } from "../src/seed.js";
import { putLedger } from "./helpers/ledger.js";

const TOKEN = /⟦L\d+⟧/g;
const prepare = (userMessage) => prepareOutboundLlmPayload({ userMessage });

/** [amount as said, its number or null when the person must be asked] */
const SAID = {
  English: [
    ["fifty thousand", 50000], ["two lakh fifty thousand rupees", 250000], ["one hundred and fifty dollars", 150], ["half a million", 500000],
    ["a hundred rupees", 100], ["twenty five dollars", 25], ["fifty-five thousand", 55000], ["two and a half lakh", 250000],
    ["two thousand five hundred rupees", 2500], ["twelve hundred dollars", 1200], ["2 lakh fifty thousand", 250000],
    ["two three thousand rupees", null], ["twenty thirty thousand", null], ["two point five lakh", 250000], ["fifty cents", null], ["one fifty rupees", null],
    ["fifty to sixty thousand", null],
  ],
  Hindi: [
    ["पचास हज़ार रुपये", 50000], ["पचास हजार", 50000], ["दो लाख", 200000], ["ढाई लाख रुपये", 250000], ["डेढ़ सौ रुपये", 150], ["सवा दो लाख", 225000], ["सवा लाख रुपये", 125000],
    ["साढ़े तीन हज़ार", 3500], ["पौने दो लाख", 175000], ["पाँच सौ रुपये", 500], ["पांच सौ पचास रुपये", 550], ["पच्चीस रुपये", 25], ["एक करोड़ बीस लाख", 12000000],
    ["सात रुपये", 7], ["₹ पचास हज़ार", 50000], ["2 हज़ार 500 रुपये", 2500], ["5 लाख पचास हज़ार", 550000], ["दो हज़ार पाँच सौ रुपए", 2500], ["निन्यानवे रुपये", 99], ["आधा लाख", 50000],
    ["दो तीन हज़ार रुपये", null], ["एक डेढ़ लाख", null], ["पचास पैसे", null], ["दो लाख पचास रुपये", null], ["बीस और पाँच रुपये", null], ["दो दशमलव पाँच लाख", 250000], ["लाख करोड़ रुपये", null],
  ],
  Urdu: [
    ["پچاس ہزار روپے", 50000], ["دو لاکھ", 200000], ["ڈیڑھ لاکھ روپے", 150000], ["ڈھائی ہزار", 2500], ["ساڑھے تین ہزار روپے", 3500], ["پانچ سو روپے", 500], ["پچیس روپے", 25], ["ایک کروڑ", 10000000], ["دو ہزار پانچ سو روپے", 2500],
    ["دو تین ہزار روپے", null], ["پچاس پیسے", null],
  ],
  Arabic: [
    ["خمسين ريال", 50], ["خمسون ألف ريال", 50000], ["خمسة وعشرون درهما", 25], ["خمسة عشر ألف درهم", 15000], ["مئة وخمسين ريال", 150], ["مائتي ريال", 200], ["خمسمئة درهم", 500], ["خمسمائة ريال", 500],
    ["ثلاثة آلاف وخمسمئة ريال", 3500], ["ألفين ريال", 2000], ["نصف مليون", 500000], ["مليون ريال", 1000000], ["ألف ريال", 1000], ["مئة وخمسون ألف ريال", 150000],
    ["ثلاثة أربعة آلاف ريال", null], ["خمسين هللة", null],
  ],
  Telugu: [
    ["యాభై వేల రూపాయలు", 50000], ["ఐదు వందల రూపాయలు", 500], ["రెండు లక్షలు", 200000], ["ఇరవై ఐదు రూపాయలు", 25], ["రెండున్నర లక్షలు", 250000], ["ఐదువేల రూపాయలు", 5000], ["నూట యాభై రూపాయలు", 150], ["వెయ్యి రూపాయలు", 1000], ["ఒక కోటి", 10000000], ["పదివేలు", 10000],
    ["రెండు మూడు వేల రూపాయలు", null],
  ],
  Tamil: [
    ["ஐம்பதாயிரம் ரூபாய்", 50000], ["ஐம்பது ஆயிரம்", 50000], ["இரண்டு லட்சம்", 200000], ["ஐநூறு ரூபாய்", 500], ["ஐந்நூறு ரூபாய்", 500], ["ஆயிரத்து ஐநூறு ரூபாய்", 1500], ["நூற்று ஐம்பது ரூபாய்", 150], ["இருபத்தைந்து ரூபாய்", 25], ["இருபத்து ஐந்து ரூபாய்", 25], ["இரண்டரை லட்சம்", 250000], ["தொள்ளாயிரம் ரூபாய்", 900], ["ஐயாயிரம் ரூபாய்", 5000],
    ["இரண்டு மூன்று ஆயிரம் ரூபாய்", null],
  ],
  Kannada: [
    ["ಐವತ್ತು ಸಾವಿರ ರೂಪಾಯಿ", 50000], ["ಐನೂರು ರೂಪಾಯಿ", 500], ["ಎರಡು ಲಕ್ಷ", 200000], ["ಇಪ್ಪತ್ತೈದು ರೂಪಾಯಿ", 25], ["ಸಾವಿರದ ಐನೂರು ರೂಪಾಯಿ", 1500], ["ನೂರ ಐವತ್ತು ರೂಪಾಯಿ", 150], ["ಎರಡೂವರೆ ಲಕ್ಷ", 250000], ["ಐದುಸಾವಿರ ರೂಪಾಯಿ", 5000], ["ಒಂದು ಕೋಟಿ", 10000000],
    ["ಎರಡು ಮೂರು ಸಾವಿರ ರೂಪಾಯಿ", null],
  ],
  "Hindi and Urdu in English letters": [
    ["pachas hazaar rupaye", 50000], ["do lakh", 200000], ["dedh lakh", 150000], ["dhai hazar rupay", 2500], ["paanch sau rupaye", 500], ["saadhe teen hazaar", 3500], ["pachees rupaye", 25], ["ek crore", 10000000], ["do hazaar paanch sau rupaye", 2500], ["sat sau rupaye", 700], ["sawa lakh rupaye", 125000], ["pachas thousand", 50000], ["5 hazaar", 5000],
    ["do teen hazaar rupaye", null], ["saath hazaar", null], ["pachas paise", null],
  ],
};

describe.each(Object.entries(SAID))("%s", (_language, rows) => {
  it.each(rows)("%s", (said, number) => {
    for (const form of ["NFC", "NFD"]) {
      const words = said.normalize(form);
      const out = prepare(words);
      expect(out.userMessage.replace(TOKEN, "").replace(/\bto\b/, "").trim(), form).toBe("");
      expect(out.restore(out.userMessage), form).toBe(words);
      const token = out.userMessage.match(TOKEN).at(-1);
      const amount = JSON.parse(out.restoreJson(`{"amount":${token}}`)).amount;
      if (number === null) expect(typeof amount, form).toBe("string");
      else expect(amount, form).toBe(number);
      if (number !== null) expect(amountNumber(words), form).toBe(number);
    }
  });
});

describe("a number that may be only half of what was said is asked about", () => {
  it.each([
    ["पचाश हज़ार रुपये किराया", "a slip before a scale word"],
    ["दो लाक पचास हज़ार किराया", "a slip in the bigger part"],
    ["twentyy five thousand", "a slip in the tens"],
    ["do lak pachas hazaar", "a slip in the bigger part"],
    ["कुछ हज़ार रुपये", "some thousands"],
    ["a few thousand dollars", "some thousands"],
    ["जोड़ दो हज़ार रुपये", "add 1,000 or 2,000"],
    ["पचास हज़ार दो दोस्तों को दिए", "50,000 to two friends"],
    ["पचास हज़ार 5", "digits left over"],
    ["12 पचास हज़ार", "digits before it"],
    ["ಪಲ ಲಕ್ಷ ರೂಪಾಯಿ", "an unknown word before a scale word"],
  ])("%s (%s)", (said) => {
    const out = prepare(said);
    const tokens = out.userMessage.match(TOKEN);
    expect(tokens).not.toBeNull();
    for (const token of tokens) {
      const amount = JSON.parse(out.restoreJson(`{"amount":${token}}`)).amount;
      if (typeof amount === "number") expect([5, 12, 2]).toContain(amount);
    }
  });
});

describe("ordinary words are left alone", () => {
  it.each([
    "do you know how much I have?", "how do rupees work?", "how do dollars convert?", "I sat with nau and das", "one of my wallets", "try one more time", "two of us share this", "how do lakhs work?",
    "teen years are costly", "the bees and the tees", "I do", "so char the bread", "sath chalo", "the so called deal", "how do lakh and crore differ?",
    "सौरभ और सातारा", "सात बजे मिलेंगे", "दो लोग", "नौकरी", "एक बार फिर", "बाज़ार में सौदा", "दसवीं कक्षा",
    "سات بجے", "دو لوگ", "بہتر ہے", "اسی دن", "ست البيت", "واحد منا", "ثلاثة أيام",
    "రెండు రోజులు", "వేలం పాట", "నా వేలు", "వందనం", "ఏడు గంటలు", "இரண்டு பேர்", "நூற்றாண்டு", "ஆறு ஓடுகிறது", "ಎರಡು ದಿನ", "ಏಳು ಗಂಟೆ", "ಸಾವಿರಾರು ಜನ",
  ])("%s", (said) => {
    for (const form of ["NFC", "NFD"]) expect(prepare(said.normalize(form)).userMessage).toBe(said.normalize(form));
  });
});

describe("bare small numbers", () => {
  it.each([
    ["spent 45 on lunch", "spent ⟦L1⟧ on lunch"], ["add 7 for tea", "add ⟦L1⟧ for tea"], ["lunch cost 45.", "lunch cost ⟦L1⟧."], ["45 on lunch", "⟦L1⟧ on lunch"], ["coffee 45", "coffee ⟦L1⟧"], ["lunch 45 and tea 7", "lunch ⟦L1⟧ and tea ⟦L2⟧"], ["दवा 45, दूध 30", "दवा ⟦L1⟧, दूध ⟦L2⟧"], ["is 45 too much for lunch?", "is ⟦L1⟧ too much for lunch?"],
    ["I paid 45 on 5 May", "I paid ⟦L1⟧ on 5 May"], ["spent 45 on the 5th", "spent ⟦L1⟧ on the 5th"], ["spent 45 on May 5, 2026", "spent ⟦L1⟧ on May 5, 2026"], ["spent 45 on 05/12/2026", "spent ⟦L1⟧ on 05/12/2026"], ["paid 45 on 2026-03-20", "paid ⟦L1⟧ on 2026-03-20"], ["paid 45 on 20.03.2026", "paid ⟦L1⟧ on 20.03.2026"],
    ["spent 40-50 on lunch", "spent ⟦L1⟧-⟦L2⟧ on lunch"], ["add 2000 for rent", "add ⟦L1⟧ for rent"], ["spent 2015 on rent", "spent ⟦L1⟧ on rent"],
    ["25 दिसंबर को चाय पर 45 खर्च किए", "25 दिसंबर को चाय पर ⟦L1⟧ खर्च किए"], ["२५ दिसंबर को चाय पर ४५ खर्च किए", "२५ दिसंबर को चाय पर ⟦L1⟧ खर्च किए"], ["25 तारीख को 45 चाय जोड़ो", "25 तारीख को ⟦L1⟧ चाय जोड़ो"],
    ["چائے پر 45 خرچ", "چائے پر ⟦L1⟧ خرچ"], ["دفعت 45 على الغداء", "دفعت ⟦L1⟧ على الغداء"], ["دفعت ٤٥ يوم ٥ مايو", "دفعت ⟦L1⟧ يوم ٥ مايو"],
    ["టీకి 45 ఖర్చు", "టీకి ⟦L1⟧ ఖర్చు"], ["டீக்கு 45 செலவு", "டீக்கு ⟦L1⟧ செலவு"], ["ಚಹಾಗೆ 45 ಖರ್ಚು", "ಚಹಾಗೆ ⟦L1⟧ ಖರ್ಚು"], ["chai pe 45 kharch kiye", "chai pe ⟦L1⟧ kharch kiye"],
    ["2026 में चाय पर 45 खर्च", "2026 में चाय पर ⟦L1⟧ खर्च"], ["२०२६ में चाय पर ४५ खर्च", "२०२६ में चाय पर ⟦L1⟧ खर्च"],
  ])("%s", (said, sent) => {
    const out = prepare(said);
    expect(out.userMessage).toBe(sent);
    expect(out.restore(sent)).toBe(said);
  });

  it.each([
    "show my top 5 spending categories", "what did I spend in the last 30 days?", "spending over the past 3 months", "what did we spend in 2026?", "compare spending in 2025 and 2026", "how much did we spend on 5 May?",
    "expenses between 1 May and 15 May", "what did I spend at 5 pm", "at 5:30 I paid the bill", "1. add rent\n2. add food", "which 2 categories cost most?", "show the 10 biggest expenses", "is 5 a prime number or not, tell me please",
    "पिछले 30 दिन का खर्च", "5 मई का खर्च", "5 साल का खर्च दिखाओ", "آخر 7 أيام مصروف", "గత 30 రోజుల ఖర్చు", "கடந்த 30 நாட்கள் செலவு", "ಕಳೆದ 30 ದಿನ ಖರ್ಚು",
  ])("keeps what the model needs: %s", (said) => expect(prepare(said).userMessage).toBe(said));

  it("facts from the ledger keep small counts", () => {
    expect(prepareOutboundLlmPayload({ userMessage: "what did I spend?", grounded: "5 members spent on 12 things" }).grounded).toBe("5 members spent on 12 things");
  });
});

describe("drafts from another language", () => {
  const policy = { ...DEFAULT_ASSISTANT_POLICY, enableChatLlm: true };
  const ledger = () => ({ activeYear: "2026", years: { 2025: emptyYear(2025), 2026: { ...emptyYear(2026), items: [{ id: "r", label: "किराया", amount: 900, category: "housing" }] } } });
  beforeAll(() => putLedger(ledger()));
  /** `reply` gets the text the model was sent, and its tokens. */
  async function draft(message, reply) {
    let sent = "";
    const grok = vi.fn(async ({ messages }) => {
      sent = messages[1].content;
      return reply(sent.match(TOKEN) || [], sent);
    });
    const got = await handleWriteRequest({ message, ledger: ledger(), member: { id: "own-words", role: "owner" }, policy, grokApiKey: "grok_api_key_ok", grok });
    return { sent, got, payload: got?.draft?.intent?.payload };
  }
  const add = (amount, more = "") => `{"action":"add","type":"expense","country":"india","amount":${amount},"description":"चाय"${more}}`;

  it.each([
    ["चाय के लिए पचास हज़ार रुपये जोड़ो", 50000], ["چائے کے لیے پچاس ہزار روپے شامل کرو", 50000], ["أضف خمسة وعشرين درهم للشاي", 25],
    ["టీ కోసం ఐదు వందల రూపాయలు జోడించు", 500], ["டீக்கு ஐநூறு ரூபாய் சேர்", 500], ["ಚಹಾಗೆ ಐನೂರು ರೂಪಾಯಿ ಸೇರಿಸಿ", 500], ["25 दिसंबर को चाय पर 45 खर्च किए", 45], ["चाय 45", 45],
  ])("%s", async (said, amount) => {
    const { sent, payload } = await draft(said, ([one]) => add(one));
    expect(sent).toMatch(TOKEN);
    expect(payload).toMatchObject({ label: "चाय", amount });
  });

  it.each([
    ["the day", "25 दिसंबर को चाय पर 45 खर्च किए", () => add(25)],
    ["the day, with no amount said", "25 दिसंबर को चाय जोड़ो", () => add(25)],
    ["the day in words", "पच्चीस दिसंबर को चाय जोड़ो", () => add(25)],
    ["the year", "2026 में चाय जोड़ो", () => add(2026)],
    ["a number the model made up", "चाय पर पचास हज़ार रुपये खर्च", () => add(5000)],
    ["a small number beside a larger one", "चाय 20 और 500 खर्च", ([one]) => add(one)],
    ["either of two amounts", "चाय पर ₹20 और ₹500 खर्च", ([, two]) => add(two)],
    ["an unclear amount", "चाय पर दो तीन हज़ार रुपये खर्च", ([one]) => add(one)],
  ])("never saves %s as the amount", async (_why, said, reply) => {
    const { got } = await draft(said, reply);
    expect(got.draft).toBeUndefined();
    expect(got.answer).toMatch(/How much/);
  });

  it("never reads an amount as the year", async () => {
    const { payload, got } = await draft("चाय पर ₹2025 खर्च", ([one]) => add(one, `,"year":"${one}"`));
    expect(payload.amount).toBe(2025);
    expect(got.draft.intent.yearId).toBe("2026");
  });
  it("still takes a year that was said, in any digits", async () => {
    const { got } = await draft("२०२५ में चाय पर ४५ खर्च", ([one]) => add(one, ',"year":"२०२५"'));
    expect(got.draft.intent).toMatchObject({ yearId: "2025", payload: { amount: 45 } });
  });
  it("a name keeps its number exactly as it was written", async () => {
    const { payload } = await draft("401k चाय ₹500 जोड़ो", ([one]) => `{"action":"add","type":"expense","country":"india","amount":${one},"description":"चाय 401k"}`);
    expect(payload).toMatchObject({ label: "चाय 401k", amount: 500 });
    const out = prepare("चाय पर ४५ खर्च, किराया पचास हज़ार");
    expect(JSON.parse(out.restoreJson('{"description":"चाय ⟦L2⟧","category":"⟦L1⟧","amount":⟦L1⟧}'))).toEqual({ description: "चाय ४५", category: "पचास हज़ार", amount: 50000 });
  });
  it("a bare number word the model read correctly is still accepted", async () => {
    expect((await draft("चाय पर पचास खर्च किए", () => add(50))).payload.amount).toBe(50);
  });
  it("an edit from one whole amount to another keeps both", async () => {
    const { payload } = await draft("किराया नौ सौ से एक हज़ार करो", ([one, two]) => `{"action":"edit","description":"किराया","current_amount":${one},"amount":${two}}`);
    expect(payload).toEqual({ id: "r", amount: 1000 });
  });
  it("an edit never takes the rupees without the paise", async () => {
    const { payload } = await draft("किराया पचास रुपये पच्चीस पैसे करो", ([one]) => `{"action":"edit","description":"किराया","amount":${one}}`);
    expect(payload).toEqual({ id: "r" });
  });
  it("an edit never takes half of an amount", async () => {
    const { payload } = await draft("किराया 2 हज़ार 500 करो", ([, two]) => `{"action":"edit","description":"किराया","amount":${two}}`);
    expect(payload).toEqual({ id: "r" });
  });
});

it("a request read without the model gets the whole amount too", () => {
  for (const [said, amount] of [["add 5 hazaar rupaye for rent", 5000], ["add do lakh rupees for rent", 200000], ["add 2 hazaar 500 rupees for rent", 2500], ["I paid पचास हज़ार रुपये for rent", 50000], ["add do teen hazaar rupaye for rent", null], ["add 2 lakh pachas hazaar rupaye for rent", 250000], ["add 12 pachas hazaar rupaye for rent", null], ["add fifty thousand rupees for rent", 50000]]) {
    expect(parseWriteRequest(said), said).toMatchObject({ action: "add", amount, description: "rent", country: "india" });
  }
});

it.skipIf(process.env.COVERAGE)("a hostile text of 16,000 characters is cleaned within a tenth of a second", () => {
  const pieces = ["पचास ", "do ", "दो लाक ", "hazaar ", "fifty-", "one and ", "خمسة و", "ஐ", "5 ", "45 on ", "5 लाख ", "zzzz thousand ", "५ ", "1/", "5.", "\u0301", "a\u200d", "₹ ", "- "];
  // This thread's own work, where Node can tell: a busy computer does not make the text slower to clean.
  const now = () => (process.threadCpuUsage ? process.threadCpuUsage().user / 1000 : performance.now());
  for (const piece of pieces) prepareOutboundLlmPayload({ userMessage: `spent ${piece.repeat(200)}` });
  for (const piece of pieces) {
    const text = `spent ${piece.repeat(16_000)}`.slice(0, 16_000);
    const times = [1, 2, 3, 4].map(() => {
      const started = now();
      const out = prepareOutboundLlmPayload({ userMessage: text, grounded: text });
      out.restoreJson(out.userMessage);
      return now() - started;
    });
    expect(Math.min(...times), piece).toBeLessThan(process.threadCpuUsage ? 100 : 400);
  }
});
