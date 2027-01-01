/**
 * Amounts said in words, in the app's languages: "fifty thousand", "पचास हज़ार रुपये", "do lakh".
 * Finds where they are, so they can be hidden, and what they come to. A value that is not certain is null,
 * and the person is asked: a wrong amount is far worse than a question.
 */
import { MONEY } from "../../src/countries.js";

/** One spelling for the many ways to write the same word: no nukta, vowel points, joiners or hamza. */
export const fold = (word) => (/^[\0-\x7f]*$/.test(word) ? word.toLowerCase() : word.normalize("NFD")
  .replace(/\u093c|\u0640|[\u064b-\u065f]|\u0670|\u200c|\u200d/g, "")
  .replace(/\u0901/g, "\u0902").replace(/[يى]/g, "ی").replace(/ك/g, "ک").replace(/[ةهھۃ]/g, "ہ").replace(/ۓ/g, "ے")
  .toLowerCase());

/** Every word the reader knows, folded: { kind, value, lang, weak }. */
const WORDS = new Map();
function learn(lang, kind, value, words, more = {}) {
  for (const word of words.split(" ").filter(Boolean)) {
    const key = fold(word);
    const known = WORDS.get(key);
    // The same spelling for two numbers is not certain.
    if (known && known.value !== value) known.value = null;
    else if (!known) WORDS.set(key, { lang, kind, value, ...more });
  }
}
/** Words for 1, 2, 3…, with "/" between spellings. */
const count = (lang, list, from = 1, step = 1) => list.split(" ").forEach((one, i) => learn(lang, "unit", from + i * step, one.replaceAll("/", " ")));

// English
count("en", "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen");
count("en", "twenty thirty forty/fourty fifty sixty seventy eighty ninety", 20, 10);
learn("en", "hundred", 100, "hundred");
learn("en", "scale", 1e3, "thousand");
learn("en", "scale", 1e5, "lakh lac");
learn("en", "scale", 1e7, "crore");
learn("en", "scale", 1e6, "million");
learn("en", "scale", 1e9, "billion");
learn("en", "scale", 1e5, "lakhs lacs", { plural: true });
learn("en", "scale", 1e7, "crores", { plural: true });
learn("en", "article", 1, "a an");
learn("en", "half", 0.5, "half");
learn("en", "half", 0.25, "quarter");
/** Only after a number: "five k", "two grand", "5 cr". */
learn("en", "scale", 1e3, "k grand thou", { short: true });
learn("en", "scale", 1e6, "mn mil", { short: true });
learn("en", "scale", 1e7, "cr", { short: true });
learn("en", "scale", 1e9, "bn", { short: true });
learn("en", "and", 0, "and");
learn("en", "point", 0, "point");

// Hindi: every number up to 99 is its own word.
count("hi", "एक दो तीन चार पाँच/पाच छह/छः/छ/छे/छै सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह/पन्द्रह/पंदरह सोलह सत्रह/सतरह अठारह/अट्ठारह/अठ्ठारह उन्नीस बीस " +
  "इक्कीस बाईस/बाइस तेईस/तेइस चौबीस पच्चीस/पचीस छब्बीस सत्ताईस/सत्ताइस अट्ठाईस/अठ्ठाईस/अठाईस/अट्ठाइस/अठाइस उनतीस/उन्तीस तीस इकतीस/इकत्तीस बत्तीस तैंतीस/तेंतीस/तेतीस चौंतीस/चौतीस पैंतीस/पैतीस छत्तीस सैंतीस/सैतीस अड़तीस उनतालीस/उन्तालीस चालीस " +
  "इकतालीस बयालीस/बयालिस तैंतालीस/तेतालीस/तिरतालीस चौवालीस/चवालीस/चौंवालीस पैंतालीस/पैतालीस छियालीस/छयालीस सैंतालीस/सैतालीस अड़तालीस उनचास/उन्चास पचास इक्यावन बावन तिरपन/तिरेपन चौवन/चव्वन पचपन छप्पन सत्तावन अट्ठावन/अठ्ठावन/अठावन उनसठ साठ " +
  "इकसठ बासठ तिरसठ/तिरेसठ चौंसठ/चौसठ पैंसठ/पैसठ छियासठ/छयासठ सड़सठ/सरसठ अड़सठ उनहत्तर/उनहतर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर/पिचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी/उनासी अस्सी " +
  "इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी/सतासी अट्ठासी/अठ्ठासी/अठासी नवासी नब्बे/नव्वे इक्यानवे/इक्यानबे बानवे/बानबे तिरानवे/तिरानबे चौरानवे/चौरानबे पचानवे/पंचानवे/पचानबे/पंचानबे छियानवे/छियानबे सत्तानवे/सत्तानबे अट्ठानवे/अट्ठानबे/अठानवे/अठानबे निन्यानवे/निन्यानबे");
learn("hi", "hundred", 100, "सौ");
learn("hi", "scale", 1e3, "हज़ार");
learn("hi", "scale", 1e5, "लाख");
learn("hi", "scale", 1e6, "मिलियन");
learn("hi", "scale", 1e7, "करोड़");
learn("hi", "scale", 1e9, "अरब");
learn("hi", "times", 1.5, "डेढ़");
learn("hi", "times", 2.5, "ढाई अढ़ाई");
learn("hi", "times", 0.5, "आधा आधे");
learn("hi", "plus", 0.25, "सवा");
learn("hi", "plus", 0.5, "साढ़े साढे");
learn("hi", "plus", -0.25, "पौने");
learn("hi", "and", 0, "और");
learn("hi", "point", 0, "दशमलव पॉइंट पॉइन्ट");

// Urdu
count("ur", "ایک دو تین چار پانچ چھ/چھے سات آٹھ نو دس گیارہ بارہ تیرہ چودہ پندرہ سولہ سترہ اٹھارہ انیس بیس اکیس بائیس تئیس/تیئیس چوبیس پچیس چھبیس ستائیس اٹھائیس انتیس تیس " +
  "اکتیس بتیس تینتیس چونتیس پینتیس چھتیس سینتیس اڑتیس انتالیس چالیس اکتالیس بیالیس تینتالیس چوالیس پینتالیس چھیالیس سینتالیس اڑتالیس انچاس پچاس اکاون باون ترپن چون پچپن چھپن ستاون اٹھاون انسٹھ ساٹھ " +
  "اکسٹھ باسٹھ تریسٹھ چونسٹھ پینسٹھ چھیاسٹھ سڑسٹھ اڑسٹھ انہتر ستر اکہتر بہتر تہتر چوہتر پچہتر چھہتر ستتر اٹھہتر اناسی");
learn("ur", "unit", null, "اسی"); // 80, and also "this very".
count("ur", "اکیاسی بیاسی تراسی چوراسی پچاسی چھیاسی ستاسی اٹھاسی نواسی نوے اکیانوے بانوے ترانوے چورانوے پچانوے چھیانوے ستانوے اٹھانوے ننانوے", 81);
learn("ur", "hundred", 100, "سو");
learn("ur", "scale", 1e3, "ہزار");
learn("ur", "scale", 1e5, "لاکھ");
learn("ur", "scale", 1e7, "کروڑ");
learn("ur", "scale", 1e9, "ارب");
learn("ur", "times", 1.5, "ڈیڑھ");
learn("ur", "times", 2.5, "ڈھائی اڑھائی");
learn("ur", "times", 0.5, "آدھا آدھے");
learn("ur", "plus", 0.25, "سوا");
learn("ur", "plus", 0.5, "ساڑھے");
learn("ur", "plus", -0.25, "پونے");
learn("ur", "and", 0, "اور");
learn("ur", "point", 0, "اعشاریہ پوائنٹ");

// Arabic: "five and twenty", and "five ten" for fifteen.
count("ar", "واحد/واحدة اثنان/اثنين/اثنتان/اثنتين/اثنا/اثني/اثنتا/اثنتي ثلاث/ثلاثة أربع/أربعة خمس/خمسة ست/ستة سبع/سبعة ثمان/ثماني/ثمانية تسع/تسعة عشر/عشرة");
learn("ar", "unit", 1, "أحد إحدى", { teenOnly: true });
count("ar", "عشرون/عشرين ثلاثون/ثلاثين أربعون/أربعين خمسون/خمسين ستون/ستين سبعون/سبعين ثمانون/ثمانين تسعون/تسعين", 20, 10);
learn("ar", "hundred", 100, "مئة مائة مية ميه");
learn("ar", "hundreds", 200, "مئتان مئتين مائتان مائتين ميتين مئتا مئتي مائتا مائتي");
["ثلاث", "أربع", "خمس", "ست", "سبع", "ثمان", "تسع"].forEach((one, i) => learn("ar", "hundreds", (i + 3) * 100, ["مئة", "مائة", "مية"].map((x) => one + x).join(" ")));
learn("ar", "hundreds", 800, "ثمانيمئة ثمانيمائة");
learn("ar", "scale", 1e3, "ألف ألفا");
learn("ar", "scale", 1e3, "آلاف", { plural: true });
learn("ar", "scales", 2e3, "ألفان ألفين", { scale: 1e3 });
learn("ar", "scale", 1e6, "مليون مليونا");
learn("ar", "scale", 1e6, "ملايين", { plural: true });
learn("ar", "scales", 2e6, "مليونان مليونين", { scale: 1e6 });
learn("ar", "scale", 1e9, "مليار مليارا");
learn("ar", "times", 0.5, "نصف");
learn("ar", "and", 0, "و");
learn("ar", "point", 0, "فاصلة");

/** Telugu, Tamil and Kannada join words together, and change the end of the first one. */
const TELUGU = "ఒకటి/ఒక/ఒక్క రెండు మూడు నాలుగు ఐదు/అయిదు ఆరు ఏడు ఎనిమిది తొమ్మిది పది పదకొండు పన్నెండు పదమూడు పద్నాలుగు/పధ్నాలుగు/పదునాలుగు పదిహేను/పదిహైదు పదహారు పదిహేడు పద్దెనిమిది పంతొమ్మిది/పందొమ్మిది";
const TELUGU_TENS = "ఇరవై/ఇరవయ్యి ముప్పై/ముప్ఫై/ముప్పయ్యి నలభై/నలబై యాభై/యాబై/యాభయ్యి అరవై డెబ్బై/డెబ్భై ఎనభై/ఎనబై తొంభై/తొంబై";
count("te", TELUGU);
count("te", TELUGU_TENS, 20, 10);
const TE_ENDS = ["", "కు", "కి", "ని", "లో", "తో", "కే"];
const ended = (words, ends) => words.split(" ").flatMap((word) => ends.map((end) => word + end)).join(" ");
learn("te", "hundred", 100, `${ended("వంద", TE_ENDS)} నూరు నూట`);
learn("te", "hundred", 100, ended("వందలు వందల", TE_ENDS), { plural: true });
learn("te", "scale", 1e3, `${ended("వెయ్యి", TE_ENDS)} వేయి`);
learn("te", "scale", 1e3, ended("వేలు వేల", TE_ENDS), { plural: true });
learn("te", "scale", 1e5, ended("లక్ష", TE_ENDS));
learn("te", "scale", 1e5, ended("లక్షలు లక్షల", TE_ENDS), { plural: true });
learn("te", "scale", 1e7, ended("కోటి", TE_ENDS));
learn("te", "scale", 1e7, ended("కోట్లు కోట్ల", TE_ENDS), { plural: true });
[[TELUGU, 1, 1], [TELUGU_TENS, 20, 10]].forEach(([list, from, step]) => list.split(" ").forEach((forms, i) => {
  const value = from + i * step;
  if (value === 1) return;
  for (const one of forms.split("/")) {
    learn("te", "scales", value * 1e3, `${one}వేలు ${one}వేల`, { scale: 1e3 });
    learn("te", "scales", value * 1e5, `${one}లక్షలు ${one}లక్షల`, { scale: 1e5 });
    if (value < 10) learn("te", "hundreds", value * 100, `${one}వందలు ${one}వందల`);
  }
}));
["రెండొందలు రెండొందల", "మూడొందలు మూడొందల", "నాలుగొందలు నాలుగొందల", "ఐదొందలు ఐదొందల", "ఆరొందలు ఆరొందల", "ఏడొందలు ఏడొందల"].forEach((words, i) => learn("te", "hundreds", (i + 2) * 100, words));
["ఒకటిన్నర", "రెండున్నర", "మూడున్నర", "నాలుగున్నర", "ఐదున్నర", "ఆరున్నర", "ఏడున్నర"].forEach((one, i) => learn("te", "times", i + 1.5, one));
learn("te", "times", 0.5, "అర");
learn("te", "and", 0, "మరియు");
learn("te", "point", 0, "పాయింట్ దశాంశం");

const TAMIL = "ஒன்று/ஒரு/ஒண்ணு இரண்டு/ரெண்டு மூன்று/மூணு நான்கு/நாலு ஐந்து/அஞ்சு ஆறு ஏழு எட்டு ஒன்பது/ஒம்பது பத்து பதினொன்று/பதினோரு பன்னிரண்டு பதிமூன்று பதினான்கு/பதினாலு பதினைந்து/பதினஞ்சு பதினாறு பதினேழு பதினெட்டு பத்தொன்பது/பத்தொம்பது";
const TAMIL_TENS = "இருபது முப்பது நாற்பது ஐம்பது/அம்பது அறுபது எழுபது எண்பது";
const tamilNumbers = [];
TAMIL.split(" ").forEach((forms, i) => forms.split("/").forEach((one) => tamilNumbers.push([one, i + 1])));
TAMIL_TENS.split(" ").forEach((forms, i) => forms.split("/").forEach((tens) => {
  const value = 20 + i * 10;
  const stem = tens.slice(0, -2); // இருப
  learn("ta", "unit", value, `${stem}த்து ${stem}த்தி`);
  tamilNumbers.push([tens, value]);
  ["ொன்று", "ிரண்டு", "", "", "ைந்து", "ாறு", "ேழு", "ெட்டு", "ொன்பது"].forEach((end, n) => end && tamilNumbers.push([`${stem}த்த${end}`, value + n + 1]));
  ["ஒன்று", "இரண்டு", "மூன்று", "நான்கு", "ஐந்து", "ஆறு", "ஏழு", "எட்டு", "ஒன்பது"].forEach((one, n) => ["த்து", "த்தி"].forEach((join) => learn("ta", "unit", value + n + 1, stem + join + one)));
}));
tamilNumbers.push(["தொண்ணூறு", 90]);
learn("ta", "unit", 90, "தொண்ணூற்று தொண்ணூற்றி");
const TA_THOUSAND = ["யிரம்", "யிரத்து", "யிரத்துக்கு", "யிரத்திற்கு", "யிரத்தை"];
for (const [one, value] of tamilNumbers) {
  learn("ta", "unit", value, one);
  if (value > 1 && one.endsWith("ு")) learn("ta", "scales", value * 1e3, TA_THOUSAND.map((end) => `${one.slice(0, -1)}ா${end}`).join(" "), { scale: 1e3 });
}
[["ஓரா", 1], ["மூவா", 3], ["ஐயா", 5], ["பதினோரா", 11]].forEach(([one, value]) => learn("ta", "scales", value * 1e3, TA_THOUSAND.map((end) => one + end).join(" "), { scale: 1e3 }));
learn("ta", "hundred", 100, "நூறு நூற்று நூத்தி");
["இருநூ", "முந்நூ/முன்னூ/முன்நூ", "நானூ/நாநூ", "ஐந்நூ/ஐநூ/ஐன்னூ/அஞ்நூ", "அறுநூ/ஆறுநூ", "எழுநூ/ஏழுநூ", "எண்ணூ/எட்டுநூ"].forEach((forms, i) => forms.split("/").forEach((one) => learn("ta", "hundreds", (i + 2) * 100, `${one}று ${one}ற்று ${one}ற்றி`)));
learn("ta", "hundreds", 900, "தொள்ளாயிரம் தொள்ளாயிரத்து");
learn("ta", "scale", 1e3, "ஆயிரம் ஆயிரத்து ஆயிரத்துக்கு ஆயிரத்திற்கு ஆயிரத்தை");
learn("ta", "scale", 1e5, "லட்சம் லட்சத்து லட்சத்துக்கு லட்சத்திற்கு லட்சத்தை இலட்சம் இலட்சத்து");
learn("ta", "scale", 1e7, "கோடி கோடியே கோடிக்கு");
["ஒன்றரை", "இரண்டரை/ரெண்டரை", "மூன்றரை", "நான்கரை/நாலரை", "ஐந்தரை/அஞ்சரை", "ஆறரை", "ஏழரை"].forEach((one, i) => learn("ta", "times", i + 1.5, one.replaceAll("/", " ")));
learn("ta", "times", 0.5, "அரை");
learn("ta", "and", 0, "மற்றும்");
learn("ta", "point", 0, "புள்ளி");

const KANNADA = "ಒಂದು ಎರಡು ಮೂರು ನಾಲ್ಕು ಐದು ಆರು ಏಳು ಎಂಟು ಒಂಬತ್ತು/ಒಂಭತ್ತು ಹತ್ತು ಹನ್ನೊಂದು ಹನ್ನೆರಡು ಹದಿಮೂರು ಹದಿನಾಲ್ಕು ಹದಿನೈದು ಹದಿನಾರು ಹದಿನೇಳು ಹದಿನೆಂಟು ಹತ್ತೊಂಬತ್ತು/ಹತ್ತೊಂಭತ್ತು";
const KANNADA_TENS = "ಇಪ್ಪತ್ತು ಮೂವತ್ತು ನಲವತ್ತು/ನಲ್ವತ್ತು ಐವತ್ತು ಅರವತ್ತು ಎಪ್ಪತ್ತು ಎಂಬತ್ತು/ಎಂಭತ್ತು ತೊಂಬತ್ತು/ತೊಂಭತ್ತು";
const kannadaNumbers = [];
KANNADA.split(" ").forEach((forms, i) => forms.split("/").forEach((one) => kannadaNumbers.push([one, i + 1])));
KANNADA_TENS.split(" ").forEach((forms, i) => forms.split("/").forEach((tens) => {
  const stem = tens.slice(0, -1); // ಇಪ್ಪತ್ತ
  kannadaNumbers.push([tens, 20 + i * 10]);
  ["ೊಂದು", "ೆರಡು", "ಮೂರು", "ನಾಲ್ಕು", "ೈದು", "ಾರು", "ೇಳು", "ೆಂಟು", "ೊಂಬತ್ತು"].forEach((end, n) => kannadaNumbers.push([stem + end, 21 + i * 10 + n]));
}));
for (const [one, value] of kannadaNumbers) {
  learn("kn", "unit", value, one);
  if (value > 1) learn("kn", "scales", value * 1e3, `${one}ಸಾವಿರ ${one}ಸಾವಿರದ`, { scale: 1e3 });
}
learn("kn", "hundred", 100, "ನೂರು ನೂರ ನೂರಾ");
["ಇನ್ನೂರ", "ಮುನ್ನೂರ/ಮೂನ್ನೂರ", "ನಾನೂರ/ನಾನ್ನೂರ", "ಐನೂರ/ಐನ್ನೂರ", "ಆರುನೂರ/ಆರ್ನೂರ", "ಏಳುನೂರ/ಏಳ್ನೂರ", "ಎಂಟುನೂರ/ಎಂಟ್ನೂರ", "ಒಂಬೈನೂರ/ಒಂಭೈನೂರ/ಒಂಬತ್ತುನೂರ"].forEach((forms, i) => forms.split("/").forEach((one) => learn("kn", "hundreds", (i + 2) * 100, `${one}ು ${one} ${one}ಾ`)));
learn("kn", "scale", 1e3, "ಸಾವಿರ ಸಾವಿರದ ಸಾವಿರಕ್ಕೆ");
learn("kn", "scale", 1e5, "ಲಕ್ಷ ಲಕ್ಷದ ಲಕ್ಷಕ್ಕೆ");
learn("kn", "scale", 1e7, "ಕೋಟಿ ಕೋಟಿಯ ಕೋಟಿಗೆ");
["ಒಂದೂವರೆ", "ಎರಡೂವರೆ", "ಮೂರೂವರೆ", "ನಾಲ್ಕೂವರೆ", "ಐದೂವರೆ", "ಆರೂವರೆ", "ಏಳೂವರೆ"].forEach((one, i) => learn("kn", "times", i + 1.5, one));
learn("kn", "times", 0.5, "ಅರ್ಧ");
learn("kn", "and", 0, "ಮತ್ತು");
learn("kn", "point", 0, "ಪಾಯಿಂಟ್ ದಶಮಾಂಶ");

// Hindi and Urdu in English letters. `weak` words are English words or names too, so they count only beside a word that is not.
const weak = { weak: true };
const ROMAN = "ek/aik do/doh teen/tin char/chaar paanch/panch/paach chhe/chhah/cheh/che/chhai sat/saat aath/aat/ath nau/nou das/dus gyarah/gyaarah/giyarah/gyara barah/baarah terah chaudah/chodah/chauda pandrah/pandra/pandhrah solah satrah/sattrah atharah/attharah/athaarah unnis/unnees bees/bis/bees " +
  "ikkis/ikkees/ikees bais/baees/baais teis/teyis chaubis/chaubees/chobis pachees/pachis/pachchis/pacchis/pachchees chhabbis/chabbis/chhabbees/chabbees sattais/sattaees/satais atthais/athais/atthaees untis/unatis/untees tees/tis ikattis/iktis/ikattees battis/battees taintis/tentis/taintees/tentees chauntis/chautis/chauntees paintis/paintees chhattis/chattis/chhattees/chattees saintis/saintees adtis/artis/adtees untalis/untalees chalis/chalees/chaalis/chaalees " +
  "iktalis/iktalees bayalis/bayalees taintalis/tentalis/taintalees chauvalis/chawalis/chavalis/chauwalis paintalis/paintalees chhiyalis/chiyalis/chhiyalees saintalis/saintalees adtalis/artalis unchas/unchaas pachas/pachaas ikyavan/ikyawan bavan/bawan tirpan/tirepan chauvan/chauwan/chawan pachpan chhappan/chappan sattavan/sattawan atthavan/atthawan/athavan/athawan unsath saath/sath " +
  "iksath basath tirsath/tiresath chaunsath/chausath painsath chhiyasath/chiyasath sadsath/sarsath adsath/arsath unhattar/unahattar sattar ikhattar/ikahattar bahattar tihattar chauhattar pachattar/pachhattar/pichattar/pachahattar chhihattar/chihattar satahattar/sathattar athahattar/athhattar unasi/unyasi assi " +
  "ikyasi bayasi tirasi chaurasi pachasi/pachaasi chhiyasi/chiyasi sattasi atthasi/athasi navasi/nawasi nabbe/nabbey/navve ikyanve/ikyanave banve/banave tiranve/tiranave chauranve/chauranave pachanve/pachanave/panchanve chhiyanve/chiyanve sattanve/sattanave atthanve/athanve ninyanve/ninyanave";
count("ro", ROMAN);
learn("ro", "unit", null, "bara tera sola satra"); // 12 or "big", 13 or "yours".
for (const word of ["ek", "do", "doh", "teen", "tin", "char", "che", "sat", "ath", "nau", "nou", "das", "dus", "bees", "bis", "tees", "tis", "sola", "saath", "sath", "bara", "tera", "bais", "satra", "assi", "artis"]) WORDS.get(word).weak = true;
WORDS.get("saath").value = WORDS.get("sath").value = null; // 60, 7, or "with".
learn("ro", "hundred", 100, "sau sao", weak);
learn("ro", "scale", 1e3, "hazaar hazar hajar hajaar hazzar hazaaar");
learn("ro", "scale", 1e5, "laakh");
learn("ro", "scale", 1e7, "karod karor carod caror karode");
learn("ro", "times", 1.5, "dedh derh dhed");
learn("ro", "times", 2.5, "dhai dhaai adhai arhai");
learn("ro", "times", 0.5, "aadha adha aadhe", weak);
learn("ro", "plus", 0.25, "sawa sava savaa", weak);
learn("ro", "plus", 0.5, "sadhe saadhe sarhe saarhe");
learn("ro", "plus", -0.25, "paune pone ponay", weak);
learn("ro", "and", 0, "aur");
learn("ro", "point", 0, "dashamlav");

const foldedSet = (words) => new Set(words.split(" ").map(fold));
const ENGLISH_MONEY = foldedSet("dollar dollars buck bucks rupee rupees euro euros pound pounds quid yen yuan taka ringgit rupiah lira franc francs rand krona krone kroner peso pesos baht won shilling shillings naira dirham dirhams riyal riyals rial rials dinar dinars");
const OTHER_MONEY = foldedSet("rs rupaye rupay rupaya rupya rupye rupiya rupiye rupiyo rupaiya rupaiye rupyo rupe riyaal " +
  "रुपये रुपए रुपया रुपयों रुपयो रुपयें रूपये रूपए रूपया रूपयों रुपैया रु रू डॉलर दिरहम रियाल यूरो पाउंड दीनार روپے روپیہ روپیے روپئے روپوں ڈالر درہم یورو پاؤنڈ ریال دینار " +
  "درهم درهما دراهم ريال ريالا ريالات دينار دينارا دنانير دولار دولارا دولارات يورو جنيه جنيها جنيهات ليرة روبية روبيات টাকা রুপি");
const SMALL_MONEY = foldedSet("cent cents paise paisa pence penny पैसे पैसा پیسے پیسہ هللة هللات فلس فلسا فلوس قرش قروش పైసలు பைசா ಪೈಸೆ");
const TWO_MONEY = foldedSet("ريالين درهمين دينارين دولارين جنيهين");
/** With any ending: "రూపాయలకు", "ரூபாய்க்கு", "ರೂಪಾಯಿಗೆ". */
const MONEY_STEM = new RegExp(`^(?:${["రూపాయ", "డాలర", "దిర్హ", "రియాల", "ரூபா", "டாலர", "திர்ஹ", "ரியால", "ರೂಪಾಯ", "ಡಾಲರ", "ದಿರ್ಹ", "ರಿಯಾಲ"].map(fold).join("|")}|(?:${["రూ", "ரூ", "ರೂ"].map(fold).join("|")})$)`, "u");
const CODES = new Set(MONEY.keys());
const moneyKind = (word, key) => (SMALL_MONEY.has(key) ? "small" : ENGLISH_MONEY.has(key) ? "english" : OTHER_MONEY.has(key) || MONEY_STEM.test(key) || CODES.has(word) ? "other" : "");
/** Whether a word names money: "rupees", "रुपये", "AED". */
export const isMoneyWord = (word) => Boolean(moneyKind(word, fold(word)));

/** A currency sign or its letters just before the words: "₹ पचास", "Rs. fifty". */
const LEAD = new RegExp(String.raw`(?:\p{Sc}|(?<![\p{L}\p{M}\p{N}])(?:[Rr][Ss]\.?|रु\.?|रू\.?|రూ\.?|ரூ\.?|ರೂ\.?|${[...CODES].join("|")}))[\s\u00a0:]{0,3}$`, "u");
/** Words that end one thought, so what follows is a whole number. Anything else might be a number spelled another way. */
const CLEAR = foldedSet("for on of in at to by from the my paid spent spend cost costs add give gave with is was about around only just pay bought got received earned " +
  "पर में का के की लिए ने को से मैंने हमने आज कल सिर्फ कुल है जोड़ो खर्च किराया دو پر میں کا کے کی لیے نے کو سے آج کل صرف کل خرچ کرایہ " +
  "دفعت صرفت أنفقت استلمت أضف سجل مبلغ على في من إلى حوالي بمبلغ par pe mein me main ka ke ki liye ne ko se maine humne aaj kal sirf kul kharch కోసం నేను");
const CLEAR_END = new RegExp(`(?:${["க்கு", "కోసం", "కి", "కు", "ಗೆ", "ಕ್ಕೆ", "ಗಾಗಿ"].map(fold).join("|")})$`, "u");
const isClear = (key) => CLEAR.has(key) || CLEAR_END.test(key) || isDateWord(key);
/** "जोड़ दो हज़ार": add two thousand, or do add a thousand. */
const GIVE_AFTER = foldedSet("जोड़ डाल लिख कर दे बता हटा बदल रख जमा جوڑ ڈال لکھ کر دے بتا ہٹا بدل رکھ jod dal daal likh kar de bata hata badal rakh");
const TWO = foldedSet("दो دو do");
const NOT_TWO = foldedSet("how what why where who which when i we you they to and that these those people does please can could would will should not must did");
const RANGE = foldedSet("to till or से سے तक تک या یا se ya إلى أو");
/** "a couple of hundred", "several thousand", "a quarter of a million": how many is not said. */
const VAGUE = foldedSet("couple few several many some dozen dozens half quarter quarters third thirds percent कुछ कई चंद کچھ کئی چند kuch kai بعض عدة بضعة కొన్ని సిల சில பல ಕೆಲವು ಹಲವು");
/** "a grand piano" is not an amount. */
const NOT_GRAND = foldedSet("piano pianos opening total totals prix slam slams father mother parents hotel canyon son sons daughter daughters child children kids tour finale theft design central cherokee jury master masters scheme plan stand entrance");
/** English words one letter away from a number. */
const JUST_WORDS = foldedSet("tree there flour fine fire file nice nike nile fort fifth forth sixth eighth chore core score seen sever even event thirsty lake lash lace foul hall party");

const DATES = foldedSet("jan january feb february mar march apr april may jun june jul july aug august sep sept september oct october nov november dec december " +
  "जनवरी फरवरी मार्च अप्रैल मई जून जुलाई अगस्त सितंबर सितम्बर अक्टूबर अक्तूबर नवंबर नवम्बर दिसंबर दिसम्बर तारीख तारीख़ tarikh tareekh " +
  "جنوری فروری مارچ اپریل مئی جون جولائی اگست ستمبر اکتوبر نومبر دسمبر تاریخ تاريخ يناير فبراير مارس أبريل مايو يونيو يوليو أغسطس سبتمبر أكتوبر نوفمبر ديسمبر شباط آذار نيسان أيار حزيران تموز أيلول محرم صفر رجب شعبان رمضان شوال " +
  "మే మార్చి మార్చ్ జూన్ మే மே மார்ச் ஜூன் ಮೇ ಮಾರ್ಚ್ ಜೂನ್");
const DATE_STEM = new RegExp(`^(?:${["జనవరి", "ఫిబ్రవరి", "ఏప్రిల్", "జూలై", "జులై", "ఆగస్ట", "సెప్టెంబర", "అక్టోబర", "నవంబర", "డిసెంబర", "తేదీ", "తేది", "తారీఖు", "ஜனவரி", "பிப்ரவரி", "ஏப்ரல்", "ஜூலை", "ஆகஸ்", "செப்டம்பர", "அக்டோபர", "நவம்பர", "டிசம்பர", "தேதி",
  "ಜನವರಿ", "ಫೆಬ್ರವರಿ", "ಏಪ್ರಿಲ್", "ಜುಲೈ", "ಆಗಸ್ಟ", "ಸೆಪ್ಟೆಂಬರ", "ಅಕ್ಟೋಬರ", "ನವೆಂಬರ", "ಡಿಸೆಂಬರ", "ತಾರೀಖು", "ದಿನಾಂಕ"].map(fold).join("|")})`, "u");
/** The name of a month, or a word for "date". Takes a folded word. */
export const isDateWord = (key) => DATES.has(key) || DATE_STEM.test(key);

const PIECES = /⟦[^⟧]{0,12}⟧|[\p{L}\p{M}\u200c\u200d]{1,64}|\p{Nd}[\p{Nd}.,٬٫'’]{0,30}/gu;
const LETTER = /[\p{L}\p{M}\p{N}\u200c\u200d]/u;
const GAP = /^[\s\u00a0-]{0,4}$/;
/** What joins two numbers into one doubt: "10-15 thousand", "1/2 lakh". */
const JOINS = /^[\s\u00a0]{0,3}(?:[-–—~/+*×.:&][\s\u00a0]{0,3})?$/;

const ZEROS = [0x660, 0x6f0, 0x966, 0x9e6, 0xa66, 0xae6, 0xbe6, 0xc66, 0xce6, 0xd66];
/** Any script's digits as 0 to 9. */
export const plainDigits = (text) => text.replace(/(?![0-9])\p{Nd}/gu, (digit) => {
  const at = digit.codePointAt(0);
  const zero = ZEROS.find((one) => at >= one && at < one + 10);
  return zero === undefined ? digit : String(at - zero);
});
function digitsValue(raw) {
  const plain = plainDigits(raw).replace(/[٬'’]/g, ",").replace(/٫/g, ".");
  return /^(?:\d{1,3}(?:,\d{2,3}){0,8},\d{3}|\d{1,31})(?:\.\d{1,30})?$/.test(plain) ? Number(plain.replace(/,/g, "")) : null;
}

/** Words and numbers in order, each with what is known about it. */
function piecesOf(text) {
  const out = [];
  for (const found of text.matchAll(PIECES)) {
    let raw = found[0];
    let start = found.index;
    if (raw[0] === "⟦") {
      out.push({ start, end: start + raw.length, key: "", token: true });
      continue;
    }
    const before = text[start - 1] || "";
    if (/^\p{Nd}/u.test(raw)) {
      raw = raw.replace(/[.,٬٫'’]+$/, "");
      const glued = LETTER.test(before) || /[.,]/.test(before);
      out.push({ start, end: start + raw.length, key: "", raw, number: glued ? null : { kind: "digits", value: digitsValue(raw) } });
      continue;
    }
    const end = start + raw.length;
    const key = fold(raw);
    const glued = (LETTER.test(before) && !/\p{Nd}/u.test(before)) || LETTER.test(text[end] || "") || before === "_" || text[end] === "_";
    let number = glued ? null : WORDS.get(key) || null;
    let joined = false;
    // "وعشرون" is "and twenty", "بخمسين" is "for fifty".
    if (!glued && !number && /^[وبل]/.test(raw) && raw.length > 3) {
      const rest = WORDS.get(key.slice(1));
      if (rest?.lang === "ar" && !["and", "point"].includes(rest.kind)) {
        number = rest;
        joined = raw[0] === "و";
        if (!joined) start += 1;
      }
    }
    out.push({ start, end, key, raw, number, joined, prefixed: Boolean(number) && !joined && start > found.index, money: glued ? "" : moneyKind(raw, key), two: !glued && TWO_MONEY.has(key) });
  }
  return out;
}

const isScale = (n) => ["hundred", "hundreds", "scale", "scales"].includes(n?.kind);

const mayBeYear = (sum) => sum > 2000 && sum < 2040;
/** What the words come to, or null. `closed`: a money word follows, so nothing after belongs to it. */
function valueOf(run, closed) {
  const langs = new Set(run.map((one) => one.number.lang).filter(Boolean));
  if (langs.size > 1 && [...langs].some((lang) => lang !== "en" && lang !== "ro")) return null;
  const lang = langs.has("ro") ? "ro" : [...langs][0] || "en";
  const joinsTens = ["en", "te", "ta", "kn"].includes(lang);
  let total = 0, now = null, last = Infinity, before = null, add = 0, done = false;
  for (let i = 0; i < run.length; i++) {
    const { number, joined } = run[i];
    const { kind, value, scale } = number;
    if (value === null || done) return null;
    // Between whole amounts "and" may join two of them, except where the language always says it.
    if (kind === "and" || joined) {
      if (lang !== "en" && lang !== "ar") return null;
      if (kind === "and") {
        if (lang === "en" && !(before === "hundred" || before === "scale" || (run[i + 1]?.number.kind === "article" && run[i + 2]?.number.kind === "half"))) return null;
        if (lang === "ar") before = `${before}+`;
        continue;
      }
      before = `${before}+`;
    }
    const linked = before?.endsWith("+");
    if (linked) before = before.slice(0, -1);
    if (kind === "point") {
      // "two point five lakh"
      if (now === null || !["unit", "digits"].includes(before) || !Number.isInteger(now)) return null;
      let tail = "";
      while (["unit", "digits"].includes(run[i + 1]?.number.kind) && run[i + 1].number.value < 10 && Number.isInteger(run[i + 1].number.value)) tail += run[++i].number.value;
      if (!tail || (run[i + 1] && !isScale(run[i + 1].number))) return null;
      now = Number(`${now}.${tail}`);
      before = "half";
      continue;
    }
    if (kind === "article") {
      if (run[i + 1]?.number.kind === "half") {
        if (i === 0) continue;
        // "two and a half lakh", "two and a half dollars"
        if (now === null || !["unit", "digits"].includes(before) || !(isScale(run[i + 2]?.number) || (closed && i + 2 === run.length))) return null;
        now += run[i + 1].number.value;
        i += 1;
        before = "half";
        continue;
      }
      if (now !== null) return null;
      now = 1;
      before = "unit";
    } else if (kind === "half") {
      if (i !== 0 && !(i === 1 && run[0].number.kind === "article")) return null;
      if (run[i + 1]?.number.kind === "article") i += 1;
      if (!isScale(run[i + 1]?.number)) return null;
      now = value;
      before = "half";
    } else if (kind === "times") {
      if (now !== null || i !== 0) return null;
      now = value;
      before = "half";
    } else if (kind === "plus") {
      if (i !== 0) return null;
      add = value;
    } else if (kind === "unit" || kind === "digits") {
      if (number.teenOnly && run[i + 1]?.number.value !== 10) return null;
      if (kind === "digits" && now !== null) return null;
      if (now === null) now = value;
      else if (before === "hundred" && now % 100 === 0 && value < 100) {
        if (lang === "ar" && !linked) return null;
        now += value;
      } else if (lang === "ar" && before === "unit" && !linked && value === 10 && now % 100 > 0 && now % 100 < 10) now += 10;
      else if (lang === "ar" && before === "unit" && linked && value >= 20 && value % 10 === 0 && now % 100 > 0 && now % 100 < 10) now += value;
      else if (joinsTens && before === "unit" && now % 10 === 0 && now % 100 >= 20 && value < 10) now += value;
      else return null;
      before = kind;
    } else if (kind === "hundred") {
      if (now !== null && (now >= 100 || (before !== "unit" && before !== "half" && before !== "digits"))) return null;
      if (add && now === null && add !== 0.25) return null;
      now = ((now ?? 1) + add) * 100;
      if (before === "half" || add) done = run.length > i + 1 && isScale(run[i + 1].number) ? false : true;
      add = 0;
      before = "hundred";
    } else if (kind === "hundreds") {
      if (now !== null) return null;
      now = value;
      before = "hundred";
    } else if (kind === "scale") {
      if (value >= last || (now === null && i > 0 && !add)) return null;
      if (add && now === null && add !== 0.25) return null;
      total += ((now ?? 1) + add) * value;
      if (before === "half" || add) done = true;
      [now, add, last, before] = [null, 0, value, "scale"];
    } else if (kind === "scales") {
      if (now !== null || scale >= last || add) return null;
      total += value;
      [last, before] = [scale, "scale"];
    }
  }
  if (add) {
    // "सवा पाँच रुपये", but not "साढ़े रुपये".
    if (now === null) return add === 0.25 ? 1.25 : null;
    now += add;
  }
  // "पचास हज़ार दो दोस्तों को": 50,000 to two friends.
  const final = run.at(-1).number;
  if (!closed && last < Infinity && now !== null && now < 10 && final.kind === "unit") return null;
  if (!closed && before === "unit" && run.length > 1 && final.value < 10 && run.at(-2).number.kind === "hundred") return null;
  // "दो लाख पचास" is often said for 2,50,000.
  if (lang !== "ar" && last >= 1e5 && last < Infinity && now !== null && now < 100) return null;
  const sum = Math.round((total + (now ?? 0)) * 1000) / 1000;
  // "two thousand twenty six" may be the year.
  if (!closed && mayBeYear(sum) && run[0].number.kind !== "digits") return null;
  return Number.isFinite(sum) && sum > 0 ? sum : null;
}

/** One slip apart. */
function near(a, b) {
  if (a === b || Math.abs(a.length - b.length) > 1) return false;
  let from = 0;
  while (from < a.length && a[from] === b[from]) from++;
  let end = 0;
  while (end < Math.min(a.length, b.length) - from && a.at(-1 - end) === b.at(-1 - end)) end++;
  const [left, right] = [a.length - from - end, b.length - from - end];
  return (left <= 1 && right <= 1) || (left === 2 && right === 2 && a[from] === b[from + 1] && a[from + 1] === b[from]);
}
let byFirst = null;
/** Looks like a number word with a slip in it. */
function almostNumber(key, english) {
  if (key.length < 4 || (english && JUST_WORDS.has(key))) return false;
  if (!byFirst) {
    byFirst = new Map();
    for (const [word, { kind }] of WORDS) if (word.length >= 4 && kind !== "and") byFirst.set(word[0], [...(byFirst.get(word[0]) || []), word]);
  }
  return (byFirst.get(key[0]) || []).some((word) => (!english || WORDS.get(word).lang === "en") && near(key, word));
}

const counts = (piece) => piece?.number && !["and", "article", "point"].includes(piece.number.kind);

/** Whether the words around leave the value in doubt. */
function doubtful(text, pieces, from, to, { lead, closed, keeps, edit }) {
  const run = pieces.slice(from, to);
  const english = run.every((one) => ["en", undefined].includes(one.number.lang));
  /** Two words away: "दो लाक पचास हज़ार". In English only a slip in a scale word, so "2 shirts fifty dollars" is clear. */
  const slipped = (key) => (english ? /^(?:la[khc]{1,3}|lk?h|tho[a-z]{1,8}|hun[a-z]{1,6}|cror|mill?[a-z]{0,4})$/.test(key) : true);
  const gap = (a, b) => (a && b ? text.slice(a.end, b.start) : "");
  const [one, two] = [pieces[from - 1], pieces[from - 2]];
  const joined = one && JOINS.test(gap(one, run[0])) && /[^\s\u00a0]/.test(gap(one, run[0]));
  // "½ lakh", "2½ lakh"
  if (/[¼-¾⅐-⅞][\s\u00a0]{0,3}$/.test(text.slice(Math.max(0, run[0].start - 4), run[0].start))) return true;
  const besideBefore = one && !lead && !run[0].prefixed && JOINS.test(gap(one, run[0]));
  // "डाल दो किराया पचास हज़ार": that दो is "do", not 2.
  const given = TWO.has(two?.key) && GIVE_AFTER.has(pieces[from - 3]?.key);
  if (besideBefore) {
    const first = run[0].number;
    if (one.raw && /^\p{Nd}/u.test(one.raw)) {
      // "vitamin B12 5k"
      if (/\p{L}/u.test(text[one.start - 1] || "")) return false;
      if (joined || !keeps(one)) return true;
    } else if (VAGUE.has(one.key) || (one.key === "of" && (VAGUE.has(two?.key) || /\p{Nd}\s{0,2}%\s{1,3}of\s{1,3}$/u.test(text.slice(Math.max(0, run[0].start - 16), run[0].start))))) return true;
    else if (one.number && one.number.kind !== "and" && !isClear(one.key)) return true;
    else if (one.number?.kind === "and" && counts(two)) return true;
    // "किराया हज़ार": a thousand, unless the word before it was a number.
    else if (isScale(first) && first.kind !== "scales" && first.kind !== "hundreds" && !isClear(one.key)) return true;
    else if (GIVE_AFTER.has(one.key) && TWO.has(run[0].key)) return true;
    else if (!isClear(one.key) && (almostNumber(one.key, english) || (counts(two) && !given && slipped(one.key) && !/\p{P}/u.test(gap(two, one))))) return true;
    // "पचास से साठ हज़ार", but "पाँच हज़ार से छह हज़ार" is two whole amounts.
    // In a change, "from 5 to 10 thousand" says the old amount and the new one.
    else if (RANGE.has(one.key) && counts(two) && !isScale(two.number) && !(edit && one.key === "to" && !["to", "between", "around", "about"].includes(pieces[from - 3]?.key))) return true;
    else if (one.key === "or" && counts(two)) return true;
  }
  if (closed) return false;
  const [next, after] = [pieces[to], pieces[to + 1]];
  if (!next || !JOINS.test(gap(run.at(-1), next))) return false;
  // "5k 7up"
  const inWord = LETTER.test(text[next.end] || "") && !after?.number && !after?.money;
  if (next.raw && /^\p{Nd}/u.test(next.raw)) return !inWord && /[^\s\u00a0]/.test(gap(run.at(-1), next)) || (!inWord && !keeps(next));
  if (isClear(next.key) || TWO.has(next.key)) return RANGE.has(next.key) && counts(after) && !pieces.slice(to + 1, to + 4).some((one) => isScale(one.number));
  return almostNumber(next.key, english) || Boolean(counts(after) && slipped(next.key) && !TWO.has(after.key) && !/\p{P}/u.test(gap(next, after)));
}

/** Whether a written number begins an amount in words: "5 lakh", "2 and a half lakh", "2 point 5 lakh". */
function startsAmount(pieces, i, beside) {
  const kind = (n) => (beside(i + n) ? pieces[i + n].number?.kind : "");
  // "401k" is an account.
  if (pieces[i].raw === "401" && pieces[i + 1]?.key === "k") return false;
  if (beside(i + 1) && isScale(pieces[i + 1].number)) return true;
  if (kind(1) === "and" && kind(2) === "article" && kind(3) === "half") return Boolean(beside(i + 4) && (isScale(pieces[i + 4].number) || pieces[i + 4].money));
  return kind(1) === "point" && ["unit", "digits"].includes(kind(2)) && Boolean(beside(i + 3) && isScale(pieces[i + 3].number));
}
/** "a grand piano", "two grand pianos" */
const grandThing = (pieces, from, to, followed) => pieces[to - 1].key === "grand" && Boolean(followed) && (NOT_GRAND.has(pieces[to].key) || (pieces[from].number.kind === "article" && !pieces[to].money && !isClear(pieces[to].key)));

/** A word that shows the ones before it were numbers: "teen" in "teen hazaar". */
const isProof = ({ number, key }) => (number.lang === "ro" ? !number.weak || isScale(number) : /^(?:lakhs?|lacs?|crores?)$/.test(key));
/** Whether a word such as "a", "half", "do" or "teen" is not a number here, going by what comes after it. */
function isOrdinary({ number, key }, next, money, followed) {
  if (number.kind === "article") return !(isScale(next) || next?.kind === "half");
  if (number.short) return true;
  if (number.kind === "half") return !(isScale(next) || next?.kind === "article");
  if (!number.weak) return false;
  if (money === "other" || (money === "small" && !TWO.has(key))) return false;
  return !followed;
}

/**
 * Every amount said in words: where it starts and ends, `value()`, its number or null, whether it is all
 * `english`, and the `money` word after it.
 * `keeps(piece)` says whether a written number beside it is a date or a count, and `aboutMoney` whether the
 * text is about spending, where "हज़ार" alone is an amount.
 */
export function amountsInWords(text, { keeps = () => false, aboutMoney = false, edit = false } = {}) {
  const pieces = piecesOf(text);
  const out = [];
  const beside = (i) => pieces[i] && pieces[i - 1] && GAP.test(text.slice(pieces[i - 1].end, pieces[i].start));
  let i = 0;
  while (i < pieces.length) {
    const first = pieces[i];
    if (first.two) out.push({ start: first.start, end: first.end, english: false, lead: "", money: first.raw, value: () => 2 });
    if (!first.number || ["and", "point"].includes(first.number.kind) || (first.number.kind === "digits" && !startsAmount(pieces, i, beside))) {
      i += 1;
      continue;
    }
    let to = i + 1;
    while (beside(to) && pieces[to].number) {
      const { kind } = pieces[to].number;
      if (kind === "digits") {
        // "2 हज़ार 500 रुपये" is one amount, and "5 lakh 20 people" is not.
        const next = pieces[to + 1];
        const alone = pieces[to].number.value >= 100 && pieces[to].number.value < 1000 && (!next || CLEAR.has(next.key));
        const more = pieces[to - 1].number.kind === "point" || alone || (beside(to + 1) && (next.money || isScale(next.number)));
        if (!more || !["scale", "scales", "hundred", "hundreds", "and", "point"].includes(pieces[to - 1].number.kind)) break;
      }
      if (kind === "article" && pieces[to - 1].number.kind !== "and" && pieces[to - 1].number.kind !== "half") break;
      // "5k half marathon"
      if (kind === "half" && !["and", "article"].includes(pieces[to - 1].number.kind)) break;
      to += 1;
    }
    while (to > i + 1 && ["and", "point", "article"].includes(pieces[to - 1].number.kind)) to -= 1;
    // "a" and "do" are ordinary words until a number follows.
    let money = beside(to) && !pieces[to].number ? pieces[to].money : "";
    // "dinner for two Rs. 500": that Rs belongs to the 500.
    if (money && pieces[to].raw.length <= 3 && pieces[to + 1]?.number?.kind === "digits" && /^\.?[\s\u00a0]{0,3}$/.test(text.slice(pieces[to].end, pieces[to + 1].start))) money = "";
    let proof = to - 1;
    while (proof > i && !isProof(pieces[proof])) proof -= 1;
    let from = i;
    while (from < to) {
      const { number, key } = pieces[from];
      const ordinary = isOrdinary(pieces[from], from + 1 < to ? pieces[from + 1].number : null, money, from < proof) || (from + 2 === to && TWO.has(key) && pieces[from + 1].number.lang === "en" && pieces[from + 1].number.plural);
      const asked = TWO.has(key) && number.lang === "ro" && NOT_TWO.has(pieces[from - 1]?.key ?? "");
      if (!ordinary && !asked) break;
      from += 1;
    }
    // "a couple of hundred", "several thousand"
    let vague = 0;
    if (isScale(pieces[i].number) || (pieces[i].number.kind === "article" && to > i + 1 && isScale(pieces[i + 1].number))) {
      const back = beside(i) && pieces[i - 1].key === "of" && beside(i - 1) ? 2 : 1;
      if (beside(i) && VAGUE.has(pieces[i - back]?.key) && !(out.at(-1)?.end > pieces[i - back].start)) {
        vague = pieces[i - back - 1]?.number?.kind === "article" && beside(i - back) ? back + 1 : back;
        if (from > i) from = i;
      }
    }
    // "401k 500 dollars": the 500 is an ordinary number.
    if (to > from && !vague && pieces[from].number.kind === "digits" && !startsAmount(pieces, from, beside)) from = to;
    if (to > from && grandThing(pieces, from, to, beside(to))) from = to;
    const run = pieces.slice(from, to);
    const at = (vague ? pieces[from - vague] : run[0])?.start ?? 0;
    const lead = run.length ? text.slice(Math.max(0, at - 8), at).match(LEAD)?.[0] || "" : "";
    const multiplied = run.some(({ number }) => !["hundred", "scale", "and", "point"].includes(number.kind));
    const scaled = run.some((one) => isScale(one.number)) && (multiplied || vague || (aboutMoney && !run[0].number.plural));
    if (run.length && (scaled || money || lead)) {
      const minus = !lead && run[0].number.kind === "digits" && /(?<![\p{N}⟧])-$/u.test(text.slice(Math.max(0, at - 2), at));
      const closed = Boolean(money);
      const [a, b] = [from, to];
      out.push({
        start: at - lead.length - (minus ? 1 : 0),
        end: money ? pieces[to].end : run.at(-1).end,
        english: run.every((one) => ["en", undefined].includes(one.number.lang)),
        lead,
        money: money ? pieces[to].raw : "",
        value: () => {
          if (vague || money === "small" || doubtful(text, pieces, a, b, { lead, closed, keeps, edit })) return null;
          const value = valueOf(run, closed);
          return value === null ? null : minus ? -value : value;
        },
      });
      // "fifty to sixty thousand": the first half is part of it.
      const [link, start] = [pieces[from - 1], pieces[from - 2]];
      if (scaled && !vague && link && ["unit", "digits"].includes(start?.number?.kind) && !(edit && link.key === "to") && RANGE.has(link.key) && beside(from) && beside(from - 1) && !(out.at(-2)?.end >= start.end)) {
        out.splice(-1, 0, { start: start.start, end: start.end, english: start.number.lang !== undefined && start.number.lang === "en", lead: "", money: "", value: () => null });
      }
    }
    i = money ? to + 1 : to;
  }
  return out;
}

/** Numbers said in words that were left as they are, apart from days: "पचास", but not "पच्चीस दिसंबर". */
export function bareNumbersSaid(text) {
  const pieces = piecesOf(text);
  const said = new Set();
  pieces.forEach((one, i) => {
    if (one.number?.kind !== "unit" || one.number.value === null) return;
    if ([pieces[i - 1], pieces[i + 1]].some((beside) => beside && (counts(beside) || isDateWord(beside.key)))) return;
    said.add(one.number.value);
  });
  return said;
}
/** Words that show Hindi or Urdu in English letters, where "bees" and "das" may be numbers. */
const ROMAN_TALK = /(?<![\p{L}])(?:ka|ki|ke|kya|hai|hain|mein|kitn[aei]|kharch\w{0,2}|mer[aei]|hum|humne|maine|ko|aur|rupa?y\w{0,2}|liye|zyada|kaafi|kafi|theek|bas|sirf|kar|agar)(?![\p{L}])/iu;
/** Not slips of a number, though one letter away. Places in a list and vague words say no amount. */
const NO_SLIP = foldedSet("none seen print quarters fourth ninth tenth seventh eighth hundreds thousands millions billions sevens fours fives nines tens eights");
/** Number words run together, or with what follows: "fiftyfive", "fiftydollars", "fiftyish". */
const NUMBER_PART = "(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|(?:thir|four|fif|six|seven|eigh|nine)teen|twenty|thirty|fou?rty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|lakh|crore|grand)";
const RUN_TOGETHER = new RegExp(`^${NUMBER_PART}(?:${NUMBER_PART}{1,6}(?:ish)?|ish|dollars?|bucks|rupees?|quid|pounds?|euros?|rs)$`);
/**
 * Every number left in letters, for whoever has to hide them all: where each run of number words starts and ends, the
 * first and last word, the words beside it, and `value`, null when it could be more than one number.
 * `slips` are words that look like a misspelled number.
 */
export function numbersInLetters(text) {
  const pieces = piecesOf(text), roman = ROMAN_TALK.test(text), runs = [], slips = [];
  const word = (piece) => (piece?.number && piece.number.kind !== "digits" && (roman || !piece.number.weak) ? piece.number : null);
  const beside = (i) => pieces[i] && pieces[i - 1] && GAP.test(text.slice(pieces[i - 1].end, pieces[i].start));
  const linking = ["and", "point", "article"];
  for (let i = 0; i < pieces.length; i += 1) {
    const { key } = pieces[i];
    if (!word(pieces[i])) {
      if (/^[a-z]+$/.test(key) && !pieces[i].number && !NO_SLIP.has(key) && (almostNumber(key, true) || RUN_TOGETHER.test(key))) slips.push({ start: pieces[i].start, end: pieces[i].end });
      continue;
    }
    if (linking.includes(pieces[i].number.kind)) continue;
    let to = i + 1;
    while (beside(to) && word(pieces[to])) to += 1;
    while (linking.includes(pieces[to - 1].number.kind)) to -= 1;
    const from = pieces[i - 1]?.number?.kind === "article" && beside(i) ? i - 1 : i, run = pieces.slice(i, to);
    runs.push({
      start: pieces[from].start, end: run.at(-1).end, count: run.length, first: run[0].number, last: run.at(-1).number, key, before: pieces[from - 1]?.key || "", next: beside(to) ? pieces[to].key : "", article: from < i,
      value: valueOf(run, true), tens: run.map((one) => one.number.value), scaled: run.some((one) => isScale(one.number)), notGrand: beside(to) && NOT_GRAND.has(pieces[to].key), given: GIVE_AFTER.has(pieces[from - 1]?.key),
    });
    i = to - 1;
  }
  return { runs, slips };
}

const RUPEES = /^(?:rup|रुप|रूप|रु|रू|روپ|రూ|ரூ|ರೂ)/u;
/** Stands in a text for an amount that was not clear. */
export const UNCLEAR = "00";
/** The text with amounts said in words as digits: "5 hazaar rupaye" → "5000 rupees", "half a lakh" → "50000". An unclear one becomes 00. */
export function withDigits(text, options) {
  let out = "";
  let at = 0;
  for (const { start, end, english, lead, money, value } of amountsInWords(text, options)) {
    // "five dollars" and "twenty-five" are read by the caller.
    if (start < at) continue;
    let number = value();
    if (number === null && english && !money) {
      const year = yearSaid(text.slice(start, end));
      if (year) number = year;
    }
    let before = text.slice(at, start);
    at = end;
    if (number === null) {
      // Digits beside an unclear amount are part of it: "1/2 lakh", "1 lakh 50".
      before = before.replace(/(?<![\p{L}\p{Nd}.,])(?:\p{Nd}[\p{Nd}.,]{0,30}[¼-¾⅐-⅞]?|[¼-¾⅐-⅞])(?:\s{1,3}\p{Nd}{1,3})?(?:\s{0,3}[-–—~/+*×]\s{0,3}(?:\p{Nd}{1,9}\s{0,3}[-–—~/+*×]\s{0,3})?|\s{0,3})$/u, " ");
      if (/\p{Nd}\/$/u.test(before)) before = before.replace(/\p{Nd}{1,9}\/$/u, " ");
      at += text.slice(end, end + 40).match(/^\s{0,3}[-–—~/+*×]?\s{0,3}\p{Nd}[\p{Nd}.,]{0,30}(?![\p{L}\p{Nd}])/u)?.[0].length ?? 0;
    }
    const word = RUPEES.test(fold(money)) && !english ? "rupees" : money;
    const sign = RUPEES.test(fold(lead.trim())) && !english ? "₹" : lead;
    out += `${before}${number === null && !/\s$/.test(before) && before ? " " : ""}${sign}${number ?? UNCLEAR}${word ? ` ${word}` : ""}`;
  }
  return out + text.slice(at);
}
/** "two thousand twenty six" on its own is most often the year. */
function yearSaid(words) {
  const run = piecesOf(words);
  const sum = run.every((one) => one.number && one.number.kind !== "digits") ? valueOf(run, true) : null;
  return sum !== null && mayBeYear(sum) ? sum : 0;
}

/** "Fifty cents" is not fifty. */
export const hasSmallMoney = (text) => piecesOf(text).some((one) => one.money === "small");
