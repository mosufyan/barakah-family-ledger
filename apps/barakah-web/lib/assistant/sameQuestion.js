/**
 * One question can be put in many ways. These steps turn the usual ones into the wording the rest of the
 * assistant reads, before anything is worked out. Questions only: what someone wants changed keeps its own words.
 */
import { putRight, toldPlainly } from "./toldChange.js";
import { MONTH_NAMES } from "./insights.js";

const SHORT = MONTH_NAMES.map((m) => m.slice(0, 3).toLowerCase());
const MONTHS = MONTH_NAMES.join("|");
const HELLO = /^\W*(?:(?:hi+|hey+|hello|salaa?ms?|as+alaa?mu?\s*['’]?\s*alaikum|good (?:morning|afternoon|evening)|ok(?:ay)?|so(?! far\b)|um+|uh+|well|right|please|barakah|quick question|one (?:more )?(?:thing|question)|just (?:wondering|curious)|by the way)\b(?:\s+(?:there|barakah|so))?\s*[,.:!-]*\s+)+(?=\S)/i;
const THANKS = /[\s,.]*\b(?:please|thanks(?: a lot)?|thank you|roughly|approximately|if you can|for me please)\s*([?.!]*)\s*$/i;

/** "Hey, how much did I spend? Thanks" is "how much did I spend?". A greeting alone stays one. */
export function withoutGreeting(message) {
  let text = String(message || "").trim();
  const rest = text.replace(HELLO, "").trim();
  if (rest.split(/\s+/).length > 1 && !/^(?:how are (?:you|things)|how'?s it going|there)\b/i.test(rest)) text = rest;
  for (let i = 0; i < 2; i += 1) {
    const cut = text.replace(THANKS, "$1").trim();
    if (cut.split(/\s+/).length > 1) text = cut;
  }
  return text.replace(/^(?:(?:can|could|would|will) you (?:please )?(?:tell|show) me|(?:please )?tell me|i(?:'d| would)? (?:want|like) to know|do you know)\s+(?=(?:how|what|which|when|where|who|if|my|our)\b)/i, "");
}

// ——— Typing mistakes ———
const WORDS = ["spending", "spend", "spent", "expenses", "expense", "income", "earned", "savings", "budget", "compare", "versus", "groceries", "restaurants", "electricity", "suggest", "predict", "forecast", "investments", "category", "percent", "percentage", "average", "between", "biggest", "highest", "lowest", "transactions", "subscriptions", "month", "months", "much", "balance", "invest", "invested", "analyse", "analyze", "finances", "between", ...MONTH_NAMES.map((m) => m.toLowerCase()).filter((m) => m.length > 4)];
const KNOWN = new Set([...WORDS, "speed", "spell", "spelt", "mouth", "costa", "coast", "marsh", "larch", "april's", "suggested", "suggests", "budgets", "averages", "months'", "incomes", "compared", "compares", "forecasts", "predicts", "electric", "categories", "invest", "invested", "investment", "saving", "upend", "much", "such", "munch", "month's", "restaurant", "subscription", "transaction", "grocery", "percents", "learned", "earner", "moths", "learnt", "suspend", "spends", "gross"]);
/** Whether two words differ by one letter added, left out, changed, or by two neighbours swapped. */
function near(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i += 1;
  const [x, y] = [a.slice(i), b.slice(i)];
  return x.slice(1) === y.slice(1) || x.slice(1) === y || x === y.slice(1) || (x[0] === y[1] && x[1] === y[0] && x.slice(2) === y.slice(2));
}
/** Short words with one letter lost or two swapped: "lst", "mch", "eanr". A real word is never touched. */
const REAL = new Set("lat cot cots cos sped moth sent ear eat sae sav yea wee pay mont ean yar yer eran wek cst earn aern spet spen".split(" "));
const SLIPS = new Map(["last", "much", "month", "months", "spend", "spent", "earn", "year", "week", "save", "cost", "average"].flatMap((w) => [...w].flatMap((_, i) => [
  i > 0 && i < w.length - 1 ? w.slice(0, i) + w.slice(i + 1) : "", i < w.length - 1 ? w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2) : "",
]).filter((x) => x && x !== w && !REAL.has(x)).map((x) => [x, w])));
const swapped = (a, b) => a.length === b.length && [...a].sort().join("") === [...b].sort().join("");
export function spelt(text) {
  return text.replace(/\bexpen[cs]e?ces?\b|\bexpences?\b/gi, (w) => (/s$/i.test(w) ? "expenses" : "expense")).replace(/\bspending'?s\b/gi, "spending").replace(/\bhav\b/gi, "have").replace(/\binvesments?\b/gi, "investments").replace(/\bbugdet\b|\bbudjet\b/gi, "budget").replace(/\bcompair\b/gi, "compare")
    .replace(/(?<![\p{L}\d.@'])\p{L}{3,14}(?![\p{L}\d@'])/gu, (word) => {
      const w = word.toLowerCase();
      if (KNOWN.has(w)) return word;
      if (SLIPS.has(w)) return SLIPS.get(w);
      if (w.length < 4) return word;
      const fits = WORDS.filter((x) => x[0] === w[0] && (w.length > 4 && x.length > 4 ? near(w, x) : swapped(w, x) && near(w, x)));
      return fits.length ? (/^[a-z]+$/.test(fits[0]) && SHORT.includes(fits[0].slice(0, 3)) && MONTH_NAMES.some((m) => m.toLowerCase() === fits[0]) ? fits[0][0].toUpperCase() + fits[0].slice(1) : fits[0]) : word;
    });
}

// ——— Times ———
const COUNTS = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const MONTH_YEAR = `(?:${MONTHS})(?:,?\\s+20\\d\\d)?`;
const DATE = `(?:(?:${MONTHS})\\s+\\d{1,2}(?:st|nd|rd|th)?|\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?:${MONTHS}))`;
/** Every time the way it is read elsewhere. "Between April and July" is all of April to July. */
function timed(text, today) {
  const year = Number(today.slice(0, 4));
  return text
    .replace(new RegExp(`\\b(${SHORT.filter((m) => m !== "may").join("|")}|sept)\\b\\.?(?=,?\\s+(?:20\\d\\d|\\d{1,2}(?:st|nd|rd|th)?\\b))|(?<=\\b(?:in|to|from|and|than|since|for|vs|versus|against|until|till|of|on|\\d|st|nd|rd|th)\\s)(${SHORT.filter((m) => m !== "may").join("|")}|sept)\\b\\.?`, "gi"), (all) => MONTH_NAMES[SHORT.indexOf(all.slice(0, 3).toLowerCase())])
    .replace(new RegExp(`\\b(?:between|from)\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:and|to)\\s+(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${MONTHS})(?:,?\\s+(20\\d\\d))?`, "gi"), (_, a, b, m, y) => `from ${a} ${m}${y ? ` ${y}` : ""} to ${b} ${m}${y ? ` ${y}` : ""}`)
    .replace(/\b(on|for) power\b/gi, "$1 electricity")
    .replace(/\b(?:in\s+|during\s+|for\s+)?(?:the )?year before last\b/gi, `in ${year - 2}`)
    .replace(/\b(?:in |during |for )?(?:this year so far|so far this year|the year so far|this year to date|year to date)\b/gi, "this year")
    .replace(new RegExp(`\\b(${COUNTS.join("|")})(?=[\\s-]+(?:years?|months?|weeks?)\\b)(?!\\s+months?\\s+of\\b)`, "gi"), (n) => String(COUNTS.indexOf(n.toLowerCase()) + 1))
    .replace(new RegExp(`(?<!\\b(?:difference|compar\\w*|changed?)\\b.{0,40})\\bbetween\\s+(${MONTH_YEAR})\\s+(?:and|to)\\s+(${MONTH_YEAR})(?!\\s+\\d)`, "gi"), (_, a, b) => `from ${a} to ${b}`)
    .replace(new RegExp(`\\b(from|between)\\s+(${DATE})\\s+(?:to|and|until|till)\\s+(${DATE}),?\\s+(20\\d\\d)\\b`, "gi"), (_, lead, a, b, y) => `from ${a} ${y} to ${b} ${y}`);
}
const PERIOD = new RegExp(`\\b(?:(?:in|for|during|over|within|on|through(?:out)?)\\s+)?(?:from (?:${DATE},?\\s+20\\d\\d|${MONTH_YEAR}) to (?:${DATE},?\\s+20\\d\\d|${MONTH_YEAR})|since (?:the (?:start|beginning) of )?(?:${DATE}(?:,?\\s+20\\d\\d)?|${MONTH_YEAR}|20\\d\\d|last (?:month|year))|(?:the )?(?:last|past|previous) \\d{1,3} (?:days?|weeks?|months?|years?)|(?:this|the last|last|the previous|the past|the current|previous|current) (?:month|year|week)|today|(?:the )?day before yesterday|yesterday|${DATE}(?:,?\\s+20\\d\\d)?|(?:in|for|during|of) (?:${MONTH_YEAR}|20\\d\\d))(?:'s)?(?![\\p{L}\\d])`, "giu");

// ——— What is asked ———
/** Words that say which sum is meant, so they are never the thing money was spent on. */
const SUMS = /^(?:all |total |overall |own |usual |monthly |yearly |whole |entire )*(?:money|spending|spend|expenses?|outgoings?|costs?|income|salary|earnings?|pay|savings?|net worth|worth|balance|budget|zakat|debts?|investments?|loans?|rate|exchange rate|biggest|largest|highest|lowest|average|most|top|last|latest|first|goal|share|percent\w*|usual|total|purchases?|payments?|monthly|daily|weekly|yearly|annual|family\S*|household\S*|money)\b/i;
const mine = (us) => (us ? { my: "our", did: "did we", our: "our family's" } : { my: "my", did: "did I", our: "my" });

/** The question without its time, in plainer words, or "" when it is plain enough already. */
function said(core) {
  const text = core.replace(/\s+/g, " ").replace(/\s+([?.!,])/g, "$1").replace(/^[\s,]+|[\s,?.!]+$/g, "").trim();
  const us = /\b(?:we|our)\b|(?<!\bthe )\bus\b|\b(?:the|whole|entire|my) (?:family|household)\b|\bhousehold\b/i.test(text);
  const { did, my } = mine(us);
  // Zakat that was paid is spending. What is due is not.
  const paid = /\b(?:expenses? for|as (?:an )?expenses?|spen[dt])\b|^(?:sum up|add up|total(?: up)?|count)\b|\bcost (?:me|us)\b/i.test(text);
  const on = (what) => {
    const thing = what.trim().replace(/^(?:my|our|the|all|total)\s+/i, "").replace(/\s+(?:costs?|spending|expenses?|payments?|bills?)$/i, (w) => (/bill/i.test(w) ? w : "")).replace(/[,\s]+$/, "");
    if (paid && /^(?:zakat|charity)$/i.test(thing)) return thing;
    return !thing || SUMS.test(thing) || thing.split(" ").length > 5 ? "" : thing;
  };
  let m;
  const spent = `how much ${did} spend`;
  if (/^(?:how much|what) (?:money )?(?:went|has gone|goes|have gone) out(?: (?:of|from) (?:my|our) (?:wallets?|accounts?|pockets?)| for (?:the|our|my) (?:whole |entire )?(?:family|household))?$/i.test(text)) return spent;
  if (/^(?:what (?:did|do|have) |how much (?:did|do) )?(?:all )?(?:of )?(?:my|our) (?:total )?(?:purchases|costs|outgoings|spending|bills) (?:come to|cost|add up to|amount to)(?: in total)?$/i.test(text) || /^(?:all |the total of )?(?:my|our) (?:total )?(?:purchases|costs|outgoings)$/i.test(text)) return spent;
  if (/^how much (?:money )?(?:came|has come|come|comes) in(?:to)?(?: (?:my|our) (?:wallets?|accounts?|pockets?))?$/i.test(text)) return `how much ${did} earn`;
  if (/^(?:what (?:is|was) )?(?:my|our) (?:income|earnings) (?:minus|less|after) (?:my |our )?(?:expenses|spending|costs)$/i.test(text) || /^(?:was|am|were|are) (?:i|we) up or down(?:,? (?:and )?by how much)?$/i.test(text) || /^(?:how much|what) (?:money )?(?:did|have) (?:i|we|(?:our|my) (?:family|household)) (?:keep|kept|have left(?: over)?)$/i.test(text) || /^(?:did|have) (?:i|we) saved? (?:anything|any money)(?:[,.?]* how much)?$/i.test(text)) return `how much ${did} save`;
  if (/^(?:what|how much) (?:share|part|portion|fraction|percent\w*)? ?of (?:my|our) (?:income|salary|earnings) (?:did|do|have) (?:i|we) (?:keep|kept|save|saved)(?:,? in percent)?$/i.test(text)) return `what was ${my} savings rate`;
  if ((m = text.match(/^(.+?) as (?:a |the )?(?:percent\w*|share|part|fraction|proportion) of (?:my|our) (?:total )?(spending|expenses|income|salary|earnings)(?:,? in percent)?$/i)) && on(m[1])) return `what percentage of ${my} ${m[2]} was ${on(m[1])}`;
  if ((m = text.match(/^(?:in|on) (?:which|what) month (?:was|were) (?:my|our) (.+?) (?:spending|costs?|expenses?)? ?(?:the )?(highest|lowest|biggest|smallest)$/i) || text.match(/^(?:what|which) (?:was|is) (?:my|our) (?:(most expensive|cheapest)) month for (.+)$/i)?.map((x, i, all) => (i === 1 ? all[2] : i === 2 ? (/cheap/i.test(all[1]) ? "lowest" : "highest") : x))) && on(m[1])) return `which month ${did} spend the ${/low|small/i.test(m[2]) ? "least" : "most"} on ${on(m[1])}`;
  if ((m = text.match(/^(?:what (?:was|is) )?(?:my|our) (highest|lowest|biggest|smallest|cheapest|most expensive) (.+?)(?: spending| expenses?)? month$/i)) && on(m[2])) return `which month ${did} spend the ${/low|small|cheap/i.test(m[1]) ? "least" : "most"} on ${on(m[2])}`;
  if ((m = text.match(/^(?:show (?:me )?)?the month (?:i|we) spent (?:the )?(most|least)$/i))) return `which month ${did} spend the ${m[1]}`;
  if ((m = text.match(/^(?:what|which) month (?:cost (?:me|us) the (most|least)|(?:did (?:i|we) )?(?:spen[dt]) the (most|least)) (?:for|on) (.+)$/i)) && on(m[3])) return `which month ${did} spend the ${m[1] || m[2]} on ${on(m[3])}`;
  if (/^(?:what (?:is|was)|which (?:is|was)|show(?: me)?) (?:my|our) (?:biggest|largest|highest|top|main) (?:spending |expense )?category$/i.test(text)) return `what ${did} spend the most on`;
  if ((m = text.match(/^(?:what (?:is|was) )?(?:my|our) average (?:monthly )?(.+?) (?:spending|costs?|expenses?|bill)(?: (?:a|per|each) month)?$/i) || text.match(/^(?:on average,? )?(?:how much|what) (?:do|did|does) (?:i|we) spend on (.+?) (?:a|per|each|every) month(?:,? on average)?$/i) || text.match(/^(.+?) (?:a|per|each|every) month,? (?:my|our) average$/i)) && on(m[1])) return `${my} average monthly spending on ${on(m[1])}`;
  if (/^(?:on average,? )?(?:per|each|a) day,? (?:what|how much) (?:do|did) (?:i|we) spend(?:,? on average)?$/i.test(text)) return `how much ${did} spend a day on average`;
  if ((m = text.match(/^(?:(?:show|draw|give|make)(?: me)? )?(?:a )?(?:graph|chart|plot)?(?: of)? ?(?:my|our) (.+?)(?: spending| costs?)? (?:by|each|per|every) month(?: (?:as|in|on) a (?:chart|graph))?$/i)) && on(m[1])) return us ? "" : `show my monthly spending on ${on(m[1])}`;
  if (/^(?:(?:show|draw|give|make)(?: me)? )?(?:a )?(?:pie |bar )?(?:graph|chart|plot) of where (?:my|our) money (?:went|goes)$/i.test(text)) return spent;
  if ((m = text.match(/^count (?:my|our) (.+?) (?:payments?|purchases?|transactions?|visits?)$/i) || text.match(/^(?:sum up|add up|total(?: up)?) (?:my|our) (.+?) (?:expenses?|spending|costs?|payments?)$/i) || text.match(/^total (?:my|our) (?:family|household) (?:spent|spends) on (.+)$/i)
    || text.match(/^(?:what|how much) (?:did|does|has|have) (.+?) cost(?: (?:me|us|(?:our|my|the) (?:family|household)))$/i) || text.match(/^how much (?:was|were) (?:my|our) (.+)$/i) || text.match(/^did (?:i|we) spend anything on (.+?)(?:[,.?]+ (?:and )?how much)?$/i)
    || text.match(/^how much (?:of (?:my|our) money |money )?(?:went|has gone|goes) (?:to|on|into|towards?) (.+?)(?: from (?:me|us))?$/i) || text.match(/^how much (?:money )?(?:have|did) (?:i|we) put into (.+?) as (?:an )?expenses?$/i)
    || text.match(/^(?:what|how much) (?:did|do|have) (?:i|we|(?:our|my|the) (?:family|household)) (?:pay|paid|spend|spent) (?:for|on) (.+)$/i) || text.match(/^(?:my|our) expenses for (.+)$/i) || text.match(/^(?:our )?household (.+?) (?:costs|spending|expenses)$/i)
    || text.match(/^(.+?),? how much (?:did|have) (?:i|we) (?:spend|spent|pay|paid)$/i)) && on(m[1])) return `${spent} on ${on(m[1])}`;
  if (/^(?:add up|sum up|total(?: up)?) (?:all )?(?:of )?(?:my|our) (?:accounts?|wallets?|balances?|money)$/i.test(text)) return `what is ${my} net worth`;
  if (/^what (?:is|'s) everything (?:i|we) own (?:minus|less) what (?:i|we) owe$/i.test(text)) return `what is ${my} net worth`;
  return "";
}

/** Everyday ways of asking for something the assistant already knows how to work out. */
const NUMBER = "\\p{Sc}?\\s?\\d[\\d,.]*(?:\\s?(?:k|lakhs?|thousand|million))?(?:\\s+(?:us )?(?:dollars?|rupees?|pounds?|euros?|dirhams?|riyals?|bucks))?";
const THING = "([\\p{L}][\\p{L} &]{1,28}?)";
const EVERYDAY = [
  [new RegExp(`\\bhow much (?:would|could|will|can) (?:i|we) save (?:by|if (?:i|we)) halv(?:ing|ed?) (?:my |our )?${THING}(?: spending| costs?| bills?)?[?.!\\s]*$`, "iu"), (my, m) => `what if ${my === "my" ? "I" : "we"} cut ${m[1]} by half`],
  [/\b(?:what(?:'s| is) )?(?:money )?coming in (?:versus|vs\.?|against|and|compared (?:to|with)) (?:what(?:'s| is) )?going out\b/iu, null, (my) => `how much did ${my === "my" ? "I" : "we"} save`],
  [/\bhow much (?:money )?(?:have|did) (?:i|we) put into (?:my |our )?investments?\b/iu, null, (my) => `how much did ${my === "my" ? "I" : "we"} invest`],
  [new RegExp(`\\bwhat (?:share|proportion|part|percent\\w*) of (?:my|our)(?: family| household)?(?:'s)? spending (?:is|goes (?:to|on)) ${THING}(?=[?.!\\s]*$)`, "iu"), null, (my, m) => `what percentage of ${my} spending was ${m[1]} this year`],
  [/\bhow much (?:money )?(?:can|could|should) (i|we) spend (?:a|per|each|every) day\b(?! on\b).*/iu, null, () => "how much do I have left to spend"],
  [/\bhow much (?:cash|money) do i have to (?:play with|spend)\b/iu, null, () => "how much do I have left to spend"],
  [new RegExp(`\\bbudget (?:that|which) (?:leaves|frees)(?: me| us)? (${NUMBER})(?: (?:a|per|each) month)?(?: (?:spare|over|left|free))?`, "iu"), null, (my, m) => `budget that saves ${m[1]} a month`],
  [new RegExp(`\\b(?:agar )?(?:main|mein|hum) (?:har|per) (?:mahin[ae]|month) (${NUMBER}) (?:bacha\\w*|save \\w*|jama \\w*).*?(\\d+) (?:saal|sal|years?)\\b.*`, "iu"), null, (my, m) => `what if I save ${m[1]} a month for ${m[2]} years`],
  [/\b(?:what(?:'s| is) )?the (?:one |single |main )?thing(?: that(?:'s| is))? (?:eating|taking|swallowing) (?:up )?(?:most of )?(?:my|our) (?:salary|income|pay|money)\b.*/iu, (my) => `${my} top 5 categories`],
  [/\b(?:put|sum up|sum) (?:my|our) year (?:up )?(?:in|into) (?:a few|some|a couple of|two|three) (?:lines|words|sentences)\b.*/iu, (my) => (my === "my" ? "summary of what I spent this year" : "summary of our family's year")],
  [/\b(?:what(?:'s| is) eating (?:up )?(?:my|our) (?:salary|income|pay|money)|what (?:should|could|can) (?:i|we) cut (?:back )?(?:on )?(?:first|down on)?|(?:is|was) there (?:anything|something) (?:unusual|odd|strange|weird) (?:in|about|with) (?:my|our) (?:spending|expenses|money)|what (?:am i|are we) wasting (?:my |our )?money on)\b.*/iu, (my) => `analyse ${my} spending for the last 3 months and show where ${my === "my" ? "I" : "we"} can save`],
  [/\b(?:am i|are we|is (?:my|our) family) (?:living|spending) (?:beyond|above|over|outside|within) (?:my|our|its|their) means\b.*/iu, (my) => (my === "my" ? "did I spend more than I earned in the last 6 months" : "did our family spend more than we earned this year")],
  [new RegExp(`\\b(?:am i|are we|is (?:my|our) family) (?:overspending|spending too much) on ${THING}[?.!\\s]*$`, "iu"), (my, m) => `show ${my} monthly spending on ${m[1]} for the last 6 months`],
  [new RegExp(`\\b(?:is|are) (?:my |our |the )?${THING} (?:getting|becoming|going) (?:more expensive|dearer|costlier|cheaper|up|down)\\b.*`, "iu"), (my, m) => `show ${my} monthly spending on ${m[1]} for the last 6 months`],
  [new RegExp(`\\bhow(?:'s| is| are) (?:my|our) ${THING} (?:spend(?:ing)?|costs?|bills?) (?:trending|changing|looking|doing|going)\\b.*`, "iu"), (my, m) => `show ${my} monthly spending on ${m[1]} for the last 6 months`],
  [new RegExp(`\\b(?:trim|cut|shave|free up|knock off|shave off) (${NUMBER})(?: off)? (?:a|per|each|every) month\\b.*`, "iu"), (my, m) => `how can ${my === "my" ? "I" : "we"} save ${m[1]} a month`],
  [new RegExp(`\\b(?:if|what if) (?:i|we) (?:cut|cut out|dropped|gave up) ${THING} (?:completely|entirely|altogether|out)\\b.*`, "iu"), (my, m) => `what if ${my === "my" ? "I" : "we"} stop spending on ${m[1]}`],
  [new RegExp(`\\bwhat if (?:i|we) (?:skip|skipped|stopped|gave up|quit) ${THING}(?: (?:for|until|all) .*)?[?.!\\s]*$`, "iu"), (my, m) => `what if ${my === "my" ? "I" : "we"} stop ${m[1]}`],
  [/\b(?:which|what) day (?:did|have|was) (?:i|we) (?:spen[dt]|ever spent) (?:the )?most\b|\bon (?:which|what) day did (?:i|we) spend (?:the )?most\b|(?:\bwhat(?:'s| is) )?(?:\bthe )?\bmost (?:i|we)(?: have|'ve)? (?:ever )?spent in (?:a|one) (?:single )?day\b/iu, null, (my, m) => `what was my most expensive day${/\bever\b/i.test(m[0]) ? " so far" : ""}`],
  [new RegExp(`\\b(?:the )?(\\d+|two|three|four|five) things (?:i|we) spen[dt] (?:the )?most on\\b`, "iu"), null, (my, m) => `${my} top ${{ two: 2, three: 3, four: 4, five: 5 }[m[1].toLowerCase()] || m[1]} categories`],
  [/\bhow much (?:could|can|should) (?:i|we) put into (?:my |our )?investments?\b/iu, null, (my) => `how much can ${my === "my" ? "I" : "we"} invest`],
  [new RegExp(`\\b(?:want|need|would like|'d like) (${NUMBER}) in (?:the|my|our) (?:bank|savings)\\b`, "iu"), null, (my, m) => `want to save ${m[1]}`],
  [new RegExp(`\\bhow (?:far|long)(?: off| away)? (?:am i|are we) from (?:having |saving )?(${NUMBER})(?: saved| in savings)?\\b`, "iu"), null, (my, m) => `how long until ${my === "my" ? "I" : "we"} have ${m[1]} saved`],
  [/\b(?:what|which) (?:is|was|were) (?:my|our) (quietest|cheapest|busiest|most expensive|dearest) months? for spending\b/iu, null, (my, m) => `which month did ${my === "my" ? "I" : "we"} spend the ${/quiet|cheap/i.test(m[1]) ? "least" : "most"}`],
  [/\bhow much (?:money )?(?:have i|do i) (?:got|have) (?:in total|altogether|in all)\b/iu, null, () => "what is my net worth"],
  [new RegExp(`\\b(?:is|are) (?:my|our) ${THING} too (?:high|much|big|low) for (?:my|our) (?:income|salary|pay)\\b`, "iu"), null, (my, m) => `what percentage of ${my} income was ${m[1]} this year`],
  [/\bhow (?:much|many times) (?:did|have) (?:i|we) (?:fill(?:ed)? up|fuel(?:led)?)(?: (?:the|my|our) (?:car|van|bike|tank))?\b/iu, null, (my) => `how much did ${my === "my" ? "I" : "we"} spend on fuel`],
  [/\bhow (?:would|will|could|can) (?:i|we|(?:my|our) family) (?:get by|cope|manage) (?:if|without)\b.*|\b(?:could|can|would) (?:i|we|(?:my|our) family) (?:get by|cope|manage) (?:if (?:i|we)|without)\b.*\b(?:work\w*|job|income|salary)\b.*/iu, () => "how many months would my savings last"],
  [/\bhow much (are|am|do|did|have|were) (i|we)(?: usually)? (?:put(?:ting)?) (?:by|aside|away)\b/iu, null, (my) => `how much did ${my === "my" ? "I" : "we"} save`],
  [new RegExp(`\\bhow much do (i|we) (?:spend|pay) (?:on|for) ${THING} (?:a|per|each|every) year\\b`, "iu"), null, (my, m) => `how much did ${my === "my" ? "I" : "we"} spend on ${m[2]} this year`],
];
/** A time caught inside the thing would be lost, so such a question is left as it was said. */
const TIMED = new RegExp(`\\b(?:20\\d\\d|years?|months?|weeks?|days?|quarters?|today|yesterday|since|${MONTHS})\\b`, "i");
function everyday(text) {
  const my = /\b(?:we|our|us)\b(?! dollars)|\bmy family\b/iu.test(text) ? "our" : "my";
  for (const [asked, whole, part] of EVERYDAY) {
    const m = text.match(asked);
    if (m && !m.slice(1).some((x) => x && TIMED.test(x))) return whole ? whole(my, m) : text.replace(asked, () => (typeof part === "string" ? part : part(my, m)));
  }
  return text;
}

/** Two months put side by side, however it is said: "July 2026 against May 2026, my electricity". */
function besides(text) {
  const one = `(${MONTH_YEAR}|20\\d\\d|(?:this|last) (?:month|year))`;
  let m = text.match(new RegExp(`^${one} (?:against|vs\\.?|versus|compared (?:to|with)|and) ${one},? (?:for )?(my|our) (.+?)[?.!]*$`, "i"));
  if (m) return SUMS.test(m[4]) ? `compare ${m[3]} ${m[4]} in ${m[1]} with ${m[2]}` : `compare ${m[3]} spending on ${m[4]} in ${m[1]} with ${m[2]}`;
  m = text.match(new RegExp(`^(have|did) (i|we) (?:spent?|spend) (more|less)( on .+?)? (?:(?:in|during) )?${one} (?:compared (?:to|with)|than|against|vs\\.?|versus)(?: in)? ${one}[?.!]*$`, "i"));
  if (m) return `did ${m[2]} spend ${m[3]}${m[4] || ""} in ${m[5]} than in ${m[6]}?`;
  return "";
}

/** @param {string} message @param {string} today */
export function sameQuestion(message, today) {
  // A trip or a car for the family is something to save for, not a question about Family's money.
  const text = timed(everyday(spelt(withoutGreeting(message))), today).replace(/\b(?:a|the|our|my) family (trip|holiday|vacation|car|home|house|visit|wedding|dinner|outing)\b/gi, "a $1").replace(/\s+/g, " ").trim();
  const pair = besides(text);
  if (pair) return pair;
  const times = [...text.matchAll(PERIOD)];
  if (times.length > 1) return text;
  const time = times[0]?.[0] || "";
  const core = said(time ? `${text.slice(0, times[0].index)} ${text.slice(times[0].index + time.length)}` : text);
  return core ? `${core}${time ? ` ${time.trim()}` : ""}?` : text;
}

const SAYS_DAY = "today|yesterday|this morning|last night|tonight", BOUGHT = "paid|spent|bought|got|earned|received";
/**
 * Something to write down, in the order the rest is read in: "put down 45 for taxi" is "add 45 for taxi", and "today I paid
 * 75 for the internet" ends with its day. Anything else comes back as it was.
 */
export function recordSaid(message) {
  return toldPlainly(putRight(message)
    .replace(/^(\W*(?:(?:please|can you|could you|just)\s+)*)(?:put|note|jot|write|mark|take) down (?=\D{0,30}\d)/i, "$1add ")
    .replace(new RegExp(`^\\W*(${SAYS_DAY}),? ((?:i|we) (?:have |'ve )?(?:just )?(?:${BOUGHT})\\b[^?]*?)[\\s.!]*$`, "i"), "$2 $1")
    // "Put 1000 a month in something that gives 6 percent for ten years" is a sum to work out, and never a payment.
    .replace(/^\W*(?:(?:i|we) )?(?:put|stick|save|invest|set aside|pay)(?: (?:in|aside|away))? (\D{0,4}\d[\d,.]*k?(?: \p{L}+)?) ((?:a|per|each|every) (?:week|month|year)) .*?(\d+(?:\.\d+)?) ?(?:%|percent|per cent)\b.*?\bfor ((?:\d+|\p{L}+) years?)\b.*$/iu, "invest $1 $2 at $3 percent for $4")
    .replace(/^\W*every (day|week|month|year)\b(?: on the \w+)?,? (?:please )?(?:take|put|pay|add|log|record) (\D{0,4}\d[^?]*?)[\s.!]*$/i, "add $2 every $1")
    .replace(/^\W*(?:my |the |our )?(salary|bonus|pay|wages?|rent money|pension|dividends?|refund) (?:came|has come|is|just came|arrived)(?: in| through)?,? ?(\D{0,4}\d[^?]*)$/iu, "received $1 $2")
    .replace(/^(\W*[\p{L}' ]{2,30} \D{0,3}\d[\d,.]*(?: (?!and\b)\p{L}+)?),? (?:and )?(?:i|we) paid (?:in |with |by |from )?(cash|card)[\s.!]*$/iu, "$1 from $2")
    // Cash from a machine moves from one wallet to another.
    .replace(/^\W*(?:(?:i|we) )?(?:just )?(?:withdrew|took out|took) (\D{0,4}\d[\d,.]*(?: (?!cash|out|from)\p{L}+)?)(?: (?:in )?cash)?(?: out)? (?:from|of|out of) (?:the |my )?(?!cash|atm)([\p{L}\d' ]{2,30}?)(?= (?:today|yesterday)|[\s.!]*$)/iu, "move $1 from $2 to cash")
    .replace(/^\W*(?:(?:i|we) )?(?:just )?(?:withdrew|took out|took|got) (\D{0,4}\d[\d,.]*(?: (?!cash|out|from)\p{L}+)?)(?: (?:in )?cash)?(?: out)? (?:from|of|out of|at) (?:the |an? )?(?:cash ?(?:machine|point)|atm),? (?:from |with |using )?(?:my )?([\p{L}\d' ]{2,30}?)(?: card| account)?[\s.!]*$/iu, "move $1 from $2 to cash")
    .replace(/^\W*([\p{L}']{3,20}(?: [\p{L}']{3,20})?) (?:gave (?:me|us) back|(?:has )?(?:paid|gave|returned|sent)(?: me| us)? back|returned(?: me| us)?) (?:the )?(\D{0,4}\d[\d,.]*(?: (?!today|yesterday|on\b)\p{L}+)?)(?=[ ,.!]|$)/iu, "move $2 from $1")
    .replace(/^(\W*(?:please )?)(?:stick|chuck|pop|bung|drop) (?=\D{0,4}\d[^?]* in(?:to)?\b)/iu, "$1put ")
    .replace(/^\W*(?:i|we) had (?=\D{0,3}\d[\d,.]* \p{L}[^?]*(?:,|\band\b) ?\D{0,3}\d)/iu, "add ")
    // Money that came back from a shop is a refund, whoever says it first.
    .replace(/^\W*(?:(?:i|we) )?(?:just )?got (\D{0,4}\d[\d,.]*(?: (?!back\b)\p{L}+)?) back from ([\p{L}' ]{2,30}?)(?= (?:today|yesterday)|[\s.!]*$)/iu, "add income of $1 for $2 refund")
    .replace(/^\W*(?:the |my )?([\p{L}' ]{2,30}?) refunded (?:me|us) (\D{0,4}\d[\d,.]*(?: (?!today|yesterday|on\b)\p{L}+)?)(?= (?:today|yesterday|on)|[\s.!]*$)/iu, "add income of $2 for $1 refund")
    .replace(/^(\W*(?:please )?)(?:add|record|log|put) (\D{0,4}\d[\d,.]*(?: \p{L}+)?) (?:as an? )?loan from\b/iu, "$1borrowed $2 from"));
}

/**
 * A change said the everyday way, as the request it is: "the taxi was really 34 dollars, correct it",
 * "a haircut cost me 20 dollars, add it", "take the fridge out of my Daily". Anything else comes back as it was.
 */
export function sameChange(message) {
  const text = withoutGreeting(message)
    // "Income 500 in savings"; "income 2025" is a year. "Got 500 from Uncle Tariq". "My gold is now worth 6000".
    .replace(/^\W*income (?:of )?(?!(?:19|20)\d\d\b)(?=(?:\p{Sc}|rs\.?)?\s?\d[^?]*$)/iu, "add income of ")
    .replace(/^\W*(?:just )?got (?=(?:\p{Sc}|rs\.?)?\s?\d[\d,.]*k?(?: \p{L}+)? (?:from|as)\b[^?]*$)/iu, "I got ")
    .replace(/^\W*(?:the |my |our )(.+?) is (?:now |currently )?worth (?=\D{0,4}\d[^?]*$)/iu, "set the value of my $1 to ")
    .replace(/\b(\d[\d,.]*) quid\b/i, "$1 pounds").replace(/^(\W*(?:please )?)put (\S*\d\S*) down (?:for|as)\b/i, "$1add $2 for")
    // "Delete that last entry, I pressed the wrong button", "put 62 fuel on today's list", "paid Ahmed 300, mark it".
    .replace(/^(\W*(?:please )?(?:delete|remove|undo)) (?:that|the|my) last (?:entry|one|transaction|thing)\b\s*[,.;].*$/i, "$1 my last transaction")
    // "One handed typing, sorry, add nappies 18.99" and "spent like 30 on a night out, chuck it in".
    .replace(/^\D{3,60}[,.;] ?((?:please )?add (?!it\b|that\b|this\b|up\b)[\p{L}' ]{2,40} \S*\d\S*(?: (?:today|yesterday))?)[\s.!]*$/iu, "$1")
    .replace(/\b(?:like|about|around|roughly) (?=\p{Sc}?\d)/iu, "")
    .replace(/(\d.*?)\s*,\s*(?:mark|chuck|stick|bung|put|pop) it (?:off|in|down|on)[\s.!]*$/i, "$1")
    .replace(/^(\W*(?:please )?(?:add|make|create)(?: a)?(?: new)? category (?:called|named) .+?),? and (?:give|set) (?:it|its budget to)\b.*$/i, "$1")
    .replace(/^(\W*(?:i )?paid) (\S*\d\S*) off (?:the|my|our) ([\p{L} ]+?)(?=$|[,.]| today| yesterday)/iu, "$1 $2 for $3 payment")
    .replace(/^\W*(?:i )?paid cash for ([\p{L} ]+?), ?(\S*\d\S*?)(?:, ?(?:stick|put|log|add) (?:it|that) .*)?$/iu, "add $2 for $1")
    .replace(/ (?:on|to|in) (?:today'?s|my|the) list\b/i, " today").replace(/(\d.*?)\s*,\s*(?:mark|note|jot|put) (?:it|that|this)(?: down| in)?[\s.!]*$/i, "$1")
    .replace(/[\s,]+(?:i |we )(?:added|put|entered|typed) (?:it|that|this)(?: in)? (?:by mistake|twice|by accident|wrongly)[\s.!]*$/i, "").replace(/[\s,]+(?:it (?:was|is) (?:a|my) mistake|by mistake|by accident)[\s.!]*$/i, "");
  const money = "((?:\\p{Sc}|rs\\.?)?\\s?\\d[\\d,.]*(?:\\s*(?:k|lakhs?|thousand))?(?:\\s+(?!on\\b|for\\b|in\\b)\\p{L}+){0,2}?)";
  const it = "(?:,|\\.|;)?\\s*(?:and\\s+|so\\s+)?(?:please\\s+)?";
  const DAILY = "(?: (?:to|in|into) (?:my |the )?daily)?";
  let m = text.match(new RegExp(`^(?:the |my )?(.+?) (?:was|is) (?:really|actually) ${money}${it}(?:correct|fix|change|update|edit) (?:it|that|this)${DAILY}[\\s.!]*$`, "iu"));
  if (m) return `change ${m[1]} to ${m[2].trim()}`;
  // "That Costco one on the 27th should be 210 not 201": the amount it has now finds it, too.
  const wrong = `(?:should(?:'ve| have)? (?:be|been)|was supposed to be|is supposed to be|ought to (?:be|have been)|needs to be|(?:was|is)(?= .*\\b(?:not|instead of|rather than)\\b))`;
  m = text.match(new RegExp(`^(?:the |my |that |this )?(\\p{L}.*?) ${wrong} ${money}(?:,?\\s*(?:and\\s+)?(?:not|instead of|rather than) ${money})?((?:\\s+(?:on|from)\\s+[^?]+)?)[\\s.!]*$`, "iu"));
  if (m && !/\?|\b(?:budget|goal|limit|rate|zakat|how|what|why)\b/i.test(text)) return `change ${m[1].replace(/\b(?:one|entry|transaction)\b/i, " ").replace(/\s+/g, " ").trim()}${m[4] || ""}${m[3] ? ` from ${m[3].trim()}` : ""} to ${m[2].trim()}`;
  m = text.match(new RegExp(`^(?:an? |the |my )?(.+?) cost(?:s)?(?: me| us)? ${money}((?:\\s+(?:on\\s+.+?|yesterday|today|last\\s+\\w+|\\d+\\s+(?:days?|weeks?)\\s+ago))?)\\s*${it}(?:add|log|record|save|put|note) (?:it|that|this)( (?:to|in|into) (?:my |the )?(?:own )?(?:daily|family))?[\\s.!]*$`, "iu"));
  if (m && !/\?/.test(text)) return `add ${m[2].trim()} for ${m[1]}${m[3]}${(m[4] || "").replace(/^ (?:in|into)/i, " to")}`;
  m = text.match(new RegExp(`^(?:please )?(?:set|put|give|make) (?:me )?(?:a |an |my |the )?(?:monthly )?${THING} (?:spending )?limit (?:of|to|at) (${NUMBER})(?: (?:a|per|each) month)?[\\s.!]*$`, "iu"));
  if (m) return `set my ${m[1]} budget to ${m[2]}`;
  m = text.match(/^(?:please )?((?:delete|remove|change|edit) (?:my |the )?(?:last|latest) .+?) (?:purchase|payment)\b(.*)$/i);
  if (m) return `${m[1]}${m[2]}`;
  m = text.match(/^(?:please )?take (?:the |my )?(.+?) out of (?:my |the )?daily[\s.!]*$/i);
  if (m) return `delete ${m[1]} from my Daily`;
  return text;
}

const NOT_A_PERSON = new RegExp(`\\b(?:${MONTHS}|Bank|Card|Fund|Funds|Account|Wallet|Savings|Pot|Loan|Pay|Cash|Insurance|School|College|University|Eid|Ramadan|Zakat|United|States|Kingdom|Kingdom's|Arabia|Emirates|India|Pakistan|America|Britain|Canada|Daily|Family|Barakah|Household|Net|Last|This|Next|How|What|When|Where|Which|Who|Why|Did|Does|Is|Are|Was|The|My|Our|Mine|New|North|South|East|West|Saudi|Sri|Lanka)\\b`);
/** A full name in a question about someone's money: "What are Ada Cole's balances?" "" when no person is named. */
export function personNamed(message) {
  const NAME = "(\\p{Lu}[\\p{L}'’-]*\\p{L} \\p{Lu}[\\p{L}-]*\\p{L})";
  const text = withoutGreeting(message);
  const m = text.match(new RegExp(`${NAME}['’]s?\\s+(?:\\p{L}+\\s+){0,2}(?:[Dd]aily|spending|expenses?|costs|wallets?|income|budget|transactions?|net worth|worth|balances?|salary|earnings?|pay|wages?|savings?|investments?|money|debts?|zakat|finances|purchases?|category)\\b`, "u"))
    || text.match(new RegExp(`\\b(?:[Dd]id|[Dd]oes|[Dd]o|[Hh]as|[Ii]s|[Ww]as|[Cc]an|[Ww]ill)\\s+${NAME}\\s+(?:in debt|spen[dt]|buy|bought|earn|save|make|owe|invest|have|own|give|worth|pa(?:y|id) (?:for|in|on))\\w*\\b`, "u"));
  return m && !NOT_A_PERSON.test(m[1]) ? m[1] : "";
}
