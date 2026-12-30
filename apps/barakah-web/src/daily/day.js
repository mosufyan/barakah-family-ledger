/**
 * Calendar days as "2026-12-21", with no clock or time zone, and how often things repeat.
 * The iPhone app has the same rules in Day.swift: change both together.
 */
const two = (n) => String(n).padStart(2, "0");
export const makeDay = (year, month, day) => `${String(year).padStart(4, "0")}-${two(month)}-${two(day)}`;
export const partsOf = (day) => day.split("-").map(Number);
export const today = (now = new Date()) => makeDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
export const monthLength = (year, month) => new Date(Date.UTC(year, month, 0)).getUTCDate();
export const dateOf = (day) => new Date(`${day}T00:00:00Z`);

/** Null for a day such as February 30. */
export function validDay(year, month, day) {
  const ok = year >= 1900 && year <= 2200 && month >= 1 && month <= 12 && day >= 1 && day <= monthLength(year, month);
  return ok ? makeDay(year, month, day) : null;
}
/** 1 is Sunday. */
export const weekday = (day) => dateOf(day).getUTCDay() + 1;
export const addDays = (day, count) => new Date(dateOf(day).getTime() + count * 86_400_000).toISOString().slice(0, 10);
export const daysBetween = (from, to) => Math.round((dateOf(to) - dateOf(from)) / 86_400_000);

/** The same day of a later month, or its last day when that month is shorter. */
export function addMonths(day, months, wanted) {
  const [year, month, date] = partsOf(day);
  const count = year * 12 + month - 1 + months;
  const [y, m] = [Math.floor(count / 12), (count % 12) + 1];
  return makeDay(y, m, Math.min(wanted ?? date, monthLength(y, m)));
}

/** @typedef {{ start: string, end: string }} Period both ends included */
export const periodLength = (period) => daysBetween(period.start, period.end) + 1;
export const inPeriod = (period, day) => day >= period.start && day <= period.end;

/** The budget month that holds a day, when months begin on `startDay`. */
export function monthHolding(day, startDay) {
  const [year, month] = partsOf(day);
  const first = makeDay(year, month, Math.min(startDay, monthLength(year, month)));
  const start = day >= first ? first : addMonths(first, -1, startDay);
  return { start, end: addDays(addMonths(start, 1, startDay), -1) };
}
export function movePeriod(period, months) {
  const start = addMonths(period.start, months);
  return { start, end: addDays(addMonths(start, 1), -1) };
}
export function lastWeek(day, firstWeekday) {
  const start = addDays(day, -((weekday(day) - firstWeekday + 7) % 7) - 7);
  return { start, end: addDays(start, 6) };
}

export const REPEATS = {
  day: "Every day", workday: "Every work day", week: "Every week", week2: "Every second week", week3: "Every third week",
  week4: "Every fourth week", month: "Every month", month2: "Every second month", month3: "Every third month",
  month4: "Every fourth month", monthStart: "First day of the month", monthEnd: "Last day of the month",
  halfYear: "Every half year", year: "Every year",
};
const WEEKS = { week: 1, week2: 2, week3: 3, week4: 4 };
const MONTHS = { month: 1, month2: 2, month3: 3, month4: 4, halfYear: 6, year: 12 };
const works = (day) => weekday(day) >= 2 && weekday(day) <= 6;
const monthEnd = (day) => {
  const [y, m] = partsOf(day);
  return makeDay(y, m, monthLength(y, m));
};

/** The first time it happens, on or after the chosen day. */
export function firstTime(repeats, day) {
  if (repeats === "workday") return works(day) ? day : nextTime(repeats, day, day);
  if (repeats === "monthStart") return day.endsWith("-01") ? day : nextTime(repeats, day, day);
  return repeats === "monthEnd" ? monthEnd(day) : day;
}

/** @param {string} start the first one, whose day of the month every later one keeps */
export function nextTime(repeats, day, start) {
  if (WEEKS[repeats]) return addDays(day, WEEKS[repeats] * 7);
  if (MONTHS[repeats]) return addMonths(day, MONTHS[repeats], partsOf(start)[2]);
  if (repeats === "workday") {
    let next = addDays(day, 1);
    while (!works(next)) next = addDays(next, 1);
    return next;
  }
  if (repeats === "monthStart") return addMonths(`${day.slice(0, 7)}-01`, 1);
  if (repeats === "monthEnd") return day < monthEnd(day) ? monthEnd(day) : addMonths(day, 1, 31);
  return addDays(day, 1);
}
