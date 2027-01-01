/**
 * An answer with a figure stands only when every word that matters was used in it. A figure that is true of something
 * else is worse than none: "rent we collected" is no rent paid, and "the money in bKash till March" is no month's spending.
 * A word counts as used when the answer says it, says what it stands for, or says what an answer to it would have to say.
 * Pure text work: nothing is looked up, and nothing is sent anywhere.
 */
import { COUNTRIES, MONEY } from "../../src/countries.js";
import { limitMissed } from "./limits.js";
import { isTypo } from "./typo.js";
import { digitsFromSpokenNumbers } from "./writeParse.js";

/** Words that change nothing about which figure is asked for. */
const EMPTY = new Set(`a an the this that these those it its it's i i'm i've i'd i'll im ive me my mine myself we we've we're we'd we'll us our ours you your u ur they them their he she his her him who whom whose
what what's whats which when where where's how how's hows is are am was were be been being do does did done doing dont don't didn't doesn't isn't aren't wasn't have has had having haven't hasn't can could would will wont won't shall may might must
and or but so as at by for from in into of off on onto to with within up out about there there's theres here not no nor any anything some something such else other others another one ones own same each every all everything overall altogether total totals totally sum combined
yes yep yeah ok okay please pls plz thanks thank thx hi hey hello salam assalam assalamu alaikum walaikum good morning evening afternoon bhai yaar quick question oh um uh hmm hm well now just only even still also too again already yet ever really actually exactly roughly nearly almost quite very pretty maybe perhaps probably likely like kind sort honestly basically literally btw man mate dear lol innit eh right alright
tell show give get got gimme lemme let lets let's see look looks looking find found check checking want wants wanted need know wondering wonder curious ask asking say says said mean explain work works out display list lists listed bring pull quickly reckon think guess idea ideas clue kindly help me
much many amount amounts money figure figures number numbers cost costs costing price paid pay pays paying payment payments spend spends spending spendings spent expense expenses expenditure outgoings went go goes going gone come came comes coming been blow blew splash shell shelled fork forked drop dropped burn burned burnt lay laid put use used take takes took taken make makes made buy buys buying bought purchase purchased purchases transaction transactions entry entries item items thing things stuff record records recorded
app barakah daily family family's families household personal please account accounts wallet wallets category categories country countries place whole entire so far till then than date dates day days week weeks weekly month months monthly monthly's year years yearly yr yrs annual annually time times period currently current present moment recently recent latest last past previous next since during between before after ago until over across throughout end start beginning beginning's mid early late first half quarter q1 q2 q3 q4 now today's nowadays these
hiya yo wat wht hav btween sq yr pls single part parts side sides second third fourth rate rates actual getting got turn turned turns set carry carries keep on running run runs basis based needs need needed using shown finish finished finishes sooner close closer towards toward track ready met reach reached reaches hit hits bill's worked working-out going-on kicks kick happen happens feel feels seem seems amongst among inside outside taking taken setup existing overall counted count counts counting include includes including included
wasting wasted waste manage managed manages able behind ahead back free suppose supposing imagine assuming say says assume realistic realistically please's only-if still-to
suggest suggestion suggestions recommend recommendation recommended propose advise advice analyse analyze analysis analytics insight insights review reviewing study examine assess rank ranked ranking calculate compute chart charts graph graphs pie bar plot draw drawing picture visual visualise visualize diagram through based habits habit pattern patterns ways way improve improving improvement plan plans planning make-over check-up checkup health financial finances finance newest today yesterday add adding call networth term forward backward starting chances pace missing data using
stuck tied locked when's who's why's whats lakh lakhs lac crore crores million thousand hundred k grand
stay stays staying hv hand progress price prices arrive arrives arrived fill filled forecasted dip dipped dipping gradually disappear disappears disappearing vanish vanishes
page alone remainder exchange suit suits suited ends sending fifteen twenty thirty forty fifty sixty seventy eighty ninety eleven build buy
th nd st rd compair allow allows shape situation position condition
live life thing's bit little lot lots loads bunch few couple both either per via regarding concerning versus vs breakdown break down summary summarise summarize overview detail details full complete exact currently actually normally normal usually usual typical typically average avg mean regular regularly ordinary standard
kya hai ka ki ke ko se par pe mein me main aur hum ham humne hamne kitna kitne kitni`.split(/\s+/));

const MONTHS = "january february march april may june july august september october november december".split(" ");
const SHORT = Object.fromEntries(MONTHS.flatMap((m, i) => [[m, i], [m.slice(0, 3), i]]).concat([["sept", 8]]));
const root = (w) => w.replace(/['’]s?$/, "").replace(/ies$/, "y").replace(/(?<=\p{L}{3})(?:es|s)$/u, "").replace(/(?<=\p{L}{4})(?:ing|ed)$/u, "").replace(/e$/, "");
const wordsOf = (x) => String(x || "").toLowerCase().replace(/[’]/g, "'").match(/\p{L}[\p{L}\p{M}'-]*/gu) || [];

/** What some words ask for, and what an answer that dealt with them says. The first that fits a word decides. */
const ASKED = [
  [/^(?:earn\w*|income|salary|salaries|wages?|paycheck|receiv\w*|inflow)$/, /\b(?:earn\w*|income|salary|comes? in|came in|received|brought|in and)/i],
  [/^(?:collect\w*|rented|tenants?)$/, /\b(?:income|received|earned|came in)\b/i],
  [/^(?:sav(?:e|es|ed|ing|ings)|keep|keeps|kept|aside|stash\w*|left|leftover|remain\w*|spare|surplus)$/, /\b(?:sav\w*|less was|left|kept|keep|came in|aside|over\b|to go|holds?|net|surplus|free|still|would be|cover|more than|less than|less a|less|saving|growing|cost)/i],
  [/^(?:invest\w*|portfolio|holdings?|shares|stocks?)$/, /\b(?:invest\w*|gr[eo]w\w*|rate of up to|put in|stock|fund|share|gold|hold)/i],
  [/^(?:owe[sd]?|owing|debts?|loans?|borrow\w*|lent|lend|liabilit\w*)$/, /\b(?:owe|owed|zakat due|debts?|loans?|lent|paid off|left to pay|borrow\w*|net worth)/i],
  [/^(?:zakat\w*)$/, /zakat|nisab/i],
  [/^(?:charity|charitable|donat\w*|giv(?:ing|en)|gave|sadaqah?)$/, /\b(?:giv|gave|charit|sadaq|zakat|donat|\d%\*\* of your)/i],
  [/^(?:budgets?|limits?|allowance|cap)$/, /budget|left to spend|\bleft\b|\bplan|\bnisab\b|% of your|\*\*\d+%\*\* of/i],
  [/^(?:goals?|target|fund|pot)$/, /\b(?:put aside|goal|to go|target|saved|fund|reach|cover)/i],
  [/^(?:balances?|hold|holds|holding|sitting|contain\w*)$/, /\b(?:hold|holds|held|worth|balance|net worth|today:|has the|you have)/i],
  [/^(?:bank|cash|savings?)$/, /\b(?:bank|cash|sav|account|spending)/i],
  [/^(?:worth|wealth|wealthy|assets?|richer|poorer)$/, /\b(?:worth|wealth|own|assets?|hold)/i],
  [/^(?:more|less|fewer|higher|lower|up|increas\w*|decreas\w*|ris(?:e|en|ing)|rose|grow\w*|grew|fall\w*|fell|jump\w*|climb\w*|creep\w*|crept|cheaper|dearer|pricier|expensive|compar\w*|versus|differen\w*|chang\w*|trend\w*|better|worse|against|beat|gap)$/,
    /\b(?:more|less|up|down|higher|lower|differen\w*|same|rose|fell|went|better|worse|most|biggest|largest|gap|over|under|against|beside|than|budget of|month by month|enough|short|extra|to go)\b|\*\* left\b|, \d+%$|[+−]\S*%|📈|📉|➖/im],
  [/^(?:biggest|largest|highest|top|most|expensive|main|major|priciest|dearest|costliest|max\w*|best|worst|furthest|fullest)$/, /\b(?:most|biggest|largest|highest|top|best|worst|furthest|least|\*\*[^*]+\*\* (?:has|had|was|is|did))\b|^\W*1\.|^[^\n]*:\n- |\n- [^\n]+\n- /im],
  [/^(?:smallest|lowest|least|min\w*|cheapest)$/, /\b(?:smallest|lowest|least|cheapest|fewest)\b/i],
  [/^(?:percent\w*|share|proportion|fraction|ratio|part|split)$/, /%|\bshare\b|\bsplit\b|\n- .*\n- |\bmore a year\b/i],
  [/^(?:chances?|odds|probability|probable|risk|likelihood|likely)$/, /\b(?:chance|likely|\d+ in \d+)\b/i],
  [/^(?:emergenc\w*|rainy|cushion|buffer)$/, /\b(?:cover|emergency|ready|months?)\b/i],
  [/^(?:minus|less|plus)$/, /\b(?:income|earned|saved|savings|left|difference|net)\b/i],
  [/^(?:remaining|unpaid|outstanding|left)$/, /\b(?:left|still|to go|to pay|due|given|beyond)\b/i],
  [/^(?:away)$/, /\b(?:aside|away|put in|saving|save)\b/i],
  [/^(?:house|home|hand)$/, /\b(?:house|home|cash wallets?|rent|mortgage)\b/i],
  [/^(?:bonus|windfall|raise)$/, /\b(?:bonus|raise|would (?:finish|leave|have)|more a (?:month|year))\b/i],
  [/^(?:extra|additional)$/, /\b(?:more|extra|on top)\b/i],
  [/^(?:net)$/, /\b(?:net|you would have|kept|left)\b/i],
  [/^(?:should|ought)$/, /\b(?:will|probably|should|suggest|could|would|need|put|ready|aside|you have it|usual|budget|yours to|depends|commonly|due|zakat|yes|no|you pay for|biggest|closest)\b/i],
  [/^(?:moved?|only)$/, /\b(?:with only|only)\b/i],
  [/^(?:uni)$/, /universit|save|aside/i],
  [/^(?:often|frequently|frequent|count)$/, /\b(?:times?|transactions?|once|twice|\d+ in all|every|of \d+ months)\b/i],
  [/^(?:forecast\w*|predict\w*|project\w*|estimat\w*|expect\w*|will|gonna|tomorrow|upcoming|ahead|soon|future|if|suppose|supposing|imagine|assuming|happens?|unless)$/, /\b(?:will|would|could|probably|up to|estimate|expected|likely|next|due|coming|growing|takes|is done|in all|by [A-Z][a-z]+ 20\d\d|by \*\*[A-Z]|more a (?:year|month)|a month|put in)/],
  [/^(?:afford|enough|cover|manage|allowed|ok|okay|fine|realistic|sensible|possible|safe)$/, /\b(?:yes|no|afford|enough|fits?|cover|left|short|would leave)\b/i],
  [/^(?:bills?|subscriptions?|subscribed|due|repeat\w*|recurring)$/, /\b(?:bill|spen[dt]|subscription|due|next|month|repeat|coming|electric|phone|internet|water|rent)/i],
  [/^(?:send|sent|sending|remit\w*|transfer\w*|mov(?:e|ed|ing)|shift\w*)$/, /\b(?:sent|send|a month is|transfers?|transferred|moved|move|into|set aside|put in|takes?|paid)\b/i],
  [/^(?:eat|eats|eating|ate)$/, /^\*\*\d+ times?\b/i],
  [/^(?:food|foods|eat|eats|eating|ate|dining|dine|meals?|takeaways?|takeout)$/, /\b(?:food|eat|restaurant|grocer|dining|takeaway|coffee|snack)/i],
  [/^(?:shops?|store|stores|merchants?|payees?|supermarkets?)$/, /\b(?:went to|at |shop|names? on|grocer)/i],
  [/^(?:travel\w*|trips?|holidays?|vacations?|flights?|flying|fly|flew)$/, /\b(?:travel|trip|holiday|flight|hotel)/i],
  [/^(?:car|cars|vehicle|petrol|fuel|gas|diesel|gasoline)$/, /\b(?:car|fuel|petrol|gas|diesel)/i],
  [/^(?:kids?|child(?:ren)?|school\w*|tuition|education|courses?|books?|university|college)$/, /\b(?:kid|child|school|tuition|education|baby|course|universit)/i],
  [/^(?:doctors?|medicines?|medical|pharmacy|hospital|dentist|health|meds)$/, /\b(?:health|medic|doctor|pharmac|dentist|hospital)/i],
  [/^(?:light|power|electric\w*|energy|utilit\w*|bijli)$/, /\b(?:electric|utilit|energy|water|gas)/i],
  [/^(?:cloth\w*|shoes?|dress\w*|wear)$/, /\b(?:cloth|shoe|dress)/i],
  [/^(?:mother|father|mum|mom|dad|ammu|abbu|parents?|brother|sister)$/, /\b(?:parent|mother|father|mum|mom|dad|family help|brother|sister)|a month is about/i],
  [/^(?:ramad[ah]a?n|fasting)$/, /ramad|\b[A-Z][a-z]{2,8} \d{1,2}, 20\d\d (?:to|and)/i],
  [/^(?:clear\w*|settle\w*|repay\w*|repaid)$/, /\b(?:owe|debt|loan|paid|pay|left to pay)/i],
  [/^(?:stop\w*|quit\w*|drop\w*|cut\w*|cancel\w*|skip\w*|halv\w*|reduc\w*|trim\w*|making)$/, /\b(?:would|without|less|save|stopping|could)\b/i],
  [/^(?:negotiat\w*|haggle)$/, /better price|\bask/i],
  [/^(?:lost|lose|job|retire\w*|emergency)$/, /\b(?:cover|usual month|stop working|before you)\b/i],
  [/^(?:doubl\w*|twice|tripl\w*|rais\w*|update\w*|set|add|adding|remov\w*|delet\w*|chang\w*)$/, /\b(?:doubled|twice|would|more|times|card|can't|tell me|which one)\b/i],
  [/^(?:springs?|summers?|autumn|fall|winters?|season)$/, /\bJune\b.*\bAugust\b|\bnext\b|\b[A-Z][a-z]+(?: 20\d\d)? to [A-Z][a-z]+/],
  [/^(?:besides|except|excluding|without|apart|minus|other)$/, /\b(?:without|left out|besides|would leave|not counting|still be left|over)\b|\*\* left\b/i],
  [/^(?:repairs?|mechanic|garage|mot)$/, /\b(?:car|repair)/i],
  [/^(?:returns?|gains?|profit\w*|performance|perform\w*|growth)$/, /\b(?:gain|growth|loss|return|profit)/i],
  [/^(?:grow\w*|grew|losing|lost|lose)$/, /\b(?:gain|growth|loss|worth now)\b/i],
  [/^(?:gives?|yields?|earns?|returns?)$/, /% a year/i],
  [/^(?:dividends?)$/, /\b(?:other|dividends?|invest\w*)\b/i],
  [/^(?:worth|value)$/, /\bit would be|\bis at \*\*|\bnow, so\b/i],
  [/^(?:repayments?)$/, /\b(?:paid|owe|loan)/i],
  [/^(?:above|below|over|under|zero|enough)$/, /\b(?:stay within|above|below|over|under|leave|none is due|counts|least|chance|less|more)\b/i],
  [/^(?:overspen\w*|overspending|bust|exceed\w*)$/, /\b(?:more|less)\b|\b(?:over|under|budget|within|more than you earned|left)\b(?! \*\*)/i],
  [/^(?:tips?)$/, /\b(?:tips?|save|saves|saving|less|could|would|ideas?)\b/i],
  [/^(?:one-?off|together|whole|entire)$/, /./],
  [/^(?:earlier|later|then|while|sofar|long|far|soon|quick\w*|old|new|big|small|high|low|large|huge|good|bad|poor)$/, /./],
  [/^(?:why|reason|reasons|because|cause)$/, /\b(?:because|mostly|biggest changes?|went up|more on|less on|reason|due to|came from|most of)/i],
  [/^(?:people|person|persons|head|capita)$/, /\b(?:person|people|each)\b/i],
  [/^(?:interest|riba)$/, /interest|added each month/i],
];
/** Everyday words for one thing, beside the name it has in the answer. */
const NUMBER_WORDS = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 };
const CURRENCY = new Map([...MONEY].flatMap(([code, m]) => [[code.toLowerCase(), code], ...m.name.toLowerCase().split(" ").map((w) => [w, code])]).concat([["dollar", "USD"], ["buck", "USD"], ["quid", "GBP"], ["pound", "GBP"], ["rupee", "INR"], ["riyal", "SAR"], ["rial", "OMR"], ["euro", "EUR"], ["taka", "BDT"], ["dirham", "AED"]]));

/** One letter wrong, missing, extra or swapped, in a word long enough for that to be a slip. */
const slip = (a, list) => a.length > 5 && list.some((b) => b.length > 4 && isTypo(a, b));
/** Everyday words of money, so that "balnce" and "budgt" are read as what they are. */
const CONCEPTS = "budget income salary savings balance invest investment investments expenses groceries zakat charity goals target restaurant electricity percent holiday insurance percentage mortgage subscription subscriptions forecast predict compare biggest highest lowest transfer clothes medicine".split(" ");
/** A country they named is used when its money is in the answer. */
const PLACE = new Map([["india", /₹|INR/], ["uk", /£|GBP/], ["britain", /£|GBP/], ["england", /£|GBP/], ["usa", /\$/], ["america", /\$/], ["states", /\$/], ...[...COUNTRIES].map(([, c]) => [String(c.short || c.name).toLowerCase(), new RegExp(`\\b${c.currency}\\b|${(MONEY.get(c.currency)?.symbol || c.currency).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`)])]);
/** Short words with a letter dropped or two swapped: "lst", "muhc", "eanr". Too short for isTypo, so only these few. */
const SHORT_ONES = "much last month months spend spent earn earned save saved income year week money with from many show what does have total wallet".split(" ");
const shortSlip = (w) => !SHORT_ONES.includes(w) && !ASKED.some(([asks]) => asks.test(w)) && w.length > 2 && w.length < 7 && SHORT_ONES.find((c) => c !== w && c[0] === w[0] && (
  (w.length < c.length && c.length - w.length < 3 && c.replace(/[aeiou]/g, "") === w.replace(/[aeiou]/g, "")) || (w.length === c.length - 1 && [...c].some((_, i) => c.slice(0, i) + c.slice(i + 1) === w))
  || (w.length === c.length && [...c].some((_, i) => i > 0 && c.slice(0, i) + (c[i + 1] || "") + c[i] + c.slice(i + 2) === w))));
const LONG = [...EMPTY].filter((w) => w.length > 5);
const hasFigure = (text) => /\d/.test(text) && /[\p{Sc}%]|\b[A-Z]{3}\s?\d|\*\*(?!20\d\d\*\*)[\d,.]+\*\*|\b\d+ (?:months?|years?|times)\b/u.test(text);

/**
 * The first words that matter in a question and were not used in an answer with a figure, or "".
 * @param {string} question
 * @param {string} answer
 * @param {{ means?: Record<string, string>, names?: string[], today?: string }} [known] `means` are everyday words for the categories, by id
 */
export function notCovered(question, answer, { means = {} } = {}) {
  const said = String(answer || "").replace(/```[\s\S]*?```/g, " ").replace(/\n+_[^\n]*_\s*$/g, " ");
  if (!hasFigure(said) || /^(?:Give a rate of up to|That is more than 100 years)/.test(said)) return "";
  // What limits the figure comes first: "after September", "which day", "at weekends" are never passed over as small words.
  const limit = limitMissed(question, said);
  if (limit) return limit;
  const lower = said.toLowerCase(), roots = new Set(wordsOf(said).flatMap((w) => w.split("-")).map(root)), numbers = new Set((said.match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => Number(n.replace(/,/g, ""))));
  /** The other words for what the answer is about: "petrol" beside Fuel. */
  const alike = new Set(Object.entries(means).filter(([id, words]) => [id, ...words.split(" ")].some((w) => w.length > 2 && roots.has(root(w)))).flatMap(([id, words]) => [id, ...words.split(" ")]).map(root));
  const text = String(question || "").replace(/[’]/g, "'").replace(/\S+@\S+/g, " ");
  const own = [...wordsOf(said), ...Object.values(means).join(" ").split(" ").filter((x) => alike.has(root(x)))], run = [];
  // What a plan is for changes nothing in the sum: "to save for a wedding of 25k".
  const plan = /\bput aside\b|\bTo save\b|\bput in\b|\byou would have\b|\btakes?\b|\bset aside\b/.test(said) ? text.replace(/\b((?:sav(?:e|ing)|have|reach|get|to pay|(?:goal|target) is \S*\d)\b[^?.]*?\bfor (?:an? |the |our |my )?)(?!\d|the last|the past)[\p{L}' -]{3,30}?(?= (?:of|in|by|within|before|with|please|thanks)\b|[,?.]|$)/iu, "$1") : text;
  const eitherOr = /\bor\b/i.test(text) && (said.match(/^- \*\*(?!Total)/gm) || []).length > 1;
  // "Net worth in 10 years" is told as what they would have.
  const ahead = /\byou would have\b/i.test(said);
  for (const heard of wordsOf(plan).flatMap((x) => (x.includes("-") ? x.split("-") : [x])).map((x) => x.replace(/'$/, ""))) {
    const typed = EMPTY.has(heard) ? heard : heard.replace(/(?<=.{3})'s$/, "");
    const w = typed.length > 4 && !EMPTY.has(typed) && !roots.has(root(typed)) && !CONCEPTS.includes(typed) && !ASKED.some(([asks]) => asks.test(typed)) ? CONCEPTS.find((c) => isTypo(typed, c)) || shortSlip(typed) || typed : !EMPTY.has(typed) && !roots.has(root(typed)) && shortSlip(typed) || typed;
    const r = root(w);
    const fine = w.length < 2 || EMPTY.has(w) || roots.has(r) || alike.has(r)
      || (w in SHORT && new RegExp(`\\b(?:${MONTHS[SHORT[w]].slice(0, 3)})`, "i").test(lower)) || (CURRENCY.has(w) || CURRENCY.has(w.replace(/s$/, ""))) || w in NUMBER_WORDS || (ahead && /^(?:net|worth|wealth|rich)$/.test(w)) || PLACE.get(w)?.test(said) || (eitherOr && /^(?:more|less|most|least|bigger|cheaper|costlier|higher|lower)$/.test(w)) || slip(w, LONG) || slip(w, MONTHS) || slip(w, own) || !/^[a-z']+$/.test(w)
      || ASKED.some(([asks, shows]) => asks.test(w) && shows.test(said));
    if (!fine) run.push(w); else if (run.length) break;
  }
  if (run.length) return run.slice(0, 3).join(" ");
  // A number they gave has to be in the answer, or be how many things or months it shows.
  const spoken = digitsFromSpokenNumbers(text.replace(/\ban? (?=\d)/gi, "")).replace(/(?<![\d.,])00(?!\d)/g, " ").replace(/(\d[\d,]*(?:\.\d+)?)\s?(k|thousand|lakhs?|lacs?|million|crores?)\b/gi, (_all, n, by) => String(Math.round(Number(n.replace(/,/g, "")) * ({ k: 1e3, t: 1e3, l: 1e5, m: 1e6, c: 1e7 })[by[0].toLowerCase()]))), ranked = /\b(?:top|last|past|next|previous|first|biggest|largest|smallest|these|those|the)\s+$/i, unit = /^\s*(?:days?|weeks?|months?|years?|yrs?|things?|ways?|tips?|biggest|largest|categories|categor|most|times|people|kids|of us)\b/i;
  for (const m of spoken.matchAll(/(?<![\p{L}\d.,/-])\d[\d,]*(?:\.\d+)?(?![\d/])/gu)) {
    const n = Number(m[0].replace(/,/g, "")), after = spoken.slice(m.index + m[0].length);
    if (numbers.has(n) || numbers.has(n * 52 / 12) || numbers.has(Math.round(n * 52 / 12)) || numbers.has(Math.round(n * 5200 / 12) / 100) || (n <= 600 && unit.test(after)) || /^\s?(?:%|percent|per cent)/i.test(after) && /\bbudget of\b|rate of up to/i.test(said) || /rate of up to|100 years away/.test(said) || [...numbers].some((x) => Math.abs(x - n) <= 0.5 && n > 100) || (n <= 31 && (ranked.test(spoken.slice(0, m.index)) || /^(?:st|nd|rd|th)\b|^\s*(?:latest|last|newest|most recent)\b/i.test(after))) || (n >= 1990 && n <= 2100) || (n <= 31 && new RegExp(`(?:${Object.keys(SHORT).join("|")})\\s*$|^\\s*(?:of )?(?:${Object.keys(SHORT).join("|")})\\b`, "i").test(`${spoken.slice(0, m.index)}`) )) continue;
    if (n <= 31 && new RegExp(`^\\s*(?:of )?(?:${Object.keys(SHORT).join("|")})\\b`, "i").test(after)) continue;
    return m[0];
  }
  // What has been is not answered by what may come.
  if (/\b(?:did|was|were|spent|went|paid)\b/i.test(text) && !/\b(?:will|next|if|would|by|until|coming|expect\w*|should|could|can)\b/i.test(text) && /^You will probably/.test(said)) return (text.match(/\b(?:was|were|did|spent|went|paid)\b[^?.!]*/i) || [""])[0].split(" ").slice(0, 6).join(" ");
  return "";
}
