/**
 * Daily as a report to keep or send: a designed PDF, a short or full picture, and spreadsheet pages.
 * No page is needed to make it, so the iPhone app runs this same file.
 */
import { escapeHtml as e } from "../escapeHtml.js";
import { countryName } from "../countries.js";
import { cents, categoryOf, dailySums, groupOf, KINDS, moneyText, symbolOf, titleOf, TYPES, walletOf } from "./book.js";
import { addDays, dateOf, daysBetween, makeDay, monthHolding, monthLength, partsOf, periodLength } from "./day.js";
import { iconPath } from "./icons.js";
import { brandTile } from "../brand.js";

const WIDE = 1000;
const INK = "#0F2A2E";
const SOFT = "#5A6B70";
const LINE = "#E3EAE9";
const HUES = { income: "#2FB79A", expenses: "#E0664C", saved: "#3D7A9A", left: "#5F9A46", worth: "#8C6BB8" };
const SERIF = "ui-serif, Georgia, 'Times New Roman', serif";
const SANS = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

const say = (options) => {
  const format = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...options });
  return (day) => format.format(dateOf(day));
};
const full = say({ month: "short", day: "numeric", year: "numeric" });
const monthName = say({ month: "long", year: "numeric" });
const shortMonth = say({ month: "short" });
const monthYear = say({ month: "short", year: "2-digit" });

/** "December 2026", "2026", or the two days. */
export function spanName({ start, end }) {
  const [y, m, d] = partsOf(start);
  const [y2, m2, d2] = partsOf(end);
  if (d === 1 && d2 === monthLength(y2, m2)) {
    if (y === y2 && m === m2) return monthName(start);
    if (y === y2 && m === 1 && m2 === 12) return String(y);
  }
  return start === end ? full(start) : `${full(start)} – ${full(end)}`;
}

/** Everything the report says, worked out once. */
/** @param {string} [country] one country in its own money, or everything */
export function reportFigures(whole, rates, today, period, country = "") {
  const sums = dailySums(whole, rates, today, country);
  const { book } = sums;
  const count = (span) => {
    const list = sums.entriesIn(span);
    return { ...sums.totals(list), saved: list.reduce((sum, x) => sum + sums.saved(x), 0), list };
  };
  const now = count(period);
  // A whole month is compared with the month before it, a whole year with its year, anything else with as many days before.
  const [y, m, d] = partsOf(period.start);
  const [y2, m2, d2] = partsOf(period.end);
  const months = d === 1 && d2 === monthLength(y2, m2) ? (y2 - y) * 12 + m2 - m + 1 : 0;
  const start = months ? makeDay(y + Math.floor((m - 1 - months) / 12), (((m - 1 - months) % 12) + 12) % 12 + 1, 1) : addDays(period.start, -periodLength(period));
  // This month so far is compared with the same days, so a month that is still going does not look cheap.
  const reach = today >= period.start && today < period.end ? daysBetween(period.start, today) : periodLength(period);
  const end = [addDays(start, reach), addDays(period.start, -1)].sort()[0];
  const before = count({ start, end });
  const soFar = reach < periodLength(period) ? count({ start: period.start, end: today }) : now;
  const change = (id) => (before.list.length && Math.abs(before[id]) > 0.004 ? ((soFar[id] - before[id]) / Math.abs(before[id])) * 100 : null);

  /** Days for a month or so, otherwise months. */
  const byMonth = periodLength(period) > 62;
  const steps = new Map();
  if (byMonth) for (let [yy, mm] = [y, m]; yy < y2 || (yy === y2 && mm <= m2); mm === 12 ? ((yy += 1), (mm = 1)) : (mm += 1)) steps.set(makeDay(yy, mm, 1).slice(0, 7), { income: 0, expenses: 0 });
  else for (let i = 0; i < periodLength(period); i += 1) steps.set(addDays(period.start, i), { income: 0, expenses: 0 });
  for (const entry of now.list) {
    const step = steps.get(byMonth ? entry.date.slice(0, 7) : entry.date);
    if (step && entry.type === "income") step.income += sums.worth(entry);
    if (step && entry.type === "expense") step.expenses += sums.worth(entry);
  }

  const [spending, income] = ["expense", "income"].map((flow) => sums.slices(now.list, flow));
  const balances = sums.balances();
  const month = monthHolding(period.start, book.budget.startDay || 1);
  const budget = month.start === period.start && month.end === period.end && book.budget.sections.some((s) => s.lines.length) ? sums.progress(period) : null;
  return {
    sums, book: whole, period, name: `${sums.country ? `${countryName(sums.country)}, ` : ""}${spanName(period)}`, today, now, before, byMonth, budget, spending, income,
    change: { income: change("income"), expenses: change("expenses"), saved: change("saved") },
    steps: [...steps].map(([day, sum]) => ({ day: byMonth ? `${day}-01` : day, ...sum })),
    wallets: book.wallets.filter((w) => !w.archived).map((w) => ({ ...w, balance: balances.get(w.id) || 0 })),
    worth: sums.netWorth(),
    biggest: now.list.filter((x) => x.type === "expense").sort((a, b) => sums.worth(b) - sums.worth(a) || (a.id < b.id ? -1 : 1)).slice(0, 8),
    entries: [...now.list].sort((a, b) => (`${b.date} ${b.id}` < `${a.date} ${a.id}` ? -1 : 1)),
  };
}

/* ---------- Drawing ---------- */

/** Letters are about this wide for their size, so long names can be cut to fit. */
const fit = (text, room, size) => {
  const most = Math.max(3, Math.floor(room / (size * 0.55)));
  const letters = [...String(text)];
  return letters.length > most ? `${letters.slice(0, most - 1).join("").trimEnd()}…` : String(text);
};
const word = (x, y, text, { size = 28, color = INK, bold = 400, end = false, middle = false, serif = false, room = 0, fade = 1 } = {}) =>
  `<text x="${x}" y="${y}" font-family="${serif ? SERIF : SANS}" font-size="${size}" font-weight="${bold}" fill="${color}"${fade < 1 ? ` fill-opacity="${fade}"` : ""}${end ? ' text-anchor="end"' : middle ? ' text-anchor="middle"' : ""}>${e(room ? fit(text, room, size) : text)}</text>`;
const box = (x, y, w, h, color, round = 0, more = "") => `<rect x="${x}" y="${y}" width="${Math.max(0, w).toFixed(1)}" height="${Math.max(0, h).toFixed(1)}" rx="${round}" fill="${color}" ${more}/>`;
const safe = (color) => (/^#[0-9a-f]{6}$/i.test(color) ? color : "#6B7FA8");
const mark = (x, y, size, name, color) =>
  `<circle cx="${x + size / 2}" cy="${y + size / 2}" r="${size / 2}" fill="${safe(color)}"/><svg x="${x + size * 0.25}" y="${y + size * 0.25}" width="${size / 2}" height="${size / 2}" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${iconPath(name)}"/></svg>`;
const card = (title, high, body) => ({ high, label: title, draw: `${box(0, 0, WIDE, high, "#fff", 36)}${title ? word(44, 68, title, { size: 34, bold: 600, serif: true }) : ""}${body}` });
const percent = (share) => (share > 0 && share < 0.01 ? "under 1%" : `${Math.round(share * 100)}%`);

/** The same window of light as the app's icon. */
const LOGO = brandTile().replace("<svg ", '<svg x="44" y="38" width="64" height="64" ');

function changeWords(change) {
  if (change === null) return "";
  const size = Math.abs(change);
  return size < 0.5 ? "no change" : `${change > 0 ? "up" : "down"} ${size < 1000 ? `${Math.round(size)}%` : "a lot"}`;
}

function heroBlock(f, page) {
  const { sums, now } = f;
  const left = now.left;
  const parts = [["Income", now.income, f.change.income], ["Expenses", now.expenses, f.change.expenses], ["Moved to savings", now.saved, f.change.saved]];
  const big = sums.total(left);
  return {
    high: 490, label: "Summary",
    draw: `${box(0, 0, WIDE, 490, page, 44)}${LOGO}
      ${word(122, 82, "Barakah Daily", { size: 32, color: "#fff", bold: 600, serif: true })}${word(956, 80, f.name, { size: 28, color: "#fff", end: true, room: 560 })}
      ${word(500, 164, left < 0 ? "Spent more than came in" : "Saved: income less spending", { size: 28, color: "#fff", middle: true, fade: 0.88 })}
      ${word(500, 258, big, { size: big.length > 13 ? 78 : 98, color: "#fff", middle: true, serif: true, bold: 500 })}
      ${parts.map(([name, amount, change], i) => {
        const x = 44 + i * 311;
        return `${box(x, 310, 290, 144, "#fff", 28, 'fill-opacity=".14"')}${word(x + 145, 352, name, { size: 24, color: "#fff", middle: true, fade: 0.88 })}${word(x + 145, 398, sums.total(amount), { size: 34, color: "#fff", middle: true, bold: 600, room: 268 })}${word(x + 145, 434, changeWords(change), { size: 21, color: "#fff", middle: true, fade: 0.88 })}`;
      }).join("")}`,
  };
}

/** Spending day by day, or income next to spending month by month. */
function timeBlock(f) {
  const { sums, steps, byMonth } = f;
  if (!steps.some((s) => s.income || s.expenses)) return null;
  const [left, top, wide, high] = [120, 118, 836, 270];
  const most = Math.max(1, ...steps.map((s) => (byMonth ? Math.max(s.income, s.expenses) : s.expenses)));
  const y = (value) => top + high - (Math.max(0, value) / most) * high;
  const room = wide / steps.length;
  const lines = [0, 0.5, 1].map((part) => `<path d="M${left} ${y(most * part).toFixed(1)}H${left + wide}" stroke="${LINE}" stroke-width="2"/>${word(left - 14, y(most * part) + 8, sums.short(most * part), { size: 22, color: SOFT, end: true })}`);
  const each = Math.ceil(steps.length / (byMonth ? 12 : 8));
  const bar = (x, value, width, color) => (value > 0 ? box(x, y(value), width, top + high - y(value), color, Math.min(8, width / 2)) : "");
  const bars = steps.map((step, i) => {
    const x = left + i * room;
    const width = Math.min(byMonth ? 34 : 40, room * (byMonth ? 0.38 : 0.7));
    const middle = x + room / 2;
    const label = i % each ? "" : word(middle, top + high + 38, byMonth ? (steps.length > 12 ? monthYear(step.day) : shortMonth(step.day)) : String(Number(step.day.slice(8))), { size: 21, color: SOFT, middle: true });
    return (byMonth ? bar(middle - width - 1.5, step.income, width, HUES.income) + bar(middle + 1.5, step.expenses, width, HUES.expenses) : bar(middle - width / 2, step.expenses, width, HUES.expenses)) + label;
  });
  const key = byMonth ? `${box(610, 48, 22, 22, HUES.income, 6)}${word(642, 67, "Income", { size: 24, color: SOFT })}${box(770, 48, 22, 22, HUES.expenses, 6)}${word(802, 67, "Expenses", { size: 24, color: SOFT })}` : "";
  return card(byMonth ? "Month by month" : "Spending day by day", 460, `${key}${lines.join("")}${bars.join("")}`);
}

/** A ring of where money went, with the names and amounts beside it. */
function ringBlock(f, title, slices, middle) {
  if (!slices.length) return null;
  const total = slices.reduce((sum, x) => sum + x.amount, 0);
  const shown = slices.length > 7 ? [...slices.slice(0, 6), { name: "Everything else", color: "#6B7FA8", amount: slices.slice(6).reduce((sum, x) => sum + x.amount, 0) }] : slices;
  const [radius, around] = [128, 2 * Math.PI * 128];
  let from = 0;
  const arcs = shown.map((slice) => {
    const share = slice.amount / total;
    const gap = shown.length > 1 ? Math.min(0.006, share / 3) : 0;
    const arc = `<circle cx="222" cy="262" r="${radius}" fill="none" stroke="${safe(slice.color)}" stroke-width="46" stroke-dasharray="${((share - gap) * around).toFixed(2)} ${around.toFixed(2)}" stroke-dashoffset="${(-from * around).toFixed(2)}" transform="rotate(-90 222 262)"/>`;
    from += share;
    return arc;
  });
  const step = Math.min(62, 330 / shown.length);
  const first = 262 - ((shown.length - 1) * step) / 2;
  const names = shown.map((slice, i) => {
    const at = first + i * step;
    return `${box(430, at - 13, 26, 26, safe(slice.color), 8)}${word(472, at + 9, slice.name, { size: 27, room: 250 })}${word(810, at + 9, f.sums.total(slice.amount), { size: 27, bold: 600, end: true })}${word(956, at + 9, percent(slice.amount / total), { size: 25, color: SOFT, end: true })}`;
  });
  const sum = f.sums.total(total);
  return card(title, 450, `${arcs.join("")}${word(222, 252, middle, { size: 23, color: SOFT, middle: true })}${word(222, 288, sum, { size: sum.length > 11 ? 26 : 32, bold: 600, middle: true })}${names.join("")}`);
}

const rows = (title, list, high, draw) => (list.length ? card(title, 104 + list.length * high + 12, list.map((x, i) => draw(x, 104 + i * high, i)).join("")) : null);

/** Names with a bar for how big each is next to the biggest. */
function barsBlock(f, title, slices, most) {
  const list = slices.slice(0, most);
  const top = Math.max(1, ...list.map((x) => x.amount));
  return rows(title, list, 74, (x, y) => `${mark(44, y, 50, x.icon, x.color)}${word(114, y + 23, x.name, { size: 27, room: 520 })}${word(956, y + 23, f.sums.text(x.amount), { size: 27, bold: 600, end: true })}
    ${box(114, y + 38, 842, 10, "#EDF1F1", 5)}${box(114, y + 38, Math.max(10, (x.amount / top) * 842), 10, safe(x.color), 5)}`);
}

function budgetBlock(f) {
  if (!f.budget) return null;
  const lines = f.budget.sections.flatMap((s) => s.lines).filter((x) => x.planned > 0).slice(0, 14);
  return rows("Budget", lines, 74, (x, y) => {
    const category = categoryOf(f.book, x.category);
    const over = x.spent > x.planned + 0.004;
    return `${mark(44, y, 50, category?.icon, groupOf(f.book, x.category)?.color ?? "#6B7FA8")}${word(114, y + 23, category?.name ?? "Other", { size: 27, room: 360 })}
      ${word(956, y + 23, `${f.sums.total(x.spent)} of ${f.sums.total(x.planned)}${over ? ", over" : ""}`, { size: 25, color: over ? "#B8401F" : INK, bold: over ? 600 : 400, end: true })}
      ${box(114, y + 38, 842, 10, "#EDF1F1", 5)}${box(114, y + 38, Math.min(1, x.spent / x.planned) * 842, 10, over ? HUES.expenses : HUES.income, 5)}`;
  });
}

function walletsBlock(f) {
  const list = rows("Wallets today", f.wallets.slice(0, 16), 74, (w, y) => `${mark(44, y, 50, w.icon, w.color)}${word(114, y + 23, w.name, { size: 27, room: 480 })}${word(114, y + 49, KINDS[w.kind] ?? "", { size: 21, color: SOFT })}${word(956, y + 34, moneyText(w.currency, w.balance, f.book.settings.decimals), { size: 27, bold: 600, end: true })}`);
  if (!list) return null;
  return { ...list, high: list.high + 78, draw: `${box(0, 0, WIDE, list.high + 78, "#fff", 36)}${list.draw}<path d="M44 ${list.high}H956" stroke="${LINE}" stroke-width="2"/>${word(44, list.high + 46, "Net worth", { size: 29, bold: 600 })}${word(956, list.high + 46, f.sums.total(f.worth), { size: 31, bold: 600, end: true })}` };
}

const biggestBlock = (f) =>
  rows("Biggest expenses", f.biggest, 74, (x, y) => `${mark(44, y, 50, categoryOf(f.book, x.category)?.icon, groupOf(f.book, x.category)?.color ?? "#6B7FA8")}${word(114, y + 23, titleOf(f.book, x), { size: 27, room: 520 })}${word(114, y + 49, full(x.date), { size: 21, color: SOFT })}${word(956, y + 34, f.sums.entryText(x), { size: 27, bold: 600, end: true })}`);

/** The parts of the report, in order. */
function blocks(f, { mode, wallets, page }) {
  const parts = f.spending.flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount);
  const list = [heroBlock(f, page), timeBlock(f), ringBlock(f, "Where money went", f.spending, "Spent")];
  if (mode === "short") {
    const top = parts.length > 1 ? barsBlock(f, "Top categories", parts, 4) : null;
    return [...list, top].filter(Boolean);
  }
  return [...list, budgetBlock(f), barsBlock(f, "Spending by category", parts, 14), barsBlock(f, "Where money came from", f.income.flatMap((g) => g.parts).sort((a, b) => b.amount - a.amount), 8), biggestBlock(f), wallets && walletsBlock(f)].filter(Boolean);
}

const pageColor = (book) => (/^#[0-9a-f]{6}$/i.test(book.settings.overviewColor) ? book.settings.overviewColor : "#145C5F");

/** The report as one picture. */
export function reportPicture(f, { mode = "short", wallets = false } = {}) {
  const edge = 40;
  let y = edge;
  const drawn = blocks(f, { mode, wallets, page: pageColor(f.book) }).map((b) => {
    const at = `<svg x="${edge}" y="${y}" width="${WIDE}" height="${b.high}" viewBox="0 0 ${WIDE} ${b.high}">${b.draw}</svg>`;
    y += b.high + 24;
    return at;
  });
  const [wide, high] = [WIDE + edge * 2, y + 52];
  return {
    wide, high,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${wide}" height="${high}" viewBox="0 0 ${wide} ${high}">${box(0, 0, wide, high, "#ECF2F1")}${drawn.join("")}${word(wide / 2, y + 22, `Barakah Daily, made ${full(f.today)}`, { size: 22, color: SOFT, middle: true })}</svg>`,
  };
}

const CSS = `@page{size:A4;margin:12mm}*{box-sizing:border-box}html{background:#fff}body{margin:0;color:${INK};font:12px/1.45 ${SANS};-webkit-print-color-adjust:exact;print-color-adjust:exact}
.block{display:block;width:100%;height:auto;margin:0 0 9px;break-inside:avoid;page-break-inside:avoid}.framed{border:1px solid ${LINE};border-radius:22px}
h1{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}h2{font:600 18px ${SERIF};margin:18px 0 8px;break-after:avoid}
table{width:100%;border-collapse:collapse}th{text-align:left;color:#fff;background:var(--page);padding:6px 8px;font-weight:600}td{padding:5px 8px;border-bottom:1px solid ${LINE};vertical-align:top;overflow-wrap:anywhere}
tr{break-inside:avoid;page-break-inside:avoid}thead{display:table-header-group}.amount{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}.in{color:#177A63;font-weight:600}.day{white-space:nowrap}
footer{margin-top:14px;color:${SOFT}}@media screen{body{padding:16px;max-width:820px;margin:0 auto}}`;

/** The report as a page to print or save as a PDF. */
export function reportPage(f, { wallets = true, list = true } = {}) {
  const page = pageColor(f.book);
  const drawn = blocks(f, { mode: "full", wallets, page }).map((b, i) =>
    `<svg class="block${i ? " framed" : ""}" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDE} ${b.high}" role="img" aria-label="${e(b.label)}">${b.draw}</svg>`);
  const rowsHtml = f.entries.map((x) => {
    const sign = x.type === "income" ? "+" : x.type === "expense" ? "-" : "";
    const place = wallets ? [walletOf(f.book, x.wallet)?.name, x.type === "transfer" && walletOf(f.book, x.to)?.name].filter(Boolean).join(" to ") : "";
    return `<tr><td class="day">${full(x.date)}</td><td>${e(titleOf(f.book, x))}</td><td>${e(categoryOf(f.book, x.category)?.name ?? TYPES[x.type])}</td>${wallets ? `<td>${e(place)}</td>` : ""}<td class="amount${x.type === "income" ? " in" : ""}">${sign}${f.sums.entryText(x)}</td></tr>`;
  });
  const table = list && rowsHtml.length ? `<h2>Every transaction</h2><table><thead><tr><th>Date</th><th>What</th><th>Category</th>${wallets ? "<th>Wallet</th>" : ""}<th class="amount">Amount</th></tr></thead><tbody>${rowsHtml.join("")}</tbody></table>` : "";
  return `<!doctype html><html lang="en" data-theme="light"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'" /><meta name="referrer" content="no-referrer" /><meta name="robots" content="noindex,nofollow" />
<title>Barakah Daily ${e(f.name)}</title><style>${CSS.replace("var(--page)", page)}</style></head><body><h1>Barakah Daily, ${e(f.name)}</h1>${drawn.join("")}${table}<footer>Barakah Daily, made ${full(f.today)}. Private to you.</footer></body></html>`;
}

/** The report's spreadsheet pages, as [name, rows]. Amounts are numbers, so they can be added up. */
export function reportSheets(f, { wallets = true } = {}) {
  const { sums, book, now } = f;
  const unit = `(${symbolOf(sums.currency)})`;
  const step = f.byMonth ? "Month" : "Day";
  const sheets = [
    ["Summary", [
      [`Barakah Daily, ${f.name}`, `Amount ${unit}`],
      ["Income", cents(now.income)], ["Expenses", cents(now.expenses)], ["Saved: income less spending", cents(cents(now.income) - cents(now.expenses))], ["Moved to savings wallets, for information", cents(now.saved)],
      ...(wallets ? [["Net worth today", cents(f.worth)]] : []),
    ]],
    [f.byMonth ? "Months" : "Days", [[step, `Income ${unit}`, `Expenses ${unit}`, `Left ${unit}`], ...f.steps.map((s) => [f.byMonth ? s.day.slice(0, 7) : s.day, cents(s.income), cents(s.expenses), cents(s.income - s.expenses)])]],
    ["Categories", [["Type", "Group", "Category", `Amount ${unit}`, "Share (%)"], ...[["Expense", f.spending, now.expenses], ["Income", f.income, now.income]].flatMap(([type, groups, total]) => groups.flatMap((g) => g.parts.map((p) => [type, g.name, p.name, cents(p.amount), Math.round((p.amount / total) * 1000) / 10])))]],
  ];
  if (f.budget) {
    sheets.push(["Budget", [["Section", "Category", `Planned ${unit}`, `Spent ${unit}`, `Left ${unit}`], ...f.budget.sections.flatMap((s) => s.lines.map((x) => [s.name, categoryOf(book, x.category)?.name ?? "Other", cents(x.planned), cents(x.spent), cents(x.left)]))]]);
  }
  if (wallets) sheets.push(["Wallets", [["Wallet", "Kind", "Currency", "Balance today"], ...f.wallets.map((w) => [w.name, KINDS[w.kind] ?? "", w.currency, cents(w.balance)])]]);
  sheets.push(["Transactions", [
    ["Date", "Type", "What", "Category", "Group", ...(wallets ? ["Wallet", "To wallet"] : []), "Currency", "Amount", `Worth ${unit}`],
    ...[...f.entries].reverse().map((x) => [x.date, TYPES[x.type], titleOf(book, x), categoryOf(book, x.category)?.name ?? "", groupOf(book, x.category)?.name ?? "", ...(wallets ? [walletOf(book, x.wallet)?.name ?? "", walletOf(book, x.to)?.name ?? ""] : []), sums.moneyOf(x.wallet), cents(x.type === "income" ? x.amount : -x.amount), x.type === "transfer" ? "" : cents(x.type === "income" ? sums.worth(x) : -sums.worth(x))]),
  ]]);
  return sheets;
}
