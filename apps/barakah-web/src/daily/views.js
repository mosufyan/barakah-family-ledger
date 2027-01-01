/** Daily's pages as HTML. Nothing here changes anything: ui.js listens and forms.js edits. */
import { escapeHtml as e } from "../escapeHtml.js";
import { countryName, currencyOf, flagOf, MONEY } from "../countries.js";
import { kindFor, rateSaid } from "../homes.js";
import { barakahAsks, cashText, categoryOf, FLOWS, gainWord, GREY, groupOf, HOLDS_CASH, INSIGHTS, insightsOf, KINDS, knownText, moneyText, openWallets, rateFor, sendAsks, shareText, titleOf, TYPES, updatedText, walletOf } from "./book.js";
/** The savings tab counts money moved into savings and investing wallets, not income or a saving made. */
const SHOWN_FLOWS = { ...FLOWS, savings: "Saved" };
import { addDays, dateOf, daysBetween, inPeriod, lastWeek, makeDay, partsOf, movePeriod, periodLength, REPEATS, weekday } from "./day.js";
import { colourful, icon } from "./icons.js";
import { shareStrip, yearBars, yearFacts } from "./yearChart.js";
import { daily, dailyPeriod, myRole, nameOf as personName, oldCategoryList, oldFixedLines, seenBy } from "./store.js";
import { fillColor, pageColors } from "../pageColors.js";
import { feedsFamily } from "../roles.js";

const say = (options) => {
  const format = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options });
  return (day) => format.format(dateOf(day));
};
const longMonth = say({ month: "long", year: "numeric" });
const shortDay = say({ month: "short", day: "numeric" });
const weekDay = say({ weekday: "short", month: "short", day: "numeric" });
const weekDayYear = say({ weekday: "short", month: "short", day: "numeric", year: "numeric" });
const dayName = say({ weekday: "short" });
export const MONTHS = Array.from({ length: 12 }, (_, m) => say({ month: "long" })(makeDay(2024, m + 1, 1)));
/** 1 is Sunday, as the calendar people here use. */
export const firstWeekday = (() => {
  try {
    const locale = new Intl.Locale(navigator.language);
    return ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 7) % 7 + 1;
  } catch {
    return 1;
  }
})();

export const periodName = (p) => (p.start.endsWith("-01") ? longMonth(p.start) : `${shortDay(p.start)} – ${shortDay(p.end)}`);
export function dayWords(day) {
  const now = daily.sums.today;
  const gap = daysBetween(now, day);
  return gap === 0 ? "Today" : gap === 1 ? "Tomorrow" : gap === -1 ? "Yesterday" : (day.slice(0, 4) === now.slice(0, 4) ? weekDay : weekDayYear)(day);
}
const percent = (share) => `${Math.round(share * 100)}%`;
const many = (count, one) => `${count.toLocaleString("en-US")} ${one}${count === 1 ? "" : "s"}`;

/* ---------- Pieces the pages share ---------- */

/** What someone may still press in a Daily that is not theirs. The server checks again. */
const LOOKING = new Set(["again", "part", "open", "back", "country", "country-pick", "month", "year", "flow", "split", "unfold", "more", "archived", "everything", "day", "search", "everywhere", "type", "entry", "bill", "export", "whose", "share"]);
const ADDING = new Set(["add", "add-expense", "add-income", "add-transfer", "transfer", "bill-new", "add-on"]);
export const allowed = (name) => !daily.whose || LOOKING.has(name) || (daily.whose.canEdit && ADDING.has(name));
export const act = (name, value = "") => `data-d="${name}" data-v="${e(value)}"${allowed(name) ? "" : " hidden"}`;
export { colourful } from "./icons.js";
export const badge = (name, color, size = "") => `<span class="d-badge ${size}" data-css="--tint:${e(colourful(color))}">${icon(name)}</span>`;
export const colorOf = (id) => groupOf(daily.book, id)?.color ?? GREY;
export const categoryBadge = (id, size) => badge(categoryOf(daily.book, id)?.icon ?? "tag.fill", colorOf(id), size);
export const panel = (title, body, kind = "") => `<section class="d-panel ${kind}">${title ? `<h3>${title}</h3>` : ""}${body}</section>`;
export const nothing = (title, words, picture = "calendar") => `<div class="d-nothing">${icon(picture)}<strong>${title}</strong><p>${words}</p></div>`;
/** A page's own top, dark enough for white words. */
const topOf = (page) => fillColor(pageColors(daily.book.settings, page).top);
const meter = (share, color) => `<span class="d-meter" data-css="--share:${Math.max(0, Math.min(1, share)) * 100}%;--tint:${e(color)}"></span>`;
const pair = (name, value, kind = "") => `<div class="d-pair ${kind}"><span>${name}</span><strong>${value}</strong></div>`;
export const segments = (name, choices, chosen, label) =>
  `<div class="d-segments" role="group" aria-label="${label}">${Object.entries(choices).map(([id, text]) => `<button type="button" ${act(name, id)} aria-pressed="${id === chosen}">${text}</button>`).join("")}</div>`;
/** One of the person's countries, or all of them together. With one country there is nothing to choose. */
function countrySwitch() {
  const { countries, country } = daily.sums;
  if (countries.length < 2) return "";
  const all = { "": "All countries", ...Object.fromEntries(countries.map((c) => [c, `<span aria-hidden="true">${flagOf(c)}</span> ${e(countryName(c))}`])) };
  if (countries.length <= 4) return segments("country", all, country, "Country");
  return `<label class="d-country"><span class="sr-only">Country</span><select ${act("country-pick")}>${["", ...countries].map((c) => `<option value="${c}" ${c === country ? "selected" : ""}>${c ? `${flagOf(c)} ${e(countryName(c))}` : "All countries"}</option>`).join("")}</select></label>`;
}
/** With every country together: the currency the totals are in, tapped to show the next one, as on Year. */
function moneyButton() {
  const { countries, country } = daily.sums;
  if (countries.length < 2 || country || !allowed("add")) return "";
  const all = [...new Set(countries.map(currencyOf))];
  if (all.length < 2) return "";
  const now = daily.book.settings.currency;
  const next = all[(all.indexOf(now) + 1) % all.length];
  const sign = MONEY.get(now)?.symbol.trim() || now;
  return `<button type="button" class="d-currency ${sign.length > 2 ? "is-code" : ""}" ${act("money", next)} aria-label="Show amounts in ${e(MONEY.get(next)?.name || next)}">${e(sign)}</button>`;
}
/** "1 USD = ₹88.7 INR in 2025, as set in Currencies and rates." Only the years on the screen; a year that follows today's rate says "today". `open`: a month that is not over, which no average counts for yet. */
export function ratesWords(rates, codes, years, now, open = false) {
  const say = (from, list) => list.map((code) => rateSaid(code, rateFor(from, code))).join(", ");
  const own = [], today = new Set();
  let averaged = false;
  for (const year of [...new Set(years.map(Number))].sort((a, b) => b - a)) {
    const from = rates.years?.[year] ?? {}, set = codes.filter((code) => from[code] > 0);
    const follows = year === now && say(from, set) === say(rates, set);
    if (set.length && !follows) own.push(`1 USD = ${say(from, set)} in ${year}, as set in Currencies and rates.`);
    for (const code of codes) if (follows || !set.includes(code)) today.add(code);
    if (!open && year <= now && set.length < codes.length) averaged = true;
  }
  const rest = codes.filter((code) => today.has(code));
  return [...own, ...(rest.length ? [`1 USD = ${say(rates, rest)} today.`] : []), ...(averaged ? ["A month that has ended uses its own average."] : [])].join(" ");
}
/** With every country together, the rates behind the totals on the screen: the chosen year's, or the chosen month's. */
function ratesLine(view) {
  const { countries, country, rates, today } = daily.sums;
  if (countries.length < 2 || country || typeof rates !== "object") return "";
  const codes = [...new Set(countries.map(currencyOf))].filter((x) => x !== "USD");
  if (!codes.length) return "";
  const { start, end } = dailyPeriod();
  const whole = view.place === "overview" && view.part.overview === "year";
  const years = whole ? [view.year] : [start.slice(0, 4), end.slice(0, 4)];
  return `<p class="d-rates">${e(ratesWords(rates, codes, years, Number(today.slice(0, 4)), !whole && end >= today))}</p>`;
}
const big = (title, amount, detail) => `<div class="d-big"><p>${title}</p><strong>${amount}</strong><p>${detail}</p></div>`;

function monthPager() {
  return `<div class="d-pager"><button type="button" ${act("month", "-1")} aria-label="Month before">${icon("left")}</button>
    <button type="button" class="d-pager-name" ${act("month", "0")} ${daily.month ? 'title="Go back to this month"' : ""}>${periodName(dailyPeriod())}</button>
    <button type="button" ${act("month", "1")} aria-label="Month after">${icon("right")}</button></div>`;
}
function yearPager(view) {
  const { years, today } = daily.sums;
  return `<div class="d-pager"><button type="button" ${act("year", "-1")} aria-label="Year before" ${view.year <= years.at(-1) ? "disabled" : ""}>${icon("left")}</button>
    <span class="d-pager-name">${view.year}</span>
    <button type="button" ${act("year", "1")} aria-label="Year after" ${view.year >= partsOf(today)[0] ? "disabled" : ""}>${icon("right")}</button></div>`;
}

export function amountText(entry) {
  const words = e(daily.sums.entryText(entry));
  return `<span class="d-amount is-${entry.type}"><span class="sr-only">${TYPES[entry.type]}, </span>${entry.type === "income" ? "+" : entry.type === "expense" && !words.startsWith("-") ? "−" : ""}${words}</span>`;
}
function rowBody(entry, detail, extra = "") {
  return `${categoryBadge(entry.category)}<span class="d-row-words"><span>${e(titleOf(daily.book, entry))}</span><small>${e(detail)}</small></span><span class="d-row-end">${amountText(entry)}${extra}</span>`;
}
export function entryRow(entry, showsDay = false) {
  const { book } = daily;
  const from = walletOf(book, entry.wallet)?.name ?? "";
  const detail = [
    showsDay && dayWords(entry.date), entry.note && categoryOf(book, entry.category)?.name,
    entry.type === "transfer" ? `${from} to ${walletOf(book, entry.to)?.name ?? ""}` : from,
  ].filter(Boolean).join(", ");
  return `<button type="button" class="d-row" ${act("entry", entry.id)}>${rowBody(entry, detail, (daily.sums.hasCounted(entry) ? "" : "<small>Scheduled</small>") + (entry.off ? "<small>Not in budget</small>" : ""))}</button>`;
}
export function comingRow({ entry, bill }) {
  const days = daysBetween(daily.sums.today, entry.date);
  const when = days === 0 ? "Today" : days === 1 ? "Tomorrow" : `In ${days} days`;
  return `<button type="button" class="d-row" ${bill ? act("bill", bill.id) : act("entry", entry.id)}>${rowBody(entry, when + (bill ? `, ${REPEATS[bill.repeats].toLowerCase()}` : ""))}</button>`;
}

const newestFirst = (entries) => entries.map((entry, i) => [entry, i]).sort(([a, i], [b, j]) => (a.date === b.date ? j - i : a.date < b.date ? 1 : -1)).map(([entry]) => entry);

/** Rows by day, newest first, with what each day came to. */
export function entryList(entries, most = 200) {
  const days = new Map();
  const list = newestFirst(entries);
  for (const entry of list.slice(0, most)) days.set(entry.date, [...(days.get(entry.date) || []), entry]);
  return `<div class="d-days">${[...days].map(([day, rows]) => {
    const sum = daily.sums.totals(rows).left;
    return `<section class="d-day"><header><h3>${dayWords(day)}</h3>${Math.abs(sum) > 0.004 ? `<span>${daily.sums.total(sum)}</span>` : ""}</header><div class="d-panel d-rows">${rows.map((x) => entryRow(x)).join("")}</div></section>`;
  }).join("")}</div>${list.length > most ? `<button type="button" class="d-more" ${act("more")}>Show more of ${list.length.toLocaleString("en-US")}</button>` : ""}`;
}

const start = () => panel("Start with a wallet",
  `<p class="muted">A wallet is a bank account, a card or cash. Add the ones you use, then log what you spend. Only you can see your Daily.</p>
  <div class="d-pair"><span>Countries you use money in<small>${daily.sums.countries.map((c) => `${flagOf(c)} ${e(countryName(c))}`).join(", ")}</small></span><button type="button" ${act("countries")}>Choose</button></div>
  <div class="d-buttons"><button type="button" class="primary" ${act("wallet-new")}>Add a wallet</button><button type="button" ${act("import")}>Bring in transactions from another app</button></div>`, "is-wide");

/* ---------- Overview ---------- */

function compareUsual(now, usual, shown) {
  if (!(shown > 0 && shown <= usual.length)) return usual.length ? "This month has not started" : now > 0 ? "No earlier months to compare with" : "Add spending and it draws itself here";
  const gap = now - usual[shown - 1];
  return Math.abs(gap) < 1 ? "The same as usual" : `${daily.sums.total(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than usual by now`;
}

/** What was spent so far, against a usual month. Point at it to read a day. */
export function spendingLine() {
  const { sums } = daily;
  const period = dailyPeriod();
  const line = sums.running(period);
  const shown = inPeriod(period, sums.today) ? daysBetween(period.start, sums.today) + 1 : sums.today < period.start ? 0 : line.length;
  const usual = sums.usual(period, [1, 2, 3, 4, 5, 6].map((m) => movePeriod(period, -m)));
  const now = shown > 0 ? line[shown - 1] : line.at(-1) ?? 0;
  const top = Math.max(1, ...line, ...usual) * 1.1;
  const x = (i) => (line.length > 1 ? (i / (line.length - 1)) * 100 : 0).toFixed(2);
  const y = (v) => (100 - (v / top) * 100).toFixed(2);
  const path = (list) => list.map((v, i) => `${i ? "L" : "M"}${x(i)} ${y(v)}`).join("");
  const days = line.map((sum, i) => [dayWords(addDays(period.start, i)), sums.text(sum), sums.text(sum - (line[i - 1] ?? 0)), usual[i] === undefined ? "" : sums.total(usual[i]), x(i), y(sum)]);
  return `<div class="d-big" data-line-words><p>${daily.month === 0 ? "Spent this month" : "Spent"}</p><strong>${sums.total(now)}</strong><p>${compareUsual(now, usual, shown)}</p></div>
    <div class="d-line" data-line="${e(JSON.stringify(days))}" tabindex="0" role="slider" aria-label="Spending through the month" aria-valuemin="1" aria-valuemax="${line.length}" aria-valuenow="${Math.max(1, shown)}" aria-valuetext="${sums.total(now)} so far">
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="d-fade" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#86E8CF" stop-opacity=".42"/><stop offset="1" stop-color="#86E8CF" stop-opacity=".02"/></linearGradient><linearGradient id="d-stroke" x1="0" x2="1" y1="0" y2="0"><stop offset="0" stop-color="#86E8CF"/><stop offset="1" stop-color="#FFD27A"/></linearGradient></defs>
        ${usual.length ? `<path class="d-usual" d="${path(usual)}"/>` : ""}
        ${shown > 0 ? `<path fill="url(#d-fade)" d="${path(line.slice(0, shown))}L${x(shown - 1)} 100L0 100Z"/><path class="d-spent" d="${path(line.slice(0, shown))}"/>` : ""}</svg>
      ${shown > 0 ? `<i class="d-dot" data-css="--x:${x(shown - 1)}%;--y:${y(now)}%"></i>` : ""}<i class="d-rule" hidden></i>
      <div class="d-ticks" aria-hidden="true">${[0, 7, 14, 21, 28].filter((i) => i < line.length).map((i) => `<span data-css="--x:${x(i)}%">${Number(addDays(period.start, i).slice(8))}</span>`).join("")}</div>
    </div>
    ${usual.length ? '<p class="d-key" aria-hidden="true"><span class="is-spent">Spent</span><span class="is-usual">Usual month</span></p>' : ""}`;
}

/** The month as a calendar, darker on days that cost more. */
function monthGrid(entries) {
  const { sums } = daily;
  const period = dailyPeriod();
  const days = new Map();
  for (const entry of entries) days.set(entry.date, [...(days.get(entry.date) || []), entry]);
  const totals = new Map([...days].map(([day, list]) => [day, sums.totals(list)]));
  const top = Math.max(0, ...[...totals.values()].map((x) => x.expenses));
  const due = new Set(sums.upcoming(45).map((x) => x.entry.date));
  const names = Array.from({ length: 7 }, (_, i) => dayName(addDays("2024-01-07", i + firstWeekday - 1)).slice(0, 1));
  const cells = Array.from({ length: periodLength(period) }, (_, i) => {
    const day = addDays(period.start, i);
    const sum = totals.get(day) ?? { income: 0, expenses: 0 };
    // The root, so one big day such as rent does not wash out the rest.
    const share = top > 0 ? Math.sqrt(sum.expenses / top) : 0;
    const strong = share > 0.6;
    const kind = [strong && "is-strong", day === sums.today && "is-today", day > sums.today && "is-ahead"].filter(Boolean).join(" ");
    const words = [`${dayWords(day)}, ${sum.expenses > 0 ? `spent ${sums.text(sum.expenses)}` : "nothing spent"}`, sum.income > 0 && `income ${sums.text(sum.income)}`, due.has(day) && "something is due"].filter(Boolean).join(", ");
    return `<button type="button" class="d-cell ${kind}" ${act("day", day)} data-css="--shade:${sum.expenses > 0 ? Math.round((strong ? share : 0.25 + share * 1.25) * 100) : 0}%${i ? "" : `;--from:${((weekday(period.start) - firstWeekday + 7) % 7) + 1}`}">
      <span class="sr-only">${e(words)}</span><b aria-hidden="true">${Number(day.slice(8))}</b>${sum.income > 0 ? `<span class="is-in" aria-hidden="true">+${sums.short(sum.income)}</span>` : ""}${sum.expenses > 0 ? `<span class="is-out" aria-hidden="true">−${sums.short(sum.expenses)}</span>` : ""}${due.has(day) && !sum.income && !sum.expenses ? "<i></i>" : ""}</button>`;
  });
  return panel("Day by day", `<div class="d-grid">${names.map((x) => `<span aria-hidden="true">${x}</span>`).join("")}${cells.join("")}</div>`, "is-wide");
}

function upcoming() {
  const { sums } = daily;
  const list = sums.upcoming(45);
  const days = new Map(list.map((x) => [x.entry.date, x]).reverse());
  const track = `<div class="d-track" aria-hidden="true">${[...days].map(([day, x]) => `<i data-css="--x:${(daysBetween(sums.today, day) / 45) * 100}%;--tint:${e(colorOf(x.entry.category))}"></i>`).join("")}</div><div class="d-track-ends" aria-hidden="true"><span>Today</span><span>45 days</span></div>`;
  return panel("Coming up", `${list.length ? track + list.slice(0, 3).map(comingRow).join("") : '<p class="muted">Rent, salary and subscriptions show here once you set them to repeat.</p>'}<button type="button" class="d-link" ${act("open", "bills")}>See all repeating</button>`);
}

function overviewPart(entries) {
  const latest = newestFirst(daily.sums.book.entries.filter(daily.sums.hasCounted)).slice(0, 3);
  return `${monthGrid(entries)}
    <button type="button" class="d-panel d-story-link" ${act("open", "week")}>${badge("sparkles", "#8C6BB8")}<span class="d-row-words"><strong>Last week</strong><small>What you spent, and where</small></span>${icon("right")}</button>
    ${givingGoal(daily.sums.progress(dailyPeriod()))}
    ${latest.length ? panel("Latest", `${latest.map((x) => entryRow(x, true)).join("")}<button type="button" class="d-link" ${act("part", "list")}>See all</button>`) : ""}
    ${upcoming()}`;
}

/* ---------- Spending ---------- */

function bars(totals, count) {
  const top = Math.max(totals.income, totals.expenses, Math.abs(totals.left), 1);
  const bar = (name, amount, tint) => `<div><strong>${daily.sums.total(amount)}</strong><i data-css="--share:${(Math.abs(amount) / top) * 100}%;--tint:${tint}"></i><span>${name}</span></div>`;
  return `<p class="d-hero-note">${many(count, "transaction")}</p><div class="d-bars">${bar("Income", totals.income, "#86E8CF")}${bar("Expenses", totals.expenses, "#FFA08A")}${bar(totals.left < 0 ? "Overspent" : "Left", totals.left, totals.left < 0 ? "#FF7A66" : "#FFD27A")}</div>`;
}

/** A ring drawn from its shares, with a small gap between them. */
export function ringSvg(slices, total) {
  let from = 0;
  const around = 2 * Math.PI * 42;
  const arcs = slices.map((slice) => {
    const share = slice.amount / total;
    const gap = slices.length > 1 ? Math.min(0.008, share / 3) : 0;
    const arc = `<circle data-slice="${e(slice.id)}" cx="50" cy="50" r="42" fill="none" stroke="${e(slice.color)}" stroke-width="13" stroke-dasharray="${((share - gap) * around).toFixed(3)} ${around.toFixed(3)}" stroke-dashoffset="${(-from * around).toFixed(3)}" transform="rotate(-90 50 50)"/>`;
    from += share;
    return arc;
  });
  return `<svg viewBox="0 0 100 100" aria-hidden="true">${arcs.join("")}</svg>`;
}

/** What was saved: income less spending. Moving money between your own wallets never counts. */
function savedPart({ income, expenses, left }) {
  const { sums } = daily;
  if (!income && !expenses) return nothing("Nothing here yet", "Add income and expenses, and what is left shows here.", "chart.pie.fill");
  return `<div class="d-saved">${pair("Income", sums.text(income))}${pair("Spending", sums.text(expenses))}<hr />${pair(left < 0 ? "Spent more than earned" : "Saved", sums.total(Math.abs(left)), `is-strong ${left < 0 ? "is-bad" : ""}`)}
    <p class="muted">Income less spending. Moving money between your own wallets doesn't change it.</p></div>`;
}
function spendingPart(entries, view) {
  const { sums } = daily;
  const groups = sums.slices(entries, view.flow);
  const split = view.split && view.flow !== "savings";
  const slices = split ? groups.flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount) : groups;
  const total = slices.reduce((sum, x) => sum + x.amount, 0);
  const words = (slice) => `${badge(slice.icon, slice.color)}<span class="d-row-words"><span>${e(slice.name)}</span><small>${percent(slice.amount / Math.max(total, 0.01))}</small></span><span class="d-row-end"><span class="d-amount">${sums.total(slice.amount)}</span></span>`;
  const row = (slice) => {
    if (!slice.parts.length) return `<button type="button" class="d-row" data-slice="${e(slice.id)}" ${act("open", `slice:${slice.id}`)}>${words(slice)}${icon("right")}</button>`;
    const open = view.opened.has(slice.id);
    return `<button type="button" class="d-row" data-slice="${e(slice.id)}" ${act("unfold", slice.id)} aria-expanded="${open}">${words(slice)}${icon(open ? "up" : "down")}</button>${open ? `<div class="d-inside">${slice.parts.map(row).join("")}</div>` : ""}`;
  };
  const choose = `<div class="d-choose">${segments("flow", SHOWN_FLOWS, view.flow, "Show")}${view.flow === "savings" ? "" : segments("split", { false: "Groups", true: "Categories" }, String(split), "Split by")}</div>`;
  if (view.flow === "savings") return panel("", choose + savedPart(sums.totals(entries)), "is-full");
  if (!slices.length) return panel("", choose + nothing("Nothing here yet", view.flow === "savings" ? "Move money to a savings or investment wallet and it shows here." : `Add ${view.flow === "income" ? "income" : "an expense"} and it shows here.`, "chart.pie.fill"), "is-full");
  return panel("", `${choose}<div class="d-split"><div class="d-ring" data-ring="${e(JSON.stringify(Object.fromEntries(slices.map((x) => [x.id, [x.name, sums.total(x.amount), percent(x.amount / total)]]))))}">${ringSvg(slices, total)}<div data-ring-words><span>${FLOWS[view.flow]}</span><strong>${sums.total(total)}</strong><span></span></div></div><div class="d-rows">${slices.map(row).join("")}</div></div>`, "is-full");
}

/* ---------- Year ---------- */

export function compareYear(sum, year) {
  const { sums } = daily;
  if (Math.abs(sum.totalBefore) <= 0.004) return `Nothing to compare in ${year - 1}`;
  const now = year === partsOf(sums.today)[0];
  const gap = sum.total - sum.beforeByNow;
  const when = now ? `by this day in ${year - 1}` : `in ${year - 1}`;
  return Math.abs(gap) < 1 ? `The same as ${when}` : `${sums.total(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than ${when}`;
}
function yearTop(year, flow, only) {
  const { sums } = daily;
  const sum = sums.year(year, flow, only);
  const [thisYear, thisMonth] = partsOf(sums.today);
  const words = (x) => `${x < 0 ? "−" : ""}${sums.total(Math.abs(x))}`;
  const title = flow === "income" ? "Earned" : flow === "expense" ? "Spent" : sum.total < 0 ? "Spent more than earned" : "Saved";
  return `${big(`${title} in ${year}`, sums.total(Math.abs(sum.total)), compareYear(sum, year))}
    ${yearBars(sum, year, words)}${only ? "" : yearFacts(sum, year === thisYear ? thisMonth - 1 : -1, words)}`;
}
function yearPart(view) {
  const { sums } = daily;
  const entries = sums.entriesIn({ start: makeDay(view.year, 1, 1), end: makeDay(view.year, 12, 31) });
  if (view.flow === "savings") {
    const sum = sums.year(view.year, "savings");
    return panel("Month by month", `<div class="d-choose">${segments("flow", SHOWN_FLOWS, view.flow, "Show")}</div>${sum.months.map((now, m) => pair(MONTHS[m], now < 0 ? `−${sums.text(-now)}` : sums.text(now), now < 0 ? "is-bad" : now ? "" : "is-quiet")).join("")}
      <p class="muted">Income less spending each month. Below zero means more was spent than earned.</p>`, "is-full");
  }
  const groups = sums.slices(entries, view.flow);
  const slices = groups.flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount);
  const all = slices.reduce((sum, s) => sum + Math.max(0, s.amount), 0);
  const hadBefore = sums.year(view.year, view.flow).before.some((x) => x !== 0);
  const percent = (amount) => (all > 0 && amount > 0 ? ` <small class="d-part">${amount / all < 0.01 ? "Under 1" : Math.round((amount / all) * 100)}%</small>` : "");
  const row = (slice) => {
    const sum = sums.year(view.year, view.flow, slice.id);
    return `<button type="button" class="d-row" ${act("open", `category:${slice.id}`)}>${badge(slice.icon, slice.color)}<span class="d-row-words"><span class="d-between"><span>${e(slice.name)}${percent(slice.amount)}</span><span class="d-amount">${sums.total(slice.amount)}</span></span>${meter(slice.amount / slices[0].amount, slice.color)}${sum.totalBefore || hadBefore ? `<small>${sum.totalBefore ? compareYear(sum, view.year) : `Nothing in ${view.year - 1}`}</small>` : ""}</span>${icon("right")}</button>`;
  };
  return panel("Whole year by category", `<div class="d-choose">${segments("flow", SHOWN_FLOWS, view.flow, "Show")}</div>${slices.length ? `${shareStrip(slices)}<div class="d-rows d-two">${slices.map(row).join("")}</div>` : nothing(`Nothing in ${view.year}`, "Add transactions and each category's year adds up here.")}`, "is-full");
}

/* ---------- List ---------- */

const plain = (text) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** The list: the month above, and of it only what fits the words. `everywhere` looks through every month. */
export function listFound(entries, view, everywhere = view.everywhere) {
  const { book } = daily;
  const words = plain(view.search.trim());
  const from = !words ? entries : (everywhere ? daily.sums.book.entries : entries).filter((x) => [x.note, categoryOf(book, x.category)?.name, walletOf(book, x.wallet)?.name, walletOf(book, x.to)?.name, x.amount.toFixed(2)].some((text) => plain(text ?? "").includes(words)));
  return view.type ? from.filter((x) => x.type === view.type) : from;
}
function listPart(entries, view) {
  const shown = listFound(entries, view);
  const words = view.search.trim(), month = periodName(dailyPeriod());
  const more = words && !view.everywhere ? listFound(entries, view, true).length - shown.length : 0;
  const reach = !words ? "" : view.everywhere
    ? `<button type="button" class="d-more" ${act("everywhere")}>Only ${month}</button>`
    : more > 0 ? `<button type="button" class="d-more" ${act("everywhere", "1")}>Show ${more.toLocaleString("en-US")} more from other months</button>` : "";
  return `<div class="d-search is-full">${icon("search")}<input type="search" ${act("search")} value="${e(view.search)}" placeholder="Search ${view.everywhere ? "every month" : month}" aria-label="Search ${view.everywhere ? "every month" : month}" autocomplete="off" />
    <select ${act("type")} aria-label="Show">${Object.entries({ "": "Everything", expense: "Expenses", income: "Income", transfer: "Transfers" }).map(([id, name]) => `<option value="${id}" ${id === view.type ? "selected" : ""}>${name}</option>`).join("")}</select></div>
    <div class="is-full">${shown.length ? entryList(shown, view.most) : words ? nothing(view.everywhere ? "Nothing found" : `Nothing found in ${month}`, "Try a note, a category, a wallet or an amount.", "search") : nothing("No transactions", "Press + to add the first one for this month.")}${reach}</div>`;
}
const strip = (totals) => `<div class="d-strip">${[["Income", totals.income], ["Expenses", totals.expenses], ["Balance", totals.left]].map(([name, amount]) => `<div><span>${name}</span><strong>${daily.sums.total(amount)}</strong></div>`).join("")}</div>`;

/* ---------- Budget ---------- */

const left = (amount) => (amount < -0.004 ? `${daily.sums.text(-amount)} over` : `${daily.sums.text(amount)} left`);
/** A giving category's limit is a goal to reach: going past it is good news. */
const isGiving = (id) => groupOf(daily.book, id)?.id === "giving";
const toGo = (line) => (line.spent >= line.planned - 0.004 ? "Goal reached" : `${daily.sums.text(line.planned - line.spent)} to go`);

/** The month's giving goal: every giving category with a monthly amount. Empty when none is set. */
export function givingGoal(now) {
  const { sums } = daily;
  const lines = now.sections.flatMap((s) => s.lines).filter((x) => isGiving(x.category) && x.planned > 0);
  if (!lines.length) return "";
  const planned = lines.reduce((t, x) => t + x.planned, 0);
  const given = lines.reduce((t, x) => t + x.spent, 0);
  const done = given >= planned - 0.004;
  const share = Math.min(1, given / planned);
  return panel("", `<header class="d-between"><h3>Giving goal</h3><button type="button" class="d-link" ${act("giving-goal")}>Change</button></header>
    <div class="d-goal ${done ? "is-done" : ""}"><span class="d-goal-ring"><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="${share * 100} 200" transform="rotate(-90 20 20)"/></svg>${icon(done ? "check" : "heart.fill")}</span>
      <span class="d-row-words"><strong>${sums.text(given)} given of ${sums.text(planned)}</strong><small>${done ? "Goal reached this month" : `${sums.text(planned - given)} to go this month`}</small></span></div>`, "d-goal-panel");
}
const nameOf = (id) => e(categoryOf(daily.book, id)?.name ?? "Other");

function gauge(now) {
  const room = now.income - now.savings - now.debt;
  const share = room > 0 ? Math.min(1, Math.max(0, now.left / room)) : 0;
  const arc = "M10 60a50 50 0 0 1 100 0";
  return `<div class="d-gauge"><svg viewBox="0 0 120 66" aria-hidden="true"><path d="${arc}" opacity=".22"/>${share > 0 ? `<path class="is-fill" data-css="--tint:${share > 0.5 ? "#86E8CF" : share > 0.2 ? "#FFD27A" : "#FFA08A"};--sweep:${(share * 100).toFixed(1)}" d="${arc}" pathLength="100" stroke-dasharray="${share * 100} 200"/>` : ""}</svg>
    ${big(now.left < 0 ? "Overspent by" : "Left to spend", daily.sums.total(Math.abs(now.left)), now.income <= 0 ? "Add income to see what is left" : now.daysLeft > 0 ? `${daily.sums.total(now.perDay)} a day` : "This month is over")}</div>`;
}
function budgetPlan(now) {
  const { sums } = daily;
  const { book } = sums;
  const hello = book.budget.sections.length ? "" : panel("Plan your spending", '<p class="muted">Make a section such as Bills or Everyday, pick its categories and set a limit for each. Barakah then shows what is left as you spend.</p>', "is-wide");
  return `${hello}${now.sections.map((section) => panel("", `<header class="d-between"><div><h3>${e(section.name)}</h3><small>${section.fixed ? "Fixed costs" : "Changes each month"}</small></div><strong class="d-figure">${sums.text(section.planned)}</strong></header>
    ${section.lines.map((line) => `<div class="d-row is-still">${categoryBadge(line.category, "is-small")}<span class="d-row-words">${nameOf(line.category)}</span><span class="d-amount">${sums.text(line.planned)}</span></div>`).join("")}
    <button type="button" class="d-link" ${act("section", section.id)} aria-label="Edit ${e(section.name)}">Edit section</button>`)).join("")}
    <button type="button" class="d-panel d-new" ${act("section", "")}>${icon("plus")}New section</button>`;
}
function budgetLeft(now) {
  const { sums } = daily;
  const dial = (line) => {
    const goal = isGiving(line.category);
    const over = !goal && line.spent > line.planned + 0.004;
    const used = line.planned > 0 ? Math.min(1, line.spent / line.planned) : line.spent > 0 ? 1 : 0;
    return `<div class="d-dial ${over ? "is-over" : ""}" data-css="--tint:${e(colorOf(line.category))}"><span><svg viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="17"/><circle cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="${used * 100} 200" transform="rotate(-90 20 20)"/></svg>${over ? badge("alert", "#E0664C") : categoryBadge(line.category)}</span>
      <strong>${nameOf(line.category)}</strong><small>${goal ? toGo(line) : left(line.left)}</small><small class="sr-only">${sums.text(line.spent)} of ${sums.text(line.planned)} ${goal ? "given" : "spent"}</small></div>`;
  };
  const head = (section) => {
    if (section.lines.length && section.lines.every((x) => isGiving(x.category))) return `<span class="muted">${sums.text(section.spent)} given of ${sums.text(section.planned)}</span>`;
    return `<span class="${section.spent > section.planned + 0.004 ? "is-bad" : "muted"}">${left(section.planned - section.spent)}</span>`;
  };
  return `${givingGoal(now) || (allowed("giving-goal") ? `<button type="button" class="d-panel d-new" ${act("giving-goal")}>${icon("heart.fill")}Set a monthly giving goal</button>` : "")}
    ${now.sections.map((section) => panel("", `<header class="d-between"><h3>${e(section.name)}</h3>${head(section)}</header><div class="d-dials">${section.lines.map(dial).join("")}</div>`)).join("")}
    ${now.others.length ? panel("", `<header class="d-between"><h3>${now.sections.length ? "Other spending" : "Spending"}</h3><span class="muted">${sums.text(now.other)}</span></header>${now.others.map((line) => `<div class="d-row is-still">${categoryBadge(line.category, "is-small")}<span class="d-row-words">${nameOf(line.category)}</span><span class="d-amount">${sums.text(line.spent)}</span></div>`).join("")}`) : ""}
    ${now.sections.length ? "" : `<button type="button" class="d-panel d-new" ${act("part", "plan")}>${icon("plus")}Set limits for categories</button>`}`;
}
function budgetInsights(now) {
  const { sums, book } = daily;
  const rules = book.budget;
  const top = Math.max(now.income, now.spent + now.savings + now.debt, 1);
  const part = (name, amount, color) => `<div class="d-part">${pair(name, sums.text(amount))}${meter(amount / top, color)}</div>`;
  const cards = {
    daily: () => pair("Days left", now.daysLeft) + pair("Left to spend", sums.text(now.left)) + pair("Each day", sums.text(now.perDay)),
    breakdown: () => part("Income", now.income, "var(--ok)") + (rules.savings ? part("Moved to savings", now.savings, "#3D7A9A") : "") + (rules.debt ? part("Debt paid", now.debt, "#5B63A8") : "") +
      part("Fixed", now.fixed, "#DDA033") + part("Changes each month", now.variable, "#E0664C") + (rules.other ? part("Not in the plan", now.other, GREY) : "") +
      (now.toSavings || now.fromSavings ? `<hr /><p class="muted">Moves between your own wallets, not taken off</p>${pair("Moved to savings", sums.text(now.toSavings), "is-quiet")}${pair("Taken out of savings", sums.text(now.fromSavings), "is-quiet")}` : ""),
    projection: () => `<p class="muted">How the month ends if every limit is used in full.</p>${pair("Left now", sums.text(now.left))}${pair("Still in the plan", sums.text(now.projection - now.left))}<hr />${pair(now.projection < 0 ? "Short by" : "Ends with", sums.text(Math.abs(now.projection)), `is-strong ${now.projection < 0 ? "is-bad" : ""}`)}`,
  };
  const shown = insightsOf(rules).filter((x) => !rules.hidden.includes(x));
  return shown.map((x) => panel(INSIGHTS[x], cards[x]())).join("") || nothing("Every card is hidden", "Turn them on in budget settings.");
}

/* ---------- Wallets ---------- */

const walletText = (wallet, amount) => e(moneyText(wallet.currency, amount, daily.book.settings.decimals));
/** "Gain $1,120.00 (20%)" with an arrow up, or a loss with one down. The word is always there, so colour is never alone. */
function gainLine(figures, say) {
  const word = gainWord(figures.gain);
  const [kind, arrow] = { Gain: ["is-up", icon("arrowUp")], Loss: ["is-down", icon("arrowDown")], "No change": ["", ""] }[word];
  return `<span class="d-gain ${kind}">${arrow}<span>${word}${figures.gain ? ` ${say(Math.abs(figures.gain))}${figures.percent === null ? "" : ` (${shareText(figures.percent)})`}` : ""}</span></span>`;
}
/** Cash against investments. Both are also in words beside it, so it is for the eye alone. */
const cashBar = ({ cash, stake }) => (cash + stake > 0 ? `<span class="d-mix" aria-hidden="true"><i data-css="--part:${Math.max(0, stake)}"></i><i data-css="--part:${cash}"></i></span>` : "");
/** What an investing wallet, or all of a group, is made of. What nobody said has no line. */
function investFacts(figures, say) {
  const fact = (name, value, kind = "") => `<div${kind ? ` class="${kind}"` : ""}><dt>${name}</dt><dd>${value}</dd></div>`;
  const gain = figures.gain === null ? "" : `<div class="is-wide"><dt class="sr-only">Gain or loss</dt><dd>${gainLine(figures, say)}</dd></div>`;
  // Without its cash, a wallet is one figure: nothing says how much of it is invested.
  if (figures.cash === null) return `<dl class="d-invest">${fact("Worth now", say(figures.worth))}${figures.putIn === null ? "" : fact("You put in", say(figures.putIn))}${gain}</dl>`;
  return `<dl class="d-invest">${fact("Invested now", say(figures.stake), "is-inside")}${figures.cost === null ? "" : fact("You invested", say(figures.cost))}${gain}</dl>${cashBar(figures)}<dl class="d-invest">${fact("Cash, not invested", say(figures.cash), "is-cash")}</dl><small class="d-all">Account total ${say(figures.worth)}${figures.putIn === null ? "" : `. You put in ${say(figures.putIn)}, cash included.`}</small>`;
}
/** The top of a group of investing wallets, all of them together. */
function investSummary(kind) {
  const { sums } = daily;
  const all = sums.investing(sums.book.wallets.filter((w) => w.kind === kind));
  const notes = all.count > 1 ? [knownText(all), cashText(all)].filter(Boolean) : [];
  return `<div class="d-invest-top">${investFacts(all, (amount) => sums.total(amount))}${notes.map((x) => `<small>${x}</small>`).join("")}</div>`;
}
function walletRow(wallet, invest) {
  const { sums, balances } = daily;
  const balance = balances.get(wallet.id) || 0;
  const split = invest && invest.cash !== null, main = split ? invest.stake : balance;
  return `<button type="button" class="d-row is-tall" ${act("open", `wallet:${wallet.id}`)}>${badge(wallet.icon, wallet.color, "is-large")}<span class="d-row-words"><span class="d-between"><span>${e(wallet.name)}${wallet.inNetWorth ? "" : "<small>Not in net worth</small>"}</span><span class="d-row-end"><span class="d-amount">${walletText(wallet, main)}</span>${split ? "<small>Invested</small>" : ""}${wallet.currency === sums.currency ? "" : `<small>about ${sums.total(sums.convert(main, wallet.currency, sums.currency))}</small>`}</span></span>${invest ? investWords(wallet, invest) : ""}${wallet.goal > 0 ? meter(balance / wallet.goal, wallet.color) : ""}</span>${icon("right")}</button>`;
}
/** Under a wallet's name: its gain, then what it is made of. */
function investWords(wallet, figures) {
  const say = (amount) => walletText(wallet, amount);
  const parts = figures.cash === null ? [figures.putIn !== null && `You put in ${say(figures.putIn)}`].filter(Boolean)
    : [figures.cost !== null && `You invested ${say(figures.cost)}`, `Cash, not invested ${say(figures.cash)}`, `Account total ${say(figures.worth)}`].filter(Boolean);
  const gain = figures.gain !== null ? gainLine(figures, say) : allowed("put-in") ? '<span class="d-ask-put">Add what you put in</span>' : "";
  return `${gain}${parts.length ? `<small class="d-parts">${parts.map((x) => `<span>${x}</span>`).join(" ")}</small>` : ""}`;
}
function walletsPage(view) {
  const { sums } = daily;
  const { each } = sums.investing();
  const { book } = sums;
  const open = openWallets(book);
  const old = book.wallets.filter((w) => w.archived);
  const tile = (name, tint, amount, outside, waits = "") => `<div data-css="--tint:${tint}"><span>${name}</span><strong>${sums.total(amount)}</strong>${waits ? `<small>${waits}</small>` : ""}${outside > 0.004 ? `<small>${sums.total(outside)} not in net worth</small>` : ""}</div>`;
  // Net worth by default; "Show everything" adds the wallets left out of it, such as retirement.
  const outside = sums.netWorth(undefined, true) - sums.netWorth();
  const worth = view.everything
    ? `<div data-css="--tint:#FFD27A"><span>Everything</span><strong>${sums.total(sums.netWorth(undefined, true))}</strong><small>Net worth ${sums.total(sums.netWorth())}</small></div>`
    : tile("Net worth", "#FFD27A", sums.netWorth(), 0);
  const hero = `<div class="d-worth">${worth}${[["spending", "#94D0FF"], ["cash", "#B8F0C8"], ["savings", "#86E8CF"], ["investing", "#CDB8FF"], ["retirement", "#C9E89A"], ["children", "#FFC2DD"], ["debt", "#FFA08A"], ["other", "#B8C8FF"]].map(([kind, tint]) => { const t = sums.kindTotal(kind); return open.some((w) => w.kind === kind) || t.all ? tile(KINDS[kind], tint, t.all, t.outside, t.waiting > 0.004 ? (kind === "cash" ? `${sums.total(t.waiting)} waits in Investments` : `and ${sums.total(t.waiting)} in cash`) : "") : ""; }).join("")}</div>
    ${Math.abs(outside) > 0.004 ? `<div class="d-pills"><button type="button" ${act("everything")} aria-pressed="${view.everything}">${icon("wallet.pass.fill")}${view.everything ? "Show net worth" : `Show everything, ${sums.total(outside)} more`}</button></div>` : ""}
    ${book.wallets.length ? `<div class="d-pills"><button type="button" ${act("wallet-new")}>${icon("plus")}Add a wallet</button><button type="button" ${act("transfer")} ${openWallets(daily.book).length < 2 ? "disabled" : ""}>${icon("arrow.left.arrow.right")}Transfer</button></div>` : ""}`;
  const cards = (title, list, top = "") => (list.length ? panel(title, `${top}<div class="d-rows">${list.map((w) => walletRow(w, each.get(w.id))).join("")}</div>`) : "");
  return { color: topOf("wallets"), hero, body: `${book.wallets.length ? "" : start()}${Object.keys(KINDS).map((kind) => cards(KINDS[kind], open.filter((w) => w.kind === kind), HOLDS_CASH.includes(kind) ? investSummary(kind) : "")).join("")}
    ${old.length ? `<button type="button" class="d-panel d-new" ${act("archived")} aria-expanded="${view.archived}">${view.archived ? "Hide archived" : `Show ${old.length} archived`}</button>${view.archived ? cards("Archived", old) : ""}` : ""}` };
}

/* ---------- Tools ---------- */

function toolsPage() {
  if (daily.whose) {
    return {
      color: "#2B3A4A", hero: `<div class="d-hello"><strong>${e(daily.whose.name)}'s tools</strong><p>Categories, repeating and settings stay with ${e(daily.whose.name)}.</p></div>`,
      body: panel("", `<div class="d-rows"><button type="button" class="d-row is-tall" ${act("export")}>${badge("export", "#3D7A9A")}<span class="d-row-words"><strong>Export</strong><small>PDF, photos, Excel or CSV of what you can see</small></span>${icon("right")}</button></div>`) + changesPanel(daily.log),
    };
  }
  const row = (action, value, title, detail, name, color) => `<button type="button" class="d-row is-tall" ${act(action, value)}>${badge(name, color)}<span class="d-row-words"><strong>${title}</strong><small>${detail}</small></span>${icon("right")}</button>`;
  const { bills } = daily.book;
  return {
    color: "#2B3A4A", hero: `<div class="d-hello"><strong>Set Daily up your way</strong><p>${e(seenBy())} can see your Daily${daily.sharing.on ? ", without the wallets you keep private" : ""}.</p></div>`,
    body: panel("", `<div class="d-rows">${row("open", "categories", "Categories", "Names, icons and colours", "grid", "#E0664C")}${row("open", "bills", "Repeating", bills.length ? `${bills.length} set up` : "Rent, salary, subscriptions", "repeat", "#8C6BB8")}${row("open", "settings", "Settings", "Colours, currency, usual choices", "gear", "#6B7FA8")}</div>`) +
      panel("", `<div class="d-rows">${row("share", "", "Sharing", `${e(seenBy())} can see it`, "person.2.fill", "#2FB79A")}</div>`) +
      panel("", `<div class="d-rows">${row("import", "", "Import", "Bring transactions from another app", "import", "#2FB79A")}${row("export", "", "Export", "PDF, photos, Excel or CSV", "export", "#3D7A9A")}</div>`),
  };
}

/** "Omar added Bread, $3.00 · Dec 21, 2:05 PM", newest first. */
const WHAT = { added: "added", changed: "changed", deleted: "deleted" };
const when = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
export const whenText = (at) => when.format(new Date(at * 1000));
export function changeWords(line) {
  const who = personName(line.by);
  if (line.kind === "sharing") return `${who} turned sharing ${line.what}`;
  if (line.kind === "many") return `${who} changed ${line.count.toLocaleString("en-US")} things at once`;
  if (line.kind === "plan") return `${who} changed categories or the budget`;
  const thing = line.kind === "wallet" ? `the wallet ${line.title}` : line.kind === "bill" ? `repeating ${line.title}` : line.title;
  return `${who} ${WHAT[line.what]} ${thing}${line.amount !== undefined && line.currency ? `, ${moneyText(line.currency, line.amount)}` : ""}`;
}
export function changesPanel(log) {
  if (!log.length) return "";
  return panel("Changes", `<ul class="d-changes">${log.slice(0, 40).map((line) => `<li><span>${e(changeWords(line))}</span><small>${whenText(line.at)}</small></li>`).join("")}</ul>`);
}

/** Whose Daily is on the screen, and who else can see it. */
function whoseBar() {
  const { others, whose, sharing } = daily;
  const choose = others.length ? `<label class="d-whose"><span class="sr-only">Whose Daily</span><select ${act("whose")}><option value="">My Daily</option>${others.map((p) => `<option value="${e(p.id)}" ${whose?.id === p.id ? "selected" : ""}>${e(p.name)}'s Daily</option>`).join("")}</select></label>` : "";
  const seen = whose ? "" : `<button type="button" class="d-seen" ${act("share")}>${icon(sharing.on ? "person.2.fill" : "lock.fill")}<span>${e(seenBy())}${sharing.on ? " can see" : ""}</span></button>`;
  return choose || seen ? `<div class="d-whose-bar">${choose}${seen}</div>` : "";
}
const JUST_FOR_ME = "This Daily is just for you. It isn't counted in Family.";
function visitNote(inside) {
  const { whose, notice } = daily;
  if (!notice && !whose && !inside && myRole() === "viewer") return `<p class="d-visit">${badge("lock.fill", "#2F8F83", "is-small")}<span>${JUST_FOR_ME}</span></p>`;
  if (notice) return `<p class="d-visit" role="status">${e(notice)}</p>`;
  if (!whose) return "";
  return `<p class="d-visit" role="status">${icon("person.2.fill")}<span>You're looking at ${e(whose.name)}'s Daily. ${whose.canEdit ? "You can add and change transactions. Each change shows your name." : "You can look, not change."}</span></p>`;
}

/* ---------- Pages that open from others ---------- */

const PAGES = {
  week() {
    const { sums } = daily;
    const week = lastWeek(sums.today, firstWeekday);
    const entries = sums.entriesIn(week);
    const spent = sums.totals(entries).expenses;
    const usual = sums.usual(week, [1, 2, 3, 4].map((n) => ({ start: addDays(week.start, -7 * n), end: addDays(week.end, -7 * n) }))).at(-1);
    const slices = sums.slices(entries, "expense").flatMap((x) => x.parts).sort((a, b) => b.amount - a.amount);
    const days = Array.from({ length: 7 }, (_, i) => addDays(week.start, i)).map((day) => [day, sums.totals(entries.filter((x) => x.date === day)).expenses]);
    const top = Math.max(1, ...days.map((x) => x[1]));
    const gap = spent - (usual ?? 0);
    const words = !(usual > 0) ? "spent last week" : Math.abs(gap) < usual * 0.03 ? "about the same as other weeks" : `${sums.total(Math.abs(gap))} ${gap > 0 ? "more" : "less"} than other weeks`;
    const largest = entries.filter((x) => x.type === "expense").sort((a, b) => sums.worth(b) - sums.worth(a))[0];
    return {
      title: "Last week", color: "#5B3F8A", kind: "is-story", hero: big(periodName(week), sums.total(spent), words),
      body: panel("Each day", `<div class="d-week">${days.map(([day, amount]) => `<div><small>${amount > 0 ? sums.short(amount) : ""}</small><i data-css="--share:${(amount / top) * 100}%"></i><span>${dayName(day)}</span></div>`).join("")}</div>`) +
        (slices.length ? panel("Where most of it went", slices.slice(0, 5).map((x) => `<div class="d-row is-still">${badge(x.icon, x.color, "is-small")}<span class="d-row-words"><span class="d-between"><span>${e(x.name)}</span><span class="d-amount">${sums.text(x.amount)}</span></span>${meter(x.amount / slices[0].amount, x.color)}</span></div>`).join("")) : "") +
        panel(many(entries.length, "transaction"), largest ? `<p class="muted">The biggest</p>${entryRow(largest, true)}` : '<p class="muted">A quiet week. Nothing was spent.</p>'),
    };
  },
  bills() {
    const { sums } = daily;
    const { book } = sums;
    const month = sums.upcoming(30).filter((x) => x.bill && x.entry.type === "expense").reduce((sum, x) => sum + sums.worth(x.entry), 0);
    const cards = Object.entries(TYPES).map(([type, name]) => {
      const list = book.bills.filter((x) => x.type === type).sort((a, b) => (a.next + a.id < b.next + b.id ? -1 : 1));
      return list.length ? panel(type === "income" ? "Income" : `${name}s`, `<div class="d-rows">${list.map((bill) => comingRow({ entry: { ...bill, date: bill.next }, bill })).join("")}</div>`) : "";
    }).join("");
    // Fixed costs once had a list in Family. The ones still paid can repeat here instead.
    const old = oldFixedLines();
    const offer = old.length ? `<section class="d-panel d-old-fixed"><button type="button" class="d-row is-tall" ${act("old-fixed")}>${badge("import", "#DDA033")}<span class="d-row-words"><strong>From your old fixed costs</strong><small>${old.length.toLocaleString("en-US")} you can make repeating</small></span>${icon("right")}</button><button type="button" class="d-link" ${act("old-fixed-hide")} aria-label="Hide this: your old fixed costs, on this device">Hide this</button></section>` : "";
    return {
      title: "Repeating", color: "#2B3A4A", action: ["bill-new", "Add", !book.wallets.length],
      hero: big("Expenses in the next 30 days", sums.text(month), book.bills.length ? `${book.bills.length} set up` : "Nothing repeats yet"),
      body: offer + (cards || nothing("Nothing repeats yet", "Add rent, salary or a subscription once, and Daily adds it each time it is due.", "repeat")),
    };
  },
  categories(_, view) {
    const { book } = daily;
    const words = plain(view.search.trim());
    const row = (x, color, end = "") => `<button type="button" class="d-row" ${act("category", x.id)}>${badge(x.icon, color, "is-small")}<span class="d-row-words">${e(x.name)}</span></button>${end}`;
    const hidden = book.categories.filter((x) => x.removed);
    // Family once had categories of its own. One tap brings them here, and Family keeps its copy.
    const old = words ? [] : oldCategoryList();
    const offer = old.length ? `<section class="d-panel d-old-fixed"><div class="d-row is-tall">${badge("import", "#DDA033")}<span class="d-row-words"><strong>From Family</strong><small>${e(new Intl.ListFormat("en-GB", { type: "conjunction" }).format(old.map((x) => x.name)))}</small></span></div><button type="button" class="primary" ${act("old-categories")}>Add ${old.length === 1 ? "it" : `all ${old.length}`} to Daily</button><button type="button" class="d-link" ${act("old-categories-hide")} aria-label="Hide this: categories from Family, on this device">Hide this</button></section>` : "";
    return {
      title: "Categories", color: "#2B3A4A", action: ["category-new", "New category"],
      hero: `<div class="d-search">${icon("search")}<input type="search" ${act("search")} value="${e(view.search)}" placeholder="Search categories" aria-label="Search categories" autocomplete="off" /></div>`,
      body: offer + book.groups.map((group) => {
        const list = book.categories.filter((x) => x.group === group.id && !x.removed && plain(x.name).includes(words));
        return words && !list.length ? "" : panel("", `<header class="d-between"><h3>${e(group.name)}</h3><button type="button" class="d-link" ${act("group", group.id)} aria-label="Edit group ${e(group.name)}">Edit</button></header><div class="d-rows">${list.map((x) => row(x, group.color)).join("")}</div>`);
      }).join("") + (hidden.length ? panel("Hidden", `<div class="d-rows">${hidden.map((x) => row(x, GREY)).join("")}</div>`) : "") + `<button type="button" class="d-panel d-new" ${act("group", "")}>${icon("plus")}New group</button>`,
    };
  },
  category(id, view) {
    const { sums, book } = daily;
    const thing = view.flow === "savings" ? walletOf(book, id) : categoryOf(book, id);
    const sum = sums.year(view.year, view.flow, id);
    const used = sum.months.filter((x) => x !== 0).length;
    const best = sum.months.indexOf(Math.max(...sum.months));
    const entries = sums.book.entries.filter((x) => x.date.startsWith(String(view.year)) && sums.hasCounted(x) && sums.counts(x, view.flow) !== 0 && sums.place(x, view.flow) === id);
    return {
      title: thing?.name ?? "Other", color: topOf("overview"), hero: yearPager(view) + yearTop(view.year, view.flow, id),
      body: (used ? panel("In short", pair("Times", sum.count) + pair("Average for a month", sums.total(sum.total / used)) + pair("Average each time", sums.total(sum.total / Math.max(1, sum.count))) + pair("Highest month", `${MONTHS[best]}, ${sums.total(sum.months[best])}`) + (sum.totalBefore ? pair(`All of ${view.year - 1}`, sums.total(sum.totalBefore)) : "")) : "") +
        panel("Month by month", sum.months.map((now, m) => `<div class="d-pair"><span>${MONTHS[m]}</span><span class="d-row-end"><strong class="${now ? "" : "muted"}">${sums.text(now)}</strong>${sum.before[m] ? `<small>${sums.text(sum.before[m])} in ${view.year - 1}</small>` : ""}</span></div>`).join("")) +
        (entries.length ? `<div class="is-full"><h3 class="d-title">${many(entries.length, "transaction")}</h3>${entryList(entries, view.most)}</div>` : ""),
    };
  },
  slice(id, view) {
    const { sums, book } = daily;
    const saved = view.flow === "savings";
    const entries = sums.entriesIn(dailyPeriod()).filter((x) => (saved ? x.type === "transfer" && (x.to === id || x.wallet === id) : x.type === view.flow && x.category === id));
    const counted = entries.filter(sums.hasCounted);
    return {
      title: (saved ? walletOf(book, id) : categoryOf(book, id))?.name ?? "Other", color: topOf("overview"),
      hero: big(periodName(dailyPeriod()), sums.total(counted.reduce((sum, x) => sum + Math.abs(sums.counts(x, view.flow)), 0)), many(counted.length, "transaction")),
      body: `<div class="is-full">${entries.length ? entryList(entries, view.most) : nothing("No transactions", "Nothing in this month.")}</div>`,
    };
  },
  wallet(id, view) {
    const { book, balances, sums } = daily;
    const wallet = walletOf(book, id);
    if (!wallet) return null;
    const invest = sums.investing([wallet]).each.get(id);
    const say = (amount) => walletText(wallet, amount);
    const balance = balances.get(id) || 0;
    const owed = wallet.kind === "debt" && balance < 0;
    const entries = book.entries.filter((x) => x.wallet === id || x.to === id);
    const goal = wallet.goal > 0 ? `${meter(balance / wallet.goal, "#ffffff")}<p>${balance >= wallet.goal ? `You reached your goal of ${walletText(wallet, wallet.goal)}` : `${walletText(wallet, wallet.goal - balance)} to go to ${walletText(wallet, wallet.goal)}`}</p>` : "";
    const button = (type, name, text) => `<button type="button" ${act(`add-${type}`, id)} ${type === "transfer" && openWallets(book).length < 2 ? "disabled" : ""}>${icon(name)}${text}</button>`;
    return {
      title: wallet.name, color: wallet.color, kind: "is-wallet", action: ["wallet", "Edit", false, id],
      hero: `${big(owed ? "Still to pay" : invest ? (invest.cash === null ? "Worth now" : "Account total") : "Balance", walletText(wallet, owed ? -balance : balance), updatedText(invest?.updated))}${goal}<div class="d-pills">${button("expense", "minus", "Expense")}${button("income", "plus", "Income")}${button("transfer", "arrow.left.arrow.right", "Transfer")}</div>`,
      body: `${invest ? panel("", `${investFacts(invest, say)}<div class="d-buttons">${invest.putIn === null ? `<button type="button" ${act("put-in", id)}>${icon("plus")}Add what you put in</button>` : ""}<button type="button" class="primary" ${act("value", id)}>${icon("pencil")}Update value</button></div>`, "d-invest-card is-full") : ""}<div class="is-full">${entries.length ? entryList(entries, Math.min(view.most, entries.length > 15 && view.most === 200 ? 15 : view.most)) : nothing("No transactions yet", "What you add to this wallet shows here.")}</div>`,
    };
  },
  send(_, view) {
    const { sums, book } = daily;
    const { month } = view.send;
    const homes = sums.countries.filter((c) => kindFor(c, "expense"));
    const country = homes.includes(view.send.country) ? view.send.country : homes.includes(daily.country) ? daily.country : homes[0];
    const year = sums.years.includes(view.send.year) ? view.send.year : sums.years[0];
    const color = "#2B3A4A";
    const title = "Send to Family";
    const top = `<div class="d-hello"><strong>Never type it twice</strong><p>Your income, expenses and investments go into Family as one total for each category. Your single transactions stay private in Daily.</p></div>`;
    if (!country) return { title, color, hero: top, body: panel("", nothing("No country to send to yet", "Add a wallet in a country that Family has.")) };
    const pick = (name, value, choices) => `<select ${act("send-pick", name)} aria-label="${name}">${choices.map(([id, text]) => `<option value="${id}" ${String(id) === String(value) ? "selected" : ""}>${text}</option>`).join("")}</select>`;
    const money = currencyOf(country);
    const lists = sendAsks(sums, country, year, month);
    const kept = (book.settings.sends ?? []).map((x) => x.country);
    const waiting = view.canEdit && kept.length ? view.waiting(barakahAsks(book, sums)) : [];
    const names = { income: "Income", expense: "Expenses", invest: "Investments" };
    const none = { income: "No income for this time.", expense: "No expenses for this time.", invest: "Nothing yet. Open a wallet, choose Edit and say what kind of investment it is. Money you move into it then shows here." };
    return {
      title, color, hero: top,
      body: panel("What to send", `<div class="d-pair"><span>Country</span>${pick("country", country, homes.map((c) => [c, `${flagOf(c)} ${countryName(c)}`]))}</div><div class="d-pair"><span>Year</span>${pick("year", year, sums.years.map((y) => [y, y]))}</div><div class="d-pair"><span>Month</span>${pick("month", month, [[0, "Whole year"], ...MONTHS.map((name, i) => [i + 1, name])])}</div>
        <button type="button" class="primary" ${act("send-review")} ${view.canEdit ? "" : "disabled"}>Review and add</button>${view.canEdit ? "" : `<p class="muted">${feedsFamily(myRole()) ? "Your Daily already goes into Family by itself. There is nothing to send." : JUST_FOR_ME}</p>`}`) +
        panel("Keep Family up to date", `${kept.length ? kept.map((c) => `<div class="d-pair"><span>${flagOf(c)} ${e(countryName(c))}<small>On. Family changes when your Daily changes.</small></span><button type="button" ${act("send-stop", c)}>Turn off</button></div>`).join("") : '<p class="muted">Off. To turn it on, choose Review and add for a whole year, then turn on Keep Family up to date at the end.</p>'}
        ${waiting.length ? `<div class="d-problem-card"><strong>Please check ${e([...new Set(waiting.map((x) => `${countryName(x.country)} ${x.period}`))].join(", "))}</strong><p>Family has transactions there that may be the same money, so nothing was added. Choose it above, then Review and add.</p></div>` : ""}`) +
        lists.map(({ type, lines }) => panel(names[type], lines.length ? `<div class="d-pair is-strong"><span>Total</span><strong>${moneyText(money, lines.reduce((sum, x) => sum + x.amount, 0))}</strong></div>${lines.map((x) => `<div class="d-row is-still">${type === "invest" ? badge("chart.line.uptrend.xyaxis", "#2FB79A", "is-small") : categoryBadge(x.category, "is-small")}<span class="d-row-words">${e(x.name)}</span><span class="d-amount">${moneyText(money, x.amount)}</span></div>`).join("")}` : `<p class="muted">${none[type]}</p>`)).join(""),
    };
  },
  settings() {
    return { title: "Daily settings", color: "#2B3A4A", hero: `<div class="d-hello"><p>Each change saves as you make it.</p></div>`, body: '<div class="is-full" data-daily-settings></div>' };
  },
};

/* ---------- The whole page ---------- */

const PLACES = { overview: "Daily", budget: "Budget", wallets: "Wallets", tools: "Daily tools" };

export function dailyPage(view) {
  if (daily.phase === "failed") return `<div class="d-panel">${nothing("Can't open Daily", e(daily.problem), "alert")}<div class="d-buttons"><button type="button" class="primary" ${act("again")}>Try again</button></div></div>`;
  if (daily.phase !== "ready") return '<div class="d-wait" role="status"><span class="sr-only">Opening Daily</span><i></i><i></i><i></i></div>';
  const { book, sums } = daily;
  let page = null;
  while (view.trail.length && !page) {
    const [name, ...rest] = view.trail.at(-1).split(":");
    page = PAGES[name]?.(rest.join(":"), view) ?? null;
    if (!page) view.trail.pop();
  }
  let parts = "";
  const inside = Boolean(page);
  if (!page && view.place === "overview") {
    const entries = sums.entriesIn(dailyPeriod());
    parts = segments("part", { overview: "Overview", spending: "Spending", year: "Year", list: "List" }, view.part.overview, "Overview pages");
    const [hero, body] = {
      overview: () => [monthPager() + spendingLine(), overviewPart(entries)],
      spending: () => [monthPager() + bars(sums.totals(entries), entries.filter(sums.hasCounted).length), spendingPart(entries, view)],
      year: () => [yearPager(view) + yearTop(view.year, view.flow), yearPart(view)],
      list: () => [monthPager() + strip(sums.totals(entries)), listPart(entries, view)],
    }[view.part.overview]();
    page = { color: topOf("overview"), hero, body: (book.wallets.length ? "" : start()) + body };
  } else if (!page && view.place === "budget") {
    const now = sums.progress(dailyPeriod());
    parts = segments("part", { plan: "Plan", remaining: "Remaining", insights: "Insights" }, view.part.budget, "Budget pages");
    const [hero, body] = {
      plan: () => [big("Planned for the month", sums.total(now.planned), now.income > 0 && now.planned > 0 ? `${percent(now.planned / now.income)} of the ${sums.total(now.income)} that came in` : "The same plan is used every month"), budgetPlan(now)],
      remaining: () => [gauge(now), budgetLeft(now)],
      insights: () => [big("Left to spend each day", sums.total(now.perDay), now.daysLeft === 0 ? "This month is over" : now.daysLeft === 1 ? "for the last day" : `for ${now.daysLeft} more days`), budgetInsights(now)],
    }[view.part.budget]();
    page = { color: topOf("budget"), hero: monthPager() + hero, action: ["budget-settings", "Budget settings"], body: (book.wallets.length ? "" : start()) + body };
  } else if (!page) page = view.place === "wallets" ? walletsPage(view) : toolsPage();

  const [action, name, off, value] = page.action || [];
  const adds = (!["tools"].includes(view.place) || inside) && allowed("add");
  return `<div class="d-hero ${page.kind || ""}" data-css="--page:${e(page.color)}">
      <div class="d-top">${inside ? `<button type="button" class="d-back" ${act("back")}>${icon("left")}Back</button><h2>${e(page.title)}</h2>` : `<h2>${PLACES[view.place]}</h2>`}
        <span class="d-top-end">${inside ? "" : moneyButton()}${action ? `<button type="button" class="d-action" ${act(action, value)} ${off ? "disabled" : ""}>${name}</button>` : ""}</span></div>
      ${inside ? "" : whoseBar() + countrySwitch()}${parts}<div class="d-hero-body">${page.hero}</div></div>
    ${daily.stale ? `<button type="button" class="d-stale" ${act("again")}>${icon("alert")}Not up to date. Try again.</button>` : ""}
    ${daily.familyNote ? `<p class="d-family-note" role="status">${icon("alert")}<span>${e(daily.familyNote)}</span></p>` : ""}
    <div class="d-body">${visitNote(inside)}${page.body}${["overview", "budget"].includes(view.place) && !inside ? ratesLine(view) : ""}</div>
    ${adds ? `<button type="button" class="d-add" data-css="--page:${e(page.color)}" ${act(book.wallets.length ? "add" : "wallet-new")} aria-label="${book.wallets.length ? "Add a transaction" : "Add a wallet"}">${icon("plus")}</button>` : ""}`;
}
