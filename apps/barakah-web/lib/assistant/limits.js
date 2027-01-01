/**
 * Words that change which figure is asked for: a time before or after something, weekends, the day or the shop that had
 * the most, how many, money into a wallet or out of it. An answer that does not show such a word dealt with is about
 * something else, however true its figure is. Every older step passes through this by way of wordsUsed.js.
 * Pure text work: nothing is looked up, and nothing is sent anywhere.
 */
import { isTypo } from "./typo.js";
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const M = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const at = (word) => MONTHS.findIndex((m) => m.slice(0, 3) === word.toLowerCase().slice(0, 3));
const named = (i) => MONTHS[(i + 12) % 12].slice(0, 3);
/** A month's name in an answer, short or whole. */
const says = (i) => new RegExp(`\\b${named(i)}[a-z]*\\b`, "i");
const LATER = /\b(?:will|would|could|by when|next|if|reach|afford|need|budget|save up|have to|should|due|finish\w*|paid off|clear)\b/i;
const DAY = new RegExp(`\\b(?:\\d{1,2} ${M}|${M} \\d{1,2})\\b(?!\\d)`, "i");
const ROWS = /(?:^|\n)\W*[A-Z][a-z]{2,8} \d{4}\W/;

/** What was said, and whether an answer shows it. `ask` finds the words; `shown` gets the match, the answer and the question. */
const LIMITS = [
  // Words that turn a question round, split it in two or take a part of it. None is ever passed over.
  // Two months or two times set side by side: both have to be there.
  [new RegExp(`\\b${M}(?: 20\\d\\d)?\\b[^.?!]{0,30}\\b(?:next to|beside|alongside|against|versus|vs\\.?|compared? (?:to|with)|and|or)\\b[^.?!]{0,20}\\b${M}\\b`, "i"), (m, said) => (at(m[1]) === at(m[2]) || says(at(m[1])).test(said)) && says(at(m[2])).test(said) || (said.match(new RegExp(ROWS, "g")) || []).length > 1 || new RegExp(`${M}(?: \\d{1,2},?)?(?: 20\\d\\d)? (?:to|until) `, "i").test(said) || /\bsince\b/i.test(said)],
  [/\b(?:versus|vs\.?|side by side|next to|as against|compared (?:to|with))\b/i, (_m, said) => /\b(?:more|less|same|difference|together|higher|lower|than|up|down|vs|versus)\b|[+−-]\d+(?:\.\d+)?%/i.test(said) || (said.match(/^- \*\*/gm) || []).length === 2 && !/\bTotal:/.test(said)],
  // What came in beside what was spent: "Salary: 0" only means it was looked for among the spending.
  [/\b(?:salary|salaries|wages?|income|earnings|pay)\b[^?]{0,40}\b(?:versus|vs\.?|against|and|compared)\b|\b(?:versus|vs\.?|against|compared)\b[^?]{0,40}\b(?:salary|salaries|wages?|income|earnings|pay)\b/i, (_m, said) => !/- \*\*(?:salary|salaries|wages?|income|earnings|pay)[^\n*]*:\*\* [^\d\n]{0,5}0(?![\d.,])/i.test(said)],
  // Two halves of a year: both of them, or it is half an answer.
  [/\bfirst (?:half|six months|6 months)\b[^?]{0,60}\b(?:second|last|other|latter|next) ?(?:half|six months|6 months|one)?\b|\bh1\b[^?]{0,20}\bh2\b/i, (_m, said) => /\bJan\w*(?: 20\d\d)? to Jun/i.test(said) && /\bJul\w*(?: 20\d\d)? to Dec/i.test(said)],
  // Bills are some of what was spent, and a list of everything is not them.
  [/\bbills\b/i, (_m, said) => /\b(?:bills?|fixed|repeat\w*|utilities|due)\b/i.test(said) || !/^(?:Spending, |Your family's spending in|You spent \*\*|In \*\*|[A-Z][a-z]+(?: to [A-Z][a-z]+)? 20\d\d\b[^\n]*:\n)/.test(said)],
  // What came in and what went out: one of them alone is half an answer.
  [/\b(?:came|comes?|coming|money|cash|goes|went) in\b[^.?!]{0,30}\b(?:out|spent|left)\b|\b(?:income|earnings|earned|earn) (?:and|vs|versus|against|&) (?:\w+ ){0,3}(?:spending|spent|spend|expenses|outgoings|costs)\b|\b(?:spending|spent|expenses|outgoings) (?:and|vs|versus|against|&) (?:\w+ ){0,3}(?:income|earnings|earned)\b|\bboth (?:sides|in and out)\b/i, (_m, said) => /\b(?:income|earned|came in|received|money in)\b/i.test(said) && /\b(?:spent|spending|expenses|went out|money out)\b/i.test(said)],
  // "Not", and what is to be left out: an answer that says nothing of it may be the very opposite.
  [/\b(?:(?:did|do|does|have|has|had|was|were|is|are)(?: (?:i|we|it|they|that))? not|(?:did|do|does|have|has|had|was|were|is|are)n'?t) (?=\p{L}+)(?! ?(?:sure|know|understand|include|sign|log))/iu, (_m, said, text) => /\b(?:without|except|everything|other than|apart from|not|never|left|unpaid|due|still|n't|outside|under|over|less|more)\b/i.test(said) || /\b(?:why|can i not|if)\b|^\W*(?:did|do|does|have|has|had|is|are|was|were)(?:n'?t)?\b/i.test(text)],
  [/\b(?:minus|less) (?:the |my |our |any )?(?!expenses?\b|spendings?\b|costs?\b|outgoings\b|than\b|or\b|this\b|last\b|in\b|on\b|money\b|for\b|each\b|a\b|per\b|\d)[a-z]{3,}/i, (m, said, text) => ["expenses", "expense", "spending", "spendings", "costs", "outgoings", "payments"].some((w) => isTypo(m[0].toLowerCase().split(/\s+/).at(-1), w)) || /\b(?:without|except|minus|left out|other than|not counting|net worth|owe)\b/i.test(said) || !/\b(?:minus)\b/i.test(text)],
  // The biggest one, not the sum of them all.
  [/\b(?:biggest|largest|highest|smallest|dearest|cheapest|most expensive) (?:single |one[- ]?off )?(?:expense|purchase|payment|cost|buy|transaction|thing)\b/i, (_m, said) => /\b(?:biggest|largest|highest|most|top|smallest|lowest|least|dearest|cheapest)\b/i.test(said)],
  // A part of something.
  [/\b(?:half|a third|two thirds|a quarter|three quarters|twice|double|triple) (?:of|as|what|the)\b(?! (?:20\d\d|the year|this year|last year|the month|this month|last month|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec))(?! (?:january|february))|\b(?:half|thirds?|quarters?|fifth|tenth) (?:of )?(?:my|our)\b/i, (_m, said) => /\b(?:half|third|fifth|tenth|quarter|twice|double|triple|times)\b|%/i.test(said)],
  [/%|\bper ?cent(?:age)?s?\b|\b(?:what|which) (?:share|proportion|fraction)\b|\bproportion of\b|\bas a (?:share|part|fraction) of\b/i, (_m, said) => /%/.test(said)],
  // What is left of a budget, and how far under or over it.
  [/\b(?:left|remain\w*)\b(?=[^.?!]{0,40}\b(?:budgets?|limits?|allowance)\b)|\b(?:budgets?|limits?|allowance)\b(?=[^.?!]{0,25}\b(?:left|remain\w*)\b)|\b(?:under|over|within|below|above|past) (?:my |our |the )?(?:\w+ )?(?:budgets?|limits?)\b/i, (_m, said) => /\b(?:left|over|under|within|remaining|no budget|not set|spent of)\b/i.test(said) && !/^Budget[^\n]*\n+\*\*[^\n]* a month in all/.test(said)],
  // The month most was saved in is not the month most was spent in.
  [/\b(?:save|saved|saving|savings)\b(?=[^.?!]{0,20}\b(?:most|least|more|less|best|worst)\b)/i, (_m, said) => !/\b(?:highest|lowest) month for (?:expenses|income|investments?)\b/i.test(said)],
  // What was kept is not what was spent.
  [/\b(?:kept|held on to|hold on to|(?:i|we|to) keep)\b(?! (?:track|an eye|up|going|it|them|in (?:mind|touch)|my|our|private|doing|spending|paying))/i, (_m, said, text) => /\b(?:saved|savings|left|kept|put aside|set aside|short|balance|holds?|more than you earned)\b/i.test(said) || !/\b(?:how much|what|did)\b/i.test(text)],
  [/\b(?:on|every|each) (?:mon|tues|wednes|thurs|fri|satur|sun)days?\b(?=.*\b(?:20\d\d|year|month|months|usually)\b)/i, (_m, said) => /\b(?:mon|tues|wednes|thurs|fri|satur|sun)days?\b|couldn't find/i.test(said)],
  // After September is from October. A month named by itself is that month alone.
  [new RegExp(`\\bafter (?:the end of )?${M}\\b(?! \\d{1,2}\\b)`, "i"), (m, said) => /\b(?:after|since)\b/i.test(said) || says(at(m[1]) + 1).test(said)],
  [new RegExp(`\\bbefore ${M}\\b(?! \\d{1,2}\\b)`, "i"), (m, said) => /\b(?:before|until|up to)\b/i.test(said) || says(at(m[1]) - 1).test(said)],
  [new RegExp(`\\bsince (?:the (?:start|beginning|end) of )?${M}\\b`, "i"), (m, said) => /\b(?:since|from|so far|up to)\b/i.test(said) || new RegExp(`\\b${named(at(m[1]))}[a-z]*(?: \\d{1,2},?)?(?: 20\\d\\d)? (?:to|and|–)\\b|\\b\\d{1,2} ${named(at(m[1]))}[a-z]*(?: 20\\d\\d)? to\\b`, "i").test(said) || ROWS.test(said) || (at(m[1]) === 11 && says(11).test(said))],
  [new RegExp(`\\b(?:until|till|up to) (?:the end of )?${M}\\b`, "i"), (m, said) => new RegExp(`\\b(?:until|till|up to|to|through|and|by|before)\\b[^.\\n]{0,24}\\b${named(at(m[1]))}`, "i").test(said) || ROWS.test(said) || (at(m[1]) === 0 && says(0).test(said))],
  [new RegExp(`\\bbetween ${M}(?: 20\\d\\d)? and ${M}\\b`, "i"), (m, said) => says(at(m[1])).test(said) && says(at(m[2])).test(said)],
  [/\b(?:since|before|after|until|till) (?:the )?(?:summer|winter|autumn|spring|ramadan|eid)\b/i, (_m, said) => /\b(?:since|before|after|until|from|to)\b/i.test(said) && /\d/.test(said)],
  // A run of days, and never the whole month they are in.
  [new RegExp(`\\b(?:after|before|since|until|till|between|from) (?:the )?(?:\\d{1,2}(?:st|nd|rd|th)?(?: (?:and|to|-) (?:the )?\\d{1,2}(?:st|nd|rd|th)?)? (?:of )?${M}|${M} \\d{1,2}\\b(?!\\d))`, "i"), (_m, said) => DAY.test(said) || /\d{1,2} to \d{1,2}/.test(said)],
  [/\b(?:first|last|second|third) (?:week|days|weekend|fortnight|half) of (?!the year|this year|last year|20)/i, (_m, said) => DAY.test(said) || /\d{1,2} to \d{1,2}/.test(said)],
  [/\b(?:weekends?|weekdays?)\b/i, (_m, said, text) => /\b(?:weekend|weekday|saturday|sunday|sat\b.*\bsun\b)/i.test(said) || (/\b(?:last|this) weekend\b/i.test(text) && (DAY.test(said) || /\d{1,2} to \d{1,2}/.test(said)))],
  // The kind of answer: a day, a month, a shop, a count.
  [/\b(?:which|what) (?:day|date)s?\b(?! (?:is it|is today|today))|\bwhat day (?:of|in)\b/i, (_m, said, text) => DAY.test(said) || /\b\d{1,2}(?:st|nd|rd|th)\b/i.test(said) || (/\b(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(said) && !new RegExp(`\\b(?:of|in|this|last) (?:${M}|month|year|20\\d\\d)\\b`, "i").test(text.replace(/\bof the week\b/gi, "")))],
  [/\b(?:which|what(?:'s| is| was)?(?: the| my| our)?)(?: \w+){0,2} month\b(?=.*\b(?:most|least|highest|lowest|biggest|smallest|dearest|cheapest|priciest|expensive|best|worst|more)\b)|\b(?:priciest|dearest|cheapest|biggest|worst|best|highest|lowest|most expensive) month\b/i, (_m, said) => /\b(?:most|least|highest|lowest|biggest|smallest|best|worst|dearest|cheapest)\b/i.test(said) && new RegExp(`\\b${M}\\b`, "i").test(said)],
  [/\b(?:which|what) (?:shop|store|restaurant|cafe|café|supermarket|market|merchant|takeaway)s?\b/i, (_m, said) => /\b(?:most|least|biggest|top|names on|times?|visits?|nothing)\b/i.test(said)],
  [/\bhow (?:many times|often)\b|\bnumber of (?:times|visits|trips|orders)\b|\bhow many (?:\w+ )?(?:visits|trips|orders|payments|transactions|purchases)\b/i, (_m, said) => /\b(?:times?|once|twice|transactions?|payments?|purchases?|visits?|every|each|of \d+ months|\d+ in all|\d+ of)\b/i.test(said)],
  [/\bfirst (?:time|ever)\b|\bwhen did (?:i|we) first\b/i, (_m, said) => /\b(?:first|earliest)\b/i.test(said)],
  [/\b(?:going|gone|go|went|come|came|creeping|crept) (?:up or down|up|down)\b|\b(?:up|down|higher|lower|cheaper|dearer)\b(?= (?:on|than|since|after|from|compared|this|last)\b)|\b(?:is|are|was|has|have|did)\b.*\b(?:up or down|rising|falling|higher|lower)\b/i, (_m, said, text) => /\b(?:up|down|more|less|higher|lower|rose|fell|same|difference|about the same|grew|growth|gained?)\b|[+−]\S*%/i.test(said) || (/\b(?:was|were|am|are) (?:i|we) up or down\b/i.test(text) && /\b(?:saved|left|kept|short|over)\b/i.test(said))],
  [/\b(?:normal|usual|average|typical|ordinary) (?:week|day)\b|\b(?:a|per|each|every) (?:week|day)\b(?! (?:i|we|before|after|off))/i, (m, said) => new RegExp(`\\b${/week/i.test(m[0]) ? "week" : "day|daily"}`, "i").test(said)],
  [/\b(?:average|mean) month(?:ly)?\b|\bmonthly average\b/i, (_m, said, text) => /\b(?:average|a month|each month|per month|monthly)\b/i.test(said) || new RegExp(`\\b(?:in|for|this|last) (?:${M}\\b|month\\b)`, "i").test(text)],
  [/\b(?:average|usual|typical) (?:[\p{L}']+ ){0,2}price\b|\b(?:average|usual|typical) (?:restaurant|caf[eé]|coffee|takeaway|food) (?:bill|meal)\b/iu, (_m, said) => /\b(?:trips?|visits?|times?|each)\b/i.test(said)],
  [/\bper (?:trip|visit|meal|basket|time)\b|\b(?:average|usual|typical) (?:[\p{L}']+ ){0,3}(?:trip|visit|basket|shop)\b/iu, (_m, said) => /\b(?:trips?|visits?|times?|transactions?|each)\b/i.test(said)],
  // "How much of our money went on fuel" asks for an amount. "How much of my money goes to Ibu" asks for a part.
  [/\bhow much of (?:my|our) money (?:goes|is going|is spent)\b/i, (_m, said) => /%|\bshare\b/.test(said)],
  [/\bhow much of (?:my|our) (?:wages?|salary|income|pay|earnings|spending)\b(?=.*\b(?:goes?|go|went|is|on|to)\b)/i, (_m, said) => /%|\bshare\b/.test(said)],
  [/\b(?:last|latest|(?:most )?recent) (?:\d{1,2}|two|three|four|five|ten) (?!(?:days?|weeks?|months?|years?|quarters?|weekends?|m\w*n\w*h\w*|w\w*k\w*|y\w*r\w*)\b)/i, (_m, said) => DAY.test(said)],
  // How much would be good to give or put aside: a list of what was given is no answer to it.
  [/\b(?:good|sensible|reasonable|fair|right|decent|healthy|suitable) amount\b|\bhow much is (?:\w+ )?(?:reasonable|sensible|right|fair|enough)\b/i, (_m, said) => /\b(?:usually|usual|suggest|could|would|about|budget|left|depends|no set|yours to|aim)\b/i.test(said) && !/, by month:/.test(said)],
  // Tips at restaurants are not restaurants.
  [/\b(?:on|in|for|of) tips\b|\btips? (?:at|in|for|given|left|paid|when)\b(?! (?:sav|cut|spend|budget|invest|me\b|us\b|help|reduc))|\btips? to (?:the|a|my|our|waiters?|staff|drivers?)\b|\b(?:much|many) (?:\w+ ){0,3}tip(?:s|ped)?\b/i, (_m, said) => /\btip(?:s|ped)?\b/i.test(said)],
  // Money into a wallet, or both ways, is not what it holds and not what was paid with it.
  [/\b(?:came|come|comes|coming|gone|went|goes|paid|put|money|moved|sent)(?: \w+)? into\b|\bmoney in\b(?=\W*$| (?:and|to|this|last|during|since|from|for|over|each|every|per|in|on|by|today|yesterday|\d))/i, (_m, said) => /\b(?:there is nothing|came in|comes in|came into|put into|put in|paid in|moved|into|received|income|earned|sent|paid off|set aside|saved|in and|invest\w*|transactions?)\b/i.test(said) || /\bspent\b(?![^.\n]*\b(?:from|with|using) )[^.\n]* on\b|\b(?:savings|spending) in \*\*/i.test(said)],
  [/\bin and out\b|\bout and in\b/i, (_m, said) => /\bin\b[^.\n]*\bout\b|\bearned\b[^.\n]*\bspent\b|\bincome\b/i.test(said)],
];
const HOW = /^\W*(?:(?:hi|hey|ok|so|and|please)\W+)*(?:how (?:do|can|could|should|would|does) (?:i|we|you|one)|where (?:do|can) (?:i|we)|can (?:i|we)|is there)\b/i;

/**
 * The words of a question that limit its figure and are not shown in the answer, or "".
 * @param {string} question
 * @param {string} answer
 */
export function limitMissed(question, answer) {
  const text = String(question || "").replace(/[’]/g, "'"), said = String(answer || "").replace(/```[\s\S]*?```/g, " ");
  if (HOW.test(text) && !/\bspen[dt]\b/i.test(text)) return "";
  for (const [ask, shown] of LIMITS) {
    const m = text.match(ask);
    if (m && !(/^(?:until|till|before|after)\b/i.test(m[0]) && LATER.test(text)) && !shown(m, said, text)) return m[0].trim();
  }
  return "";
}
/** True for words this file finds, so that an honest reply can say which part was not worked out. */
export const isLimit = (words) => LIMITS.some(([ask]) => ask.test(String(words || "")) || /^(?:how much of|how much is)\b/i.test(String(words || "")));
