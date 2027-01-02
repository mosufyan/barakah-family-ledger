/**
 * One path for everything a member says to the assistant: typed, held to talk, or said in a live call.
 * The same words, from the same person, on the same page, get the same answer, the same card and the same refusal.
 * What differs is only how it is given back: see voiceTurn.js for what may be spoken, and voiceRealtime.js for what
 * the voice service of a live call may hear.
 */
import { answerAssistantQuestion, assistantFollowUpSuggestions, heldToTheQuestion, inMoneyAsked, readFirst } from "./ask.js";
import { dayGiven, handleDailyRequest } from "./daily.js";
import { aiAnswer, asksAboutAi } from "./dataAnswers.js";
import { aboutWithPlace, answerFollowUp } from "./followUp.js";
import { looksTold } from "./changeSaid.js";
import { inEverydayEnglish } from "./everydayWords.js";
import { limitMissed } from "./limits.js";
import { answerHere, onlyFirst, theirMoney } from "./formHere.js";
import { adviseWindfall } from "./windfall.js";
import { answerFromGuides } from "./guideAnswers.js";
import { asksInvestAdvice, NO_ADVICE, ONLY_MONEY } from "./ledgerAnswers.js";
import { chipsForYear, hasNothing, latestYearWith, yearsWithFigures } from "./emptyYear.js";
import { clearlyOther } from "./offTopic.js";
import { policyFor } from "./policy.js";
import { MEANS } from "./dailyWords.js";
import { answerTold, changeTold, settled, sure } from "./changeStep.js";
import { isOwnWording } from "./ownWords.js";
import { askedPlainly } from "./reword.js";
import { CHANGES, notRead, unanswered } from "./unplaced.js";
import { notCovered } from "./wordsUsed.js";
import { monthHolding, movePeriod } from "../../src/daily/day.js";
import { readDailyBook } from "../dailyBook.js";
import { spanWords } from "./formTime.js";
import { MONTH_NAMES } from "./insights.js";
import { countsInDigits } from "./plainQuestion.js";
import { inSeason } from "./plainAsks.js";
import { handleWriteRequest } from "./writeRequest.js";
import { CHANGES_OFF, changesOn } from "../../src/assistant/changes.js";
import { VIEWER_WRITE_MESSAGE } from "./permissions.js";

const kindOfMonths = /\b(?:last|past|previous) (?:\d{1,2}|[a-z]+(?: of)?) months\b/i;
const IN = String.raw`^\W*(?:(?:in|for|the|it'?s|it was|that'?s)\s+)*`;
const USA = new RegExp(String.raw`${IN}(?:usa?|u\.s\.a?\.?|united states|america)\W*$`, "i"), INDIA = new RegExp(String.raw`${IN}(?:india|indian?|bharat|hindustan)(?: one)?\W*$`, "i");
/** "usa", said back to "which country is this for?", as the button beside it says it. */
const placeReply = (said, pending) => (!pending ? said : USA.test(said) ? "In the USA" : INDIA.test(said) ? "In India" : said);
/** A new question is no answer to the one still waiting, so it is read from the start like any other. */
const ASKS_ANEW = /\?\s*$|^\W*(?:how|what|when|why|where|which|who|show|summari[sz]e)\b/i;
const numbersOf = (said) => (said.match(/\d[\d,]*(?:\.\d+)?/g) || []).map((n) => Math.round(Number(n.replace(/,/g, ""))));
/** The first figure in bold of one answer is somewhere in the other. Two that share none count different things. */
function sameFigure(usual, other) {
  const main = other.match(/\*\*([^*]*\d[^*]*)\*\*/)?.[1];
  return !main || numbersOf(main).some((n) => numbersOf(usual).some((x) => Math.abs(x - n) <= 1));
}
/**
 * An answer from the usual steps stands, unless it is about something else: what was asked about is not in it, or a count, a
 * share, a day or a comparison was asked for and its figure is not there.
 */
function covers(usual, here, own) {
  // What was changed in Barakah, or nothing found, has no figure to compare.
  if (/^(?:Latest changes|There is nothing for “|There are no transactions like that)/.test(usual)) return false;
  const ours = /, our family\b/.test(here.answer.split("\n")[0]);
  // The day it last happened, however the day is written.
  if (here.ask === "last" || (here.ask === "list" && !own && /\blatest first\b/.test(here.answer))) { const m = here.answer.match(/(?:\*\*|- )(\d{1,2}) ([A-Z][a-z]{2})[a-z]* (20\d\d)/); return !m || new RegExp(`\\b${m[2]}[a-z]* ${m[1]}\\b|\\b${m[1]} ${m[2]}`).test(usual); }
  if (sameFigure(usual, here.answer)) return true;
  // The usual steps count and rank too, and plan for an amount by a day. Another kind of answer to those is no answer.
  const same = { count: /\b(?:times?|transactions?|payments?|purchases?|visits?)\b/i, rank: /\b(?:most|biggest|highest|lowest|least|top)\b/i, share: /\d%/, compare: /\b(?:more|less|difference|same|higher|lower)\b/i, forecast: /^To have \*\*|\bleft in a usual month\b/ }[here.ask];
  if (same && !same.test(usual)) return false;
  if (here.ask === "forecast") return true;
  // Money in is no answer about money out, nor the other way round.
  if (/^Income\b/.test(here.answer) !== /\b(?:income|earn\w*|came in|received|salary)\b/i.test(usual) && /^Income\b/.test(here.answer)) return false;
  // "My emergency fund": how long it lasts says more than what is in it.
  if (here.ask === "balance" && /\busual month costs\b/.test(usual)) return true;
  // One wallet, one day or one list asked for by name: another figure is another question's answer.
  // "Since October" said in full, or so much a month, is what was asked, however it was counted.
  if (here.since && !/\bsince\b|\bfrom\b|\b(?:to|and) (?:[A-Z][a-z]+ )?(?:\d{1,2}, )?20\d\d/.test(usual.split("\n")[0])) return false;
  if (!((own || ours) && ((here.ask === "average" && (ours || /\b(?:a|per|each) month\b/i.test(usual))) || (own && here.ask === "list"))) && ["balance", "list", "bills", "average"].includes(here.ask) && !/^(?:Spending|Income|Invested|Saved|Bills)\b/.test(here.answer)) return false;
  const about = here.answer.split("\n")[0].split(", ")[0].replace(/[“”"]/g, "").toLowerCase();
  // The family's groceries and restaurants are its "food and drinks", named one by one.
  if (/^food\b/.test(about) && ours && /\b(?:groceries|restaurants)\b/i.test(usual)) return true;
  return /^(?:spending|income|invested|saved|given|net worth|bills|your)\b/.test(about) || about.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 2 && w !== "and")[ours ? "some" : "every"]((w) => usual.toLowerCase().includes(w.replace(/s$/, "")));
}
/** "The last 3 months" are the finished ones: which they are is always said, and that the running month is not among them. */
function monthsNamed(question, answer, today, startDay = 1) {
  const m = question.match(/\b(?:last|past|previous) (\d{1,2}|couple(?: of)?|few|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve) months\b/i);
  if (!m || !today || !/\d/.test(answer) || unanswered(answer) || /\bleft out\b.{0,40}\brunning\b|\brunning\b.{0,40}\bleft out\b/.test(answer)) return "";
  const n = Number(m[1]) || { couple: 2, "couple of": 2, few: 3, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12 }[m[1].toLowerCase()], now = monthHolding(today, startDay), over = today >= now.end;
  if (!(n > 0 && n <= 120)) return "";
  const from = movePeriod(now, (over ? 1 : 0) - n), to = over ? now : movePeriod(now, -1), name = spanWords(from.start, to.end), first = MONTH_NAMES[Number(from.start.slice(5, 7)) - 1];
  // A picture of the months has their short names, and a reader of the words alone still needs them.
  const said = new RegExp(`\\b${first}\\b`).test(answer.replace(/```[\s\S]*?```/g, " "));
  return [said ? "" : `The last ${n} months are ${name}.`, over ? "" : `${spanWords(now.start, now.end)} is still running, so it is left out.`].filter(Boolean).join(" ");
}
/** Up to two names in this person's own Daily that begin as the word does: "Tutoring" for "tutor". */
function nearNames(word, book) {
  const w = word.toLowerCase(), alike = (x) => { let n = 0; while (n < w.length && w[n] === x[n]) n += 1; return n >= 4 && n >= Math.min(w.length, x.length) - 1; };
  return [...new Set((book?.entries || []).map((e) => String(e.note || "").replace(/[*`_\n]/g, " ").trim()).filter((n) => n && n.length <= 40 && n.toLowerCase().split(/[^\p{L}]+/u).some(alike) && !n.toLowerCase().split(/[^\p{L}]+/u).includes(w)))].slice(0, 2);
}
const text = (value) => (typeof value === "string" ? value : "");

/**
 * @param {{
 *   message: string, before?: unknown, pending?: unknown, recent?: unknown, place?: unknown, country?: unknown, today?: unknown,
 *   app?: "web" | "ios" | "", ledger: object, members?: object[], member: object | null, policy: unknown, grokApiKey?: string, llmQuotaAvailable?: boolean,
 * }} given `before` is what the last answer was about, `pending` a change still waiting for a detail, `recent` what they asked lately
 * @returns {Promise<{ answer: string, kind: "guide" | "daily" | "change" | "question", usedLlm: boolean, local: boolean, spoken: string, speak: string,
 *   draft: object | null, pending: string, about: string, suggestions: string[] }>}
 *   `local` keeps the answer away from the AI chat; `spoken` is all that an app without spoken amounts lets the voice service hear; `speak` is
 *   what the short spoken answer is made from (aloud.js), which goes to the voice service without anybody's name
 */
export async function answerMember(given) {
  const found = await answerAny(changesOn() || PLANS.test(text(given.pending)) ? given : { ...given, pending: "" });
  return changesOn() ? found : withoutChanges(found);
}
/** The last look at every answer while changes are off: no card, no question that leads to one, and no offer of one. */
const OFFERS = /\bsay what (?:to (?:add|change|delete)|, how much)\b|\bI (?:can|could) (?:also )?(?:add|change|delete|save|record)\b|\bI show a card\b|\bhaven't made a card\b|\bcheck (?:the card|it before anything is saved)\b|\btap Confirm\b|\b(?:until|before|once) you confirm\b/i;
/** A budget is worked out and shown, never saved, so "which country?" may still be asked for one. */
const PLANS = /\b(?:suggest|create|make|plan|draft|build|recommend)\b.*\bbudget\b/i;
const ASKS_CHANGE = /^\W*(?:add|log|record|delete|remove|change|edit|move|transfer|invite|set|freeze|save|create a category)\b|^\W*create a budget:/i;
/** Words in a true answer that only hold while changes are on. */
const NOT_NOW = [[/, or tell me(?:, for example “add [^”]*”)?(?=\.)/g, ""], [/\n\nTo add the expense, you can just say it, for example “[^”]*”\./g, ""], [/\bI never change anything until you confirm\./g, "I can't change anything."]];
const nowWords = (words) => (typeof words === "string" ? NOT_NOW.reduce((text, [from, to]) => text.replace(from, to), words) : words);
function withoutChanges(given) {
  const found = { ...given, answer: nowWords(given.answer), speak: nowWords(given.speak), spoken: nowWords(given.spoken) };
  const suggestions = (found.suggestions || []).filter((x) => !ASKS_CHANGE.test(x));
  if (!found.draft && PLANS.test(found.pending) && !OFFERS.test(found.answer)) return { ...found, suggestions };
  if (!found.draft && !found.pending && found.kind !== "change" && !(found.kind !== "guide" && (found.answer.startsWith(CHANGES) || OFFERS.test(found.answer)))) return { ...found, suggestions };
  // A Viewer is told what their role may do, which is as true as ever.
  const own = found.kind === "change" && !found.draft && !found.pending && found.answer === VIEWER_WRITE_MESSAGE;
  return { ...found, draft: null, pending: "", about: "", suggestions, ...(own ? {} : { answer: CHANGES_OFF, spoken: CHANGES_OFF.replace(/\*\*/g, ""), speak: CHANGES_OFF.replace(/\*\*/g, "") }) };
}
async function answerAny(given) {
  const { asked, ...first } = await answerOnce(given);
  const { member = null, ledger } = given, today = dayGiven(given.today);
  if (!["daily", "question"].includes(first.kind) || first.draft || first.pending || !Object.keys(ledger?.years || {}).length) return first;
  const book = member?.id ? (await readDailyBook(member.id)).book : null, known = { ledger, book, today };
  // Asked again on this server alone: nothing more is sent, and no card is ever made from it.
  const once = async (message) => { const { asked: _asked, ...found } = await answerOnce({ ...given, message, before: undefined, pending: "", llmQuotaAvailable: false }); return found; };
  // What was asked of their own Daily is never answered with the family's figures instead.
  const again = async (message) => { const found = await once(message); if (found.kind === first.kind) return found; const own = first.kind === "daily" ? await once(message.replace(/\?$/, " in Daily?")) : null; return own?.kind === "daily" ? own : null; };
  // No time was said and this year is still empty: the latest year that has it, by its name.
  const late = first.usedLlm ? null : await latestYearWith({ ...known, question: asked, others: [given.message], answer: first.answer }, again);
  const result = late ? { ...late.found, answer: `${late.lead}\n\n${late.found.answer}`, speak: late.found.speak ? `${late.lead.replace(/\*/g, "")} ${late.found.speak}` : "" } : first;
  const chips = chipsForYear(result.suggestions, known), last = yearsWithFigures(known).find((y) => y < today.slice(0, 4));
  // "This year" was said: only this year is answered, and the year before is one tap away.
  const offer = !late && last && hasNothing(first.answer) && /\bthis year\b/i.test(given.message) ? given.message.trim().replace(/\b(?:in |for |during )?this year\b/i, `in ${last}`) : "";
  // Only in Barakah's own wording: a button is never made of what the person typed, which may hold a name.
  return { ...result, suggestions: offer && isOwnWording(offer) && !chips.includes(offer) ? [offer, ...chips].slice(0, 4) : chips };
}

/** The answer for the time that was said, or this year when none was. `asked` is the question with what a short reply leaned on, for the step above. */
async function answerOnce(given) {
  const { recent, app = "", ledger, members = [], member = null, grokApiKey, llmQuotaAvailable = true } = given;
  const policy = policyFor(member, given.policy);
  const today = dayGiven(given.today), message = inSeason(given.message, today), place = text(given.place), country = text(given.country);
  const waiting = text(given.pending).trim(), pending = ASKS_ANEW.test(placeReply(message, waiting)) ? "" : waiting;
  const home = { ledger, members, member, policy, place, country, today };

  // Whether their words go to an AI company has one true answer, whoever asks it and however it is set.
  const guide = asksAboutAi(message) ? { answer: aiAnswer(policy.enableChatLlm), guide: "understand" } : answerFromGuides({ message, member, app });
  const { question: asked, about, reply } = guide ? { question: message, about: "", reply: null } : await answerFollowUp({ ...home, message, before: given.before, pending });
  const theirs = guide || reply || pending ? null : await theirMoney({ message: asked, member, members }) || await adviseWindfall({ message: asked, ledger, member, policy, today });
  // "What about November?" is read with the question before it, so it is Barakah's wording and is not sent anywhere.
  const leans = asked.trim() !== message.trim();
  // Something to add, correct or delete is known here by its words, so it is never sent anywhere to be read.
  const told = guide || reply || pending || leans || theirs ? null : await changeTold({ message, member, members, ledger, policy, today });
  // Another language in English, and what only the person's own Daily knows, before the usual steps.
  const first = guide || reply || pending || told || theirs ? { question: placeReply(asked, pending) } : await readFirst({ ...home, message: asked });
  const { question } = first;
  // An answer that left out a word of the question, or that has only the person's own part of the family's, is a guess, so the question is read by its form where they allow that.
  const half = Boolean(first.answer && !first.answer.whole && !isOwnWording(message) && (first.answer.familys || notCovered(question, first.answer.answer, { means: MEANS })));
  const reworded = guide || reply || pending || told || theirs || (first.answer && !half) || leans || looksTold(message) ? null : await askedPlainly({ ...home, grokApiKey, llmQuotaAvailable, message: question, said: given.message, app });
  let mine = theirs || (sure(told) ? await answerTold(told, { member, policy, today }) : null);
  const usual = guide || reply || mine || (half && reworded) || first.answer || reworded ? null : await handleDailyRequest({ ...home, message: question, pending });
  const early = told && !mine && !settled(usual) ? await handleWriteRequest({ ...home, message: question, pending }) : null;
  if (told && !mine && !settled(usual) && (!settled(early) || /^Which country is /.test(early.answer))) mine = await answerTold(told, { member, policy, today });
  const daily = guide ? null : reply || (half && reworded) || first.answer || reworded || mine || (settled(early) ? null : usual);
  if (daily && first.note && !reworded?.usedLlm && !daily.draft && !daily.pending && !daily.answer.includes("_From your own Daily.")) daily.answer += first.note;
  const change = guide || daily ? null : early || await handleWriteRequest({ ...home, message: question, pending });
  const familys = guide || daily || change ? null : await answerAssistantQuestion({ ...home, message: question });
  const plain = guide || daily || change || familys;
  const found = guide || change || reworded?.usedLlm || plain.draft ? plain : { ...plain, answer: inMoneyAsked(plain.answer, { question: message, ledger, today }) };
  // An answer worked out from a form has every part of the question in it already, in any language.
  let result = guide || reply || mine || reworded?.usedLlm ? found : heldToTheQuestion(found, { question, tongue: first.tongue, ledger, daily: Boolean(daily), members, member });

  const settledHere = guide || reply || pending || mine || first.answer?.whole || result.draft || result.pending;
  // No answer from the usual steps: the same form the AI service would fill in is tried here, with nothing sent.
  const read = settledHere || leans || clearlyOther(message) || reworded?.usedLlm ? null : await answerHere({ ...home, message, app });
  // The same check for it as for the usual steps: a limit that does not show was not read.
  const here = read && !limitMissed(inEverydayEnglish(message).text, read.answer) ? read : null;
  if (here && (half || unanswered(result.answer) || (result.answer === CHANGES && !here.plan) || (here.sure && (["bills", "people", "afford", "advice"].includes(here.ask) || !sameFigure(result.answer, here.answer))) || !covers(result.answer, here, Boolean(daily)))) result = here;
  // The usual steps gave the first half of two questions: the other half is said to be left out.
  else if (here?.left && !result.answer.includes("one question at a time") && sameFigure(result.answer, here.answer)) result = { ...result, answer: `${result.answer}\n\n${onlyFirst(here.left)}`, ...(result.speak ? { speak: `${result.speak} ${onlyFirst(here.left).replace(/_/g, "")}` } : {}) };
  // "Nothing" is only for what is known by its name. What was not found is said to be not found.
  else if (!settledHere && /^There is nothing for “([^”]+)” in your Daily (?:this|last) year\.$/.test(result.answer)) { const said = `I couldn't find ${result.answer.match(/“[^”]+”/)[0]} in your Daily. It may be under another name. Ask me to show your latest transactions to see the names.`; result = { ...result, answer: said, speak: said }; }
  else if (!settledHere && /^On the Zakat page\b/.test(result.answer) && /\b(?:spen[dt]|spending|went|go|gone|disappear\w*|cost)\b/i.test(message) && !/\b(?:zakat|nisab|zakah)\b/i.test(message)) result = { ...result, ...notRead(message) };
  // What the assistant can do in Daily is no answer to a question about money.
  else if (!settledHere && /^In Daily I can add, change/.test(result.answer) && !/\b(?:add|change|delete|remove|rename|make|create|edit|move|set)\b/i.test(message)) result = { ...result, ...notRead(message) };
  // A list of what was changed in Barakah is no answer about what spending did.
  else if (!settledHere && /^Latest changes/.test(result.answer) && /\b(?:spen[dt]|spending|expenses?|income|earn\w*)\b/i.test(message)) result = { ...result, ...notRead(message) };
  else if (!settledHere && asksInvestAdvice(message) && (here?.ask !== "advice") && (result.answer.startsWith(ONLY_MONEY) || unanswered(result.answer) || !/\b(?:can't|cannot)\b.{0,60}\b(?:buy|advice|sell)\b/i.test(result.answer))) result = { ...result, answer: NO_ADVICE, speak: "" };
  else if (!settledHere && result.answer.startsWith(ONLY_MONEY) && !clearlyOther(message)) result = { ...result, ...notRead(message) };

  if (!guide && !mine && !result.draft && !result.pending && kindOfMonths.test(asked)) {
    const { book } = member?.id ? await readDailyBook(member.id) : { book: null }, note = monthsNamed(countsInDigits(asked), result.answer, today, daily && !here ? book?.budget?.startDay || 1 : 1);
    if (note) result = { ...result, answer: `${result.answer}\n\n_${note}_`, ...(result.speak ? { speak: `${result.speak} ${note}` } : {}) };
  }
  // What was kept comes first when that was the question, and what was spent after it.
  if (daily && !settledHere && /\b(?:kept|keep|hold on to|held on to|hang on to)\b/i.test(message)) result = { ...result, answer: result.answer.replace(/^You spent \*\*([^*]+)\*\* in Daily ([^.]+)\. Earned ([^*]+), \*\*([^*]+)\*\* left\./, "**$4** was left in Daily $2: you earned $3 and spent $1.") };
  // Figures of the whole family, given to someone who keeps a Daily of their own, are called that.
  if (!settledHere && !daily && result.answer !== here?.answer && !change && /(?:\p{Sc}|\b[A-Z]{3} )\d/u.test(result.answer) && !/\b(?:famil\w*|household|zakat\w*|nisab)\b/i.test(result.answer) && !/\b(?:famil\w*|household|exchange|rates?)\b/i.test(message)) result = { ...result, answer: `${result.answer}\n\n_For your whole family, from **Family**._` };
  // Not found under that name: the nearest name there is, asked and never counted.
  const unknown = settledHere ? "" : result.answer.match(/^I couldn't find “([\p{L}]{4,})”/u)?.[1];
  if (unknown && member?.id) {
    const { book } = await readDailyBook(member.id), like = nearNames(unknown, book);
    if (like.length) result = { ...result, answer: `${result.answer}\n\nDid you mean ${like.map((x) => `**${x}**`).join(" or ")}?` };
  }
  const draft = found.draft || null, waits = found.pending || "";
  const leanOn = found.about || aboutWithPlace(about, { ledger, country, daily: Boolean(daily && !reply) });
  return {
    answer: result.answer,
    asked,
    kind: guide ? "guide" : daily ? "daily" : change ? "change" : "question",
    usedLlm: Boolean(result.usedLlm),
    local: Boolean(result.local),
    spoken: result === found ? found.spoken || "" : "",
    speak: result.speak || "",
    draft,
    pending: waits,
    // What a "yes" or "break it down" will be about. The app sends it back; nothing is kept here.
    about: leanOn && !draft && !waits ? leanOn : "",
    suggestions: result.choices?.length ? result.choices : assistantFollowUpSuggestions({
      ...home, message, question, answer: result.answer, asked: recent, guide: guide?.guide, app, chips: daily?.chips,
      draft, hasDraft: Boolean(draft), draftAction: String(draft?.intent?.action || ""),
    }),
  };
}
