/**
 * The questions Barakah writes itself: the buttons under an answer, and the ones it offers when it is not sure.
 * A tap sends one back as if it had been typed, and it may name a category or a month that the person never said, so
 * it is never sent to an AI service. Barakah wrote it, so it needs no help to read it either.
 * tests/assistantOutgoing.test.js puts every button through this: a new wording there needs a line here.
 */
import { COUNTRIES } from "../../src/countries.js";
import { inHome } from "../../src/homes.js";

const MONTH = "(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)", YEAR = "20\\d\\d", DAY = `${MONTH} \\d{1,2},? ${YEAR}`;
const TIME = `(?: (?:today|yesterday|(?:this|last|next) (?:week|month|quarter|year)|(?:in|for|over) the last \\d+ (?:days|weeks|months|years)|(?:in|for) (?:${MONTH}(?: ${YEAR})?|${YEAR})|on ${DAY}|since ${DAY}|from ${DAY} to ${DAY}|by month(?: this year| in ${YEAR})?))?`;
/** A category or a shop as it is written in their own lists, but no second question hidden in one. */
const WORD = "(?!(?:when|while|if|without|except|excluding|besides|versus|vs|compared|than|but|because|not)\\b)[^\\s?!:;]{1,40}";
const NAME = `(?!(?:me|us|it|that|this|them|average|everything|too|much)\\b)(?=[\\p{L}\\p{N}])${WORD}(?: ${WORD}){0,5}?`;
const WHO = "(?:i|we|our family)", OUR = "(?:our|my|our family'?s)", TWO = `(?: (?:in ${YEAR} and ${YEAR}|from ${YEAR} to ${YEAR}|by year))`;
const KIND = "(?:spending|income|savings|investments?|fixed costs)", DOES = "(?:spend|earn|save|invest)";

const FORMS = [
  `how much did ${WHO} ${DOES}${TIME}`, `how much (?:did|do) ${WHO} spend on ${NAME}(?: a month)?${TIME}`, `how much did ${WHO} earn from ${NAME}${TIME}`,
  `compare ${OUR} (?:(?:income and |top )?${KIND}(?: categories)?|zakat|${NAME} ${KIND})${TWO}`, `compare the exchange rate${TWO}`, `compare ${OUR} spending this month and last month`,
  `what share of ${OUR} spending${TIME} was ${NAME}`, `what share of ${OUR} income${TIME} did we save`,
  `(?:what are|what were) ${OUR} (?:top (?:\\d+ )?(?:spending )?categories|biggest expenses)${TIME}`, `what was ${OUR} biggest expense${TIME}`,
  `show ${OUR} (?:monthly )?(?:spending|fixed costs)(?: on ${NAME})?(?: for the last \\d+ months|${TIME})`, `show a chart of ${OUR} (?:income and )?${KIND}${TIME}`,
  `show each (?:of ${OUR} investments|${NAME} transaction)${TIME}`, `show my (?:last daily transactions|daily wallets|last transactions|wallets|${NAME})${TIME}`,
  `which (?:month|year) did ${WHO} ${DOES} the most${TIME}`, `which country (?:spent|earned|invested|saved) more${TIME}`, `(?:are we|is our family) on track with ${OUR} investment target${TIME}`,
  `did ${WHO} ${DOES} more(?: on ${NAME})? this (?:month|year) than last (?:month|year)`, "what is left in my daily budget(?: this month)?", "how is my daily this month",
  "analy[sz]e (?:my|our family'?s) (?:last \\d+ months|spending for the last \\d+ months)(?: and show where i can save)?", `summari[sz]e(?: our family'?s money)?${TIME}`,
  `how much zakat (?:is due|have we paid|has our family paid)${TIME}`, `what counts towards ${OUR} zakat${TIME}`, `what is the nisab for ${OUR} zakat`, `explain how ${OUR} zakat is worked out`,
  `suggest a budget(?: for (?:me|us|our family|${NAME}))?`, "where can i save money", "how do i ask the household owner(?: for help)?", "what bills (?:are coming up|do i have)", "how am i doing with my money", "how many months would my savings last", `what if ${OUR} income drops by [\\d.,]+ a month`,
  "convert \\p{Sc}?[\\d,]+(?: \\p{L}+)? to [\\p{L} ]{3,40}", "(?:is|what is) this year'?s exchange rate(?: frozen)?", "what can (?:each role|you help me with|viewers and editors) do", "what can you help me with", "what is my role",
  "who has access to our (?:household|family'?s money)", "who is the owner", "what will change once i confirm", "what changes can you make for me",
].map((form) => new RegExp(`^${form}$`, "iu"));

const places = [...COUNTRIES.keys()].map(inHome).sort((a, b) => b.length - a.length).map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const WHERE = new RegExp(`\\s(?:in all countries|in (?:${places.join("|")}))(?=$|\\s(?:this|last|in|on|from|since|by|was|did|and|for|was)\\b)`, "giu");

/** @param {string} message */
export function isOwnWording(message) {
  const text = String(message || "").replace(/[‘’]/g, "'").replace(/[*_]/g, "").replace(/\s+/g, " ").replace(/[\s?.!]+$/, "").trim();
  if (!text || text.length > 200) return false;
  const plain = text.replace(/ in daily$/i, "").replace(WHERE, "");
  return FORMS.some((form) => form.test(plain) || form.test(text));
}
