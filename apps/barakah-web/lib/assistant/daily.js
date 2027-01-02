/**
 * The assistant's work on a member's own Daily. The member always comes from the
 * session, so nobody can reach someone else's, the owner included. Nothing from
 * the book goes to an AI service, an email or a log.
 */
import { CLEAR_FAMILY, memberCanProposeLedgerWrites, VIEWER_WRITE_MESSAGE } from "./permissions.js";
import { categoryOf, coins, countriesOf, freshBook, moneyText, newId, openCategories, openWallets, put, titleOf, TYPES, walletOf } from "../../src/daily/book.js";
import { COUNTRIES } from "../../src/countries.js";
import { daysBetween, today as todayOf } from "../../src/daily/day.js";
import { spanName } from "../../src/daily/report.js";
import { checkDailyBook, readDailyBook, writeDailyBook } from "../dailyBook.js";
import { keepBarakahCurrent } from "../dailySync.js";
import { rateOf, ratesFor } from "./dailyRates.js";
import { appendAssistantAudit } from "./audit.js";
import { aboutDaily, ALL_OF, DAILY_HELP, dailyQuestions, boughtSaid, MEANS, ONE_AT_A_TIME, readDaily, readDetails, takeCountry, walletAskedAbout, whoseMoney, WORTH } from "./dailyWords.js";
import { parseWriteRequest } from "./writeParse.js";
import { claimDraft, createDraft, draftConfirmErrorResult, loadDraft, reinsertDraft } from "./drafts.js";
import { beforeCard, cardHeld, lastCheck } from "./cardCheck.js";
import { applyDailyBudget, budgetCard, budgetWords } from "./dailyBudget.js";
import { askedFirst, askedFirstBudget, askedFirstEdit } from "./cardWords.js";
import { asksForInsight } from "./insights.js";
import { asksOwn, readOwn } from "./dailyAsks.js";
import { asksMore } from "./dailyMore.js";
import { plainQuestion } from "./plainQuestion.js";
import { asksForGoal, asksNotAdds } from "./goals.js";
import { moneySaid } from "./moneySaid.js";
import { personNamed, recordSaid, sameChange } from "./sameQuestion.js";
import { givenTo, withPerson } from "./toldChange.js";
import { isOffTopic } from "./offTopic.js";
import { asksAhead, asksForBudget } from "./planAhead.js";
import { answerFromLedger, namedHome } from "./ledgerAnswers.js";
import { listLedgerYearIds } from "./ledgerTools.js";
import { gateAssistantWrites } from "./ledgerWrite.js";
import { changeWithoutPlace } from "./writeRequest.js";
import { readMove, startsMove } from "./dailyMoves.js";
import { adviseWindfall } from "./windfall.js";
import { walletsNamed } from "./walletSaid.js";
import { CHANGES_OFF, changesOn } from "../../src/assistant/changes.js";

export const DAILY_INTENT_ACTIONS = new Set(["daily_txn_add", "daily_txn_edit", "daily_txn_delete", "daily_budget_add", "daily_budget_set", "daily_budget_clear"]);
const FLOW = { expense: "expense", income: "income", transfer: "savings" };
/** Someone else's Daily, or what one other person spent. Nobody can see that here, whatever their role. */
function asksAboutAnother(said, member, members) {
  const names = members.filter((m) => m.id !== member?.id).flatMap((m) => [m.name, String(m.name || "").split(" ")[0]]).filter((n) => String(n || "").trim().length > 1);
  const mine = String(member?.name || "").toLowerCase().split(" ")[0];
  const who = [...names.filter((n) => n.toLowerCase() !== mine).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    "(?:every|each|another|other|any)\\s*(?:one|body|members?|persons?|people)(?:\\s+else)?", "someone else", "(?:my\\s+)?(?:wife|husband|spouse|partner|son|daughter|brother|sister|mother|father|mom|dad)",
    ...["owner", "editor", "contributor", "viewer"].filter((r) => r !== String(member?.role || "").toLowerCase()).map((r) => `(?:the\\s+)?${r}`)].join("|");
  if (/\bwho\b.*\b(?:spen[dt]s?|spending|earn\w*|sav\w*)\b.*\b(?:most|more|less|least)\b|\bwho (?:in|of) (?:the|my|our) (?:family|household)\b.*\bspen\w*|\bwhat (?:my|the) (?:wife|husband|spouse|partner|son|daughter|brother|sister|mother|father|mom|dad) (?:spen[dt]|earn\w*|bought|paid)\b|\bwhich (?:of )?(?:our |my |the )?(?:family )?members?\b.*\bspen\w*/i.test(said)) return true;
  return new RegExp(`\\b(?:did|does|has|is|was)\\s+(?:${who})\\s+(?:spen[dt]\\w*|earn\\w*|buy|bought|pay|paid|sav\\w*|have|got|get|made?|worth|in\\s+debt)\\b|\\b(?:${who})(?:'s|s'|s)\\s+(?:own\\s+)?(?:daily|spending|expenses?|wallets?|income|budget|transactions?|(?:biggest|largest|highest|latest|last|top|average|monthly|total)\\s+\\w+|net worth|balances?|salar(?:y|ies)|earnings?|pay|wages?|savings?|investments?|money|debts?)\\b`, "iu").test(said.replace(/[‘’]/g, "'"));
}
export const ANOTHERS = "Each person's Daily is private until they share it, so I only answer from yours. If they have shared theirs with you, open it on the Daily page. Family has the totals for your whole household. Try “How much did our family spend this month?”";
const NOT_HERE = "I can only help with your own household. Nobody by that name is in it, and I can't see anyone else's money.";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NOT_STARTED = "Your Daily has no wallet yet. Open Daily and add your first one, then I can help with it.";

/** The day on their own phone or computer, as long as it can be true somewhere on Earth. */
export function dayGiven(value, now = todayOf(new Date())) {
  const day = String(value || "");
  return DAY.test(day) && !Number.isNaN(Date.parse(day)) && Math.abs(daysBetween(now, day)) <= 1 ? day : now;
}

/** "The balance of Hidden Falcon", "of my travel card": a wallet by name, even one they do not have, so Family's figure is never given for it. */
const asksOfWallet = (said) => {
  const name = said.match(/\bbalance (?:of|on|in) (?:my |the )?((?:\p{Lu}[\p{L}\p{N}'’]*)(?: \p{Lu}[\p{L}\p{N}'’]*)+|[\p{L}\p{N}'’ ]{1,60} (?:wallet|card))\s*[?.!]*$/u)?.[1];
  return Boolean(name) && ![...COUNTRIES.values()].some((c) => c.name.toLowerCase() === name.toLowerCase());
};

/** The question itself, when it is about one thing of their own that this Daily can answer. "Family" asks for the household's figures. */
async function ownQuestion(typed, { member, ledger, today }) {
  if (!asksOwn(typed) || /\b(?:famil(?:y|y's)|household|everyone|all of us)\b/i.test(typed)) return "";
  const { book } = await readDailyBook(member.id);
  if (!book?.wallets.length) return "";
  return readOwn(typed.replace(/\b(?:in|on|from) (?:my )?daily\b/gi, " "), { book, today: dayGiven(today), rate: rateOf(ledger, dayGiven(today)), takeCountry, means: MEANS }) ? typed : "";
}

const problem = (message, status = 400) => ({ ok: false, status, message });

/** The book after a change, or what is wrong with the change. Reads everything again, so an old card cannot do harm. */
export function applyDailyIntent(given, intent) {
  const book = structuredClone(given || freshBook());
  const payload = intent?.payload && typeof intent.payload === "object" ? intent.payload : {};
  const action = String(intent?.action || "");
  if (action.startsWith("daily_budget_")) {
    const done = applyDailyBudget(book, action, payload);
    if (!done.ok) return done;
    const checked = checkDailyBook(done.book);
    return checked.problem ? problem("That budget could not be saved. Check the amounts.") : { ...done, book: checked.book };
  }
  const before = book.entries.find((e) => e.id === payload.id) || null;
  if (action === "daily_txn_delete") {
    if (!before) return problem("That transaction is no longer in your Daily.", 404);
    book.entries = book.entries.filter((e) => e !== before);
    return { ok: true, book, before, after: null };
  }
  if (action === "daily_txn_edit" && !before) return problem("That transaction is no longer in your Daily.", 404);
  if (action === "daily_txn_add" && before) return problem("That is already in your Daily.", 409);

  const after = { ...(before || { id: String(payload.id || ""), type: payload.type }) };
  for (const field of ["amount", "wallet", "to", "category", "date", "note"]) if (payload[field] != null) after[field] = payload[field];
  after.note = String(after.note ?? "").trim();
  after.amount = coins(walletOf(book, after.wallet)?.currency ?? "USD", Number(after.amount));
  if (!TYPES[after.type]) return problem("Choose an expense, income or a transfer.");
  if (!(after.amount > 0)) return problem("Enter an amount above zero.");
  // Something put away can stay on an old transaction, but nothing new goes there.
  const wallet = (id, was) => openWallets(book).some((w) => w.id === id) || (id === was && walletOf(book, id));
  if (!wallet(after.wallet, before?.wallet)) return problem("That wallet is no longer in your Daily.");
  if (after.type === "transfer" ? !wallet(after.to, before?.to) || after.to === after.wallet : false) return problem("Choose two different wallets.");
  if (after.type !== "transfer") delete after.to;
  const fits = openCategories(book).some((c) => c.id === after.category && book.groups.find((g) => g.id === c.group)?.type === FLOW[after.type]);
  if (!fits && after.category !== before?.category) return problem("That category is not in your Daily for this kind of transaction.");
  // The amount that arrived in another currency no longer fits a changed amount or wallet.
  if (before && (after.amount !== before.amount || after.wallet !== before.wallet || after.to !== before.to)) delete after.toAmount;
  put(book.entries, after);
  const checked = checkDailyBook(book);
  if (checked.problem) return problem(checked.problem.replace(/^Book entries \d+ /, "The ").replace(/^Book /, ""));
  return { ok: true, book: checked.book, before, after };
}

const TITLES = { daily_txn_add: "Add to your Daily", daily_txn_edit: "Change in your Daily", daily_txn_delete: "Delete from your Daily" };

function cardFor(action, done) {
  if (done.budget) return budgetCard(action, done);
  const { book, before, after } = done;
  const shown = after || before;
  const moving = shown.type === "transfer";
  const row = (label, read) => {
    const value = read(shown);
    const old = before && after ? read(before) : value;
    return { label, value, ...(old !== value ? { was: old } : {}) };
  };
  const wallet = (id) => walletOf(book, id)?.name || "Unknown";
  const options = (list, chosen) => [...list, ...(list.some((x) => x.id === chosen.id) ? [] : [chosen])].map((x) => ({ id: x.id, label: x.name }));
  const wallets = (id) => options(openWallets(book), walletOf(book, id) || { id, name: "Unknown" });
  const categories = openCategories(book).filter((c) => book.groups.find((g) => g.id === c.group)?.type === FLOW[shown.type]);
  return {
    title: TITLES[action],
    rows: [
      row("Description", (e) => titleOf(book, e)),
      row("Amount", (e) => moneyText(walletOf(book, e.wallet)?.currency ?? book.settings.currency, e.amount)),
      row("Type", (e) => TYPES[e.type]),
      ...(moving
        ? [row("From", (e) => wallet(e.wallet)), row("To", (e) => wallet(e.to))]
        : [row("Category", (e) => categoryOf(book, e.category)?.name || "Other"), row("Wallet", (e) => wallet(e.wallet))]),
      row("Date", (e) => spanName({ start: e.date, end: e.date })),
    ],
    ...(after ? {
      form: [
        { name: "amount", label: "Amount", type: "number", value: after.amount },
        { name: "note", label: "Note", type: "text", value: after.note, optional: true },
        ...(moving ? [] : [{ name: "category", label: "Category", type: "select", value: after.category, options: options(categories, categoryOf(book, after.category) || { id: after.category, name: "Other" }) }]),
        { name: "wallet", label: moving ? "From" : "Wallet", type: "select", value: after.wallet, options: wallets(after.wallet) },
        ...(moving ? [{ name: "to", label: "To", type: "select", value: after.to, options: wallets(after.to) }] : []),
        { name: "date", label: "Date", type: "date", value: after.date },
      ],
    } : {}),
  };
}

function wordsFor(action, done) {
  if (done.budget) return budgetWords(action, done);
  const { book, before, after } = done;
  const entry = after || before;
  const amount = moneyText(walletOf(book, entry.wallet)?.currency ?? book.settings.currency, entry.amount);
  return { daily_txn_add: `Add ${titleOf(book, entry)}, ${amount}, to your Daily`, daily_txn_edit: `Change ${titleOf(book, before || entry)} in your Daily`, daily_txn_delete: `Delete ${titleOf(book, entry)}, ${amount}, from your Daily` }[action];
}

/**
 * A card for one change. Their Daily is their own, so a viewer of the ledger can use it too. `said` is the message it was read
 * from: nothing becomes a card before the last check, which may put a question in its place (`ask`).
 */
export async function proposeDailyDraft({ member, policy, intent: read, said = "", today } = {}) {
  let intent = read;
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok) return gate;
  if (!gate.caps.ask) return problem("The assistant is not available for your account.", 403);
  const action = String(intent?.action || "").trim();
  if (!DAILY_INTENT_ACTIONS.has(action)) return problem("Unsupported draft action");
  const { book } = await readDailyBook(member.id);
  if (!book?.wallets.length) return problem(NOT_STARTED);
  const checked = lastCheck(said, intent, { book, today: dayGiven(today) });
  if (checked.ask) return { ...problem(checked.ask), ask: true, choices: checked.choices };
  intent = checked.intent;
  // The new transaction's id is set once, so confirming twice cannot add it twice.
  const payload = { ...(intent.payload || {}), ...(action === "daily_txn_add" ? { id: /^[\w-]{8,64}$/.test(intent.payload?.id || "") ? intent.payload.id : newId() } : {}) };
  const ready = { action, payload };
  const done = applyDailyIntent(book, ready);
  if (!done.ok) return done;
  const draft = await createDraft({ memberId: member.id, intent: ready });
  return { ok: true, say: checked.say, draft: { ...draft, preview: wordsFor(action, done), details: cardFor(action, done) } };
}

export async function confirmDailyDraft({ member, policy, id, checksum } = {}) {
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok) return gate;
  if (!gate.caps.ask) return problem("The assistant is not available for your account.", 403);
  const peek = await loadDraft({ id, memberId: member.id });
  if (!peek.ok) return { ...problem(peek.reason === "expired" ? "This draft expired. Propose the change again." : "Draft not found.", 404), reason: peek.reason };
  if (!DAILY_INTENT_ACTIONS.has(String(peek.intent?.action || ""))) return problem("Unsupported draft action");
  const claimed = await claimDraft({ id, checksum, memberId: member.id });
  if (!claimed.ok) return draftConfirmErrorResult(claimed);

  const keepCard = () => reinsertDraft({ id, memberId: member.id, checksum, intent: claimed.intent, expiresAt: claimed.expiresAt });
  try {
    // Their phone may save at the same moment: make the change again on what it saved.
    for (let left = 4; left > 0; left -= 1) {
      const { book, updatedAt } = await readDailyBook(member.id);
      const done = applyDailyIntent(book, claimed.intent);
      if (!done.ok) {
        await keepCard();
        return done;
      }
      const saved = await writeDailyBook({ memberId: member.id, book: done.book, baseUpdatedAt: updatedAt });
      if (!saved) continue;
      const barakah = await keepBarakahCurrent({ member, book: done.book });
      // The household's record says that something changed, never what.
      await appendAssistantAudit({ memberId: member.id, action: "draft_confirmed", summary: "Changed their own Daily", meta: { draftId: id, intentAction: claimed.intent.action } });
      if (done.budget) return { ok: true, daily: true, summary: `${budgetWords(claimed.intent.action, done, true)}.` };
      const verb = { daily_txn_add: "Added", daily_txn_edit: "Updated", daily_txn_delete: "Deleted" }[claimed.intent.action];
      const entry = done.after || done.before;
      return { ok: true, daily: true, ...(barakah ? { barakah } : {}), summary: `${verb} ${titleOf(done.book, entry)}, ${moneyText(walletOf(done.book, entry.wallet)?.currency ?? "USD", entry.amount)}, in your Daily.` };
    }
  } catch (reason) {
    await keepCard();
    throw reason;
  }
  await keepCard();
  return problem("Daily is being changed on another device. Try again in a moment.", 503);
}

/** "On the family yearly page", "to the fixed costs", "add 300 rent to family": the page, never people money was given to. */
const FAMILY_PAGE = /\b(?:on|to|in|into|onto|from)\s+(?:the |our |my )?(?:(?:family|household)(?:'s)?\s+(?:yearly|year|ledger|page|sheet|figures|fixed costs?)|(?:yearly|fixed costs?|year) (?:page|sheet))\b|^\W*(?:please )?(?:add|put|record|log|enter)\b.*\b(?:on|to|in|into) (?:the |our )?family(?=\W*$| for\b)/i;

/**
 * Answers or prepares a card when the message is about the member's own Daily.
 * `local` keeps the answer away from the AI chat; `spoken` is all that the voice service hears for an app without spoken
 * amounts. For the others it says a short form of the answer, with its amounts and without names (aloud.js).
 * @returns {Promise<null | { answer: string, spoken: string, draft?: object, pending?: string, local: true, usedLlm: false }>}
 */
export async function handleDailyRequest({ message = "", fields = null, pending = "", place = "", country = "", today, ledger, member, members = [], policy } = {}) {
  // Before anything reads it as a change: money that came in, and a question of where it should go.
  const advice = pending ? null : await adviseWindfall({ message, ledger, member, policy, today: dayGiven(today) });
  // Marked as told rather than asked, so that it is never sent to an AI service to be read.
  if (advice) return { ...advice, change: true };
  // The same first look as for a change told in everyday words: what is no payment or not certain is asked about, and a misspelt day is put right.
  const own = member?.id && !pending && !fields && /\d/.test(message) && !FAMILY_PAGE.test(message) ? (await readDailyBook(member.id)).book : null;
  const looked = own?.wallets.length ? beforeCard(message, { book: own, today: dayGiven(today) }) : { text: message };
  if (looked.ask) return { answer: looked.ask, spoken: "Something in that change is not certain. The question is on their screen.", local: true, usedLlm: false, change: true, ...(looked.choices.length ? { choices: looked.choices } : {}) };
  const plainly = recordSaid(String(looked.text || message || "").trim().slice(0, 1000));
  // "I gave Shafiq another 300": a transfer when a wallet has the name, and money spent when none has.
  const person = member?.id && !pending && !fields && (givenTo(plainly) || /^move .+ from (?!.* to )/i.test(plainly)) ? (await readDailyBook(member.id)).book : null;
  const typed = person?.wallets.length ? withPerson(plainly, person) : plainly, bought = pending ? "" : boughtSaid(typed);
  const heard = bought || sameChange(typed);
  // "Paid 18 dollars for lunch yesterday" says what happened, so it is a request to add it.
  const tells = !/\?\s*$/.test(heard) && /^(?:just\s+)?(?:paid|spent|bought|earned|received|got paid)\b.*\d/i.test(heard);
  const writes = Boolean(parseWriteRequest(heard)?.action) && !/\?\s*$/.test(heard) && !asksNotAdds(heard, dayGiven(today));
  // One debt, one goal or one what-if is read as it was typed: a reworded one would lose the word that matters.
  const alone = !pending && !fields?.action && member?.id ? await ownQuestion(typed, { member, ledger, today, members }) : "";
  const said = alone ? typed : tells ? `I ${heard}` : writes ? heard : plainQuestion(heard, dayGiven(today));
  // Medicine is a fair thing to buy, and no subject to answer about.
  if (!alone && !((tells || writes) && /\d/.test(heard)) && isOffTopic(heard) && asksMore(said) !== "next" && !(member?.id && asksAboutAnother(said, member, members))) return null;
  const before = String(pending || "").trim().slice(0, 500);
  const answering = aboutDaily(before) && said.split(/\s+/).length <= 8 && !/\?\s*$/.test(said) &&
    !/^(?:no|nope|cancel|never ?mind|stop|forget|how|what|when|why|where|which|who|show|summari[sz]e|thanks?|add|delete|remove|change|edit|move)\b/i.test(said);
  const quick = (answer, spoken, more = {}) => ({ answer, spoken, local: true, usedLlm: false, ...more });
  if (member?.id && !fields && /^\W*(?:please )?(?:undo|revert|reverse|take back|go back on)(?: (?:it|that|this|the last (?:one|change|thing|entry|delete|deletion|edit|add)|my last (?:one|change|entry|delete|deletion|edit|add)|last))?(?: please)?\W*$/i.test(typed)) return quick("Nothing is saved until you tap Confirm on a card, so a card you have not confirmed can simply be cancelled. If the last one is already saved, I can delete your latest Daily transaction, or change it back if you tell me what it was.", "Nothing is saved until they tap Confirm. If it is already saved, they can ask to delete their last Daily transaction.", { choices: ["Delete my last Daily transaction", "Change my last Daily transaction"] });
  if (member?.id && !fields?.type && ALL_OF.test(heard)) return quick(`I change or delete one transaction at a time, so nothing goes by mistake. Which one is it? Tell me its name, amount or day.${/\beverything\W*$/i.test(heard) ? `\n\n${CLEAR_FAMILY}` : ""}`, "Only one transaction can be deleted at a time. Ask which one.", { choices: ["Show my latest Daily transactions", "Delete my last Daily transaction"] });
  if (/\bdaily\b.*\b(?:count(?:s|ed)?|included?|part of|show(?:s|n)? up|feeds?)\b.*\bfamily\b/i.test(said)) return null;
  const daily = answering || aboutDaily(said, { place, said: fields?.place });
  // A question that names one of their wallets is about Daily too, wherever it is asked.
  // Looking over spending too, unless the family's was asked for: only Daily knows each purchase.
  const familys = /\bfamily\b(?! (?:trip|holiday|vacation|car|home|house|visit|wedding|dinner|outing))|\b(?:household|everyone|all of us)\b/i.test(said);
  // Forecasts and budgets too. "Can we make a budget?" is a courtesy; "what will we spend?" is the family's.
  const ours = /\b(?:we|our|us)\b/i.test(said.replace(/\bus dollars?\b/gi, "dollars").replace(/(?<!\b(?:how|what|when|where|much) )\b(?:can|could|shall|should|let|help|for|give|show|tell) (?:we|us)\b(?! (?:\w+ )?(?:save|afford|reach|retire|put aside|invest)\b)/gi, " "));
  const budget = asksForBudget(said);
  const plans = Boolean(budget) || Boolean(asksForGoal(said, dayGiven(today))) || asksAhead(said, dayGiven(today));
  const study = Boolean(alone) || !daily && Boolean(member?.id) && !familys && (asksMore(said) && (!ours || /^(?:repeats|next|less)$/.test(asksMore(said))) ? true : budget && budget !== "suggest" ? true : plans ? !ours : asksForInsight(said));
  // So is adding, changing or deleting a transaction: Daily is where each one is kept, and Family follows it.
  // Money going into one of their own wallets, such as "put 200 in the Hajj fund", is a transfer and no expense.
  const moves = !daily && !fields?.type && member?.id && !familys && (startsMove(typed) || startsMove(heard)) ? (await readDailyBook(member.id)).book : null;
  const move = !alone && moves?.wallets.length ? [typed, heard].map((x) => ({ x, found: readMove(x, { book: moves, today: dayGiven(today), country }) })).find((y) => y.found) : null;
  const change = move && move.found.known !== false ? { said: move.x, fields: null, action: "add" } : alone || daily || plans || !member?.id ? null : changeWithoutPlace({ message: said, fields, ledger, today });
  // Family was named, so a card for their own Daily would be the wrong one: refused, or left to Family's own steps.
  if (member?.id && !daily && !fields && (writes || tells) && FAMILY_PAGE.test(heard)) {
    if (!memberCanProposeLedgerWrites(member, policy)) return quick(VIEWER_WRITE_MESSAGE, VIEWER_WRITE_MESSAGE);
    // Where Daily fills that list, it goes into Daily and Family follows. Anywhere else it is Family's to change.
    if (!change) return null;
  }
  if (member?.id && !change && !answering && !alone && asksAboutAnother(said, member, members)) return { answer: ANOTHERS, spoken: "Each person's Daily is private to them. Family has the household's totals.", local: true, usedLlm: false };
  // Someone who is not in this household. Its figures must never seem to be theirs.
  const stranger = member?.id && !change && !answering && !alone ? personNamed(heard) : "";
  if (stranger && !members.some((m) => String(m.name || "").toLowerCase() === stranger.toLowerCase()) && !(await readDailyBook(member.id)).book?.wallets.some((w) => w.name.toLowerCase().includes(stranger.toLowerCase()))) return { answer: NOT_HERE, spoken: NOT_HERE, local: true, usedLlm: false };
  // "How much did I spend?" is about their own money, wherever it is asked. Family has only each month's totals.
  let whose = !daily && !change && !study && member?.id && !fields ? whoseMoney(said) : "";
  if (whose === "either") {
    const family = answerFromLedger(said, { ledger, members, member, today, country });
    whose = !family || /^I (?:couldn't|could not) find/.test(family.answer) ? "only" : "";
  }
  if (!daily && !change && !study && !whose && (!member?.id || !(/\?\s*$|^(?:how|what|show|tell|give)\b|\bbalance\b/i.test(said) || WORTH.test(said)))) return null;
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok || !gate.caps.ask) return null;
  const reply = (answer, spoken, more = {}) => ({ answer, spoken: spoken || "The answer from their Daily is on the screen.", local: true, usedLlm: false, ...more });

  const { book } = await readDailyBook(member.id);
  // Someone who has not started a Daily still gets the family's answers to a question asked on the Daily page.
  if (!book?.wallets.length && !answering && fields?.place !== "daily" && !/\bdaily\b/i.test(said) && !change && !changeWithoutPlace({ message: said, fields, ledger, today })) {
    // "What do I earn?" must not show the family's income as if it were theirs.
    const family = whoseMoney(said) === "mine" || (!ours && (study || (whoseMoney(said) && /\b(?:my|i)\b/i.test(said)))) ? answerFromLedger(said, { ledger, members, member, today, country }) : null;
    if (!family) return study && !ours ? reply(NOT_STARTED, NOT_STARTED) : null;
    return reply(`There is nothing in your own Daily yet.\n\n**For your whole family**\n${family.answer}`, `There is nothing in their own Daily yet. ${family.speak || ""}`.trim());
  }
  // Net worth lives in Daily's wallets, so that question is Daily's wherever it is asked.
  if (!daily && !(book?.wallets.length && (change || study || whose || walletAskedAbout(said, book) || asksOfWallet(said) || WORTH.test(said)))) return null;
  if (!book?.wallets.length) return reply(NOT_STARTED, NOT_STARTED);
  const day = dayGiven(today), shown = COUNTRIES.has(country) ? country : "";
  // "The savings one", after "Which wallet should it go to?": the reply says which, and the question is never put again.
  const asked = answering ? readDaily(before, { book, today: day, rate: rateOf(ledger, day), country: shown, fields: null }) : null;
  let settled = "";
  const picked = asked?.pick?.find(([words]) => words.test(said))?.[1];
  if (picked) settled = picked;
  else if (asked?.fill) {
    const name = said.replace(/^\W*(?:(?:ok(?:ay)?|yes|please|use|it'?s|it was|i mean|i meant|make it|put it|pay it|paid|to|from|into|in|with|on|my|the|our|for|a)\b\W*)+/i, "").replace(/\W*(?:\b(?:one|please|wallet|thanks|thank you|then|instead)\b\W*)*$/i, "");
    const fits = walletsNamed(name || said, openWallets(book).filter((w) => !asked.among || asked.among.includes(w.id)));
    if (fits.length !== 1) {
      const from = fits.length ? fits : openWallets(book).filter((w) => !asked.among || asked.among.includes(w.id));
      const words = fits.length ? `That fits ${fits.map((w) => w.name).join(" and ")}. Tap the one you mean.` : `I don't see a wallet called “${(name || said).slice(0, 40)}”. Tap the one you mean, or add it first in Daily, under Wallets.`;
      return reply(words, "Which wallet? The names are on the screen.", { pending: aboutDaily(before) ? before : `In Daily: ${before}`, choices: from.slice(0, 6).map((w) => asked.fill(w.name)).map((x) => (/\bdaily\b/i.test(x) ? x : `${x} in Daily`)) });
    }
    settled = asked.fill(fits[0].name);
  }
  const request = settled || (answering ? `${before} ${said}` : change?.said || said);
  // The rates are the same for everyone, so asking for them says nothing about this person.
  // A goal in a currency none of their wallets use still needs today's rate.
  const spoken = plans || alone || change || asksMore(said) ? moneySaid(said, book.settings.currency).code : "";
  const rate = await ratesFor(book, ledger, dayGiven(today), Boolean(spoken) && spoken !== book.settings.currency);
  const known = { book, today: day, rate, country: shown };
  // The answer to "How much was it?" takes the place of an amount that was not clear.
  const told = answering && !settled ? parseWriteRequest(`add ${said}`) : null;
  const found = (told?.amount > 0 && !told.description && /^How much was it/.test(readDaily(before, { ...known, fields: null })?.message)
    ? readDaily(`${before} ${said.replace(/[\d.,]+/g, " ").trim()}`, { ...known, fields: { amount: told.amount } })
    : null) || readDaily(request, { ...known, fields: answering ? null : change ? change.fields : fields });
  // Not in Daily: it may be a line typed into Family by hand, or a person's name.
  if (change && change.action !== "add" && (!found || found.none)) {
    const person = change.name && members.some((m) => [m.name, m.email].some((x) => String(x || "").toLowerCase().split(/[\s@]/).includes(change.name.toLowerCase().split(" ")[0])));
    if (!found || change.inFamily || person) return null;
  }
  // Nothing of theirs fits: Family may still know, such as a year from before their Daily.
  if (whose && (found.kind !== "answer" || found.message === DAILY_HELP)) return null;
  // Years side by side are Family's, unless they said "I" or "my", or asked on the Daily page.
  const familyHasYears = (found.years || []).filter((y) => listLedgerYearIds(ledger).includes(y)).length > 1;
  if (!daily && whose !== "mine" && familyHasYears) return null;
  // The same on the Daily page, unless Daily was asked for by name.
  const onPage = daily && !answering && !fields && !/\bdaily\b/i.test(said);
  if ((whose || onPage) && found.kind === "answer" && /^There is nothing|^You spent nothing|^I couldn't find “/.test(found.message)) {
    const family = /\b(?:today|yesterday|days?|weeks?)\b/i.test(said) ? null : answerFromLedger(said, { ledger, members, member, today, country });
    const has = family && !/^I (?:couldn't|could not|can only) /.test(family.answer) && /\d/.test(family.answer);
    if (!has && familyHasYears) return null;
    return reply(has ? `${found.message}\n\n**For your whole family**\n${family.answer}` : found.message, found.spoken, has ? {} : { chips: dailyQuestions(request, known, { answer: found.message }) });
  }
  // What to ask next comes from the same book, on this server.
  const chips = found.kind === "answer" ? dailyQuestions(request, known, { answer: found.message }) : undefined;
  if (found.kind === "answer" && found.next && alone) return reply(found.message, found.spoken, { choices: found.next });
  if (found.next) return reply(found.message, found.spoken, { speak: found.speak, about: found.about, ...(found.message === ONE_AT_A_TIME ? { choices: found.next } : { chips: [...found.next, ...chips] }) });
  if (found.kind !== "change") return reply(found.message, found.spoken, { ...(found.speak ? { speak: found.speak } : {}), ...(found.kind === "ask" ? { pending: aboutDaily(request) ? request : `In Daily: ${request}`, ...(found.choices?.length ? { choices: found.choices } : {}) } : { chips }) });

  // A card only when every word was used: a day, a wallet or a doubt that was not understood is asked about first.
  const words = answering || settled ? request : typed;
  const unsure = found.intent ? askedFirstBudget(words, found.intent, { book }) : found.action === "add" ? askedFirst(words, found.entry, { book, today: day, means: MEANS, answered: Boolean(answering) }) : found.action === "edit" ? askedFirstEdit(words, found.id, found.changes, { book }) : null;
  if (unsure) return reply(unsure.message, unsure.spoken, { change: true, ...(unsure.choices.length ? { choices: unsure.choices } : {}) });

  const held = found.action === "add" && found.entry ? cardHeld(words, found.entry, { book, today: day, answered: Boolean(answering || settled), amountGiven: told?.amount === found.entry.amount && !told.description }) : null;
  if (held?.ask) return reply(held.ask, "Something in that change is not certain. The question is on their screen.", { change: true, ...(held.choices.length ? { choices: held.choices } : {}) });
  if (!changesOn()) {
    // A budget is still worked out and shown. Saving it is done on its own page.
    const plan = found.intent && found.message ? `${found.message}\n\nTo save it, open **Budget** in Daily.` : CHANGES_OFF;
    return reply(plan, "", { ...(plan === CHANGES_OFF ? { change: true } : {}), ...(plan !== CHANGES_OFF && found.speak ? { speak: found.speak } : {}) });
  }
  const intent = found.intent || { action: `daily_txn_${found.action}`, payload: held?.entry || { id: found.id, ...found.changes } };
  const proposed = await proposeDailyDraft({ member, policy, intent, said: words, today });
  if (proposed.ask) return reply(proposed.message, "Something in that change is not certain. The question is on their screen.", { change: true, ...(proposed.choices.length ? { choices: proposed.choices } : {}) });
  if (!proposed.ok) return reply(proposed.message, proposed.message);
  const next = found.openEditor ? "Change the details on the card, then tap Confirm." : "Check the card, then tap Confirm to save it. Nothing is saved until you do.";
  if (found.intent) return reply(`${found.message ? `${found.message}\n\n` : ""}${proposed.draft.preview}. ${next}`, "A budget card is on their screen. Ask them to check it and tap Confirm.", { draft: proposed.draft, ...(found.speak ? { speak: `${found.speak} Check the card, then tap Confirm to save it.` } : {}) });
  return reply(`${proposed.draft.preview}. ${[held?.say, proposed.say].filter(Boolean).map((x) => `${x} `).join("")}${next}`, `A card to ${found.action === "edit" ? "change" : found.action} this in their Daily is on the screen. Ask them to check it and tap Confirm.`, {
    draft: { ...proposed.draft, ...(found.openEditor ? { openEditor: true } : {}) },
  });
}

/**
 * What is behind the last answer, from the member's own Daily. Family keeps only a month's total for each
 * category, so nobody can see another person's transactions here.
 * @returns {Promise<null | { answer: string, spoken: string, named: boolean, own: boolean, local: true, usedLlm: false }>}
 */
export async function answerDailyDetails({ question = "", place = "", country = "", today, year = "", ledger, member, policy } = {}) {
  if (!member?.id) return null;
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok || !gate.caps.ask) return null;
  const { book } = await readDailyBook(member.id);
  if (!book?.wallets.length) return null;
  const day = dayGiven(today);
  const own = aboutDaily(question, { place });
  // About a country this Daily has no wallet in: only Family can answer.
  const named = namedHome(question, ledger);
  if (named && !countriesOf(book).includes(named)) return null;
  const known = { book, today: day, rate: await ratesFor(book, ledger, day), country: COUNTRIES.has(country) ? country : "" };
  const found = readDetails(question.replace(/\bdaily\b/gi, " "), { ...known, year: own ? "" : year || day.slice(0, 4) });
  if (!found) return null;
  return { answer: found.message, spoken: found.spoken, named: Boolean(found.named), own, ...(own ? { chips: dailyQuestions(question, known, { answer: found.message }) } : {}), local: true, usedLlm: false };
}

/** What to ask after a card for Daily was confirmed or cancelled: about its category, from the person's own book. */
export async function dailyChips({ member, today, country = "", intent, asked = "" } = {}) {
  const { book } = member?.id ? await readDailyBook(member.id) : {};
  if (!book?.wallets.length) return [];
  const category = categoryOf(book, intent?.payload?.category ?? book.entries.find((e) => e.id === intent?.payload?.id)?.category);
  const spent = category && book.groups.find((g) => g.id === category.group)?.type === "expense";
  // The rate only puts the categories in order here: no amount is shown.
  return dailyQuestions(asked, { book, today: dayGiven(today), rate: 85, country: COUNTRIES.has(country) ? country : "" }, { category: spent ? category.name : "" });
}
