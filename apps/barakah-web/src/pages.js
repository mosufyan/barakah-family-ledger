/** The ledger's pages in the same look as the iPhone app: a coloured top with the main figure, pill switches, round icons and plain cards. */
import { ACTIVITY_KINDS } from "./activity.js";
import { colourful, icon } from "./daily/icons.js";
import { fillColor } from "./pageColors.js";
import { MONEY, flagOf } from "./countries.js";
import { escapeHtml, escapeAttr } from "./escapeHtml.js";
import { homeName, inHome, kindParts } from "./homes.js";

const PLAIN = "#2B3A4A";
const LOOKS = [
  ["income", "arrow.down.circle.fill", "#2FB79A"],
  ["expense", "cart.fill", "#E0664C"],
  ["net", "chart.pie.fill", "#2F8F83"],
  ["savings", "banknote.fill", "#3D7A9A"],
  ["invest", "chart.line.uptrend.xyaxis", "#DDA033"],
  ["zakat", "moon.stars.fill", "#5B63A8"],
  ["sadaqah", "hands.sparkles.fill", "#C75F93"],
  ["mosque", "building.columns.fill", "#3D7A9A"],
  ["fitrah", "gift.fill", "#C27A2C"],
  ["donations", "heart.fill", "#E0664C"],
  ["giving", "heart.fill", "#5F9A46"],
  ["expense-rate", "cart.fill", "#E0664C"],
];

export const roundIcon = (name, color, size = "") => `<span class="d-badge ${size}" data-css="--tint:${escapeAttr(colourful(color))}">${icon(name)}</span>`;
/** Daily's round icon, so the dashboard and the lists look the same. */
const badge = (name, color) => `<span class="d-badge" data-css="--tint:${escapeAttr(color || "#6B7FA8")}" aria-hidden="true">${icon(name)}</span>`;
export const card = (title, body, kind = "") => `<section class="d-panel ${kind}">${title ? `<h2>${title}</h2>` : ""}${body}</section>`;

/** Pill switch. Each button carries its choice in data-value. */
export const pills = (action, choices, chosen, label) =>
  `<div class="d-segments" role="group" aria-label="${escapeAttr(label)}">${Object.entries(choices)
    .map(([id, text]) => `<button type="button" data-action="${action}" data-value="${escapeAttr(id)}" aria-pressed="${id === chosen}">${text}</button>`)
    .join("")}</div>`;

/** One of the household's countries, or all of them. With one country there is nothing to choose. */
export function homeSwitch(action, homes, chosen, all = "") {
  if (homes.length < 2) return "";
  const choices = [...(all ? [["both", all]] : []), ...homes.map((x) => [x, homeName(x)])];
  if (choices.length <= 4) return pills(action, Object.fromEntries(choices.map(([id, name]) => [id, `${id === "both" ? "" : `${flagOf(id)} `}${escapeHtml(name)}`])), chosen, "Which home");
  return `<label class="d-country"><span class="sr-only">Which home</span><select data-action="${action}">${choices.map(([id, name]) => `<option value="${escapeAttr(id)}" ${id === chosen ? "selected" : ""}>${id === "both" ? "" : `${flagOf(id)} `}${escapeHtml(name)}</option>`).join("")}</select></label>`;
}
export const togetherName = () => "All countries";

const NAMES = { USD: "dollars", INR: "rupees" };
const sign = (code) => MONEY.get(code).symbol.trim();
/** Shows the money on the page now. A press goes to the household's next one. */
function moneySwitch({ action, now, all = ["USD", "INR"] }) {
  const next = all[(all.indexOf(now) + 1) % all.length];
  return all.length < 2 ? "" : `<button type="button" class="b-round ${sign(now).length > 2 ? "is-code" : ""}" data-action="${action}" data-value="${next}" aria-label="Show amounts in ${NAMES[next] || escapeAttr(MONEY.get(next).name)}">${escapeHtml(sign(now))}</button>`;
}

export const bigFigure = (title, amount, detail = "") =>
  `<div class="d-big"><p>${title}</p><strong class="countup">${amount}</strong>${detail ? `<p>${detail}</p>` : ""}</div>`;

/** The two yearly pages, under one button in the bar. */
export const SWITCH = { dashboard: "Dashboard", transactions: "Transactions" };

/** ‹ 2026 ›, as Daily moves between months. */
/** Put in a page's top where the year arrows go: below the home switch. */
export const YEAR_HERE = "<!--year-arrows-->";

function yearPager(years, year) {
  const list = years.map(String);
  const at = list.indexOf(String(year));
  const step = (by, label, name) => `<button type="button" data-action="year-step" data-step="${by}" aria-label="${label}" ${list[at + by] ? "" : "disabled"}>${icon(name)}</button>`;
  return `<nav class="d-pager b-pager" aria-label="Year">${step(-1, "Year before", "left")}<span class="d-pager-name" aria-live="polite">${escapeHtml(year)}</span>${step(1, "Year after", "right")}</nav>`;
}

/** The coloured top. `money` adds the switch between currencies. */
/** Deleting a year and starting over clear the whole household's Family: in a household only its Owner is offered them. */
let mayClear = true;
export const offerClearing = (yes) => { mayClear = Boolean(yes); };

export function pageTop({ look, color = "", title, years, year, body = "", money = null, locked = false }) {
  const off = locked ? "disabled" : "";
  return `<header class="d-hero b-hero" data-css="--page:${color ? fillColor(color) : PLAIN}">
    <div class="b-top">
      <span aria-hidden="true"></span>
      <h1 ${SWITCH[look] ? 'class="sr-only"' : ""}>${title}</h1>
      <div class="b-tools">
        ${money ? moneySwitch(money) : ""}
        <button type="button" class="b-round" data-action="export-menu" aria-label="Export" title="Export">${icon("export")}</button>
        <details class="b-menu">
          <summary class="b-round" aria-label="More actions" title="More actions">${icon("dots")}</summary>
          <div class="b-menu-list">
            <button type="button" data-action="add-year" ${off}>Add a year</button>
            <button type="button" data-action="choose-homes" ${off}>Your countries</button>
            ${mayClear ? `<button type="button" class="is-danger" data-action="delete-year" ${off}>Delete this year</button>
            <button type="button" class="is-danger" data-action="reset" ${off}>Start over</button>` : ""}
          </div>
        </details>
      </div>
    </div>
    ${SWITCH[look] ? `<div class="d-segments b-switch" role="group" aria-label="Yearly pages">${Object.entries(SWITCH).map(([id, name]) => `<button type="button" data-tab="${id}" ${id === look ? 'aria-current="page"' : ""}>${name}</button>`).join("")}</div>` : ""}
    ${body.includes(YEAR_HERE) ? body.replace(YEAR_HERE, yearPager(years, year)) : `${yearPager(years, year)}${body}`}
  </header>`;
}

function change({ change: by, upIsGood }) {
  if (by === null || by === undefined) return "";
  if (Math.abs(by) < 0.5) return "<small>Same as last year</small>";
  const up = by > 0;
  const percent = Math.abs(by).toFixed(0);
  return `<small class="b-change ${up === upIsGood ? "is-good" : "is-poor"}">${icon(up ? "rise" : "fall")}<span class="sr-only">${up ? "Up" : "Down"} from last year by </span>${percent}%</small>`;
}

const OPENS = { income: "income", expenses: "expense", invest: "invest" };

/** One figure with its icon. Income, expenses and investments open their list. */
export function statRow(stat, home = "", opens = false) {
  const [, name, color] = LOOKS.find(([part]) => stat.id.includes(part)) || ["", "chart.pie.fill", "#6B7FA8"];
  const type = opens && Object.entries(OPENS).find(([part]) => stat.id.includes(part))?.[1];
  const inside = `${roundIcon(name, color)}<span class="d-row-words">${escapeHtml(stat.label)}</span><span class="d-row-end"><span class="d-amount">${stat.value}</span>${change(stat)}</span>`;
  return type
    ? `<button type="button" class="d-row is-tall" data-action="open-entries" data-type="${type}" data-home="${escapeAttr(home)}">${inside}${icon("right")}</button>`
    : `<div class="d-row is-tall">${inside}</div>`;
}

const rows = (list) => `<div class="d-rows">${list.join("")}</div>`;

function spending(title, list) {
  if (!list.length) return "";
  const most = Math.max(...list.map((r) => r.amount), 1);
  return card(title, rows(list.map((r) =>
    `<div class="d-row is-tall">${roundIcon(r.symbol || "tag.fill", r.color || "#6B7FA8")}<span class="d-row-words"><span class="d-between"><span>${escapeHtml(r.label)}</span><span class="d-amount">${r.value}</span></span><span class="d-meter" data-css="--share:${Math.max(2, (Math.max(0, r.amount) / most) * 100).toFixed(1)}%;--tint:${escapeAttr(r.color || "#6B7FA8")}"></span></span></div>`
  )));
}

const chart = (title, words, id, has, empty, kind = "") =>
  card(title, `<p class="b-note">${words}</p><div class="chart-box ${kind}">${has ? `<canvas id="${id}" role="img" aria-label="${escapeAttr(title)} chart"></canvas>` : `<div class="chart-empty">${empty}</div>`}</div>`);

/** Each category with its biggest line. It opens to the ones after it. */
const topRows = (list) => rows(list.map((c) => {
  const [first, ...rest] = c.lines;
  const line = `${badge(c.symbol, c.color)}<span class="d-row-words"><span>${escapeHtml(c.name)}</span><small>${escapeHtml(first.name)}</small></span><span class="d-row-end"><span class="d-amount">${first.value}</span></span>`;
  if (!rest.length) return `<div class="d-row is-still">${line}</div>`;
  return `<details class="y-cat"><summary class="d-row">${line}</summary><div class="d-rows y-months">${rest.map((x) => `<div class="d-row is-still"><span class="d-row-words"><span>${escapeHtml(x.name)}</span></span><span class="d-row-end"><span class="d-amount">${x.value}</span></span></div>`).join("")}</div></details>`;
}));

export function dashboardHtml({ top, figures: f, home, giving, listed, has, years, unit, rates = "", rateNote = "", color }) {
  const all = f.homes.map((x) => x.id);
  const one = f.homes.find((x) => x.id === home);
  const list = one ? [...one.stats].sort((a, b) => b.id.includes("savings") - a.id.includes("savings")) : f.totals;
  const [main, ...others] = list;
  const short = main.value.startsWith("-");
  const place = one ? escapeHtml(one.inName) : "";
  const title = !one ? (short ? "Spent beyond what came in" : "Left after everything") : short ? `Spent beyond income in ${place}` : `Kept in ${place}`;
  const names = f.homes.map((x) => escapeHtml(x.name));
  return `<div class="b-page">
    ${pageTop({ ...top, look: "dashboard", color, title: "Dashboard", body: homeSwitch("dash-home", all, home, togetherName(all)) + YEAR_HERE + bigFigure(title, main.value, home === "both" ? escapeHtml(f.insight) : "") })}
    <div class="b-cards">
      ${card("This year", rows(others.map((s) => statRow(s, home, true))) + ratesLink(rates))}
      ${chart("Year by year", `Expenses and savings in ${unit}`, "yoyChart", true, "", "tall")}
      ${(one ? [one] : f.homes).map((x) => spending(`Most spent in ${escapeHtml(x.inName)}`, x.categories)).join("")}
      ${home === "both" ? card("Out of everything earned", rows(f.rates.map((s) => statRow(s)))) : ""}
      ${home === "both" ? chart("Where money goes", `Expenses, savings and investments in ${unit}`, "allocChart", has.alloc, "Add expenses, savings or investments to see this.") : ""}
      ${home === "both" ? card("Giving", rows(giving.map((s) => statRow({ ...s, id: `${s.id}-giving` })))) : ""}
      ${home === "both" && all.length > 1 ? chart("Spending by country", `${names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0]} in ${unit}`, "spendChart", has.spend, "No spending yet. Add an entry in Transactions.") : ""}
      ${home === "both" ? chart("Wealth mix", `Savings and investments in ${unit}`, "wealthChart", has.wealth, "Savings and investments will appear here.") : ""}
      ${(home === "both" ? Object.keys(f.biggestBy ?? {}) : [listed]).filter((id) => f.biggestBy?.[id]?.length).map((id) => card(`Biggest in ${escapeHtml(inHome(id))}, by category`, topRows(f.biggestBy[id]))).join("")}
      ${home === "both" ? chart("Savings over the years", `Savings, investments and what was left in ${unit}`, "trendChart", true, "", "tall") : ""}
    </div>
    ${home === "both" ? years : ""}
    ${rateNoteHtml(rateNote)}
  </div>`;
}

/** The rates behind the totals, at the end of Family and Zakat as in Daily. */
export const rateNoteHtml = (words) => (words ? `<p class="d-rates b-rates">${escapeHtml(words)}</p>` : "");

/** One small line under the totals, which opens the year's exchange rates. */
const ratesLink = (line) => line ? `<button type="button" class="b-rates-link" data-action="settings-go" data-space="settings" data-page="rates" data-part=""><span>${escapeHtml(line)}</span>${icon("right")}</button>` : "";

/** "Currencies and rates": the year, its rates, and what the household owner can do with them. `page` is ratesPage(). */
export function ratesPageHtml({ page, owner, busy = false, search = "", searchOver = 8 }) {
  const { year, frozen, live, rates } = page, several = rates.length > 1, asked = search.trim().toLowerCase();
  const row = (r) => {
    const rupees = r.currency === "INR", id = rupees ? "fx-rate" : `rate-${r.currency}`, off = asked && !r.find.includes(asked) ? "hidden" : "";
    const name = `<span class="r-flag" aria-hidden="true">${r.flag}</span>`;
    return owner && !frozen
      ? `<li data-find="${escapeAttr(r.find)}" ${off}><label class="r-row" for="${id}">${name}<span class="r-name">${escapeHtml(r.name)}</span><span class="r-rate"><span>$1 = ${escapeHtml(r.symbol)}</span><input id="${id}" ${rupees ? 'data-summary="fxRate"' : `data-rate="${r.currency}"`} type="number" inputmode="decimal" step="any" min="0" value="${escapeAttr(String(r.rate))}" /></span></label></li>`
      : `<li data-find="${escapeAttr(r.find)}" ${off}><div class="r-row">${name}<span class="r-name">${escapeHtml(r.name)}</span><span class="r-rate">${escapeHtml(r.shown)}</span></div></li>`;
  };
  const buttons = owner && rates.length ? `<div class="r-buttons">
      ${live && !frozen ? `<button type="button" class="primary" data-action="fetch-fx" ${busy ? "disabled" : ""}>${icon("repeat")}${busy ? "Looking it up…" : several ? "Get today's rates" : "Get today's rate"}</button>` : ""}
      <button type="button" class="ghost" data-action="${frozen ? "unfreeze-fx" : "freeze-fx"}">${icon("lock.fill")}${frozen ? "Unfreeze" : "Freeze"}</button></div>` : "";
  return `<section class="d-panel r-page" aria-label="Currencies and rates">
      ${rates.length ? `<label class="r-year" for="rates-year"><span>Year</span><select id="rates-year" data-action="year">${page.years.map((y) => `<option value="${escapeAttr(y.id)}" ${y.id === year ? "selected" : ""}>${escapeHtml(y.name)}</option>`).join("")}</select></label>` : ""}
      <div class="r-notes">${page.notes.map((x) => `<p>${escapeHtml(x)}</p>`).join("")}</div>
      ${buttons}
    </section>
    ${rates.length ? `<section class="d-panel r-page" aria-label="Rates for ${escapeAttr(year)}">
      ${rates.length > searchOver ? `<label class="d-search r-search">${icon("search")}<span class="sr-only">Search currencies</span><input type="search" id="rates-search" data-action="rates-search" placeholder="Search currencies" autocomplete="off" value="${escapeAttr(search)}" /></label>` : ""}
      <ul class="r-list">${rates.map(row).join("")}</ul>
      <p class="r-none" role="status" data-rates-none>${asked && !rates.some((r) => r.find.includes(asked)) ? "No currency matches." : ""}</p>
    </section>` : ""}`;
}

/** The assistant writes the name of a list, such as "usa-expense". */
export const plainLists = (text) => text.replace(/\b[a-z]{2,5}-(expense|income|invest|fixed)\b/g, (kind) => {
  const parts = kindParts(kind);
  return parts ? `${homeName(parts.country)} ${{ invest: "investment", fixed: "fixed cost" }[parts.type] || parts.type}` : kind;
});
const KIND_LOOK = {
  money: ["banknote.fill", "#2FB79A"],
  daily: ["calendar", "#3D7A9A"],
  sharing: ["person", "#5B63A8"],
  security: ["lock.fill", "#C27A2C"],
  settings: ["house.fill", "#6B7FA8"],
};
function deed(entry) {
  const words = entry.message.toLowerCase();
  if (entry.kind === "money" && /^(added|add |brought)/.test(words)) return ["plus", "#2FB79A"];
  if (entry.kind === "money" && /^(delete|remove)/.test(words)) return ["minus", "#E0664C"];
  if (entry.kind === "money" && /fx|rate/.test(words)) return ["arrow.left.arrow.right", "#3D7A9A"];
  if (entry.kind === "security" && /wrong/.test(words)) return ["lock.fill", "#E0664C"];
  return KIND_LOOK[entry.kind] || ["pencil", "#5B63A8"];
}

/**
 * What happened, by day, newest first, with a chip for each kind.
 * `all` is already limited to what this person may see; `who` is empty on a device with no household.
 */
export function activityHtml({ top, all, kind = "all", who = "", failed = false, now = new Date() }) {
  const shown = all.filter((e) => kind === "all" || e.kind === kind);
  const days = new Map();
  for (const entry of shown) {
    const at = new Date(entry.at);
    const day = at.toDateString();
    if (!days.has(day)) days.set(day, []);
    days.get(day).push({ ...entry, at });
  }
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).toDateString();
  const name = (day) =>
    day === now.toDateString() ? "Today" : day === yesterday ? "Yesterday"
      : new Date(day).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });
  const list = [...days].map(([day, items]) =>
    card(name(day), rows(items.map((entry) => {
      const time = entry.at.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
      const by = entry.ledger && entry.by ? ` · ${escapeHtml(entry.by)}` : "";
      return `<div class="d-row is-tall" data-kind="${entry.kind}">${roundIcon(...deed(entry), "is-small")}<span class="d-row-words">${escapeHtml(plainLists(entry.message))}<small>${time}${by}</small></span></div>`;
    }))));
  const counts = { all: all.length };
  for (const [id] of ACTIVITY_KINDS) counts[id] = all.filter((e) => e.kind === id).length;
  const chips = { all: `All <span class="d-count">${counts.all}</span>` };
  for (const [id, label] of ACTIVITY_KINDS) if (counts[id] || id === kind) chips[id] = `${label} <span class="d-count">${counts[id]}</span>`;
  const whoPills = who ? pills("activity-who", { all: "Everyone", me: "Me", others: "Others" }, who, "Whose activity") : "";
  const empty = kind === "all" && who !== "me" && who !== "others"
    ? card("", `<div class="d-nothing">${icon("clock")}<strong>No activity yet</strong><p>Every change, sign-in and share will be listed here.</p></div>`)
    : card("", `<div class="d-nothing">${icon("clock")}<strong>Nothing here</strong><p>Nothing matches these filters.</p></div>`);
  const note = who
    ? "Changes to the money, Daily, sharing, security and settings. Sign-ins and sharing go back 90 days."
    : "The latest changes on this device.";
  return `<div class="b-page">
    ${pageTop({ ...top, look: "plain", title: "Activity", body: `<p class="d-hero-note">${note}</p>` })}
    <div class="b-narrow">
      <div class="d-activity-filters">${pills("activity-kind", chips, kind, "Kind of activity")}${whoPills}</div>
      ${failed ? '<p class="d-note" role="status">Sign-ins and sharing could not be loaded just now. Changes to Family are shown.</p>' : ""}
      ${list.join("") || empty}
    </div>
  </div>`;
}

/** A new moon with 2.5% of it lit: the share that is given. */
export const moonHtml = (inside, lit) => `<div class="b-moon">
  <svg viewBox="0 0 400 400" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="moon-face" cx="0.35" cy="0.5" r="0.75"><stop offset="0" stop-color="#2B3A6B" /><stop offset="1" stop-color="#1B2550" /></radialGradient>
      <linearGradient id="moon-edge" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFF6DC" /><stop offset="1" stop-color="#F3C55F" /></linearGradient>
      <filter id="moon-glow" x="-1" y="-0.2" width="3" height="1.4"><feGaussianBlur stdDeviation="13" /></filter>
    </defs>
    <circle cx="200" cy="200" r="166" fill="url(#moon-face)" />
    <g fill="#16204A" opacity="0.55"><circle cx="142" cy="117" r="25" /><circle cx="220" cy="303" r="18" /><circle cx="117" cy="280" r="15" /><circle cx="260" cy="104" r="13" /></g>
    ${lit ? '<path d="M200 34A166 166 0 0 1 200 366A157.700 166 0 0 0 200 34Z" fill="#FFDC86" filter="url(#moon-glow)" /><path d="M200 34A166 166 0 0 1 200 366A157.700 166 0 0 0 200 34Z" fill="url(#moon-edge)" />' : ""}
  </svg>${inside}</div>`;
