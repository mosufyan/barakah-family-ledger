import { countryOf, dailySums } from "../src/daily/book.js";
import { countryName, currencyOf } from "../src/countries.js";
import { LIMITS } from "../src/limits.js";
import { feedFamily } from "../src/daily/familyInvest.js";
import { fixedRates, homesOf } from "../src/homes.js";
import { normalizeState } from "../src/model.js";
import { LEDGER_MAX_BYTES, ledgerPayloadBytes, prepareLedgerForCloud, tooManyLines } from "./ledgerCloud.js";
import { readDailyBook } from "./dailyBook.js";
import { readLedgerRow, writeLedger } from "./ledgerStore.js";
import { logEvent } from "./observability.js";
import { liveRates, monthRates } from "./rates.js";
import { sql } from "./db.js";
import { feedsFamily } from "../src/roles.js";

/**
 * Today's rates, the same on every server copy: the first copy to fetch them for the day keeps them,
 * and every other copy reads those. So a reload never moves the family's totals; they change at most once a day.
 * @returns {Promise<Record<string, number> | null>}
 */
export async function dayRates(day = new Date().toISOString().slice(0, 10)) {
  const kept = await sql(`select rates from rate_days where day = $1`, [day]);
  if (kept[0]?.rates) return kept[0].rates;
  const fresh = await liveRates();
  if (!fresh) return null;
  await sql(`insert into rate_days (day, rates) values ($1, $2::jsonb) on conflict (day) do nothing`, [day, JSON.stringify(fresh)]);
  return (await sql(`select rates from rate_days where day = $1`, [day]))[0]?.rates ?? fresh;
}

/** How often a change is tried while others are saving too. */
const TURNS = 40;

/** The member's own day, which can be one off from the server's. */
export function dayGiven(value) {
  const now = Date.now();
  const near = typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) && Math.abs(Date.parse(value) - now) < 2 * 86_400_000;
  return near ? value : new Date(now).toISOString().slice(0, 10);
}

/** Which of this Daily's countries Family has room for: the ones it has, then new ones up to the most it can have. */
function countriesFor(state, book) {
  const here = homesOf(state);
  const wanted = [...new Set(book.wallets.map(countryOf).filter(Boolean))].sort();
  const fresh = wanted.filter((code) => !here.includes(code));
  const added = fresh.slice(0, Math.max(0, LIMITS.countries - here.length));
  return { room: new Set([...here, ...added]), left: fresh.filter((code) => !added.includes(code) && book.entries.some((e) => book.wallets.some((w) => w.id === e.wallet && countryOf(w) === code))) };
}

/**
 * "Keep Barakah up to date": puts the totals of someone's Daily into the family ledger,
 * for every country they have a wallet in. Only category totals go in, never an entry, a note or a wallet.
 * What Daily saved stays saved when this cannot be done; the next change or visit tries again.
 * Totals whose entries have gone from Daily go from the ledger too. A book that is missing or could not be
 * read changes nothing, and one that is only opened and found empty (`opened`) does not either: only its
 * person saving it that way takes their last totals out.
 * @param {{ member: { id: string, role: string }, book: object | null, today?: string, opened?: boolean, again?: string, forget?: boolean, stuck?: () => void }} given `stuck` is told when Family could not be brought up to date; `forget` also drops last year's kept worth; `again` is a country they have just chosen for; the signed-in member and their own book
 * @returns {Promise<boolean>} whether the ledger changed
 */
export async function keepBarakahCurrent({ member, book, today, opened = false, again = "", forget = false, tell = () => {}, stuck = () => {} }) {
  if (!Array.isArray(book?.wallets) || !Array.isArray(book.entries)) return false;
  if ((opened && !(book.wallets.length && book.entries.length)) || !feedsFamily(member.role)) return false;
  try {
    // Every country with a wallet: Barakah's years always follow Daily.
    const kept = new Set(book.wallets.map(countryOf));
    const mixed = book.wallets.some((w) => w.country && kept.has(w.country) && w.currency !== currencyOf(w.country));
    const [live, months] = mixed ? await Promise.all([dayRates(), monthRates()]) : [null, {}];
    // A guessed rate must not change the family's totals.
    if (mixed && !live) { stuck(); return false; }
    const day = dayGiven(today);
    // What they keep private is read now, as it is saved, and never counts in a worth the others see.
    const hidden = new Set(book.settings?.zakat?.share || book.settings?.invest?.some((x) => x.show === "worth") ? (await readDailyBook(member.id)).share.private : []);
    for (let turn = 0; turn < TURNS; turn += 1) {
      // Several people saving at once each take a turn, a moment apart.
      if (turn) await new Promise((done) => { setTimeout(done, Math.random() * 60 * Math.min(turn, 8)); });
      const row = await readLedgerRow();
      if (!row.updated_at || !row.payload?.years) return false;
      const state = normalizeState(structuredClone(row.payload));
      const { room, left } = countriesFor(state, book);
      if (left.length) tell(`Family can have ${LIMITS.countries} countries, so your money in ${left.map(countryName).join(", ")} is not counted in it.`);
      const sums = dailySums(book, { ...live, months, years: fixedRates(state, Number(day.slice(0, 4))) }, day);
      if (!feedFamily(state, { book, sums, member: member.id, role: member.role, hidden, room, again, forget })) return false;
      // Never a part of someone's totals: all of them go in, or none do and it is reported.
      if (tooManyLines(state)) throw new Error("family_full_lines");
      const ledger = prepareLedgerForCloud(state);
      if (ledgerPayloadBytes(ledger) > LEDGER_MAX_BYTES) throw new Error("family_full_bytes");
      if (await writeLedger({ ledger, memberId: member.id, baseUpdatedAt: row.updated_at })) return true;
    }
    throw new Error("family_busy");
  } catch (reason) {
    stuck();
    tell(/^family_full/.test(reason?.message) ? "Family is full, so this change is saved in your Daily but not counted in Family. The household owner can delete an old year to make room."
      : "This change is saved in your Daily. Family could not be updated just now and will catch up.");
    logEvent("error", "daily_sync_failed", { error: String(reason?.message || reason).slice(0, 200) });
  }
  return false;
}

/** The same rates and room a save uses, for showing what a choice would do before it is made. */
export async function planWith(book, day) {
  const mixed = book.wallets.some((w) => w.currency !== currencyOf(countryOf(w)));
  const [live, months] = mixed ? await Promise.all([dayRates(), monthRates()]) : [null, {}];
  if (mixed && !live) return null;
  const { payload } = await readLedgerRow();
  if (!payload?.years) return null;
  const state = normalizeState(structuredClone(payload));
  return { state, rates: { ...live, months, years: fixedRates(state, Number(day.slice(0, 4))) }, room: countriesFor(state, book).room };
}

/** Takes what someone shows of their investments' worth, and what they add to Zakat, out of Family, before they leave the household. */
export async function dropWorth(memberId, by) {
  for (let turn = 0; turn < TURNS; turn += 1) {
    if (turn) await new Promise((done) => { setTimeout(done, Math.random() * 60 * Math.min(turn, 8)); });
    const row = await readLedgerRow();
    const has = (shown) => Object.values(shown ?? {}).some((people) => people && Object.hasOwn(people, memberId));
    if (!row.updated_at || !(has(row.payload?.investWorth) || has(row.payload?.zakatMoney))) return;
    const without = (shown) => Object.fromEntries(Object.entries(shown ?? {}).map(([key, { [memberId]: _gone, ...others }]) => [key, others]));
    const ledger = prepareLedgerForCloud({ ...row.payload, investWorth: without(row.payload.investWorth), zakatMoney: without(row.payload.zakatMoney) });
    if (await writeLedger({ ledger, memberId: by, baseUpdatedAt: row.updated_at })) return;
  }
  throw new Error("family_busy");
}

/** For someone who is leaving: their worth goes too, but losing their access never waits for it or fails with it. */
export async function dropWorthOnLeaving(memberId, by) {
  try { await dropWorth(memberId, by); }
  catch (reason) { logEvent("error", "leaving_worth_kept", { error: String(reason?.message || reason).slice(0, 200) }); }
}
