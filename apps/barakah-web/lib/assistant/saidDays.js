/**
 * A day said by its name: Eid al-Fitr, Christmas Eve, the first day of Ramadan. One that has a known date gets it, the
 * Islamic ones from the same Umm al-Qura calendar as everywhere else in the app. Any other is asked about, never today.
 */
import { addDays, partsOf } from "../../src/daily/day.js";
import { dayIn } from "./changeSaid.js";
import { ask, dayName, quoted } from "./cardTools.js";

const hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { month: "numeric", day: "numeric", timeZone: "UTC" });
const islamic = (day) => Object.fromEntries(hijri.formatToParts(new Date(`${day}T00:00:00Z`)).map((p) => [p.type, parseInt(p.value, 10)]));
/** The latest day on or before `today` that fits. */
function latest(today, fits) {
  for (let i = 0; i < 400; i += 1) { const day = addDays(today, -i); if (fits(day)) return day; }
  return "";
}
const moon = (month, date) => (today) => latest(today, (d) => { const h = islamic(d); return h.month === month && h.day === date; });
const fixed = (month, date) => (today) => latest(today, (d) => { const [, m, n] = partsOf(d); return m === month && n === date; });
const before = (find) => (today) => addDays(find(addDays(today, 1)), -1);

const FITR = moon(10, 1), ADHA = moon(12, 10);
const FITR_SAID = String.raw`e(?:i|e)d[\s-]*(?:al|ul|el)?[\s-]*fitr|(?:small|little|sweet|choti|chhoti|meethi) eid|eid after ramadan|idul ?fitri|aidilfitri|lebaran|ramazan bayram\p{L}*|[sş]eker bayram\p{L}*|عيد الفطر|عید الفطر|छोटी ईद|मीठी ईद`;
const ADHA_SAID = String.raw`e(?:i|e)d[\s-]*(?:al|ul|el)?[\s-]*a(?:dh|zh|d|z)a|(?:big|large|bari|badi|bakra|bakr|qurbani) eid|idul ?adha|aidiladha|kurban bayram\p{L}*|عيد الأضحى|عيد الاضحى|عید الاضحی|बकरीद|बड़ी ईद`;
const CHRISTMAS = "christmas|xmas|no[eë]l|navidad|weihnachten|natal|natale|kerst";
/** What a day is called, and how its date is found. A longer name stands before a shorter one inside it. */
const NAMED = [
  [`(?:${FITR_SAID})`, FITR, true], [`(?:${ADHA_SAID})`, ADHA, true],
  [String.raw`(?:the )?(?:first|1st)(?: day)? of ramad[ah]a?n`, moon(9, 1), true], [String.raw`(?:the )?(\d{1,2})(?:st|nd|rd|th)?(?: day)?(?: of)? ramad[ah]a?n`, null, true],
  [String.raw`(?:the )?(?:day of )?ashura(?:'?\s?day)?|عاشوراء`, moon(1, 10), true], [String.raw`(?:the )?(?:day of )?arafah?(?: day)?|يوم عرفة`, moon(12, 9), true],
  [String.raw`(?:the )?(?:islamic|hijri|muslim) new year(?:'?s)?(?: day)?`, moon(1, 1), true],
  [`(?:${CHRISTMAS})(?:'s)? eve|nochebuena|heiligabend|r[eé]veillon de no[eë]l`, fixed(12, 24), true], [`(?:${CHRISTMAS})(?: day| morning)`, fixed(12, 25), true], [`(?:${CHRISTMAS})`, fixed(12, 25), false],
  [String.raw`boxing day|st\.? stephen'?s day`, fixed(12, 26), true], [String.raw`new year'?s? eve|nochevieja|silvester|hogmanay|nye`, fixed(12, 31), true], [String.raw`new year'?s?(?: day)?|neujahr`, fixed(1, 1), true],
  [String.raw`(?:st\.? )?valentine'?s?(?: day)?`, fixed(2, 14), false], [String.raw`halloween`, fixed(10, 31), false], [String.raw`(?:bonfire|guy fawkes)(?:'s)? night`, fixed(11, 5), true], [String.raw`(?:st\.? )?patrick'?s day`, fixed(3, 17), true],
];
/** Days that move, differ by country, or are this person's own: only they know the date. */
const ASKED = String.raw`good friday|maundy thursday|easter(?: (?:sunday|monday|saturday|weekend|day))?|ash wednesday|shrove tuesday|pancake (?:day|tuesday)|black friday|cyber monday|(?:mother|father|parent|grandparent|teacher|women|children|veteran|president|king|queen)s?'?s? day|thanksgiving(?: day)?|diwali|deepavali|holi|vesak|navratri|dussehra|raksha bandhan|nowruz|norouz|(?:lunar|chinese) new year|hanukkah|chanukah|passover|yom kippur|rosh hashanah|(?:\p{L}+ )?bank holiday(?: \p{L}+)?|pay ?day|(?:republic|independence|victory|liberation|national|labou?r|memorial|columbus|australia|canada|anzac|remembrance|founding|flag|youth|unity|democracy|heritage|freedom|workers'?|election|wedding|graduation|sports|market|moving) day|(?:my|our|his|her|their|\p{L}+'s) (?:\p{L}+ )?(?:birthday|anniversary|wedding|graduation)|mawlid|milad|laylat al[- ]qadr|shab[- ]e[- ]\p{L}+|chaa?nd raat|jumm?ua?h|hari raya(?: \p{L}+)?|raya|bayram\p{L}*|e(?:i|e)d|e(?:i|e)d day|عيد|عید|ईद|ramad[ah]a?n|ramazan|puasa|pfingsten|ostern|p[aâ]ques|pascua`;
const LEAD = String.raw`(?:(?:back )?(?:on|at|over|during|since|around|in)\s+)`, L = String.raw`(?<![\p{L}\p{N}])`, R = String.raw`(?![\p{L}\p{N}])`;
const SUFFIX = /^\s+(?:day|eve|night|morning|evening|afternoon)(?![\p{L}])/iu;
/** What an occasion is named for, and no day: "Eid clothes", "a Christmas tree", "birthday cake". */
const NEXT_THING = /^\s+(?:\p{L}+\s+)?(?:trip|pass|care|nursery|school|gifts?|presents?|clothes|outfits?|dress(?:es)?|trees?|cards?|lights|cakes?|sweets|dinner|lunch|food|shopping|decorations?|part(?:y|ies)|flowers|deals?|sales?|money|eidi|dates|costumes?)(?![\p{L}])/iu;
const COUNTED = new RegExp(String.raw`${L}(?:(?:the )?(?:first|second|third|fourth|last|other|\d{1,2}(?:st|nd|rd|th)) )?(?:(?:sun|mon|tues|wednes|thurs|fri|satur)day|weekend|week|(?:\p{L}+|\d+) (?:days|nights|weeks)|last day|last night) (?:of|in|before|after) (?:the )?(?:${FITR_SAID}|${ADHA_SAID}|${CHRISTMAS}|e(?:i|e)d|ramad[ah]a?n|easter|diwali|new year\p{L}*|hajj|hanukkah|thanksgiving)${R}`, "iu");
/** What is asked when a day was named and its date is not known. */
export const whichDay = (said, today, choices = []) => ask(`Which day was it? I don't know the date of ${quoted(said)}, so I haven't made a card. Say it again with the date, such as “yesterday” or “on ${dayName(today)}”.`, choices);

/**
 * @param {string} text
 * @param {string} today
 * @returns {{ text: string, day?: string } | { ask: string, choices: string[], days?: string[] }} the text with the date in place of the name, or the question
 */
export function namedDays(text, today) {
  // "The last Friday of Ramadan", "two days after Eid": a day that is counted from another one.
  const counted = text.match(COUNTED);
  if (counted && !dayIn(text.replace(counted[0], " "), today).day) return whichDay(counted[0], today);
  for (const [name, find, sure] of NAMED) {
    for (const eve of [true, false]) {
      const m = text.match(new RegExp(`${L}(${LEAD}|(?:for|the) )?(?:the\\s+)?(${eve ? "(?:the )?(?:day|night) before |" : ""}${eve ? "" : "(?:)"})(${name})${R}`, "iu"));
      if (!m || (eve && !m[2])) continue;
      const after = text.slice(m.index + m[0].length), on = new RegExp(`^${LEAD}$`, "iu").test(m[1] || ""), suffix = after.match(SUFFIX)?.[0] || "";
      // "For Eid" says what it was for, and "Eid clothes" what it was. "On Eid", and a name that is always a day, say when.
      if (!on && !suffix && (/^for/i.test(m[1] || "") || NEXT_THING.test(after) || !sure)) continue;
      if (on && NEXT_THING.test(after) && !suffix) continue;
      const rest = `${text.slice(0, m.index)} ${text.slice(m.index + m[0].length + suffix.length)}`;
      // A day that was said as well is the day.
      if (dayIn(rest, today).day) continue;
      if (/^(?:over|during|since|around|in)\s/i.test(m[1] || "") && !/\beve\b|night/i.test(m[0])) return whichDay(m[0], today);
      const nth = find ? 0 : Number(m[4]), known = find || (nth >= 1 && nth <= 30 ? moon(9, nth) : null), day = known ? (m[2] || /\beve\b/i.test(suffix) ? before(known) : known)(today) : "";
      return day ? { text: `${rest.replace(/\s+/g, " ").trim()} on ${dayName(day)}`, day } : whichDay(m[0], today);
    }
  }
  const m = text.match(new RegExp(`${L}(${LEAD}|for )?(?:the\\s+)?(?:(?:day|night) (?:before|after) )?(${ASKED})${R}`, "iu"));
  if (!m) return { text };
  const after = text.slice(m.index + m[0].length), on = new RegExp(`^${LEAD}$`, "iu").test(m[1] || ""), named = /(?:day|eve|night)$|(?:mon|tues|wednes|thurs|fri|satur|sun)day/i.test(m[2]) && !/birthday$/i.test(m[2]), rest = `${text.slice(0, m.index)} ${after}`;
  // "In Ramadan" and "on Jummah" are days too, but "for his birthday" and "Eid sweets" are not.
  if (/^(?:jumm?ua?h)$/i.test(m[2]) && !on) return { text };
  if ((!on && !named && !(/^bayram\p{L}*[dt][ae]$/iu.test(m[2]))) || (NEXT_THING.test(after) && !named) || dayIn(rest, today).day) return { text };
  if (/^e(?:i|e)d(?: day)?$|^عيد$|^عید$|^ईद$|^raya$|^bayram/iu.test(m[2])) {
    const [a, b] = [FITR(today), ADHA(today)];
    return { ...ask(`Which Eid was it: Eid al-Fitr, ${dayName(a)}, or Eid al-Adha, ${dayName(b)}? Say it again with the date.`), days: [a, b], rest };
  }
  return whichDay(m[2], today);
}

/** A day that was said and is still there when every known day has been read: "on the second day", "that Tuesday week". */
const DAYISH = /(?<![\p{L}\p{N}])(?:(?:on|at|during) (?:the |that |our |my )?(?:\p{L}[\p{L}']* ){0,2}(?:day|eve)|\p{L}+'s (?:day|eve))(?![\p{L}])(?!\s+(?:trip|out|pass|care|nursery|school|centre|center|spa|bag|rate|off|job|return|ticket))/iu;
export const dayLeft = (text) => text.match(DAYISH)?.[0] || "";
