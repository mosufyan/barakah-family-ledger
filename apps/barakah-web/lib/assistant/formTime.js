/** The days a period of the form stands for. Pure: a period and today in, the first and last day and its name out. */
import { addDays, addMonths, daysBetween, makeDay, monthLength, partsOf, validDay, weekday } from "../../src/daily/day.js";
import { MONTH_NAMES } from "./insights.js";

const START = "1990-01-01";
const two = (n) => String(n).padStart(2, "0");
const lastOf = (y, m) => makeDay(y, m, monthLength(y, m));
export const isDay = (text) => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text || ""); return Boolean(m && validDay(Number(m[1]), Number(m[2]), Number(m[3]))); };

const hijri = new Intl.DateTimeFormat("en-u-ca-islamic-umalqura", { month: "numeric", day: "numeric", timeZone: "UTC" });
const islamic = (day) => Object.fromEntries(hijri.formatToParts(new Date(`${day}T00:00:00Z`)).map((p) => [p.type, parseInt(p.value, 10)]));
/** The Islamic days that fit, walking from a day, forward or back: [first, last]. */
function walk(from, step, fits) {
  let first = "", last = "";
  for (let i = 0; i < 800; i += 1) {
    const day = addDays(from, i * step);
    if (fits(islamic(day))) { last ||= day; first = day; } else if (last) break;
  }
  return !last ? null : step < 0 ? [first, last] : [last, first];
}
const DAYS = { ramadan: (d) => d.month === 9, eid_fitr: (d) => d.month === 10 && d.day === 1, eid_adha: (d) => d.month === 12 && d.day === 10 };
/** The one in a year, or the latest that has begun. A year can hold two: then the first. */
export function islamicDays(kind, year, today) {
  return year ? walk(`${year}-01-01`, 1, DAYS[kind]) : walk(today, -1, DAYS[kind]);
}
export function nextRamadan(today) {
  const from = DAYS.ramadan(islamic(today)) ? walk(today, 1, DAYS.ramadan)[1] : today;
  return walk(addDays(from, 1), 1, DAYS.ramadan);
}

export const dayName = (day, year = true) => { const [y, m, d] = partsOf(day); return `${d} ${MONTH_NAMES[m - 1]}${year ? ` ${y}` : ""}`; };
/** "1 to 15 June 2026", "March to May 2026", "2026", "14 November 2026". */
export function spanWords(start, end) {
  const [a, b] = [partsOf(start), partsOf(end)], name = (p) => MONTH_NAMES[p[1] - 1];
  const whole = a[2] === 1 && end === lastOf(b[0], b[1]);
  if (whole && a[1] === 1 && b[1] === 12) return a[0] === b[0] ? `${a[0]}` : `${a[0]} to ${b[0]}`;
  if (whole) return a[0] === b[0] && a[1] === b[1] ? `${name(a)} ${a[0]}` : `${name(a)}${a[0] === b[0] ? "" : ` ${a[0]}`} to ${name(b)} ${b[0]}`;
  if (start === end) return dayName(start);
  if (a[0] === b[0] && a[1] === b[1]) return `${a[2]} to ${dayName(end)}`;
  return `${dayName(start, a[0] !== b[0])} to ${dayName(end)}`;
}

const span = (start, end, more = {}) => ({ start, end, ...more });
const monthOf = (day, move = 0) => { const [y, m] = partsOf(addMonths(`${day.slice(0, 7)}-01`, move)); return span(makeDay(y, m, 1), lastOf(y, m)); };
const quarterOf = (day, move = 0) => { const [y, m] = partsOf(day), from = addMonths(makeDay(y, Math.floor((m - 1) / 3) * 3 + 1, 1), move * 3), [a, b] = partsOf(addMonths(from, 2)); return span(from, lastOf(a, b)); };
const yearOf = (y) => span(`${y}-01-01`, `${y}-12-31`);

/**
 * @param {{ period: string, n: number, from: string, to: string }} time
 * @param {string} today
 * @param {boolean} [ahead] the question is about later
 * @returns {{ start: string, end: string, full: string, name: string, ahead: boolean, open?: boolean } | null}
 *   `end` never passes today for what has been; `full` is where it would end. null when no time was said, or it can't be read.
 */
export function daysOf(time, today, ahead = false) {
  const { period, n = 0, from = "", to = "" } = time || {}, year = Number(today.slice(0, 4)), many = Math.max(1, n), week = addDays(today, -((weekday(today) + 5) % 7));
  const made = {
    today: () => span(today, today), yesterday: () => span(addDays(today, -1), addDays(today, -1)), this_week: () => span(week, addDays(week, 6)), last_week: () => span(addDays(week, -7), addDays(week, -1)),
    this_month: () => monthOf(today), last_month: () => monthOf(today, -1), next_month: () => monthOf(today, 1), this_quarter: () => quarterOf(today), last_quarter: () => quarterOf(today, -1),
    this_year: () => yearOf(year), last_year: () => yearOf(year - 1), next_year: () => yearOf(year + 1),
    last_days: () => span(addDays(today, 1 - many), today), last_weeks: () => span(addDays(today, 1 - many * 7), today),
    // Whole months, and the one still running left out, so that months are like for like.
    last_months: () => { const last = today === monthOf(today).end ? 0 : -1; return span(monthOf(today, last + 1 - many).start, monthOf(today, last).end); },
    last_years: () => span(`${year - many}-01-01`, `${year - 1}-12-31`),
    next_days: () => span(addDays(today, 1), addDays(today, many)), next_weeks: () => span(addDays(today, 1), addDays(today, many * 7)), next_months: () => span(monthOf(today, 1).start, monthOf(today, many).end), next_years: () => span(monthOf(today, 1).start, monthOf(today, many * 12).end),
    rest_of_month: () => span(today, monthOf(today).end), rest_of_year: () => span(today, `${year}-12-31`), all: () => span(START, today, { open: true }),
    range: () => ((from && !isDay(from)) || (to && !isDay(to)) || (!from && !to) || (from && to && from > to) ? null : span(from || (ahead ? today : START), to || today, { open: !from || !to })),
    ramadan: () => { const d = islamicDays("ramadan", n > 1900 ? n : 0, today); return d && span(...d, { named: "Ramadan" }); },
    next_ramadan: () => { const d = nextRamadan(today); return d && span(...d, { named: "Ramadan" }); },
    // What Eid costs is bought in the weeks before it.
    eid_fitr: () => { const d = islamicDays("eid_fitr", n > 1900 ? n : 0, today); return d && span(addDays(d[0], -21), addDays(d[0], 7), { named: "Eid al-Fitr" }); },
    eid_adha: () => { const d = islamicDays("eid_adha", n > 1900 ? n : 0, today); return d && span(addDays(d[0], -21), addDays(d[0], 7), { named: "Eid al-Adha" }); },
  }[period];
  const found = made?.();
  if (!found) return null;
  const later = found.start > today || (ahead && found.end > today), end = later || found.end <= today ? found.end : today;
  const days = found.start === START ? (found.open && !to ? "all time" : `up to ${dayName(end)}`) : `${spanWords(found.start, end)}`;
  const cut = end < found.end;
  const name = found.named ? `${found.named}, ${days}` : cut ? `${spanWords(found.start, found.end)} so far` : days;
  return { start: found.start, end, full: found.end, name, ahead: later, open: Boolean(found.open) };
}

/** The same length just before, or the same days a year earlier. */
export function justBefore({ start, end, full }) {
  const wholeMonths = start.endsWith("-01") && full === lastOf(...partsOf(full).slice(0, 2));
  if (wholeMonths) { const [a, b] = [partsOf(start), partsOf(full)], n = (b[0] - a[0]) * 12 + b[1] - a[1] + 1, from = addMonths(start, -n), last = partsOf(addMonths(start, -1)); return named(from, lastOf(last[0], last[1])); }
  const long = daysBetween(start, end) + 1;
  return named(addDays(start, -long), addDays(start, -1));
}
export const named = (start, end) => ({ start, end, full: end, name: spanWords(start, end), ahead: false });
export const yearEarlier = ({ start, end }) => { const back = (d) => { const [y, m, day] = partsOf(d); return makeDay(y - 1, m, Math.min(day, monthLength(y - 1, m))); }; const last = end === lastOf(...partsOf(end).slice(0, 2)) ? lastOf(Number(end.slice(0, 4)) - 1, Number(end.slice(5, 7))) : back(end); return named(back(start), last); };

/** Whether Family, which keeps a total a month, can answer for these days. */
export const wholeMonths = ({ start, end }, today) => start.endsWith("-01") && (end >= today || end === lastOf(...partsOf(end).slice(0, 2)));
export const monthsBetween = (start, end) => { const [a, b] = [partsOf(start), partsOf(end)], n = (b[0] - a[0]) * 12 + b[1] - a[1] + 1; return Array.from({ length: Math.max(0, n) }, (_, i) => { const at = a[0] * 12 + a[1] - 1 + i; return `${Math.floor(at / 12)}-${two((at % 12) + 1)}`; }); };
export const lengthOf = ({ start, end }) => daysBetween(start, end) + 1;
