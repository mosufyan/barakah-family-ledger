/**
 * A word nothing here knows, such as "smoking" or "Eid", must not be dropped and the rest answered: the figure would be true
 * of something else. Only answers about everything are held to this. One that names what it counted shows it was understood.
 */
const KNOWN = new Set(`a an the this that these those it its it's i i'm i've i'd i'll me my mine myself we we've we're us our ours ourselves you your yours they them their he she his her him who whom whose
what what's which when where where's why how how's is are am was were be been being do does did done doing have has had having can can't could would will won't shall should may might must need needs want wants don't didn't doesn't isn't aren't
and or but if so then than as at by for from in into of off on onto out over to under up upon with within without above below between across along around about against before after during since until till through per via not no nor
all any anything both each every everything everyone everybody everywhere few half less least lot lots many more most much none nothing one other others another own same several some something such total totals altogether together whole entire overall combined
yes ok okay please pls plz thanks thank thx hi hey hello salam assalam assalamu alaikum walaikum good morning evening bhai yaar quick question oh um uh hmm well now just only even still also too again already yet ever never always usually usual normally normal typical typically really actually exactly roughly nearly almost quite very pretty maybe perhaps probably likely like kind sort honestly basically literally
time times today tonight yesterday tomorrow day days daily date week weeks weekly weekend weekends weekday weekdays month months month's monthly monthwise year years year's yearly annual annually quarter quarters quarterly season spring summer autumn fall winter ramadan first second third fourth last latest past previous prior current currently recent recently next coming upcoming following ago far soon later early earlier late start starting started begin beginning end ending ended rest remainder remaining remain mid middle long till-date
money cash amount amounts sum figure figures number numbers value worth net networth cost costs costing price paid pay pays paying payment payments payed spend spends spending spendings spent expense expenses expenditure outgoing outgoings outflow income incomes earn earns earned earning earnings made make makes making receive received receiving inflow salary pay wages revenue profit save saves saved saving savings invest invests invested investing investment investments portfolio
bill bills budget budgets budgeting plan plans planned planning forecast forecasts predict prediction predictions predicted project projection projected estimate estimates estimated expect expected expecting expectation suggest suggests suggestion recommend recommended recommendation propose advise advice tip tips idea ideas help create build draft set give given gives giving gave donate donated donation donations charity zakat sadaqah
buy buys buying bought purchase purchases purchased shop order go goes going gone went get gets getting got take takes taking took taken put puts putting come comes coming came keep keeps keeping kept leave leaves leaving left hold holds holding stay stays use used uses using run runs running happen happened happening look looks looking looked see seen seeing show shows showing shown tell say says said know find found check checking list lists listed count counts counted display view display visualise visualize visual chart charts graph graphs plot pie bar bars line lines table picture draw diagram breakdown break breaking split divide summary summarise summarize overview report review recap snapshot analyse analyze analysis think believe reckon wonder wondering calculate compute work works add adds adding
big bigger biggest small smaller smallest high higher highest low lower lowest large larger largest top bottom main major huge best better worst worse good bad fine expensive cheap cheaper cheapest extra additional average averages mean median max maximum min minimum rank ranked ranking compare compared comparing comparison versus vs difference different change changes changed increase increased decrease decreased grow growth trend trends up down chance chances odds probability probable possible possibly certain sure
percent percentage share part proportion rate ratio
category categories transaction transactions entry entries record records recorded item items thing things stuff account accounts wallet wallets balance balances bank personal personally family family's families household households home homes house everyone's member members person people country countries side sides place wise basis based
dollar dollars usd rupee rupees inr pound pounds gbp euro euros aed dirham dirhams riyal riyals sar pkr cad aud cent cents buck bucks quid k lakh lakhs lac crore crores million thousand hundred grand
america american usa us states united uk britain british england india indian abroad
zero one two three four five six seven eight nine ten eleven twelve fifteen twenty thirty forty fifty sixty seventy eighty ninety dozen couple once twice st nd rd th half-year
 live living afford able let lets let's there there's here anyone way ways enough because cause while whether though except excluding excluded exclude including included include besides apart minus plus counting towards toward right anyway real actual purely alone mostly mainly needing single regular regularly often everyday whatever manage manages managed newest oldest likelihood overspend overspent overspending underspend surplus deficit source sources uae ksa emirates saudi arabia pakistan canada australia europe qatar kuwait oman bahrain bangladesh malaysia turkey rich poor wealthy afloat healthy position situation status shape finances finance financial financially spender saver habit habits pattern patterns behaviour behavior handle handled handling cover covers covered track tracking tracked reach reached write writing send sending read reading word words sentence answer explain`.split(/\s+/));
const MONTHS = "january february march april may june july august september october november december jan feb mar apr jun jul aug sep sept oct nov dec monday tuesday wednesday thursday friday saturday sunday".split(" ");
for (const m of MONTHS) KNOWN.add(m);
const LONG = [...KNOWN].filter((w) => w.length > 4);

/** One or two letters wrong, missing or swapped: a slip of the finger, not another word. */
function near(a, b) {
  const most = Math.max(a.length, b.length) > 7 ? 2 : 1;
  if (Math.abs(a.length - b.length) > most) return false;
  let [before, row] = [[], Array.from({ length: b.length + 1 }, (_, i) => i)];
  for (let i = 1; i <= a.length; i += 1) {
    const next = [i];
    for (let j = 1; j <= b.length; j += 1) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], before[j - 2] + 1);
    }
    [before, row] = [row, next];
  }
  return row[b.length] <= most;
}

const stem = (w) => w.replace(/['’]s$/, "").replace(/(?:ies)$/, "y").replace(/(?<=\p{L}{3})(?:es|s)$/u, "");
const wordsIn = (text) => String(text || "").toLowerCase().replace(/[’]/g, "'").match(/[\p{L}\p{M}]+(?:'[\p{L}]+)?/gu) || [];

/** The first words of a question that are neither everyday words nor anything in these records. */
export function unplaced(question, names = []) {
  const theirs = new Set(names.flatMap(wordsIn).flatMap((w) => [w, stem(w)]));
  const run = [];
  for (const w of wordsIn(String(question || "").replace(/\S+@\S+/g, " "))) {
    // Another script is read elsewhere, and a single letter says nothing.
    const fine = w.length < 3 || !/^[a-z']+$/.test(w) || KNOWN.has(w) || KNOWN.has(stem(w)) || theirs.has(w) || theirs.has(stem(w)) || (w.length > 4 && [...LONG, ...theirs].some((k) => k.length > 4 && near(w, k)));
    if (!fine) run.push(w);
    else if (run.length) break;
  }
  return run.slice(0, 4).join(" ");
}

/** The answers that count everything, whatever was asked. */
const EVERYTHING = /^(?:Yes\. |No\. )?(?:You (?:spent|earned|saved) \*\*[^*]+\*\* in Daily|You spent nothing in Daily|There is nothing in your Daily|Your latest in Daily|Your net worth|(?:Expenses|Income|Savings|Investments)(?: in [\w ]+)? in \*\*|Year \*\*|Transactions |Latest in|\w+ 20\d\d(?: in \w+)?:|\w+ to \w+ 20\d\d|(?:You|Your family) will probably (?:spend|earn|save|invest) about \*\*[^*]+\*\* in|You would have about|I may not have understood)/;
export const countsEverything = (answer) => EVERYTHING.test(String(answer || ""));
/** Said in place of such an answer. */
const NOT_A_NAME = new Set("feel feels feeling fixed typed separate separately added married drowning proper weird wrong strange normal happen happened happens stuck behind matter".split(" "));
export const notPlaced = (thing) => (String(thing).split(" ").some((w) => NOT_A_NAME.has(w))
  ? "I'm not sure I understood all of that, and a total for everything would not answer it.\nTry one thing at a time, such as “How much did I spend on groceries last month?” or “Compare my income this year with last year”."
  : `I couldn't find “${thing}” in your records, so I can't work that out. A total for everything would not answer it.\nIt may be under another name. Ask “my top 5 categories” to see the names, or “show my latest transactions”.`);

export const CHANGES = "To change something, say what, how much and what for. For example: “add 40 dollars for groceries”, “delete my last coffee” or “change yesterday's lunch to 15”. You check it before anything is saved.";
const HOWTO = "I don't have steps for that one. **How to use Barakah** shows every guide, and you can ask me things like “How do I add a wallet?”, “How do I invite someone?” or “How do I change a category?”.";
const FIGURES = /^(?:With the .{1,20} left in a usual month|In \*\*20|Top categories|Biggest (?:in|expenses)|Your biggest|Zakat (?:for|payments|across)|What counts toward|About \*\*|(?:January|February|March|April|May|June|July|August|September|October|November|December)(?: to \w+)? 20\d\d:|You (?:usually )?spen[dt] about|There is nothing for|To change something|Say what to)/;
const ASKS_HOW = /^\W*(?:(?:hi|hey|ok|so|and|please)\W+)?(?:how (?:do|can|should|does|would) (?:i|you|we|one|my)|is there (?:a |any )?(?:way|button|option|setting)|is it possible|is possible|where (?:do|can) i)\b.*\b(?:add(?:ed)?|set ?up|make|create|delete|remove|get rid|change|remind(?:er)?|switch|turn (?:on|off)|connect|link|import|export|hide|merge|rename|separate|language|categor(?:y|ies)|wallets?|app|repeats?|notifications?)\b/i;
const MONEY_HELP = /\b(?:sav(?:e|ing)|cut|reduce|spend less|invest(?:ing)?|afford|budget|last|goal|debt|loan|pay off|zakat)\b/i;
const ASKS_CHANGE = /(?:^|[,.;!:])\W*(?:please |pls |can you |just )?(?:add(?! up\b)|log|record|note|enter|delete|remove)\b|\b(?:please|pls) (?:add|log|record|note|put)\b|\b(?:add|log|record|note|put|stick) (?:it|that|this)\b/i;
/** Figures are never the answer to "how do I…" or "add this": says so instead. Empty when the answer is of the right kind. */
export function wrongKind(question, answer) {
  const text = String(question || "");
  if (!(countsEverything(answer) || FIGURES.test(String(answer || "")))) return "";
  if (ASKS_HOW.test(text) && !MONEY_HELP.test(text)) return HOWTO;
  return ASKS_CHANGE.test(text) && /\d/.test(text) && !/\?\s*$|\bhow (?:much|many|do)\b|\b(?:what|which|show|add up|together)\b/i.test(text) ? CHANGES : "";
}

/* ---------- Every word that matters must have been used ---------- */

/** Answers that are one total, or a list of totals, and can say nothing else: whatever else was asked was not answered. */
const PLAIN_TOTAL = /^(?:(?:January|February|March|April|May|June|July|August|September|October|November|December) 20\d\d(?: in [\p{L} ]+)?:|Latest in \*\*|\p{Lu}[\p{L} ]{1,30} in \*\*20\d\d\*\*:|In \*\*20\d\d\*\*|Year-by-year snapshot|\*\*20\d\d\*\* was the better|Spending across|Top categories|What counts toward|On the Zakat page|There is no (?:gold|silver) with a value|Household access|About \*\*[^*]+\*\* a month in \*\*20\d\d|Exchange rate for|Your wallets|.{0,40} in (?:the USA|India|\p{Lu}[\p{L} ]+) in \*\*20\d\d\*\*: \*\*)/u;
/** What is asked, how an answer that dealt with it would show that, and never more than a total otherwise. */
const MATTERS = [
  [/\b(?:getting|gotten|got|becoming|going) (?:\w+ )?(?:worse|better|out of hand|out of control)\b|\bcreeping up\b/i, /\b(?:up|down|same|more|less|worse|better|difference)\b/i],
  [/\b(?:better|worse) off\b|\b(?:doing|are we|am i) (?:any |much )?(?:better|worse)\b/i, /\b(?:difference|more|less|better|worse)\b/i],
  [/\bhalv(?:e[ds]?|ing)\b|\b(?:in|by) half\b|\bdoubl(?:e[ds]?|ing)\b|\btripl(?:e[ds]?|ing)\b/i, /\b(?:save|would|half|halving|twice|doubled)\b/i],
  [/\bwhat (?:happens|would happen|if)\b|\bif (?:i|we|my|our|the|they|things)\b/i, /\b(?:would|could|if|will|save)\b/i],
  [/\b(?:coming up|upcoming)\b/i, /\b(?:coming|next|due|upcoming|will)\b/i],
  [/\b(?:returns?|profits?|gains?|lost money|lose money|make money|performed|performance|did best|did worst)\b(?! (?:to|from) )/i, /\b(?:gain|growth|grew|return|profit|loss|worth|refund)\b/i],
  [/\b(?:cancel|negotiate|haggle)\b/i, /\b(?:cancel|subscription|bill)\b/i],
  [/\bbudget(?:ed)?\b/i, /\bbudget|\bplan|\bleft to spend/i],
  [/\b(?:goals?|deposit|on track)\b/i, /\b(?:goal|to go|target|save|saved|deposit|%)/i],
  [/\b(?:taken?|took|taking|withdr[ae]w\w*|pulled) (?:\w+ ){0,3}?(?:out of|from) (?:\w+ )?savings?\b/i, /\b(?:taken|took|out of)\b/i],
  [/\b(?:send|sent|sending|remit\w*)\b(?=.*\b(?:to (?:india|the usa|usa|america|pakistan|my country)|home|back|abroad)\b)/i, /\b(?:sent|send|transfer)/i],
  [/\bhow (?:many times|often)\b/i, /\b(?:times?|transactions?|once|twice)\b/i],
  [/\bwhen (?:did|was|have)\b.*\blast\b|\blast time\b/i, /\b(?:last|latest|on \*\*)\b/i],
  [/\b(?:\d{1,2}(?:st|nd|rd|th)?\s*(?:to|-|–|until|and)\s*(?:the )?\d{1,2}(?:st|nd|rd|th)?\s+(?:of )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*)\b|\b(?:first|last) (?:\w+ )?(?:weeks?|days|fortnight) of\b/i, /\b(?:days?|week|[A-Z][a-z]{2,8} \d{1,2}\b|\d{1,2} [A-Z][a-z]{2,8})/],
  [/\bramad[ah]a?n\b|\beid\b/i, /\bramad|\beid|\b[A-Z][a-z]{2,8} \d{1,2}, 20\d\d/i],
  [/\bnext (?:spring|summer|autumn|fall|winter|year|month|quarter)\b/i, /\b(?:will|would|next|probably|estimate|expected|likely|could)\b/i],
  [/\b(?:owe[sd]?|debts?)\b/i, /\b(?:owe|debts?|loans?|cards?|net worth)\b/i],
  [/\binterest\b/i, /\binterest\b/i],
  [/\b(?:percent\w*|proportion|fraction)\b/i, /%|\bpercent/i],
  [/\b(?:went|gone|gotten?|came) down\b|\bdecreased\b|\bdropped\b/i, /\b(?:down|less|lower|difference|drop|fell|decreas|change)/i],
  [/\b(?:wrong|incorrect|doesn'?t match)\b/i, /\b(?:wrong|correct|right|match)\b/i],
  [/\b(?:negotiat\w*|afford)\b/i, /\b(?:afford|can|could|yes|no)\b/i],
  [/\b(?:tax[- ]?deductible|deductible|tax relief|write[- ]off)\b/i, /\b(?:deductible|tax)\b/i],
  [/\bper (?:trip|visit|meal|basket)\b|\baverage (?:\w+ ){0,2}(?:trip|visit|basket|receipt)\b/i, /\b(?:trip|visit|times?|transactions?|each)\b/i],
  [/\bworth (?:more|less) than\b/i, /\bworth\b/i],
  [/\b(?:go|goes|going|went) up\b/i, /\b(?:up|more|higher|less|lower|down)\b/i],
  [/\b(?:how (?:many days|many weeks|long)|days?) (?:until|till|before(?! yesterday)|to go)\b/i, /\b(?:days?|weeks?)\b/i],
  [/\bwho (?:else )?(?:paid|bought|spent|spends|earned|earns|made)\b/i, /\b(?:private|person|each)\b/i],
  [/\b(?:in|by|with|total) cash\b(?! (?:wallet|account))|\bcash (?:or|vs|and|spent|payments?)\b|\bcash (?:did|do|have) (?:i|we) (?:spen[dt]|use)/i, /\bcash\b/i],
  [/\b\d{1,2}(?:st|nd|rd|th)? (?:of )?(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december)\b(?!\w)|\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec|january|february|march|april|june|july|august|september|october|november|december) \d{1,2}(?:st|nd|rd|th)?\b(?!\d)/i, /\b[A-Z][a-z]{2,8} \d{1,2}\b(?!\d)|\b\d{1,2} [A-Z][a-z]{2,8}\b/],
  [/\b(?:per|for each|each) (?:person|head|member|adult|child)\b/i, /\b(?:person|each|private)\b/i],
  [/\btax(?:es)?\b(?! year)/i, /\btax/i],
  [/\b(?:before|after|since|until|when) (?:i|we|he|she|they)\b/i, /\b(?:before|after|since)\b/i],
  [/\bsafe to\b/i, /\b(?:safe|afford|can|could)\b/i],
  [/\b(?:halal|haram)\b/i, /\b(?:halal|haram|scholar)\b/i],
  [/\b(?:difference|differ) between\b/i, /\b(?:difference|more|less)\b/i],
];
/** A sentence that tells what happened, or asks for something to be moved, and asks nothing. */
const TELLS = /^\W*(?:(?:hi|hey|ok|so|and|please|pls|today|yesterday|just|also|i|we|i've|we've|have|just|can you)\W+)*(?:paid|spent|bought|received|recieved|got|lent|borrowed|sent|transferred|moved|shift|move|transfer|send|put|record|log|withdrew|withdraw|deposited|deposit|gave|took|cleared|settled|returned|refund(?:ed)?|update|set|mark|undo|invested|earned)\b/i;
const ASKS = /\?|^\W*(?:have|has|had|did) (?:i|we|the|my|our)\b|\b(?:how|what|whats|which|when|where|why|who|is|are|did|do|does|show|list|tell|compare|total|average|percent\w*|top|biggest|last|this|20\d\d)\b/i;

/** The first words that matter in a question which a plain total did not use, or "". */
export function notUsed(question, answer) {
  const said = String(answer || "");
  if (!(countsEverything(said) || PLAIN_TOTAL.test(said))) return "";
  const words = said.replace(/```[\s\S]*?```/g, "");
  for (const [asked, shown] of MATTERS) { const m = String(question || "").match(asked); if (m && !shown.test(words)) return m[0].trim(); }
  return "";
}
/** True when somebody reports money or asks for a change, and got figures back. */
export function onlyTold(question, answer) {
  const text = String(question || "").trim(), said = String(answer || "");
  return (countsEverything(said) || PLAIN_TOTAL.test(said) || FIGURES.test(said)) && TELLS.test(text) && !ASKS.test(text.replace(/\bwhat was\b/gi, " ").replace(/\b(?:this|last) (?=morning|evening|night|time)\b/gi, " "));
}
/** Said instead of a total that would not answer the question, with near questions that do work. `thing` is a category they named. */
export function notUnderstood(words, { mine = false, thing = "", year = "" } = {}) {
  const [who, our] = mine ? ["did I", "my"] : ["did we", "our"], on = thing ? ` on ${thing.toLowerCase()}` : "", when = year ? `in ${year}` : "this year";
  const choices = [`How much ${who} spend${on} ${when}?`, `Show ${our} monthly spending${on} for the last 6 months`, thing ? `Did ${mine ? "I" : "we"} spend more${on} this year than last year?` : "What bills are coming up?"];
  return {
    answer: `${words ? `I'm not sure what you mean by “${words}” here` : "I'm not sure I understood that"}, so I won't guess with a total that may not be what you asked.\nYou could ask:\n${choices.map((c) => `- ${c}`).join("\n")}`,
    choices, local: true, unsure: true,
  };
}
/** Answers that say it was not understood, could not be found or could not be worked out. */
export const unanswered = (answer) => /^(?:I'm not sure |I didn't understand|I (?:couldn't|could not|can't) (?:find|work|tell|answer)|I can only help|I may not have|There is nothing |You spent nothing|I do not see|Family keeps one total|معاف|माफ़|عذر|آسف|3afwan|Maaf|Entschuldig|Sorry)/.test(String(answer || ""));
/** For a message that has nothing to go by. It is said to be not understood, never that it is about something else. */
export const notRead = (question) => {
  const ours = /\b(?:we|our|us|family|household)\b/i.test(question), [who, my] = ours ? ["did we", "our"] : ["did I", "my"];
  const choices = [`How much ${who} spend this month?`, `Compare ${my} spending this month and last month`, "What can you do?"];
  return { answer: `I didn't understand that, so I won't guess.\nPlease say it another way, with a category, a shop, a wallet or a time in it. For example:\n${choices.map((c) => `- ${c}`).join("\n")}`, choices, local: true, unsure: true };
};
/** The words that ask for the whole picture of a year. Without one of them it is not an answer. */
const PICTURE = /\b(?:summar\w*|overview|snapshot|picture|doing|finances?|financial\w*|recap|review|report|breakdown|statement|everything|numbers|figures|status|situation|position|ledger|look(?:ing|s)?|how (?:is|was|are|were|did|has|have)|charts?|graphs?|diagrams?|pie|draw|visual\w*|plot|income|earn\w*|spen[dt]\w*|expens\w*|sav\w*|net|money (?:do |that )?(?:we|i) have|total\w*|year|years|20\d\d|compare\w*|better|best|worst|vs|versus)\b/i;
export const wantsPicture = (question) => PICTURE.test(String(question || ""));
