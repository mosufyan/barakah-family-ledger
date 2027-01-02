import { COUNTRIES, MONEY } from "../src/countries.js";
import { HOLDS_CASH, INVESTING, upgradeDaily } from "../src/daily/book.js";
import { COUNTS, MOST_CHOICES, SHOWS } from "../src/daily/familyInvest.js";
import { keepColors } from "../src/pageColors.js";
import { LIMITS } from "../src/limits.js";
import { addToLog, changesIn, noShare, privateAfter, readShare, rightFor, sameWho, stamp, storeShare, WHO_CHANGED } from "./dailyShare.js";
import { household, sql } from "./db.js";
import { columns, read } from "./personal.js";
import { opened, sealed } from "./vault.js";

/** Largest book one save may hold, as JSON text. */
export const DAILY_MAX_BYTES = LIMITS.dailyBytes;

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const COLOR = /^#[0-9A-Fa-f]{6}$/;
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;
const MOST = 1e12;

const REPEATS = [
  "day", "workday", "week", "week2", "week3", "week4", "month", "month2", "month3", "month4",
  "monthStart", "monthEnd", "halfYear", "year",
];

class Invalid extends Error {}
const bad = (where) => {
  throw new Invalid(`${where} is not valid`);
};

const text = (most) => (value, where) =>
  typeof value === "string" && value.length <= most ? value : bad(where);
const id = (value, where) => (typeof value === "string" && ID.test(value) ? value : bad(where));
const flag = (value, where) => (typeof value === "boolean" ? value : bad(where));
const color = (value, where) => (typeof value === "string" && COLOR.test(value) ? value : bad(where));
const bodyColor = (value, where) => (value === "" ? value : color(value, where));
const money = (value, where) =>
  typeof value === "number" && Number.isFinite(value) && Math.abs(value) <= MOST ? value : bad(where);
const above = (value, where) => (money(value, where) >= 0 ? value : bad(where));
const whole = (least, most) => (value, where) =>
  Number.isInteger(value) && value >= least && value <= most ? value : bad(where);
const oneOf = (...list) => (value, where) => (list.includes(value) ? value : bad(where));
const currency = oneOf(...MONEY.keys());
const country = oneOf(...COUNTRIES.keys());
const day = (value, where) => {
  const parts = typeof value === "string" && DAY.exec(value);
  if (!parts) return bad(where);
  const date = new Date(`${value}T00:00:00Z`), year = Number(value.slice(0, 4));
  // The same years the iPhone reads: a mistyped year such as 0025 would stop it opening Daily at all.
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value) && year >= 1900 && year <= 2200 ? value : bad(where);
};
const maybe = (check) => Object.assign((value, where) => check(value, where), { optional: true });
/** Like `maybe`, but an empty one (null) is kept until the save: it says "taken out", where leaving it out says nothing. */
const clearable = (check) => Object.assign(maybe(check), { clears: true });
const list = (check, most) => (value, where) =>
  Array.isArray(value) && value.length <= most ? value.map((item, i) => check(item, `${where} ${i + 1}`)) : bad(where);
/** Keeps only known fields, so a save cannot store anything else. */
const shape = (fields) => (value, where) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return bad(where);
  const clean = {};
  for (const [name, check] of Object.entries(fields)) {
    if (value[name] == null) {
      if (!check.optional) bad(`${where} ${name}`);
      if (check.clears && value[name] === null) clean[name] = null;
      continue;
    }
    clean[name] = check(value[name], `${where} ${name}`);
  }
  return clean;
};

const entry = {
  id,
  type: oneOf("expense", "income", "transfer"),
  amount: above,
  wallet: id,
  to: maybe(id),
  toAmount: maybe(above),
  category: id,
  note: text(200),
  off: maybe(flag),
  // Who last changed it, and when. The server fills these in itself.
  by: maybe(id),
  at: maybe(whole(0, 1e11)),
  // Which import brought it in, so that import can be taken out again on its own.
  imp: maybe(id),
};
// "Add now": dated later but already in the wallets. Bills post on their day, so only entries have it.
const added = { now: maybe(flag) };

const book = shape({
  version: oneOf(1),
  wallets: list(shape({
    id, name: text(60), kind: oneOf("spending", "cash", "savings", "investing", "retirement", "children", "debt", "other"), icon: text(60), color,
    currency, country: maybe(country), opening: money, goal: maybe(above), inNetWorth: flag, archived: flag, invest: maybe(id),
    // How much of an investing, retirement or children wallet is cash rather than invested.
    cash: maybe(above),
    // What was put into one before its transactions here, and the day its worth was last typed.
    start: clearable(money), valuedOn: clearable(day),
    // The cash in it on 1 January of a year.
    yearCash: clearable(list(shape({ year: whole(1990, 2200), cash: above }), 60)),
  }), LIMITS.wallets),
  groups: list(shape({ id, name: text(60), color, type: oneOf("expense", "income", "savings") }), 60),
  categories: list(shape({ id, name: text(60), group: id, icon: text(60), removed: maybe(flag) }), LIMITS.categories),
  entries: list(shape({ ...entry, ...added, date: day, bill: maybe(id) }), LIMITS.transactions),
  imports: maybe(list(shape({
    id, name: text(80), at: whole(0, 1e11), added: whole(0, LIMITS.transactions), wallets: list(id, 200), categories: list(id, 500),
    // Groups it made, and what it moved a wallet's start by, so taking the import out puts both back.
    groups: maybe(list(id, 60)), openings: maybe(list(shape({ wallet: id, by: money, day, start: maybe(money) }), 200)),
  }), 50)),
  bills: list(shape({ ...entry, repeats: oneOf(...REPEATS), start: day, next: day }), LIMITS.repeats),
  budget: shape({
    startDay: whole(1, 28),
    other: flag, savings: flag, debt: flag, plain: maybe(flag),
    hidden: list(oneOf("daily", "breakdown", "projection"), 3),
    order: list(oneOf("daily", "breakdown", "projection"), 3),
    sections: list(shape({
      id, name: text(60), fixed: flag, country: maybe(country),
      lines: list(shape({ category: id, amount: above }), 200),
    }), 60),
  }),
  settings: shape({
    currency, countries: maybe(list(country, 40)),
    sends: maybe(list(shape({ country, from: whole(1990, 2200), skip: maybe(list(id, 600)), to: maybe(list(shape({ category: id, to: text(80) }), 600)) }), 40)),
    // How this person's investments count in Family (src/daily/familyInvest.js). Theirs alone: nobody they share with sees it.
    invest: clearable(list(shape({ country, from: whole(1990, 2200), kind: maybe(oneOf(...INVESTING.keys())), wallet: maybe(id), count: maybe(oneOf(...Object.keys(COUNTS))), show: maybe(oneOf(...Object.keys(SHOWS))) }), MOST_CHOICES)),
    // Whether what they have, less what they saved this year, counts in the household's Zakat (src/daily/zakatMoney.js).
    zakat: clearable(shape({
      share: flag, include: maybe(list(id, 200)), sent: maybe(list(shape({ wallet: id, arrived: flag }), 200)),
      debts: maybe(list(shape({ wallet: id, type: oneOf("card", "loan"), monthly: maybe(above), all: maybe(flag) }), 200)),
    })),
    overviewColor: color, budgetColor: color, walletsColor: color, familyColor: maybe(color), zakatColor: maybe(color),
    // The rest of each page. Empty matches the top.
    overviewBody: maybe(bodyColor), budgetBody: maybe(bodyColor), walletsBody: maybe(bodyColor), familyBody: maybe(bodyColor), zakatBody: maybe(bodyColor),
    decimals: flag, roundTotals: flag,
    expenseCategory: id, incomeCategory: id, transferCategory: id,
    wallet: maybe(id),
  }),
});

/**
 * Checks a whole book. A bad value refuses the save instead of being dropped,
 * so nothing a person typed can disappear without them knowing.
 * @returns {{ book: object } | { problem: string }}
 */
export function checkDailyBook(value) {
  try {
    const clean = book(value, "Book");
    for (const name of ["wallets", "groups", "categories", "entries", "bills"]) {
      if (new Set(clean[name].map((item) => item.id)).size !== clean[name].length) bad(`Book ${name}`);
    }
    if (Buffer.byteLength(JSON.stringify(clean), "utf8") > DAILY_MAX_BYTES) {
      return { problem: "Daily is full. Export and delete old transactions first.", tooLarge: true };
    }
    // Transfers move money between someone's own wallets: never income, spending or savings.
    return { book: upgradeDaily(clean) };
  } catch (reason) {
    if (reason instanceof Invalid) return { problem: reason.message };
    throw reason;
  }
}

/** What an app from before these does not know of, and so leaves out of a wallet it sends. */
const NEWER = ["start", "valuedOn", "yearCash"];
/**
 * Keeps them for such an app, for the same wallet in the same currency. An app that knows them sends null to take one out.
 * They come last in a wallet, in this order, so a book nobody changed stays the same to the letter.
 */
export function keepInvesting(wallets, before = []) {
  const known = new Map(before.map((w) => [w.id, w]));
  return wallets.map((wallet) => {
    const was = known.get(wallet.id);
    const { start: _start, valuedOn: _day, yearCash: _cash, ...kept } = wallet;
    for (const name of NEWER) {
      const value = wallet[name] === undefined && was?.currency === wallet.currency ? was[name] : wallet[name];
      if (value != null) kept[name] = value;
    }
    return kept;
  });
}

/** The same for how investments count in Family, without choices for wallets that are gone. */
function keepChoices(settings, before, wallets) {
  const { invest: sent, zakat: said, ...kept } = settings;
  const zakat = said === undefined ? before?.zakat : said;
  if (zakat) kept.zakat = zakat;
  const here = new Set(wallets.map((w) => w.id));
  const list = (sent === undefined ? before?.invest ?? [] : sent ?? []).filter((x) => !x.wallet || here.has(x.wallet));
  return list.length ? { ...kept, invest: list } : kept;
}

/**
 * Remembers the cash a wallet held when a year began: what was last typed before it did. Only for a book last saved in
 * an earlier year, so it is never a guess, and a figure someone typed for that day stays.
 */
export function turnYears(book, savedAt, at = Date.now()) {
  // Half a day back, so an evening in America on 31 December still belongs to the year it is there.
  const [last, now] = [savedAt, at].map((x) => new Date(new Date(x).getTime() - 43_200_000).getUTCFullYear());
  if (!Array.isArray(book?.wallets) || !(last < now) || now - last > 60) return book;
  return { ...book, wallets: book.wallets.map((w) => {
    if (w.cash === undefined || !HOLDS_CASH.includes(w.kind)) return w;
    const have = new Set((w.yearCash ?? []).map((x) => x.year));
    const fresh = Array.from({ length: now - last }, (_, i) => last + 1 + i).filter((year) => !have.has(year)).map((year) => ({ year, cash: w.cash }));
    return fresh.length ? { ...w, yearCash: [...(w.yearCash ?? []), ...fresh].sort((a, b) => a.year - b.year).slice(-60) } : w;
  }) };
}

/**
 * Whoever calls this has already checked that the reader may have it: it is their own,
 * or its person shares it and `seenByOthers` comes next.
 * @param {string} memberId whose book it is
 */
export async function readDailyBook(memberId) {
  const rows = await sql(`select payload, shared, updated_at from daily_books where member_id = $1 and household_id = $2`, [memberId, household()]);
  if (!rows[0]) return { book: null, updatedAt: null, share: noShare() };
  const { share, ...own } = opened(`daily:${memberId}`, rows[0].payload);
  return { book: turnYears(own, rows[0].updated_at), updatedAt: rows[0].updated_at, share: readShare(share, rows[0].shared) };
}

/** Who each Daily is shared with, by member, for the version it was read from. Only in this server's memory, and never the book. */
const readWho = new Map();
const MOST_READ = 2000;
/** Books opened together, so a hundred large ones are never in memory at once. */
const AT_ONCE = 10;
const versionOf = (row) => new Date(row.updated_at).getTime();

/**
 * Everyone else in the household whose Daily this person may open. Whether and with whom it is shared is sealed inside
 * each one, and `shared` does not say it, so each is opened to find out, and only again after it has changed.
 * @param {{ id: string, role: string }} member
 */
export async function sharedDailies(member) {
  const rows = await sql(
    `select m.id, b.updated_at, ${columns("member", "m")} from daily_books b join household_members m on m.id = b.member_id
     where m.id <> $1 and b.household_id = $2 and m.household_id = $2 order by m.created_at, m.id`,
    [member.id, household()]
  );
  const who = new Map();
  const unread = rows.filter((row) => {
    const kept = readWho.get(row.id);
    if (kept?.version !== versionOf(row)) return true;
    who.set(row.id, kept.who);
    return false;
  });
  for (let i = 0; i < unread.length; i += AT_ONCE) {
    const books = await sql(`select member_id, payload, shared, updated_at from daily_books where member_id = any($1::text[]) and household_id = $2`, [unread.slice(i, i + AT_ONCE).map((row) => row.id), household()]);
    for (const row of books) {
      let share;
      try {
        ({ share } = opened(`daily:${row.member_id}`, row.payload));
      } catch {
        // One that cannot be opened is not shared with anyone, and must not stop the others.
        continue;
      }
      const { everyone, people } = readShare(share, row.shared);
      who.set(row.member_id, { everyone, people });
      readWho.delete(row.member_id);
      readWho.set(row.member_id, { version: versionOf(row), who: { everyone, people } });
      if (readWho.size > MOST_READ) readWho.delete(readWho.keys().next().value);
    }
  }
  return rows.filter((row) => who.has(row.id) && rightFor(who.get(row.id), member)).map((row) => {
    const m = read("member", row);
    return { id: row.id, name: m.name || m.email.split("@")[0] };
  });
}

/**
 * Saves only over the version the caller read, in one statement, so two phones
 * saving together cannot overwrite each other. No version means a first save.
 * @param {{ memberId: string, book: object, baseUpdatedAt?: string | Date, by?: string, share?: { on: boolean, private: string[], who?: { everyone: { edit: boolean } | null, people: { id: string, edit: boolean }[] } } }} given `by` is who makes the change; `share` changes the sharing too
 * @returns {Promise<{ updatedAt: string | Date, book: object } | null>} null when it changed meanwhile
 */
export async function writeDailyBook({ memberId, book: given, baseUpdatedAt, by = memberId, share: wanted }) {
  // Data this server cannot open must never be replaced by something new.
  const now = await readDailyBook(memberId);
  const coloured = now.book?.settings && given.settings ? { ...given, settings: keepColors(given.settings, now.book.settings) } : given;
  const wallets = coloured.wallets && keepInvesting(coloured.wallets, now.book?.wallets);
  const value = wallets ? { ...coloured, wallets, ...(coloured.settings && { settings: keepChoices(coloured.settings, now.book?.settings, wallets) }) } : coloured;
  const on = wanted ? wanted.on : now.share.on;
  const before = { everyone: now.share.everyone, people: now.share.people };
  const who = on ? wanted?.who ?? before : { everyone: null, people: [] };
  let { log } = now.share;
  // Someone else's change is always marked and listed, shared or not: the Barakah admin can be let in to a Daily nobody else sees.
  const other = by !== memberId;
  if (now.book && (now.share.on || other)) log = addToLog(log, changesIn(now.book, value, by));
  if (wanted && wanted.on !== now.share.on) log = addToLog(log, [{ at: Math.floor(Date.now() / 1000), by, what: wanted.on ? "on" : "off", kind: "sharing", title: "", wallets: [] }]);
  else if (wanted && !sameWho(before, who)) log = addToLog(log, [{ at: Math.floor(Date.now() / 1000), by, ...WHO_CHANGED }]);
  const { share, shared } = storeShare({ on, ...who, private: privateAfter(now.share.private, wanted?.private ?? now.share.private, value, log), log });
  const kept = on || share.private.length || log.length;
  const payload = JSON.stringify(await sealed(`daily:${memberId}`, { ...stamp(now.book, value, by, on || other), ...(kept ? { share } : {}) }));
  const rows = baseUpdatedAt
    ? await sql(
        // Always a later millisecond, because that is all a phone can see.
        `update daily_books set payload = $2::jsonb, shared = $4,
           updated_at = greatest(now(), updated_at + interval '1 millisecond')
         where member_id = $1 and household_id = $5 and date_trunc('milliseconds', updated_at) = $3::timestamptz
         returning updated_at`,
        [memberId, payload, new Date(baseUpdatedAt).toISOString(), shared, household()]
      )
    : await sql(
        `insert into daily_books (member_id, payload, household_id) values ($1, $2::jsonb, $3)
         on conflict (member_id) do nothing returning updated_at`,
        [memberId, payload, household()]
      );
  // The book as it is kept now: an older app leaves parts out, and they are still there.
  return rows[0] ? { updatedAt: rows[0].updated_at, book: value } : null;
}
