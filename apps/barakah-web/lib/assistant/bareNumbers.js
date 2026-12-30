/** Whether a number with no currency beside it is money, or a day, a time, a count or a place in a list. */
import { fold, isDateWord, isMoneyWord, plainDigits } from "./numberWords.js";

const foldedSet = (words) => new Set(words.split(/\s+/).map(fold));
const stems = (words) => new RegExp(`(?<![\\p{L}\\p{M}])(?:${words.split(/\s+/).map(fold).join("|")})`, "u");

/** What a request to add or change something, or talk of spending, sounds like. */
const ENGLISH_SPENDING = /\b(?:spen[dt]|spending|paid|pay|paying|payment|bought|buy|buying|purchased?|costs?|expenses?|bills?|fees?|price|earned|received|income|salary|refund|invest(?:ed|ment)?|gave|lent|borrowed|owes?|sen[dt]|transfer(?:red)?|tipped|donated|charged|budget|afford|expensive|cheap|too much|add|record|log|enter|put|save|insert|change|update|edit|set|correct|delete|remove|amount|total|kharch\w{0,6}|kharid\w{0,6}|diy[ae]|jod\w{0,3}|dal[ao]|likho|kamay[ae]|bhar[ae])\b/i;
const SPENDING = stems(
  "खर्च ख़र्च दिए दिये दिया चुका खरीद भुगतान जोड़ डाल लिख कमा मिला मिले लगे लगा बदल हटा कीमत वेतन किराया بل خرچ دیے دیا دیئے خرید ادا شامل جوڑ ڈال لکھ کما ملے ملا بدل ہٹا قیمت تنخواہ کرایہ " +
  "دفع صرف مصروف مصاريف اشتر أنفق أضف سجل غير عدل احذف راتب كلف شراء استلم إيجار ఖర్చు చెల్లి కొన్నా కొనుగోలు జోడించ చేర్చ ఇచ్చా మార్చ తొలగించ జీతం కట్టా అద్దె " +
  "செலவ செலுத்த வாங்கி வாங்கின கொடுத்த சேர் மாற்ற நீக்க சம்பள கட்டி வாடகை ಖರ್ಚ ಪಾವತಿ ಕೊಂಡ ಖರೀದಿ ಸೇರಿಸ ಕೊಟ್ಟ ಬದಲ ಅಳಿಸ ಸಂಬಳ ಬಾಡಿಗೆ"
);
/** "45 on lunch", "coffee 45", "दवा 45, दूध 30". */
const FOR_SOMETHING = /(?<![\p{L}\p{N}.,])\p{Nd}{1,4}\s{1,3}(?:on|for)\s{1,3}\p{L}/u;
const ONE_THING = /^\s{0,9}(?:\p{Nd}{1,4}(?:\s{1,3}[\p{L}\p{M}]{1,30}){1,3}|(?:[\p{L}\p{M}\p{Nd}]{1,30}\s{1,3}){1,5}\p{Nd}{1,4})[\s.!]{0,9}$/u;
const NEXT_THING = /[,;،\n]|\s(?:and|aur|और|اور)\s/;

/** Whether a message is about spending, or asks to add or change something. */
export function aboutMoney(text) {
  if (ENGLISH_SPENDING.test(text) || FOR_SOMETHING.test(text) || text.split(NEXT_THING).some((one) => ONE_THING.test(one)) || /\p{Sc}/u.test(text)) return true;
  if (SPENDING.test(fold(text))) return true;
  for (const [word] of text.matchAll(/[\p{L}\p{M}\u200c\u200d]{1,64}/gu)) if (isMoneyWord(word)) return true;
  return false;
}

const COUNTED = foldedSet(
  "day days week weeks weekend weekends month months year years yr yrs hour hours hr hrs minute minutes min mins times time people persons person kids children guests friends households members countries homes houses items things transactions entries categories lines accounts wallets trips percent pm am oclock " +
  "dozen dozens pair pairs litres kg kgs g gm grams km kms m cm mm l ml litre litres liter liters kilo kilos biggest largest highest smallest lowest latest most top best more other others main last recent newest oldest " +
  "din dino hafte hafton mahine mahino saal saalon baar log logon baje kilo " +
  "दिन दिनों हफ्ते हफ्तों हफ़्ते सप्ताह महीने महीनों माह साल सालों वर्ष वर्षों बार लोग लोगों बजे घंटे मिनट किलो लीटर प्रतिशत دن دنوں ہفتے ہفتوں مہینے مہینوں سال سالوں بار لوگ لوگوں بجے گھنٹے منٹ کلو لیٹر فیصد " +
  "يوم يوما أيام أسبوع أسبوعا أسابيع شهر شهرا أشهر شهور سنة سنوات عام مرة مرات أشخاص شخص شخصا ساعة ساعات دقيقة كيلو لتر"
);
const COUNTED_STEM = stems("రోజు వారా నెల సంవత్సర ఏళ్ల సార్లు మంది గంట నిమిష కిలో లీటర శాతం நாள் நாட்கள் வார மாத ஆண்டு வருட முறை பேர் மணி நிமிட கிலோ லிட்டர் சதவீத ದಿನ ವಾರ ತಿಂಗಳ ವರ್ಷ ಬಾರಿ ಜನ ಗಂಟೆ ನಿಮಿಷ ಕಿಲೋ ಲೀಟರ್ ಶೇಕಡ");
const RANKED = foldedSet(
  "top last past next first previous number no step page day week chapter item which every after within latest recent biggest class flat room platform gate " +
  "pichle pichhle agle पिछले पिछली अगले टॉप नंबर नम्बर پچھلے پچھلی اگلے نمبر آخر أول يوم رقم الساعة గత టాప్ నంబర్ கடந்த டாப் ಕಳೆದ ಟಾಪ್"
);
/** "25 को" is on the 25th. */
const ON_DAY = foldedSet("को کو ko");
const YEAR_BEFORE = foldedSet("in since year from until till during साल सन् सन سال سن سنة عام في سال సంవత్సరం ஆண்டு ವರ್ಷ");
const YEAR_AFTER = foldedSet("में मे से का के की साल میں کا کے کی سال లో ல் ನಲ್ಲಿ");

const AROUND = 28;
const LETTER = /[\p{L}\p{M}\u200c\u200d]/u;
const SPACE = /[\s\u00a0-]/; // Not a comma: "25 a week, 14 for parking".
/** The word next to a place in the text, going one way (`step` 1 or -1) over up to three spaces. */
function wordBeside(text, at, step) {
  let from = at;
  for (let n = 0; n < 3 && SPACE.test(text[from] || ""); n++) from += step;
  let to = from;
  while (Math.abs(to - from) < AROUND && LETTER.test(text[to] || "")) to += step;
  return to === from ? "" : fold(step > 0 ? text.slice(from, to) : text.slice(to + 1, from + 1));
}
/** The words and marks on both sides of a number. */
const around = (text, start, end) => ({
  before: text.slice(Math.max(0, start - AROUND), start),
  after: text.slice(end, end + AROUND),
  last: wordBeside(text, start - 1, -1),
  next: wordBeside(text, end, 1),
});

/** A year, a day, a time, a count or a place in a list: the model needs to see it, and it is not money. */
export function dateOrCount(text, start, end, { datesOnly = false, yearsToo = true } = {}) {
  const said = plainDigits(text.slice(start, end));
  // 2026-03-20, 20.03.2026, 5/12, 5:30
  if (/[-/.:]/.test(`${text[start - 1] || ""}${text[end] || ""}`)) {
    const [left, right] = [plainDigits(text.slice(Math.max(0, start - 12), start)), plainDigits(text.slice(end, end + 12))];
    if (/^\d{1,2}$/.test(said) && (/\d:$/.test(left) || /^:\d/.test(right))) return true;
    const whole = `${left.match(/(?<![\d.,/-])(?:\d{1,4}[-/.]){1,2}$/)?.[0] || ""}${said}${right.match(/^(?:[-/.]\d{1,4}){1,2}(?!\d|[-/.]\d)/)?.[0] || ""}`;
    if (/^(?:\d{4}([-/.])\d{1,2}\1\d{1,2}|\d{1,2}([-/.])\d{1,2}\2(?:\d{4}|\d{2})|\d{1,2}\/\d{1,2})$/.test(whole)) return true;
  }
  if (datesOnly) return false;
  if (/^(?:19|20)\d{2}$/.test(said)) return yearsToo || isDateWord(wordBeside(text, start - 1, -1)) || /(?:^|\s)\d{1,2}(?:st|nd|rd|th)?,?\s{1,3}$/i.test(text.slice(Math.max(0, start - 9), start));
  if (!/^\d{1,2}$/.test(said)) return false;
  const { before, after, last, next } = around(text, start, end);
  // "45 يوم 5 مايو" is 45 on the day of 5 May, not 45 days.
  if (/^\s{1,3}يوم\s{1,3}\p{Nd}/u.test(after)) return false;
  if (COUNTED.has(next) || (next && COUNTED_STEM.test(next)) || RANKED.has(last)) return true;
  // "1. rent" at the start of a line, "#5"
  if (/#$/.test(before) || (/(?:^|\n)[ \t]{0,8}$/.test(before) && /^[.)](?:\s|$)/.test(after))) return true;
  if (Number(said) < 1 || Number(said) > 31) return false;
  if (isDateWord(next) || isDateWord(last) || ON_DAY.has(next)) return true;
  // The end of a telugu, tamil or kannada word for "on the 25th".
  if (!/^[\s,.]/.test(after) && /^(?:న|వ|వది|ರಂದು|ನೇ|ஆம்|ம்|-ம்|-ஆம்)(?![\p{L}\p{M}])/u.test(after.normalize("NFC"))) return true;
  return /\bon\s{1,3}(?:the\s{1,3})?$/i.test(before);
}

/** "spent 2015 on rent" and "add 2000 for rent" are amounts, "in 2015" is a year. */
export function yearIsAmount(text, start, end) {
  if (dateOrCount(text, start, end, { datesOnly: true })) return false;
  const { before, last, next } = around(text, start, end);
  if (/\b(?:spent|paid|pay|costs?|spend)\s{1,3}$/i.test(before)) return true;
  if (!/[05]0$/.test(plainDigits(text.slice(start, end)))) return false;
  return !(YEAR_BEFORE.has(last) || YEAR_AFTER.has(next) || isDateWord(last));
}
