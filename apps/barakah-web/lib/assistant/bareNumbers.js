/** Whether a number with no currency beside it is money, or a day, a time, a count or a place in a list. */
import { fold, isDateWord, isMoneyWord, numbersInLetters, plainDigits } from "./numberWords.js";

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

/** Prices, pay and dues: what a household names with one amount. */
const PRICED = foldedSet(
  "rent rents salary salaries wage wages paycheck emi emis fee fees mortgage loan loans bill bills price prices cost costs payment payments pension tuition instalment installment premium deposit stipend allowance " +
  "kiraya kiraaya tankhwah tankha vetan किराया किराए वेतन तनख्वाह सैलरी کرایہ تنخواہ راتب الراتب راتبي إيجار الإيجار అద్దె జీతం வாடகை சம்பளம் ಬಾಡಿಗೆ ಸಂಬಳ"
);
/** Totals, which are as often named with a year: "expenses 2008". */
const TOTALS = foldedSet("income expense expenses spending savings saving budget budgets earnings investments zakat money cash amount total balance debt debts turnover profit");
const PAYS = foldedSet("earn earns earned earning make makes making get gets getting receive receives received receiving pay pays paying paid spend spends spent cost costs costing owe owes owed afford charge charges charged");
const IS = foldedSet("is was are were be equals है था ہے تھا hai tha");
const ABOUT = foldedSet("about around only just nearly almost roughly approx approximately over under exactly now currently say");
/** What may follow an amount after a verb. After "get 2025", a noun such as "totals" makes it a year. */
const GOES_ON = foldedSet("now on for from at and but or so today with here in");
const PERIOD = String.raw`(?:day|week|fortnight|month|mo|mth|quarter|year|yr|annum|night|hour|mahina|mahine|maheene|saal|din|hafta|hafte)\b`;
const EACH_PERIOD = new RegExp(String.raw`^\s{0,3}(?:\/\s{0,2}|(?:a|an|per|har)\s{1,3})${PERIOD}|^\s{0,3}(?:pcm|p\.\s?m\.?|p\/m)(?!\p{L})`, "iu");
/** These also follow a real year: "show 2025 monthly spending". */
const OFTEN = /^\s{0,3}(?:(?:monthly|weekly|fortnightly|quarterly|yearly|annually|daily|mahina|mahine)(?!\p{L})|(?:each|every)\s{1,3}(?:day|week|month|quarter|year)\b|(?:प्रति|हर|महीन|माह|فی|ہر|ماہانہ|شهري|في الشهر))/iu;
const LIVES_ON = /\b(?:live|living|manage|managing|cope|coping|survive|surviving|get by|getting by)\s{1,3}on$/i;
/** "in 2024 and 2025", "from 2024 to 2025": the second is a year as the first is. */
const AFTER_A_YEAR = /(?:^|[^\p{L}])(?:in|since|from|during|between|year|years|compare)\s{1,3}(?:(?:19|20)\d{2}\s{0,2}(?:,|&|-|–|and|to|or|vs|with)\s{0,2}){1,6}$/iu;

/** Years a family's own figures are likely to be from, or planned for. */
const likelyYear = (year) => year >= 2010 && year <= 2035;

/**
 * Whether four digits that look like a year are money: "rent of 2000", "2000 a month", "salary is 1999".
 * `spending`: the whole message is about money. A likely year with nothing but a price beside it, "rent 2024", is
 * taken for a year: the question cannot be answered without it.
 */
export function yearIsMoney(text, start, end, spending = false) {
  if (dateOrCount(text, start, end, { datesOnly: true })) return false;
  if (spending && yearIsAmount(text, start, end)) return true;
  const said = plainDigits(text.slice(start, end));
  const likely = likelyYear(Number(said)), round = /[05]0$/.test(said);
  const raw = text.slice(Math.max(0, start - 60), start);
  const before = raw.replace(/[\s([{"'“‘*_~.,:=-]+$/u, "");
  const after = text.slice(end, end + 40).replace(/^[)\]}"'”’*_~]+/u, "");
  const words = (before.match(/[\p{L}\p{M}]+/gu) || []).slice(-6).map(fold);
  while (words.length && ABOUT.has(words.at(-1))) words.pop();
  const last = words.at(-1) || "";
  const next = fold(after.match(/^[\s,-]{0,3}([\p{L}\p{M}]{1,30})/u)?.[1] || "");
  const ranged = last === "from" || last === "to" || last === "till";
  const dated = (YEAR_BEFORE.has(last) && (likely || !ranged)) || AFTER_A_YEAR.test(plainDigits(raw)) || isDateWord(last) || isDateWord(next) ||
    (last === "by" && !round) || /(?:^|\s)\d{1,2}(?:st|nd|rd|th)?,?\s{1,3}$/i.test(plainDigits(raw.slice(-9)));
  if (dated) return false;
  if (EACH_PERIOD.test(after) || LIVES_ON.test(before)) return true;
  // "from 1950 to 2000 a month"
  const other = after.match(/^\s{0,2}(?:-|–|to|or|and)\s{0,2}\p{Nd}{4}(?!\p{Nd})/iu);
  if (other && !likely && EACH_PERIOD.test(after.slice(other[0].length))) return true;
  const priced = PRICED.has(last) || PRICED.has(next) || (last === "of" && [...PRICED, ...TOTALS].includes(words.at(-2)));
  if (OFTEN.test(after) && (!likely || priced || PAYS.has(last))) return true;
  const named = (word) => PRICED.has(word) || TOTALS.has(word);
  // "Our best year for income was 2025" is about a year.
  if (((IS.has(last) && words.slice(-4, -1).some(named)) || (/=\s{0,3}$/.test(raw) && named(last))) && !words.some((w) => ["year", "years", "when", "which"].includes(w))) return true;
  if (PAYS.has(last) && (!likely || ((!next || GOES_ON.has(next)) && !/\b(?:how much|what|which|compare)\b/i.test(before)))) return true;
  if (likely) return false;
  if (YEAR_AFTER.has(next) && !priced) return false;
  return priced || (spending && (round || !(TOTALS.has(last) || TOTALS.has(next))));
}

const YEAR_JOINED = foldedSet("fy cy year yr in since s साल सन سال");
/** "FY2025" and "jan2025" are years; "rent2500" and "rent2000" are not. */
export function yearInWord(text, start, end) {
  const said = plainDigits(text.slice(start, end));
  if (!/^(?:19|20)\d{2}$/.test(said)) return false;
  const beside = [text.slice(Math.max(0, start - 30), start).match(/[\p{L}\p{M}]+(?=_?$)/u)?.[0], text.slice(end, end + 30).match(/^_?([\p{L}\p{M}]+)/u)?.[1]].filter(Boolean).map(fold);
  return beside.some((word) => YEAR_JOINED.has(word) || isDateWord(word)) || (likelyYear(Number(said)) && !beside.some((word) => PRICED.has(word)));
}

/* ---------- Every number, for words that go to an AI service ---------- */

const UNITS = foldedSet(
  "days weeks fortnights weekends months quarters years yrs hours hrs minutes mins times people persons kids children guests friends households members countries homes houses items things transactions entries categories lines accounts wallets trips percent pm am oclock dozen dozens pairs litres liters kg kgs " +
  "km kms kilos payments purchases expenses shops stores goals receipts budgets debts loans bills meals visits places reasons ways ideas options biggest largest highest smallest lowest latest " +
  "din dino hafte hafton mahine mahino saal saalon baar log logon baje दिन दिनों हफ्ते हफ्तों हफ़्ते सप्ताह महीने महीनों माह साल सालों वर्ष वर्षों बार लोग लोगों बजे घंटे मिनट किलो लीटर प्रतिशत " +
  "دن دنوں ہفتے ہفتوں مہینے مہینوں سال سالوں بار لوگ لوگوں بجے گھنٹے منٹ کلو لیٹر فیصد يوم يوما أيام أسبوع أسبوعا أسابيع شهر شهرا أشهر شهور سنة سنوات عام مرة مرات أشخاص شخص شخصا ساعة ساعات دقيقة كيلو لتر"
);
/** "3 month average" is a count, but "50 month" may be what a month costs. */
const ONE_UNIT = foldedSet("day week fortnight month quarter year yr hour hr minute person");
const BETWEEN = foldedSet("more full whole straight different other extra main top calendar working");
const PLACED = foldedSet("top number step page chapter day week टॉप नंबर नम्बर ٹاپ نمبر رقم يوم اليوم الساعة టాప్ నంబర్ டாப் ಟಾಪ್");
const FEW_OF = /^\s{1,3}of\s{1,3}(?:us|them|you)\b/i;
const GIVES = foldedSet("give gives gave pay pays paid send sends sent lend lent spend spent save saved split donate donated tip tipped cost costs");
/** These are also English words: "25 may be more", "20 march us past it". */
const WORDY_MONTH = foldedSet("may march mar");
const ON_A_DAY = foldedSet("on since from by until till the before after between dated");
const IN_A_MONTH = foldedSet("on since from by until till in last this before after during");
const THOUGHT_ENDS = /^\s{0,3}(?:$|[.,;:?!)]|(?:19|20)\d{2}(?!\d)|(?:and|to|till|until|for|or|vs|than|compared)\b)/i;
const PRICE_NEXT = /^\s{1,3}(?:on|for|a|per|each|every)\s/i;
const DAY_SUFFIX = /^(?:న|వ|వది|ರಂದು|ನೇ|ஆம்|ம்|-ம்|-ஆம்)(?![\p{L}\p{M}])/u;
const YEAR_SUFFIX = /^(?:లో|ல்|இல்|ನಲ್ಲಿ|में|میں)(?![\p{L}\p{M}])/u;

const yearLike = (n) => /^(?:19|20)\d{2}$/.test(n);
const IN_YEAR = foldedSet("in since year until till during through throughout fy cy calendar early late mid saal san साल सन् सन سال سن سنة عام في సంవత్సరం ஆண்டு ವರ್ಷ ramadan ramadhan ramzan eid christmas diwali summer winter spring autumn");
const VERSUS = foldedSet("compare comparing vs versus against");
const SHOWN = foldedSet("summarise summarize show review recap");
const SUMS = foldedSet("spending expenses expense expences income report summary figures totals total savings budget earnings overview numbers zakat investment investments net rate forecast");
const YEAR_OF = foldedSet("report summary review figures end start beginning rest half quarter quarters month months week weeks all most");
const YEARLY = foldedSet("spending expenses expense income figures report summary totals overview monthly exchange");
const NOT_YEARLY = foldedSet("a an about around over under only just spend spent pay paid save saved than extra more another is was of");
const MOVED = /\b(?:went|goes?|going|gone|chang\w+|rais\w+|ris\w+|rose|increas\w+|up|down|cut\w*|reduc\w+|lower\w*|drop\w*|fell|grew|grow\w*|mov\w+|jump\w*|start\w*|rents?|salar\w+|prices?|fees?|bills?|costs?)\b/i;
/** "We bring in 2025", "it comes in 2025". */
const COMES_IN = /\b(?:br(?:ing|ings|inging|ought)|com(?:e|es|ing)|came|put(?:s|ting)?|pa(?:y|ys|id|ying)|tak(?:e|es|ing)|took|rake[sd]?|cash|get(?:s|ting)?|got)\s{1,3}in\s{0,3}$/i;
const YEAR_THEN = foldedSet("में मे से میں سے mein లో ல் ನಲ್ಲಿ");
const MORE_THAN = /^\s{0,3}(?:से|سے)\s{1,3}(?:ज़्यादा|ज्यादा|अधिक|कम|ऊपर|नीचे|زیادہ|کم|اوپر|نیچے)/u;
const JOINS_YEARS = /^\s{0,3}(?:,|&|-|–|\/|and|to|till|until|or|vs\.?|versus|with|against|और|اور|و|aur)\s{0,3}$/iu;

/** The one word before and after, past spaces and light marks, and the plain text on both sides. */
function sides(text, start, end) {
  const before = text.slice(Math.max(0, start - 60), start), after = text.slice(end, end + 60);
  const words = (before.match(/[\p{L}\p{M}\u200c\u200d]+/gu) || []).map(fold);
  const near = /[.;:?!]\s*$/.test(before) ? "" : words.at(-1) || "";
  return { before, after, words, last: near, next: fold(after.match(/^[\s\u00a0,-]{0,3}([\p{L}\p{M}\u200c\u200d]{1,30})/u)?.[1] || "") };
}

/** Whether four digits are surely a year. Anything else that looks like one is in doubt. */
function surelyYear(text, start, end, yearBefore) {
  const { before, after, words, last, next } = sides(text, start, end);
  if (EACH_PERIOD.test(after) || MORE_THAN.test(after)) return false;
  if (yearBefore >= 0 && JOINS_YEARS.test(text.slice(yearBefore, start))) return true;
  // "from 2015 to 2025" is two years, unless it is what a rent went from and to.
  const pair = /^\s{0,3}(?:to|till|until|and|or|-|–|vs\.?|versus|against)\s{0,3}(?:19|20)\d{2}(?!\d)/i.test(after);
  if (last === "between") return pair && !words.slice(-6).some((word) => PRICED.has(word));
  if (last === "from" || last === "to" || last === "by") return !MOVED.test(before);
  if (last === "in" && COMES_IN.test(before)) return false;
  if (last === "than") return yearBefore >= 0;
  if (last === "on") return words.at(-2) === "based";
  // "May 23 2026", "Feb 18, 2026"
  if (isDateWord(fold(before.match(/(\p{L}+)\s{1,3}\d{1,2}(?:st|nd|rd|th)?,?\s{0,3}$/iu)?.[1] || ""))) return true;
  if (isDateWord(last)) return !WORDY_MONTH.has(last) || THOUGHT_ENDS.test(after) || IN_A_MONTH.has(words.at(-2)) || /\d{1,2}\s{1,3}\p{L}+,?\s{0,3}$/u.test(before);
  if (IN_YEAR.has(last) || VERSUS.has(last) || ["vs", "versus", "against"].includes(next) || /\b(?:q[1-4]|h[12])\s{0,3}$/i.test(before) || YEAR_SUFFIX.test(after)) return true;
  if (YEAR_THEN.has(next)) return likelyYear(Number(text.slice(start, end)));
  if (last === "for") return SUMS.has(words.at(-2)) || YEARLY.has(next);
  if (last === "of") return YEAR_OF.has(words.at(-2)) || isDateWord(words.at(-2) || "");
  if (SHOWN.has(last)) return !after.trim() || /^\s{0,3}[.?!]/.test(after) || YEARLY.has(next);
  if (YEARLY.has(next)) return !NOT_YEARLY.has(last);
  return ["spending", "expenses", "report", "summary", "figures"].includes(last) && /^\s{0,3}(?:$|[.?!])/.test(after);
}

/** Whether a small number is surely a day, a time, a count or a place in a list. "doubt" when it may also be an amount. */
function surelyCounted(text, start, end, value) {
  const { before, after, words, last, next } = sides(text, start, end);
  if (EACH_PERIOD.test(after)) return "";
  const skipped = BETWEEN.has(next) ? after.replace(/^[\s-]{0,3}\p{L}+/u, "") : after;
  const unit = fold(skipped.match(/^[\s\u00a0-]{0,3}([\p{L}\p{M}\u200c\u200d]{1,30})/u)?.[1] || "");
  // "What is 23 times 45": a sum, not a count.
  if (unit === "times" && /^\s{0,3}times\s{0,3}(?:\d|⟦)/i.test(after)) return "";
  if (UNITS.has(unit) || (unit && COUNTED_STEM.test(unit)) || /^\s{0,3}o'?clock\b/i.test(after)) return "sure";
  if (ONE_UNIT.has(unit) && value !== null && value <= 12) return "sure";
  if (value === null || value < 1 || value > 31 || !Number.isInteger(value)) return "";
  if (PLACED.has(last) || FEW_OF.test(after)) return "sure";
  // "5 to 10 days", but not "gave 5 to 10 people".
  const range = after.match(last === "between" ? /^\s{0,3}(?:-|–|and|to|or)\s{0,3}(\d{1,2})(?!\d)/i : /^\s{0,3}(?:-|–|to|or|से|या|سے|یا|se|ya|إلى|أو)\s{0,3}(\d{1,2}|\p{L}+)(?![\p{L}\p{M}\d])/u);
  if (range && !GIVES.has(last)) {
    const to = /^\d/.test(range[1]) ? Number(range[1]) : numbersInLetters(range[1]).runs[0]?.value, at = end + range[0].length;
    if (to > value && to <= 36 && surelyCounted(text, at - range[1].length, at, to) === "sure") return "sure";
  }
  if (isDateWord(next)) {
    const rest = after.replace(/^[\s,-]{0,3}[\p{L}\p{M}]+/u, "");
    return !WORDY_MONTH.has(next) || THOUGHT_ENDS.test(rest) || (ON_A_DAY.has(last) && /^\s{1,3}(?:on|for|in|at|with|was|is|did)\b/i.test(rest)) ? "sure" : "doubt";
  }
  if (isDateWord(last)) {
    if (PRICE_NEXT.test(after)) return "doubt";
    return !WORDY_MONTH.has(last) || /^,?\s{1,3}(?:19|20)\d{2}(?!\d)/.test(after) || (IN_A_MONTH.has(words.at(-2)) && THOUGHT_ENDS.test(after)) ? "sure" : "doubt";
  }
  if (ON_DAY.has(next)) return /^\s{0,3}\p{L}\p{M}*\p{L}?\p{M}*\s{1,3}\d/u.test(after) ? "doubt" : "sure";
  if (DAY_SUFFIX.test(after.normalize("NFC"))) return "sure";
  return /#$/.test(before) || (/(?:^|\n)[ \t]{0,8}$/.test(before) && /^[.)]\s/.test(after)) ? "sure" : "";
}

const FULL_DATE = /(?<![\d.,/-])(?:(\d{4})([-/.])(\d{1,2})\2(\d{1,2})|(\d{1,2})([-/.])(\d{1,2})\6(?:\d{4}|\d{2}))(?![\d]|[-/.]\d)/g;
const dayAndMonth = (a, b) => a >= 1 && b >= 1 && Math.min(a, b) <= 12 && Math.max(a, b) <= 31;
const CLOCK = /(?<![\d.,:])(?:[01]?\d|2[0-3]):[0-5]\d(?![\d:])/g;
const SHORT_DATE = /(?<![\d.,/-])(\d{1,2})\/(\d{1,2})(?![\d/]|[-.]\d)/g;
const ORDINAL = foldedSet("first second third fourth fifth sixth seventh eighth ninth");

/**
 * Looks at every number still in a text whose amounts are hidden already, in any script's digits or in letters.
 * @returns {{ hide: { start: number, end: number }[], unclear: boolean }} what is or may well be an amount, and whether a
 *   number is left that may be an amount or a date, so that the text should not be sent at all
 */
export function numbersToHide(given) {
  const text = plainDigits(given), hide = [], kept = [];
  // Two marks for one digit outside the basic plane would move every place after it.
  if (text.length !== given.length || /[\u00b2\u00b3\u00b9\u2070-\u2089\u2150-\u218b\u2460-\u249b\u24ea-\u24ff\u2776-\u2793]|(?![0-9])\p{Nd}/u.test(text)) return { hide, unclear: true };
  let unclear = false;
  for (const m of text.matchAll(/⟦[^⟧]{0,12}⟧/g)) kept.push([m.index, m.index + m[0].length]);
  for (const m of text.matchAll(FULL_DATE)) if (dayAndMonth(Number(m[3] || m[5]), Number(m[4] || m[7]))) kept.push([m.index, m.index + m[0].length]);
  for (const m of text.matchAll(CLOCK)) kept.push([m.index, m.index + m[0].length]);
  for (const m of text.matchAll(SHORT_DATE)) {
    if (dayAndMonth(Number(m[1]), Number(m[2])) && ON_A_DAY.has(sides(text, m.index, m.index).last)) kept.push([m.index, m.index + m[0].length]);
    else unclear = true;
  }
  const inside = (at) => kept.some(([from, to]) => at >= from && at < to);
  let yearBefore = -1;
  for (const m of text.matchAll(/\d+(?:[.,]\d+)*/g)) {
    const start = m.index, end = start + m[0].length, before = text.slice(Math.max(0, start - 12), start), rest = text.slice(end, end + 12);
    if (inside(start)) continue;
    if (yearLike(m[0]) && !/[\p{L}\p{M}_]$/u.test(before) && (!/^[\p{L}\p{M}_]/u.test(rest) || YEAR_SUFFIX.test(rest))) {
      // Known by the year beside it: "compare 2024 and 2025".
      if (yearIsMoney(text, start, end, true)) hide.push({ start, end });
      else if (surelyYear(text, start, end, yearBefore)) yearBefore = end;
      else unclear = true;
      continue;
    }
    const value = Number(m[0]);
    if (/^(?:st|nd|rd|th)(?![\p{L}])/iu.test(rest) || (/^(?:am|pm)(?![\p{L}])/iu.test(rest) && value <= 12) || /(?<!\p{L})(?:q[1-4]|h[12]|fy\d{2}|cy\d{2}|(?:fy|cy)20\d{2})$/iu.test(before + m[0]) || (value === 401 && /^k(?!\p{L})/iu.test(rest))) continue;
    // "2025-26" is one year.
    if (yearBefore === start - 1 && text[start - 1] === "-" && value === (Number(text.slice(start - 3, start - 1)) + 1) % 100) continue;
    const joined = /[\p{L}\p{M}_]$/u.test(before), counted = joined ? "" : surelyCounted(text, start, end, value);
    if (counted === "sure") continue;
    if (counted === "doubt") unclear = true;
    else hide.push({ start, end });
  }
  const { runs, slips } = numbersInLetters(text);
  for (const run of runs) {
    const { start, end, first, count, value, next } = run;
    // "Which one", "half of it", "lakhs of people", "a grand piano", "special k", and "do" after "likh".
    if ((count === 1 && (value === 1 || first.value === 0.5 || first.value === 0.25 || first.plural || (value === 2 && run.given) || (first.short && !run.article))) || (run.scaled && run.notGrand)) continue;
    if (first.lang === "ro" && count === 1 && first.value === null && ["ke", "mere", "sab", "uske", "unke", "hamare"].includes(run.before)) continue;
    // "twenty twenty five", "nineteen ninety"
    if (first.lang === "en" && count > 1 && !run.scaled && [19, 20].includes(run.tens[0]) && run.tens[1] >= 10) {
      if (!["in", "since", "until", "till"].includes(run.before) || COMES_IN.test(text.slice(Math.max(0, start - 60), start)) || EACH_PERIOD.test(text.slice(end))) unclear = true;
      continue;
    }
    const counted = surelyCounted(text, start, end, value);
    if (counted === "sure" || (ORDINAL.has(next) && run.before === "the" && value % 10 === 0)) continue;
    if (value !== null && value <= 4 && !run.scaled && ["the", "these", "those", "my", "our"].includes(run.before) && !EACH_PERIOD.test(text.slice(end))) continue;
    if (counted === "doubt" || (count === 1 && first.value === null) || first.kind === "plus") unclear = true;
    else hide.push({ start, end });
  }
  return { hide: hide.sort((a, b) => a.start - b.start), unclear: unclear || slips.length > 0 };
}
