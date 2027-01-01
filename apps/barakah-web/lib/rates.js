import { MONEY } from "../src/countries.js";
import { sql } from "./db.js";

const FRESH = 6 * 60 * 60 * 1000;
/** After a failure, how long until it is tried again. */
const PAUSE = 5 * 60 * 1000;
let kept = null;
let next = 0;
let asking = null;

async function ask() {
  const res = await fetch("https://open.er-api.com/v6/latest/USD", { signal: AbortSignal.timeout(4000) });
  if (!res.ok) throw new Error(`Rates ${res.status}`);
  const given = (await res.json())?.rates ?? {};
  // Only currencies we know, and only numbers that make sense next to the usual one.
  const rates = Object.fromEntries([...MONEY.values()].filter(({ code, about }) => {
    const rate = given[code];
    return typeof rate === "number" && rate > about / 20 && rate < about * 20;
  }).map(({ code }) => [code, given[code]]));
  if (Object.keys(rates).length < 20) throw new Error("Rates are not complete");
  return rates;
}

/**
 * How much of each currency one US dollar buys. The same for everyone, so nothing about a member is sent.
 * @returns {Promise<Record<string, number> | null>} the last known ones when the service does not answer
 */
export async function liveRates(now = Date.now()) {
  if (now < next) return kept;
  asking ||= ask()
    .then((rates) => { kept = rates; next = now + FRESH; return rememberToday(rates, now).catch(() => {}); }, () => { next = now + PAUSE; })
    .finally(() => { asking = null; });
  await asking;
  return kept;
}
export function forgetRates() {
  [kept, next, asking] = [null, 0, null];
  [months, monthsNext, monthsAsking] = [null, 0, null];
  yearsKept.clear();
}

const monthOf = (now) => new Date(now).toISOString().slice(0, 7);
const sensible = (code, rate) => typeof rate === "number" && MONEY.has(code) && rate > MONEY.get(code).about / 20 && rate < MONEY.get(code).about * 20;

/** Each fetch of today's rates counts toward this month's average, where the central bank has none. */
async function rememberToday(rates, now) {
  const month = monthOf(now);
  const codes = Object.keys(rates).filter((code) => sensible(code, rates[code]));
  if (!codes.length) return;
  await sql(
    `insert into rate_months (month, code, total, days, source)
       select $1, code, rate, 1, 'live' from unnest($2::text[], $3::float8[]) as t(code, rate)
     on conflict (month, code) do update set total = rate_months.total + excluded.total, days = rate_months.days + 1
       where rate_months.source = 'live'`,
    [month, codes, codes.map((code) => rates[code])]
  );
}

/** The European Central Bank's daily rates since 2024, averaged by month. */
async function fillFromBank(now) {
  const end = new Date(now).toISOString().slice(0, 10);
  const res = await fetch(`https://api.frankfurter.dev/v1/2024-01-01..${end}?base=USD`, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw new Error(`Rate history ${res.status}`);
  const days = (await res.json())?.rates ?? {};
  const sums = new Map();
  for (const [day, given] of Object.entries(days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !given || typeof given !== "object") continue;
    for (const [code, rate] of Object.entries(given)) {
      if (!sensible(code, rate)) continue;
      const key = `${day.slice(0, 7)} ${code}`;
      const was = sums.get(key) ?? [0, 0];
      sums.set(key, [was[0] + rate, was[1] + 1]);
    }
  }
  const rows = [...sums].map(([key, [total, count]]) => [...key.split(" "), total, count]);
  if (!rows.length) return;
  await sql(
    `insert into rate_months (month, code, total, days, source)
       select month, code, total, days, 'ecb' from unnest($1::text[], $2::text[], $3::float8[], $4::int[]) as t(month, code, total, days)
     on conflict (month, code) do update set total = excluded.total, days = excluded.days, source = 'ecb'`,
    [rows.map((r) => r[0]), rows.map((r) => r[1]), rows.map((r) => r[2]), rows.map((r) => r[3])]
  );
}

let months = null;
let monthsNext = 0;
let monthsAsking = null;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Each finished month's average rates, as { "2025-03": { INR: 86.1, ... } }. The month now running is left out:
 * it uses today's rates. Refreshed once a day; the last known ones when the bank does not answer.
 */
export async function monthRates(now = Date.now()) {
  if (now < monthsNext && months) return months;
  monthsAsking ||= (async () => {
    await fillFromBank(now).catch(() => {});
    const rows = await sql(`select month, code, total / days as rate from rate_months where month < $1 and days > 0`, [monthOf(now)]);
    const all = {};
    for (const { month, code, rate } of rows) if (sensible(code, Number(rate))) (all[month] ??= {})[code] = Math.round(Number(rate) * 1e6) / 1e6;
    return all;
  })()
    .then((all) => { months = all; monthsNext = now + DAY; }, () => { monthsNext = now + PAUSE; })
    .finally(() => { monthsAsking = null; });
  await monthsAsking;
  return months ?? {};
}

const yearsKept = new Map();
/**
 * A finished year's own rates, of 15 November or the last trading day before it. A currency the central bank
 * does not publish gets today's: the Owner can type another in "Currencies and rates".
 */
export async function yearRates(year, now = Date.now()) {
  const was = yearsKept.get(year);
  if (was && now < was.until) return was.rates;
  const day = `${year}-11-15`;
  let bank = null;
  if (now > Date.parse(day)) {
    try {
      const res = await fetch(`https://api.frankfurter.dev/v1/${day}?base=USD`, { signal: AbortSignal.timeout(4000) });
      const data = res.ok ? await res.json() : null;
      if (String(data?.date).startsWith(year)) bank = Object.fromEntries(Object.entries(data.rates ?? {}).filter(([code, rate]) => sensible(code, rate)));
    } catch { /* Tried again later. */ }
  }
  // Without the bank's answer nothing is given: today's would look like that year's own, and stay.
  const rates = bank ? { rates: { ...(await liveRates()), ...bank }, own: Object.keys(bank) } : null;
  yearsKept.set(year, { rates, until: now + (rates ? DAY : PAUSE) });
  return rates;
}

/** Whether a book uses money other than dollars. */
export const needsRates = (book) => [book.settings.currency, ...book.wallets.map((w) => w.currency)].some((x) => x !== "USD") || Boolean(book.settings.countries?.length);
