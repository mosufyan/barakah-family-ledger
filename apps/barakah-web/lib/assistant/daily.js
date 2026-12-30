/**
 * The assistant's work on a member's own Daily. The member always comes from the
 * session, so nobody can reach someone else's, the owner included. Nothing from
 * the book goes to an AI service, an email or a log.
 */
import { categoryOf, coins, freshBook, moneyText, newId, openCategories, openWallets, put, titleOf, TYPES, walletOf } from "../../src/daily/book.js";
import { COUNTRIES } from "../../src/countries.js";
import { daysBetween, today as todayOf } from "../../src/daily/day.js";
import { spanName } from "../../src/daily/report.js";
import { fixedRates } from "../../src/homes.js";
import { normalizeState } from "../../src/model.js";
import { checkDailyBook, readDailyBook, writeDailyBook } from "../dailyBook.js";
import { keepBarakahCurrent } from "../dailySync.js";
import { liveRates, monthRates, needsRates } from "../rates.js";
import { appendAssistantAudit } from "./audit.js";
import { aboutDaily, DAILY_HELP, readDaily, readDetails, walletAskedAbout, whoseMoney, WORTH } from "./dailyWords.js";
import { parseWriteRequest } from "./writeParse.js";
import { claimDraft, createDraft, draftConfirmErrorResult, loadDraft, reinsertDraft } from "./drafts.js";
import { asksForInsight } from "./insights.js";
import { answerFromLedger } from "./ledgerAnswers.js";
import { listLedgerYearIds } from "./ledgerTools.js";
import { gateAssistantWrites } from "./ledgerWrite.js";
import { changeWithoutPlace } from "./writeRequest.js";

export const DAILY_INTENT_ACTIONS = new Set(["daily_txn_add", "daily_txn_edit", "daily_txn_delete"]);
/** What to offer next, each something this file can answer. */
export const DAILY_NEXT = ["How much did I spend this month in Daily?", "Analyse my last 3 months and show where I can save", "What is left in my Daily budget?", "Show my last Daily transactions", "Show my Daily wallets"];
const FLOW = { expense: "expense", income: "income", transfer: "savings" };
/** Someone else's Daily, or what one other person spent. Nobody can see that here, whatever their role. */
function asksAboutAnother(said, member, members) {
  const names = members.filter((m) => m.id !== member?.id).flatMap((m) => [m.name, String(m.name || "").split(" ")[0]]).filter((n) => String(n || "").trim().length > 1);
  const mine = String(member?.name || "").toLowerCase().split(" ")[0];
  const who = [...names.filter((n) => n.toLowerCase() !== mine).map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")),
    "(?:every|each|another|other|any)\\s*(?:one|body|members?|persons?|people)(?:\\s+else)?", "someone else", "(?:my\\s+)?(?:wife|husband|spouse|partner|son|daughter|brother|sister|mother|father|mom|dad)",
    ...["owner", "editor", "viewer"].filter((r) => r !== String(member?.role || "").toLowerCase()).map((r) => `(?:the\\s+)?${r}`)].join("|");
  return new RegExp(`\\b(?:did|does|has|is|was)\\s+(?:${who})\\s+(?:spen[dt]\\w*|earn\\w*|buy|bought|pay|paid|sav\\w*|have|got|get|made?|worth)\\b|\\b(?:${who})(?:'s|s'|s)\\s+(?:own\\s+)?(?:daily|spending|expenses?|wallets?|income|budget|transactions?|net worth|balances?)\\b`, "iu").test(said.replace(/[‘’]/g, "'"));
}
const ANOTHERS = "Each person's Daily is private to them, so I can't show it to anyone else. Family has the totals for your whole household. Try “How much did our family spend this month?”";
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const NOT_STARTED = "Your Daily has no wallet yet. Open Daily and add your first one, then I can help with it.";

/** The day on their own phone or computer, as long as it can be true somewhere on Earth. */
export function dayGiven(value, now = todayOf(new Date())) {
  const day = String(value || "");
  return DAY.test(day) && !Number.isNaN(Date.parse(day)) && Math.abs(daysBetween(now, day)) <= 1 ? day : now;
}

function rateOf(ledger) {
  const { years = {}, activeYear } = normalizeState(ledger);
  const rate = Number((years[String(new Date().getFullYear())] || years[activeYear])?.summary?.fxRate);
  return rate > 0 ? rate : 85;
}

/** The same rates the app shows: today's, rupees included, and each ended month's and year's own for its totals. */
async function ratesFor(book, ledger, day) {
  const [live, months] = needsRates(book) ? await Promise.all([liveRates(), monthRates()]) : [null, {}];
  const years = fixedRates(normalizeState(ledger), Number(day.slice(0, 4)));
  return Object.defineProperties({ INR: rateOf(ledger), ...live }, { months: { value: months ?? {}, enumerable: false }, years: { value: years, enumerable: false } });
}

const problem = (message, status = 400) => ({ ok: false, status, message });

/** The book after a change, or what is wrong with the change. Reads everything again, so an old card cannot do harm. */
export function applyDailyIntent(given, intent) {
  const book = structuredClone(given || freshBook());
  const payload = intent?.payload && typeof intent.payload === "object" ? intent.payload : {};
  const action = String(intent?.action || "");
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

function cardFor(action, { book, before, after }) {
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

function wordsFor(action, { book, before, after }) {
  const entry = after || before;
  const amount = moneyText(walletOf(book, entry.wallet)?.currency ?? book.settings.currency, entry.amount);
  return { daily_txn_add: `Add ${titleOf(book, entry)}, ${amount}, to your Daily`, daily_txn_edit: `Change ${titleOf(book, before || entry)} in your Daily`, daily_txn_delete: `Delete ${titleOf(book, entry)}, ${amount}, from your Daily` }[action];
}

/** A card for one change. Their Daily is their own, so a viewer of the ledger can use it too. */
export async function proposeDailyDraft({ member, policy, intent } = {}) {
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok) return gate;
  if (!gate.caps.ask) return problem("The assistant is not available for your account.", 403);
  const action = String(intent?.action || "").trim();
  if (!DAILY_INTENT_ACTIONS.has(action)) return problem("Unsupported draft action");
  const { book } = await readDailyBook(member.id);
  if (!book?.wallets.length) return problem(NOT_STARTED);
  // The new transaction's id is set once, so confirming twice cannot add it twice.
  const payload = { ...(intent.payload || {}), ...(action === "daily_txn_add" ? { id: /^[\w-]{8,64}$/.test(intent.payload?.id || "") ? intent.payload.id : newId() } : {}) };
  const ready = { action, payload };
  const done = applyDailyIntent(book, ready);
  if (!done.ok) return done;
  const draft = await createDraft({ memberId: member.id, intent: ready });
  return { ok: true, draft: { ...draft, preview: wordsFor(action, done), details: cardFor(action, done) } };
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

/**
 * Answers or prepares a card when the message is about the member's own Daily.
 * `local` keeps the answer on the screen; `spoken` is all that a voice service may hear.
 * @returns {Promise<null | { answer: string, spoken: string, draft?: object, pending?: string, local: true, usedLlm: false }>}
 */
export async function handleDailyRequest({ message = "", fields = null, pending = "", place = "", country = "", today, ledger, member, members = [], policy } = {}) {
  const said = String(message || "").trim().slice(0, 1000);
  const before = String(pending || "").trim().slice(0, 500);
  const answering = aboutDaily(before) && said.split(/\s+/).length <= 8 && !/\?\s*$/.test(said) &&
    !/^(?:no|nope|cancel|never ?mind|stop|forget|how|what|when|why|where|which|who|show|summari[sz]e|thanks?|add|delete|remove|change|edit|move)\b/i.test(said);
  const daily = answering || aboutDaily(said, { place, said: fields?.place });
  // A question that names one of their wallets is about Daily too, wherever it is asked.
  // Looking over spending too, unless the family's was asked for: only Daily knows each purchase.
  const study = !daily && Boolean(member?.id) && asksForInsight(said) && !/\b(?:family|household|everyone|all of us)\b/i.test(said);
  // So is adding, changing or deleting a transaction: Daily is where each one is kept, and Family follows it.
  const change = daily || !member?.id ? null : changeWithoutPlace({ message: said, fields, ledger });
  if (member?.id && !change && !answering && asksAboutAnother(said, member, members)) return { answer: ANOTHERS, spoken: "Each person's Daily is private to them. Family has the household's totals.", local: true, usedLlm: false };
  // "How much did I spend?" is about their own money, wherever it is asked. Family has only each month's totals.
  let whose = !daily && !change && !study && member?.id && !fields ? whoseMoney(said) : "";
  if (whose === "either") {
    const family = answerFromLedger(said, { ledger, members, member, today });
    whose = !family || /^I (?:couldn't|could not) find/.test(family.answer) ? "only" : "";
  }
  if (!daily && !change && !study && !whose && (!member?.id || !(/\?\s*$|^(?:how|what|show|tell|give)\b/i.test(said) || WORTH.test(said)))) return null;
  const gate = gateAssistantWrites({ member, policy });
  if (!gate.ok || !gate.caps.ask) return null;
  const reply = (answer, spoken, more = {}) => ({ answer, spoken: spoken || "The answer from their Daily is on the screen.", local: true, usedLlm: false, ...more });

  const { book } = await readDailyBook(member.id);
  // Net worth lives in Daily's wallets, so that question is Daily's wherever it is asked.
  if (!daily && !(book?.wallets.length && (change || study || whose || walletAskedAbout(said, book) || WORTH.test(said)))) return null;
  // Someone who has not started a Daily still gets the family's answers to a question asked on the Daily page.
  if (!book?.wallets.length && !answering && fields?.place !== "daily" && !/\bdaily\b/i.test(said) && !changeWithoutPlace({ message: said, fields, ledger })) return null;
  if (!book?.wallets.length) return reply(NOT_STARTED, NOT_STARTED);
  const request = answering ? `${before} ${said}` : change?.said || said;
  // The rates are the same for everyone, so asking for them says nothing about this person.
  const rate = await ratesFor(book, ledger, dayGiven(today));
  const known = { book, today: dayGiven(today), rate, country: COUNTRIES.has(country) ? country : "" };
  // The answer to "How much was it?" takes the place of an amount that was not clear.
  const told = answering ? parseWriteRequest(`add ${said}`) : null;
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
  if ((whose || onPage) && found.kind === "answer" && /^There is nothing|^You spent nothing/.test(found.message)) {
    const family = /\b(?:today|yesterday|days?|weeks?)\b/i.test(said) ? null : answerFromLedger(said, { ledger, members, member, today });
    const has = family && !/^I (?:couldn't|could not|can only) /.test(family.answer) && /\d/.test(family.answer);
    if (!has && familyHasYears) return null;
    return reply(has ? `${found.message}\n\n**For your whole family**\n${family.answer}` : found.message, found.spoken);
  }
  if (found.next) return reply(found.message, found.spoken, { speak: found.speak, about: found.about, choices: found.next });
  if (found.kind !== "change") return reply(found.message, found.spoken, found.kind === "ask" ? { pending: aboutDaily(request) ? request : `In Daily: ${request}`, ...(found.choices?.length ? { choices: found.choices } : {}) } : {});

  const intent = { action: `daily_txn_${found.action}`, payload: found.entry || { id: found.id, ...found.changes } };
  const proposed = await proposeDailyDraft({ member, policy, intent });
  if (!proposed.ok) return reply(proposed.message, proposed.message);
  const next = found.openEditor ? "Change the details on the card, then tap Confirm." : "Check the card, then tap Confirm to save it. Nothing is saved until you do.";
  return reply(`${proposed.draft.preview}. ${next}`, `A card to ${found.action === "edit" ? "change" : found.action} this in their Daily is on the screen. Ask them to check it and tap Confirm.`, {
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
  const found = readDetails(question.replace(/\bdaily\b/gi, " "), { book, today: day, rate: await ratesFor(book, ledger, day), country: own && COUNTRIES.has(country) ? country : "", year: own ? "" : year || day.slice(0, 4) });
  return found && { answer: found.message, spoken: found.spoken, named: Boolean(found.named), own, local: true, usedLlm: false };
}
