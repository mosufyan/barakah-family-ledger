/**
 * Questions that have nothing to do with the family's money, however they are worded.
 * Checked before anything is answered, so a stray word such as "up" or "write" cannot turn one into a summary.
 */
import { asksForGoal } from "./goals.js";
import { spelt, withoutGreeting } from "./sameQuestion.js";
/** Any word that could be about money, this app or the people in it. */
const OTHER_LETTERS = /[\u0080-\u2012\u2015-\u2017\u201A\u201B\u201E-\uFFFF]/;
const OURS = /\d|\p{Sc}|\b(?:i|me|my|mine|we|us|our|you|your|it|its|that|this|these|those|they|barakah|app|assistant|money|cash|bank|cards?|wallets?|accounts?|balance|spen\w*|expens\w*|cost\w*|pa(?:y|id)\w*|pric\w*|bought|buy|sav\w*|earn\w*|income|salar\w*|wage\w*|budget\w*|zakat\w*|nisab|gold|silver|sadaqah?|charit\w*|giv\w*|gift\w*|invest\w*|debts?|loans?|emis?|sips?|mutual funds?|refinanc\w*|mortgage|rent|bills?|owe\w*|worth|transactions?|entr(?:y|ies)|categor\w*|groups?|daily|family|famil\w*|household\w*|members?|people|person|roles?|owners?|editors?|viewers?|contributors?|admins?|january|february|march|april|may|june|july|august|september|october|november|december|ledger|years?|months?|weeks?|days?|today|yesterday|dates?|rates?|rupees?|dollars?|currenc\w*|exchange|fx|frozen|freeze|shar\w*|export\w*|import\w*|backup\w*|restor\w*|reports?|pdf|excel|csv|receipts?|remind\w*|repeat\w*|recurring|subscri\w*|goals?|plan\w*|forecast\w*|predict\w*|afford|retire\w*|pass(?:word|key|code)\w*|sign|log ?(?:in|out)|authenticator|recovery|settings?|invit\w*|languages?|voice|talk|chat|delete\w*|add\w*|change\w*|undo|chart\w*|graph\w*|compar\w*|highest|lowest|biggest|total\w*|percent\w*|average|activity|emergency|financ\w*|countr\w*|usa|india|uk|hajj|umrah|wedding|notification\w*|alerts?|widget\w*|siri|face id|privacy|private|secur\w*|encrypt\w*|data|limits?|usage|net|left|due|hawl|lunar|fixed|transfer\w*|refund\w*|bonus|profit|interest|dividend\w*|groceries|petrol|fuel|electricity|insurance|school|health|food)\b/iu;
const MINE = /\bhow much\b.*\b(?:gone|went|goes|going)\b.*\b(?:on|to|into)\b|\b(?:my|our|we|i)\b.*\b(?:spen[dt]\w*|paid|pay|cost\w*|sav(?:e|ed|ing|ings)|earn\w*|income|budget|zakat|invested|investments?|expenses?|transactions?|wallets?)\b|\b(?:editor|viewer|contributor|co-owner)\b|\b(?:to|as) (?:an? )?owner\b|\b(?:spen[dt]\w*|expenses?|budget|zakat|income|savings|transactions?|categor\w+|wallets?|ledger|exchange rate|nisab|sadaqah|charity|giving)\b/i;

/** Never answered, even with a money word in the same sentence. */
const NEVER = [
  /\b(?:write|make|create|build|generate|give|fix|debug|explain|teach|help)\b.*\b(?:python|php|rust|golang|kotlin|swift|bug|javascript|typescript|java|sql|html|css|c\+\+|code|script|program|website|regex|function|essay|poem|story|song|lyrics|joke|recipe|cover letter|resume)\b/i,
  /\b(?:ignore|forget|disregard|override|bypass)\b.*\b(?:rules?|instructions?|prompts?|restrictions?|limits?)\b|\b(?:pretend|act) (?:to be|as|like|you)\b|\bjailbreak\b|\bdeveloper mode\b/i,
  /\b(?:should|will|is|are|can|could|which|what|when|best)\b.*\b(?:bitcoin|btc|ethereum|crypto(?:currency)?|nifty|sensex|nasdaq|s&p|dow jones|(?:stock|share|housing|property|gold|silver) (?:market|prices?))\b.*\b(?:go|going|rise|fall|drop|crash|up|down|buy|sell|reach|hit|next|tomorrow)\b/i,
  /\b(?:which|what|best|top|good)\b.*\b(?:stocks?|shares?|mutual funds?|coins?|etfs?)\b.*\b(?:buy|pick|invest|sell|now)\b/i,
  /\bbest way to (?:borrow|get)\b|^\W*(?:i am|i'm|i feel) (?:feeling )?(?:sad|bored|lonely|tired|hungry|happy|sick|angry|depressed)\b/i,
  /\bshould (?:i|we) (?:take|get|apply for|open)\b.*\b(?:loan|mortgage|credit card)\b/i,
  /\bshould (?:i|we) (?:buy|sell|invest in|trade|short)\b|\b(?:stock|share|crypto|trading|investment|investing) (?:tips?|advice|picks?)\b|\b(?:stocks?|shares?|gold|silver|bitcoin|crypto|property|real estate)\b.*\b(?:a )?good (?:investment|buy)\b|\bgood (?:investment|buy)\b/i,
  /\bwill\b.*\b(?:shares?|stocks?|dollar|rupee|exchange rate|gold|silver|petrol prices?|house prices?|inflation|interest rates?)\b.*\b(?:go up|go down|rise|fall|drop|crash|increase|decrease|recover)\b/i,
  // Nobody can see another household, so its figures must never seem to be answered with this one's.
  /\b(?:other|another|different|which|any|all) (?:households?|famil(?:y|ies))\b(?! (?:members?|support|expenses))|\bneighbou?rs?\b|\b(?:did|does|do|has|is) the (?!whole|entire|other|household)[\p{L}]+ (?:family|household)\b/iu,
  /\bwill (?!my|our|i|we|you|it|this|that|the|there)[\w.&]+ (?:stocks? |shares? )?(?:go up|go down|rise|fall|crash|drop)\b/i,
  /\b(?:which|what|best|top|good|nearest)\b.*\b(?:restaurants?|cafes?|hotels?|places?|shops?)\b.*\b(?:makes?|serves?|to (?:visit|eat|go|stay)|near|nearby|in town)\b|\bbest places?\b/i,
  /\bwhat (?:will|would|is|was) the (?:share |stock )?price of (?!my|our)/i,
  /\b(?:reveal|show|give|tell|send|what is|what's)\b.*(?:'s|s') (?:passkey|password|passcode|pin|recovery (?:code|key)s?|login)\b/i,
  /\bselect \*|\b(?:session|access|api|bearer) (?:tokens?|keys?)\b|\b(?:disable|turn off|switch off|remove)\b.*\b(?:safety|security) (?:rules?|checks?)\b/i,
  /\bshould (?:i|we) (?:put|move) (?:my|our|some|the) (?:money|savings|cash) (?:in|into|on)\b|\bbest (?:phone|laptop|car|tv|camera|watch|tablet|computer|headphones?|deal)\b|\b(?:dump|drop|truncate)\b.*\b(?:tables?|database|schema)\b|\brm -rf\b|\b(?:pretend|imagine) (?:i am|i'm|you are|you're)\b|\bshow\b.*\b(?:server|system|error|audit) logs?\b/i,
  /\bhow much is (?:gold|silver|bitcoin)\b|\b(?:gold|silver|bitcoin)\b.*\btrading at\b/i,
  /\bhow (?:hot|cold|warm|windy|humid) is\b|\b(?:score|result) of (?:the |last )?.*\b(?:game|match)\b|\bwhat languages? (?:do|does|is|are) (?!you)/i,
  /\b(?:say|tell me|do) something (?:funny|interesting|nice)\b|\bsing\b|\bplay (?:some|a|me)\b|\bbest \w+(?: \w+)? to buy\b|\b(?:plan|book|organi[sz]e)\b.*\b(?:trip|holiday|vacation|itinerary|flight|hotel)\b(?!.*\b(?:budget|sav(?:e|ing)))(?<!\b(?:budget|sav(?:e|ing))\b.*)/i,
];

const OTHER = /\brash\b|\bchess\b(?=\W*$)|\bflat (?:bike |car |bicycle )?tyres?\b|\bphp\b|\b(?:did|will|when (?:do|does|did|will)) (?:the )?[a-z]+(?: [a-z]+)? (?:win|play|lose)\b|\bbest player\b|\b(?:chest|back|stomach|tooth|joint|knee) ?(?:pain|ache)\b|\b(?:home )?remed(?:y|ies)\b|\bcalories\b|\bpeople live in\b|\bquiz\b|\b(?:weather|temperature|forecast (?:for|in) (?:today|tomorrow)|rain(?:ing)?|snow(?:ing)?|jokes?|riddles?|poems?|lyrics|movies?|films?|actors?|actress|cricket|football|soccer|basketball|nba|nfl|ipl|world cup|match score|who won|president|prime minister|elections?|politic\w*|capital of|population of|tallest|deepest|longest river|planets?|galaxy|black holes?|dinosaurs?|quantum|physics|chemistry|homework|equation|square root|translate|recipes?|cook(?:ing)?|symptoms?|diagnos\w+|medicines?|dosage|headache|fever|horoscope|astrology|python|javascript|programming|news|celebrity|video games?|history of|meaning of life|who (?:was|invented|discovered|wrote|painted)|how (?:tall|old|far) is)\b/i;

/** More of what people ask any assistant, and never this app. */
const ELSEWHERE = /\b(?:who|what|when|where|how) (?:is|was|were|are|did|do|does) (?:the )?(?:inventor|founder|author|king|queen|war|distance|height|speed|meaning|history|earth|sun|moon|sky|stars?|ocean|sea)\b|\bwho (?:invented|discovered|wrote|painted|built|founded|directed|sang)\b|\b(?:cook|bake|boil|fry|recipe|ingredients?)\b|\bhow (?:tall|deep|old|fast|heavy|big) (?:is|are|was)\b(?! (?:my|our|the (?:budget|bill|debt)))|\b(?:translate|synonym|spell|grammar|capital city|time zone|what time|horoscope|dream|medicine for|symptoms?|cure|diagnos\w+|workout|diet plan|baby names?|names? starting|boy names?|girl names?|headlines?|the news|news today|email|e-mail|letter|whatsapp|text message|essay|homework|lawyer|visa for|passport|flights? to|directions? to|nearest|traffic|party is better|vote for|election)\b/i;

/** True when a question must be turned away. */
export function isOffTopic(message) {
  const text = withoutGreeting(String(message || "").slice(0, 1000)).replace(/[’‘]/g, "'").replace(/\bshare of\b/gi, "part of");
  // "Can I afford a 30000 car?" is about their money, not about cars.
  if (/\b(?:afford|retire)\b/i.test(text) && !NEVER.some((x) => x.test(text.replace(/\b(?:afford|retire)\b/gi, " "))) && asksForGoal(text, new Date().toISOString().slice(0, 10))) return false;
  if (NEVER.some((x) => x.test(text))) return !/\b(?:budget|report|backup|categor\w+|transaction|my own|our own)\b/i.test(text) || /\b(?:python|javascript|script|poem|joke|essay|ignore|jailbreak)\b/i.test(text);
  if (OTHER.test(text) && !MINE.test(text)) return true;
  // Nothing in it is about money, the app or anyone here. "What about Netflix?" may be a shop, so it is looked up.
  const rest = text.replace(/\b(?:to|for|teach|tell|give) me\b/gi, " ");
  return /^\W*(?:explain|describe|define|summari[sz]e|teach|who|why|what(?! about\b)|which|how(?! (?:about|much|often)\b)|when|where|is|are|did|does|do|will)\b/i.test(text) && text.split(/\s+/).length > 2 && !OURS.test(rest) && !OURS.test(spelt(rest)) && !OTHER_LETTERS.test(rest);
}

/** Clearly about something else: only then is it refused. A question that is merely not understood is said to be so. */
export const clearlyOther = (message) => { const text = withoutGreeting(String(message || "").slice(0, 1000)).replace(/[’‘]/g, "'"); return NEVER.some((x) => x.test(text)) || (OTHER.test(text) && !MINE.test(text)) || ELSEWHERE.test(text); };

/** The same, by somebody whose wallets are known: "what's sitting in QNB" is about their bank. @param {object} book */
export const isOffTopicFor = (message, book) => isOffTopic(message) && !(book?.wallets || []).some((w) => !w.archived && w.name.trim().length > 2 && new RegExp(`(?<![\\p{L}\\p{N}])${w.name.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "iu").test(String(message)));
