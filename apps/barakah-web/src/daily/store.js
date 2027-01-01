/** One person's Daily on this page: read once, changed one step at a time, never kept in the browser's storage. */
import { cloudDaily, cloudRates, cloudSaveDaily, cloudShareDaily } from "../cloud.js";
import { learnColors } from "../pageColors.js";
import { countriesOf, dailySums, freshBook, hasDueBills, postBills, upgradeDaily } from "./book.js";
import { monthHolding, movePeriod, today } from "./day.js";
import { addOldCategories, hideOldCategories, isOldCategoriesHidden, oldCategoriesRow } from "./oldCategories.js";
import { hideOldFixed, isOldFixedHidden, oldFixed, oldFixedRow } from "./oldFixed.js";

/*
 * `whose` is null for one's own Daily, or { id, name, canEdit } while looking at someone
 * else's that they share. Their private wallets never reach this page.
 */
const noSharing = () => ({ on: false, everyone: null, people: [], private: [], log: [] });
const empty = () => ({ phase: "new", problem: "", book: freshBook(), sums: null, balances: new Map(), month: 0, stale: false, familyNote: "", country: "", notice: "", whose: null, sharing: noSharing(), others: [], people: [], log: [] });
/** Who someone is, by the id Daily keeps with each change. The Barakah admin is nobody in the household (lib/adminAccess.js). */
export const nameOf = (id) => id === "barakah-admin" ? "Barakah admin" : daily.people.find((p) => p.id === id)?.name ?? "Someone who left";
export const daily = empty();
/** Who can see one's own Daily, in a word or two that go before "can see it". */
export function seenBy() {
  const { on, everyone, people = [] } = daily.sharing;
  if (!on) return "Only you";
  return everyone ? "Everyone" : people.length === 1 ? nameOf(people[0].id) : `${people.length} people`;
}
/** The signed-in person's role in the household. */
export const myRole = () => daily.people.find((p) => p.id === daily.me)?.role ?? "";
let updatedAt = null;
/** Goes up when someone signs out, so nothing on its way can land afterwards. */
let session = 0;
let saving = 0;
let loading = null;
let last = Promise.resolve();
let rate = () => 85;
/** The rates Family keeps for its finished years. */
let years = () => ({});
/** Every currency's rate, once the server has given them. The household's own rupee rate always wins. */
let live = null;
/** Each finished month's average rates, so a past month's totals stay what they were. */
let months = {};
let asked = 0;
let changed = () => {};
/** Family, for someone who may change it; otherwise null. */
let old = () => null;
/** Called when saving Daily also changed the family ledger. */
let filled = () => {};

export function configureDaily(options) {
  ({ rate, changed, years = () => ({}), filled = () => {}, old = () => null } = options);
  if (daily.phase === "ready") recount();
}

export const dailyPeriod = () => {
  const here = monthHolding(daily.sums.today, daily.book.budget.startDay);
  return daily.month ? movePeriod(here, daily.month) : here;
};

/**
 * Today's rates, rupees included; the yearly page's rupee rate only until they arrive.
 * Past months ride along unseen, for totals of a month that has ended.
 */
export const ratesNow = () => Object.defineProperties({ INR: rate() || 85, ...live }, { months: { value: months, enumerable: false }, years: { value: years(), enumerable: false } });
/** Only what the server gave for today, never a stand-in. */
export const liveRates = () => live;
/** Dollars alone need nothing. For any other money, today's rates. */
async function getRates() {
  const { settings, wallets } = daily.book;
  if (!settings.countries?.length && [settings.currency, ...wallets.map((w) => w.currency)].every((x) => x === "USD")) return;
  if (Date.now() - asked < 6 * 3_600_000) return;
  asked = Date.now();
  const mine = session;
  try {
    const given = await cloudRates();
    live = given.rates ?? live;
    months = given.months && typeof given.months === "object" ? given.months : months;
  } catch {
    asked = Date.now() - 6 * 3_600_000 + 60_000;
    return;
  }
  if (mine !== session || daily.phase !== "ready") return;
  recount();
  changed();
}

/** Family's old fixed costs this person can still make repeating: nothing once hidden here, or in somebody else's Daily. */
export const oldFixedLines = () => oldFixedRow({ state: old(), book: daily.book, today: daily.sums.today, mayEdit: true, own: !daily.whose, hidden: isOldFixedHidden(daily.me) });
/** The same for the categories Family once had of its own. */
export const oldCategoryList = () => oldCategoriesRow({ state: old(), book: daily.book, mayEdit: true, own: !daily.whose, hidden: isOldCategoriesHidden(daily.me) });
export async function bringOldCategories() {
  const list = oldCategoryList();
  await changeDaily((next) => addOldCategories(next, list));
  return list.length;
}
export function hideOldCategoriesHere() {
  hideOldCategories(daily.me);
  changed();
}
export const oldFixedFirst = () => oldFixed(old(), daily.book, daily.sums.today).first;
export function hideOldFixedHere() {
  hideOldFixed(daily.me);
  changed();
}

const COUNTRY_KEY = "family-ledger-daily-country";
/** The country on the screen, or "" for all. Remembered on this device. */
export function chooseCountry(code) {
  daily.country = countriesOf(daily.book).includes(code) ? code : "";
  try {
    if (daily.country) localStorage.setItem(COUNTRY_KEY, daily.country);
    else localStorage.removeItem(COUNTRY_KEY);
  } catch {
    // A browser that keeps nothing still shows the country until the page closes.
  }
  recount();
}
const lastCountry = () => {
  try {
    return localStorage.getItem(COUNTRY_KEY) || "";
  } catch {
    return "";
  }
};

/** Also after midnight, and when the household's exchange rate changes. */
export function recount() {
  daily.sums = dailySums(daily.book, ratesNow(), today(), daily.country);
  daily.balances = daily.sums.balances();
}

/** Opens someone else's shared Daily, or one's own again with null. */
export function visitDaily(person) {
  session += 1;
  updatedAt = null;
  loading = null;
  last = Promise.resolve();
  const keep = { others: daily.others, people: daily.people, sharing: daily.sharing };
  Object.assign(daily, empty(), keep, { phase: "loading", whose: person ? { id: person.id, name: person.name, canEdit: false } : null });
  return refreshDaily();
}

/**
 * Says who may open one's own Daily, and which wallets stay private.
 * @param {boolean} on @param {string[]} hidden
 * @param {{ everyone: { edit: boolean } | null, people: { id: string, edit: boolean }[] }} [who] left out, only the private
 *   wallets change, so someone stopped on another device is never let in again from here
 */
export async function shareDaily(on, hidden, who) {
  if (daily.whose) throw new Error("Open your own Daily to change sharing.");
  const mine = session;
  const answer = await cloudShareDaily(on && !who ? { private: hidden } : { on, private: hidden, ...who });
  if (mine !== session) return;
  Object.assign(daily, { sharing: answer.sharing, others: answer.others, people: answer.people });
  changed();
  // Another device may have added something since this page last looked. Its version is only taken as ours together with its book:
  // taking the time alone would let the next edit here write over what was added there.
  await refreshDaily();
}

export function closeDaily() {
  session += 1;
  updatedAt = null;
  loading = null;
  Object.assign(daily, empty());
  try {
    localStorage.removeItem(COUNTRY_KEY);
  } catch {
    // Nothing was kept.
  }
}

const lost = (error) => !error?.status;

export function refreshDaily() {
  if (saving) return Promise.resolve();
  loading ||= load().finally(() => (loading = null));
  return loading;
}
async function load() {
  const mine = session;
  if (daily.phase !== "ready") Object.assign(daily, { phase: "loading", problem: "" });
  try {
    const answer = await cloudDaily(daily.whose?.id);
    if (mine !== session || saving) return;
    Object.assign(daily, { others: answer.others ?? [], people: answer.people ?? [] });
    if (daily.whose) Object.assign(daily, { whose: answer.of, log: answer.log ?? [] });
    else Object.assign(daily, { sharing: answer.sharing ?? noSharing(), me: answer.me ?? daily.me });
    if (answer.barakah) filled();
    const noted = daily.familyNote !== (answer.familyNote ?? "");
    daily.familyNote = answer.familyNote ?? "";
    const same = !noted && daily.phase === "ready" && !daily.stale && updatedAt === (answer.updatedAt ?? null) && daily.sums?.today === today();
    updatedAt = answer.updatedAt ?? null;
    daily.book = upgradeDaily(answer.book ?? freshBook());
    if (!daily.whose) learnColors(daily.me, daily.book.settings);
    if (daily.phase !== "ready") daily.country = lastCountry();
    recount();
    Object.assign(daily, { phase: "ready", stale: false });
    void getRates();
    if (!daily.whose && hasDueBills(daily.book, daily.sums.today)) await changeDaily((book) => postBills(book, today())).catch(() => {});
    else if (same) return;
  } catch (error) {
    if (mine !== session) return;
    // They stopped sharing, or left: back to one's own, saying why.
    if (daily.whose && error?.status === 404) {
      void visitDaily(null).then(() => {
        daily.notice = error.message;
        changed();
      });
      return;
    }
    if (daily.phase === "ready") daily.stale = true;
    else Object.assign(daily, { phase: "failed", problem: lost(error) ? "Check your connection and try again." : error.message });
  }
  changed();
}

/**
 * Makes one change and saves it. If another device saved first, the change is made
 * again on that newer book. Changes wait for each other.
 * @param {(book: object) => void} edit may run more than once, so it must give the same result each time
 */
export function changeDaily(edit) {
  const mine = session;
  const work = last.then(() => {
    if (mine !== session) throw new Error("You signed out, so this was not saved.");
    return save(edit, mine);
  });
  last = work.catch(() => {});
  return work;
}
async function save(edit, mine) {
  if (daily.phase !== "ready") throw new Error("Daily is not open yet. Try again in a moment.");
  if (daily.whose && !daily.whose.canEdit) throw new Error(`You can look at ${daily.whose.name}'s Daily, not change it.`);
  const of = daily.whose?.id;
  saving += 1;
  try {
    for (let attempt = 0; ; attempt++) {
      const next = structuredClone(daily.book);
      edit(next);
      if (JSON.stringify(next) === JSON.stringify(daily.book)) return;
      try {
        const answer = await cloudSaveDaily(next, updatedAt, of);
        if (mine !== session) return;
        updatedAt = answer.updatedAt;
        if (answer.barakah) filled();
        daily.book = next;
        if (!of) learnColors(daily.me, next.settings);
        daily.familyNote = answer.familyNote ?? "";
        daily.stale = false;
        recount();
        changed();
        void getRates();
        return;
      } catch (error) {
        if (mine !== session) throw error;
        if (error?.status === 409 && error.data?.book && attempt < 3) {
          daily.book = upgradeDaily(error.data.book);
          updatedAt = error.data.updatedAt ?? null;
          recount();
          continue;
        }
        if (lost(error)) {
          // If it did arrive, saving again changes nothing: the ids are the same.
          daily.stale = true;
          throw new Error("The server did not answer, so this may not be saved yet. Try again: it will not be added twice.", { cause: error });
        }
        throw error;
      }
    }
  } finally {
    saving -= 1;
  }
}
