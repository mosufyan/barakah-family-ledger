/**
 * What the Barakah admin does in a household under a grant: looking at Family, Zakat or one person's Daily, and
 * adding, changing or removing single lines. Nothing else exists here, so a grant can never invite or remove
 * people, change roles or sharing, delete a year, set or freeze a rate, export or back up.
 */
import { createHash } from "node:crypto";
import { homeName, homesOf, kindFor, listFor, SHOWN_TYPES } from "../src/homes.js";
import { categoriesForKind, categoryMeta } from "../src/categories.js";
import { MONEY, currencyOf } from "../src/countries.js";
import { dailySums, newId, titleOf } from "../src/daily/book.js";
import { fromDaily } from "../src/daily/send.js";
import { normalizeState, pushAudit } from "../src/model.js";
import { ZAKAT_CATEGORIES } from "../src/zakat.js";
import { logConsole } from "./appOwner.js";
import { applyWriteIntent } from "./assistant/ledgerWrite.js";
import { saveLedgerFromAssistant } from "./assistant/ledgerPersist.js";
import { checkDailyBook, readDailyBook, writeDailyBook } from "./dailyBook.js";
import { mergeFromOthers, seenByOthers } from "./dailyShare.js";
import { dayGiven, keepBarakahCurrent } from "./dailySync.js";
import { household, insideHousehold, isHouseholdId, lockFor, sql, withHousehold, withTransaction } from "./db.js";
import { grantFor } from "./grants.js";
import { error } from "./http.js";
import { tooManyLines } from "./ledgerCloud.js";
import { readLedgerRow } from "./ledgerStore.js";
import { columns, withDetails } from "./personal.js";
import { alertLedgerChange } from "./pushEvents.js";
import { liveRates, monthRates } from "./rates.js";
import { keepReceiptsOf } from "./receipts.js";

/** Who the household's lists say made a change. It is no member's id. */
export const ADMIN = { id: "barakah-admin", name: "Barakah admin" };
const NO_ACCESS = "You have no access to this now. Ask for it from the household's page.";
const LOOK_ONLY = "This access is for looking only";
const CHANGED = "Someone else just saved a change. Look again, then try once more.";
const DONE = { add: "added", change: "changed", remove: "removed" };

const stop = (status, message) => ({ problem: error(status, message) });
/** The open grant, or the answer to send instead. The same words whether it ended, was stopped or never was. */
async function open(home, what, person, need, now) {
  if (!isHouseholdId(home)) return stop(403, NO_ACCESS);
  const grant = await grantFor(home, what, person, now);
  if (!grant || grant.can === "totals") return stop(403, NO_ACCESS);
  if (need === "edit" && grant.can !== "edit") return stop(403, LOOK_ONLY);
  return { grant };
}

/** Written before anything is shown. One line for each grant and page an hour is enough. */
export async function logLook(action, home, grant, memberId = null, now = new Date()) {
  await insideHousehold(home, () => withTransaction(async (query) => {
    await lockFor(query, `look:${grant.id}:${action}`);
    const seen = await query(
      `select 1 from app_console_log where household_id = $1 and action = $2 and detail->>'grant' = $3 and at > $4 limit 1`,
      [home, action, grant.id, new Date(now.getTime() - 60 * 60 * 1000).toISOString()]
    );
    if (!seen.length) await logConsole({ action, householdId: home, memberId, detail: { grant: grant.id } }, query);
  }));
}

const isText = (value, most) => typeof value === "string" && value.length <= most;
const isAmount = (value) => typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1e12;
const sameVersion = (a, b) => Boolean(a) && Boolean(b) && new Date(a).getTime() === new Date(b).getTime();
const access = (grant) => ({ can: grant.can, until: grant.until });

/** A line's own id can say whose Daily it came from, so the console gets another, good for this grant only. */
const coded = (grant, id) => createHash("sha256").update(`${grant.id}:${id}`).digest("hex").slice(0, 24);

// ——— Family and Zakat ———

const zakatChoices = (state) => [...ZAKAT_CATEGORIES.map(({ id, label }) => ({ id, label })), ...(state.customCategories?.zakat || []).map(({ id, label }) => ({ id, label }))];

/** One year's lines, as the household has them. @param {{ page: "family" | "zakat", year?: string }} asked */
export async function lookAtFamily(home, { page, year }, now = new Date()) {
  const { grant, problem } = await open(home, "family", null, "view", now);
  if (problem) return { problem };
  await logLook(`${page}_viewed`, home, grant, null, now);
  const { payload, updated_at: updatedAt } = await withHousehold(home, () => readLedgerRow());
  const state = normalizeState(payload);
  const years = Object.keys(state.years).sort().reverse();
  const chosen = years.includes(year) ? year : years.includes(state.activeYear) ? state.activeYear : years[0] || "";
  const at = state.years[chosen] || {};
  const base = { access: access(grant), years, year: chosen, updatedAt };
  if (page === "zakat") {
    const names = new Map(zakatChoices(state).map((c) => [c.id, c.label]));
    return { data: {
      ...base, ...(at.zakatFrozen ? { frozen: at.zakatFrozen.on } : {}), categories: zakatChoices(state), currencies: [...MONEY.keys()],
      lines: (at.zakatAssets || []).map((x) => ({ id: coded(grant, x.id), category: x.category, categoryName: names.get(x.category) || x.category, label: x.label || "", amount: Number(x.amount) || 0, currency: x.currency || "USD", notes: x.notes || "" })),
    } };
  }
  const lists = homesOf(state).flatMap((country) => SHOWN_TYPES.map((type) => {
    const kind = kindFor(country, type);
    return {
      kind, type, place: homeName(country), currency: currencyOf(country),
      categories: categoriesForKind(kind, state.customCategories).map(({ id, label }) => ({ id, label })),
      lines: listFor(at, country, type).map((x) => ({
        id: coded(grant, x.id), label: x.label, amount: Number(x.amount) || 0, category: x.category,
        categoryName: categoryMeta(kind, x.category, "other", state.customCategories)?.label || "Other", fromDaily: fromDaily(x),
      })),
    };
  }));
  return { data: { ...base, lists } };
}

/** One line in Family or Zakat, through the checks and the save the household's own assistant uses. */
export async function changeFamily(home, body, clock = () => new Date()) {
  const { grant, problem } = await open(home, "family", null, "edit", clock());
  if (problem) return { problem };
  const { page, action, year } = body;
  let { line } = body;
  if (!Object.hasOwn(DONE, String(action)) || (page !== "family" && page !== "zakat") || !line || typeof line !== "object") return stop(400, "Choose what to change");
  if (action !== "add" && !isText(line.id, 80)) return stop(400, "Choose a line");
  if (action !== "remove" && (!isAmount(line.amount) || !isText(line.label ?? "", 120) || !isText(line.category, 80))) return stop(400, "Check the name, the amount and the category");
  return withHousehold(home, async () => {
    const row = await readLedgerRow();
    if (!sameVersion(body.updatedAt, row.updated_at)) return stop(409, CHANGED);
    const state = normalizeState(row.payload);
    const at = Object.hasOwn(state.years, String(year)) ? state.years[year] : null;
    if (!at) return stop(404, "That year was not found");
    if (action !== "add") {
      const all = page === "zakat" ? at.zakatAssets || [] : homesOf(state).flatMap((country) => SHOWN_TYPES.flatMap((type) => listFor(at, country, type)));
      line = { ...line, id: all.find((x) => coded(grant, x.id) === line.id)?.id || "" };
    }
    let intent;
    if (page === "zakat") {
      const was = (at.zakatAssets || []).find((x) => x.id === line.id);
      if (action !== "add" && !was) return stop(404, "That line is no longer there");
      if (action !== "remove" && (!zakatChoices(state).some((c) => c.id === line.category) || !MONEY.has(line.currency) || !isText(line.notes ?? "", 500))) return stop(400, "Check the category and the currency");
      if (action === "change" && line.category !== was.category && at.zakatAssets.some((x) => x.id !== was.id && x.category === line.category)) return stop(400, "That category already has a line");
      intent = { action: { add: "zakat_asset_add", change: "zakat_asset_edit", remove: "zakat_asset_delete" }[action], yearId: year,
        payload: action === "remove" ? { id: line.id } : { ...(action === "change" ? { id: line.id } : {}), category: line.category, label: line.label ?? "", amount: line.amount, currency: line.currency, notes: line.notes ?? "" } };
    } else {
      const lists = homesOf(state).flatMap((country) => SHOWN_TYPES.map((type) => [kindFor(country, type), country, type]));
      const list = lists.find(([kind]) => kind === body.kind);
      if (!list) return stop(400, "Choose a list");
      const was = listFor(at, list[1], list[2]).find((x) => x.id === line.id);
      if (action !== "add" && !was) return stop(404, "That line is no longer there");
      // Daily writes these itself, and would put its own figure back.
      if (was && fromDaily(was)) return stop(400, "This line comes from someone's Daily, so it changes there");
      if (action !== "remove" && line.category !== was?.category && !categoriesForKind(body.kind, state.customCategories).some((c) => c.id === line.category)) return stop(400, "Choose a category from the list");
      intent = { action: { add: "txn_add", change: "txn_edit", remove: "txn_delete" }[action], kind: body.kind, yearId: year,
        payload: action === "remove" ? { id: line.id } : { ...(action === "change" ? { id: line.id } : {}), label: line.label, amount: line.amount, category: line.category } };
    }
    const audit = state.audit || [];
    const made = await applyWriteIntent(row.payload, intent);
    if (!made.ok) return stop(400, made.error || "That could not be saved");
    if (action === "add" && tooManyLines(made.ledger)) return stop(413, "This household's books are full");
    // The household's own list of changes says who it was, without names or amounts, and is saved with the change.
    made.ledger.audit = audit;
    pushAudit(made.ledger, `The Barakah admin ${action === "remove" ? "deleted" : DONE[action]} a line in ${page === "zakat" ? "Zakat" : "Family"} ${year}`);
    // Asked again right before saving: it may have been stopped or ended since.
    const still = await open(home, "family", null, "edit", clock());
    if (still.problem) return still;
    await logConsole({ action: `${page}_${DONE[action]}`, householdId: home, detail: { grant: still.grant.id } });
    const saved = await saveLedgerFromAssistant({ ledger: made.ledger, memberId: "", baseUpdatedAt: row.updated_at });
    if (!saved.ok) return stop(saved.status, saved.conflict ? CHANGED : saved.message);
    await alertLedgerChange({ member: ADMIN, before: saved.before, after: saved.ledger });
    return { data: { updatedAt: saved.updatedAt } };
  });
}

// ——— One person's Daily ———

/** Their book without what they keep private: the same view someone they share with gets. Called inside the household. */
async function bookOf(personId, today) {
  const [found] = await sql(`select role, ${columns("member")} from household_members where household_id = $1 and id = $2`, [household(), personId]);
  const person = found && withDetails("member", found);
  if (!person) return null;
  const whole = await readDailyBook(personId);
  if (!whole.book) return { person: { ...person, role: found.role }, whole, seen: null };
  const money = new Map(whole.book.wallets.map((w) => [w.id, w.currency]));
  const crossed = whole.book.entries.some((x) => x.type === "transfer" && x.toAmount === undefined && money.get(x.wallet) !== money.get(x.to));
  const [now, months] = crossed ? await Promise.all([liveRates(), monthRates()]) : [];
  const rates = { ...now, months };
  return { person: { ...person, role: found.role }, whole, seen: seenByOthers(whole.book, whole.share, today, rates), rates };
}

const isMonth = (value) => typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value);

/** One month of one person's Daily, and what is in the wallets others may see. */
export async function lookAtDaily(home, { person: personId, month, today: day }, now = new Date()) {
  if (!isText(personId, 80) || !personId) return stop(403, NO_ACCESS);
  const { grant, problem } = await open(home, "daily", personId, "view", now);
  if (problem) return { problem };
  await logLook("daily_viewed", home, grant, personId, now);
  return withHousehold(home, async () => {
    const today = dayGiven(day);
    const there = await bookOf(personId, today);
    if (!there) return stop(403, NO_ACCESS);
    const base = { access: access(grant), person: { id: personId, name: String(there.person.name || "").slice(0, 80) || `A ${there.person.role}` } };
    if (!there.seen) return { data: { ...base, months: [], month: "", wallets: [], categories: [], entries: [], sums: [], updatedAt: null } };
    const { seen, rates, whole } = there;
    const months = [...new Set([today.slice(0, 7), ...seen.entries.map((x) => x.date.slice(0, 7))])].sort().reverse();
    const chosen = isMonth(month) && months.includes(month) ? month : months.find((m) => m <= today.slice(0, 7)) || months[0];
    const balances = dailySums(seen, rates, today).balances();
    const wallets = new Map(seen.wallets.map((w) => [w.id, w]));
    const types = new Map(seen.groups.map((g) => [g.id, g.type]));
    const entries = seen.entries.filter((x) => x.date.startsWith(chosen)).sort((a, b) => (a.date === b.date ? 0 : a.date < b.date ? 1 : -1));
    const sums = new Map();
    for (const x of entries) {
      if (x.type === "transfer") continue;
      const currency = wallets.get(x.wallet)?.currency;
      const sum = sums.get(currency) || { currency, income: 0, expenses: 0 };
      sum[x.type === "income" ? "income" : "expenses"] += x.amount;
      sums.set(currency, sum);
    }
    return { data: {
      ...base, updatedAt: whole.updatedAt, months, month: chosen, sums: [...sums.values()].map((s) => ({ ...s, income: Math.round(s.income * 100) / 100, expenses: Math.round(s.expenses * 100) / 100 })),
      wallets: seen.wallets.map((w) => ({ id: w.id, name: w.name, currency: w.currency, balance: Math.round((balances.get(w.id) || 0) * 100) / 100, archived: w.archived })),
      categories: seen.categories.filter((c) => !c.removed).map((c) => ({ id: c.id, name: c.name, type: types.get(c.group) || "expense" })),
      entries: entries.map((x) => ({ id: x.id, type: x.type, title: titleOf(seen, x), note: x.note, amount: x.amount, currency: wallets.get(x.wallet)?.currency, wallet: x.wallet, walletName: wallets.get(x.wallet)?.name || "", category: x.category, date: x.date })),
    } };
  });
}

/** One transaction in one person's Daily, through the checks an edit by someone they share with goes through. */
export async function changeDaily(home, body, clock = () => new Date()) {
  const { action, person: personId, line } = body;
  if (!isText(personId, 80) || !personId) return stop(403, NO_ACCESS);
  const { problem } = await open(home, "daily", personId, "edit", clock());
  if (problem) return { problem };
  if (!Object.hasOwn(DONE, String(action)) || !line || typeof line !== "object") return stop(400, "Choose what to change");
  return withHousehold(home, async () => {
    const today = dayGiven(body.today);
    const there = await bookOf(personId, today);
    if (!there?.seen) return stop(404, "There is nothing in this Daily yet");
    const { whole, seen, person } = there;
    if (!sameVersion(body.updatedAt, whole.updatedAt)) return stop(409, CHANGED);
    const was = seen.entries.find((x) => x.id === line.id);
    if (action !== "add" && !was) return stop(404, "That transaction is no longer there");
    if (was?.type === "transfer" || line.type === "transfer") return stop(400, "Transfers between wallets can only be changed by the person themselves");
    let entries = seen.entries.filter((x) => x.id !== line.id);
    if (action !== "remove") {
      const wallet = seen.wallets.find((w) => w.id === line.wallet);
      const category = seen.categories.find((c) => c.id === line.category);
      const type = seen.groups.find((g) => g.id === category?.group)?.type;
      if (line.type !== "expense" && line.type !== "income") return stop(400, "Choose an expense or income");
      if (!isAmount(line.amount) || !line.amount || !isText(line.note ?? "", 200) || !isText(line.date, 10)) return stop(400, "Check the amount, the note and the day");
      if (!wallet || (wallet.archived && was?.wallet !== wallet.id) || !category || (category.id !== was?.category && (category.removed || type !== line.type))) return stop(400, "Choose a wallet and a category from the list");
      const next = { ...(was || { id: newId() }), type: line.type, amount: line.amount, wallet: line.wallet, category: line.category, note: (line.note ?? "").trim(), date: line.date };
      entries = action === "add" ? [...seen.entries, next] : seen.entries.map((x) => (x.id === was.id ? next : x));
    }
    const checked = checkDailyBook({ ...seen, entries });
    if (checked.problem) return stop(checked.tooLarge ? 413 : 400, checked.tooLarge ? checked.problem : "Check the amount, the note and the day");
    const merged = mergeFromOthers(whole.book, checkDailyBook(seen).book, checked.book, person.name || "this person");
    if (merged.stale) return stop(409, CHANGED);
    if (merged.problem) return stop(merged.status, merged.problem);
    const all = checkDailyBook(merged.book);
    if (all.problem) return stop(all.tooLarge ? 413 : 400, all.problem);
    const still = await open(home, "daily", personId, "edit", clock());
    if (still.problem) return still;
    await logConsole({ action: `daily_${DONE[action]}`, householdId: home, memberId: personId, detail: { grant: still.grant.id } });
    const saved = await writeDailyBook({ memberId: personId, book: all.book, baseUpdatedAt: whole.updatedAt, by: ADMIN.id });
    if (!saved) return stop(409, CHANGED);
    await keepReceiptsOf(personId, all.book, saved.updatedAt);
    await keepBarakahCurrent({ member: person, book: saved.book, today });
    return { data: { updatedAt: saved.updatedAt } };
  });
}
