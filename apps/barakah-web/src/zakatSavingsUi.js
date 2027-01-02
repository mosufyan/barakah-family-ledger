/**
 * Zakat from 2027 on, on the website: the main page, the page behind each of its lines, and one's own choices.
 * Every sum is made in zakatYear.js and on the server. `said` is what the household sees: totals for each country.
 * `disabled` is for what the household's editors change, and `locked` for a person's own choices, which a Contributor has too.
 * `mine` is the signed-in person's own accounts and categories, sent only to them, and null for everyone else.
 */
import { typedNumber } from "./daily/book.js";
import { sheet } from "./daily/sheet.js";
import { icon } from "./daily/icons.js";
import { badge } from "./daily/views.js";
import { escapeAttr as a, escapeHtml as e } from "./escapeHtml.js";
import { bigFigure } from "./pages.js";
import { countsPicture, freshPicture, yearPicture } from "./zakatDiagramsUi.js";
import { zakatNotes } from "./zakatNotes.js";

const LINES = {
  cash: ["Banks and cash", "building.columns.fill", "#3D8A5F"],
  invest: ["Investments", "chart.line.uptrend.xyaxis", "#4A78CF"],
  fresh: ["New this year", "calendar", "#CF6335"],
  metals: ["Gold and silver", "sparkles", "#A97418"],
  debts: ["Debts", "creditcard.fill", "#C2475A"],
  more: ["Other things you added", "shippingbox.fill", "#2A7F8C"],
  notCounted: ["Not counted", "umbrella.fill", "#7A5FC8"],
};
const KINDS = { retirement: ["beach.umbrella.fill", "#7A5FC8"], children: ["figure.and.child.holdinghands", "#C4568F"], insurance: ["shield", "#2F7FBF"], gift: ["gift.fill", "#2A8570"], other: ["wallet.pass.fill", "#B0662B"] };
/** The pages there are, so an old link to another one opens the main page. */
export const isZakatPage = (id) => Object.hasOwn(LINES, id);
/** Countries someone closed, so drawing the page again leaves them closed. */
const closed = new Set();
export const zakatFold = (key, open) => void (open ? closed.delete(key) : closed.add(key));

const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
/** With a minus, for a line that is taken off. Nothing stays nothing, and a minus taken off is a plus. */
export const takenOff = (text) => (/^[-−]/.test(text) ? text.replace(/^[-−]/, "+") : /[1-9]/.test(text) ? `−${text}` : text);
const minus = (text) => String(text).replace(/^-/, "−");
const amount = (value, other = "") => `<span class="d-row-end"><span class="d-amount">${e(minus(value))}</span>${other ? `<small>${e(minus(other))}</small>` : ""}</span>`;
const pair = (label, value, more = "") => `<div class="d-pair ${more}"><span>${e(label)}</span><strong>${e(value)}</strong></div>`;
const words = (title, small = "") => `<span class="d-row-words"><span>${e(title)}</span>${small ? `<small>${e(small)}</small>` : ""}</span>`;
const still = (title, value, { small = "", other = "", mark = "", tools = "" } = {}) => `<li class="d-row is-still">${mark}${words(title, small)}${amount(value, other)}${tools}</li>`;
const list = (rows) => (rows.length ? `<ul class="d-rows zk-rows">${rows.join("")}</ul>` : "");
const walletMark = (x) => badge(x.icon || "wallet.pass.fill", x.color || "#3D7A9A", "is-small");
const same = (all, x) => all?.find((y) => y.country === x.country);
const land = (x) => `<span class="zk-flag" aria-hidden="true">${e(x.flag)}</span>`;
/** One country, which opens to what is behind its total. */
const country = (key, x, inside, { value = x.value, other = x.other } = {}) => {
  const head = `${land(x)}<span class="d-row-words"><strong>${e(x.name)}</strong></span>${amount(value, other)}`;
  return inside ? `<details class="zk-land" data-zk-fold="${a(`${key}-${x.country}`)}" ${closed.has(`${key}-${x.country}`) ? "" : "open"}><summary class="d-row">${head}<span class="zk-turn" aria-hidden="true">${icon("right")}</span></summary>${inside}</details>` : `<div class="d-row zk-land">${head}</div>`;
};
const card = (title, total, body, kind = "") => `<section class="d-panel zk-card ${kind}">${title ? `<header class="d-between"><h2>${e(title)}</h2>${total ? `<strong class="zk-total">${e(total)}</strong>` : ""}</header>` : ""}${body}</section>`;
const note = (text) => `<p class="zk-small">${e(text)}</p>`;
/** Under a country's total where several people share: whose accounts are listed. */
const whose = (said, rows) => (said.people > 1 && rows.length ? note("Only you see your own accounts here. The total has everyone’s.") : "");
const button = (action, text, { mark = "plus", value = "", disabled = "", more = "" } = {}) => `<button type="button" class="d-link zk-link" data-action="${action}" ${value ? `data-value="${a(value)}"` : ""} ${more} ${disabled}>${icon(mark)}<span>${e(text)}</span></button>`;

/** How a page is worked out, in plain words. */
export const aboutPanel = (lines, { more = "", open = false } = {}) => `<details class="d-panel zk-about" ${open ? "open" : ""}><summary>${badge("book.fill", "#2F7FBF", "is-small")}<h2>How this is worked out</h2><span class="zk-turn" aria-hidden="true">${icon("right")}</span></summary>
  <ul>${lines.map((x) => `<li>${e(x)}</li>`).join("")}</ul>${more ? `<p class="zk-private">${icon("lock.fill")}<span>${e(more)}</span></p>` : ""}</details>`;

const choice = (action, id, now, title, small, value, disabled) => `<button type="button" class="zk-choice" data-action="${action}" data-value="${id}" aria-pressed="${id === now}" ${disabled}><i aria-hidden="true">${id === now ? icon("check") : ""}</i><span class="d-row-words"><span>${title}</span><small>${small}</small></span><span class="d-row-end"><small>Zakat</small><span class="d-amount">${e(value)}</span></span></button>`;
const waysCard = (said, disabled) => (!said.ways ? "" : card("Investments count as", "", `<div class="zk-choices" role="group" aria-label="Investments count as">
    ${choice("zakat-by", "invested", said.by, "What I put in", "Gains and losses are not counted", said.ways.invested, disabled)}${choice("zakat-by", "worth", said.by, "Worth now", "Today’s value, with gains and losses", said.ways.worth, disabled)}</div>${note("Some scholars use today’s worth. Ask a scholar you trust.")}`));
/** For "Your rules": whether this year's new money counts. */
export const newMoneyChoice = (said, disabled) => (!said?.newWays ? "" : `<div class="zk-new-money"><h3 id="zk-new-money">New money this year</h3><div class="zk-choices" role="group" aria-labelledby="zk-new-money">
    ${choice("zakat-new", "out", said.newMoney, "Leave it out", "The usual choice. It counts next year", said.newWays.out, disabled)}${choice("zakat-new", "count", said.newMoney, "Count it", "Everything you have on the day", said.newWays.count, disabled)}</div>${note("Some scholars leave it out until it has been yours for a year. Many count all you have on the day.")}</div>`);

const counting = (said) => said.newMoney === "count";

/** The lines of the main page, each opening to its own page. */
function linesCard({ said, view, typed, mine }) {
  const flags = said.cash.countries.map((x) => `${x.flag} ${x.name}`).join(", ");
  const own = typed.filter((r) => !r.owed), owed = said.debts.countries.some((x) => x.rows.some((r) => r.ask));
  const carried = said.metals.rows.find((r) => r.from)?.from;
  const line = (id, small, value) => { const [title, mark, tint] = LINES[id]; return `<button type="button" class="d-row" data-action="zakat-open" data-value="${id}">${badge(mark, tint)}${words(title, small)}${amount(value)}${icon("right")}</button>`; };
  const ask = mine?.debts.some((x) => x.rows.some((r) => r.ask)) || owed;
  return card("How it is worked out", "", `<p class="muted">Press a line to see where it comes from.</p><div class="d-rows">
      ${line("cash", flags, said.cash.total)}
      ${said.invest.counts ? line("invest", `The part that counts of ${said.invest.total}`, said.invest.counts) : line("invest", said.by === "worth" ? "Worth now" : "What you put in", said.invest.total)}
      ${said.more.map((x) => `<button type="button" class="d-row" data-action="zakat-open" data-value="notCounted">${badge(...(KINDS[x.id] ?? KINDS.other))}${words(x.name, "You included this")}${amount(x.total)}${icon("right")}</button>`).join("")}
      ${line("metals", carried ? `Weights from ${carried}` : "By weight and price", said.metals.total)}
      ${own.length ? line("more", own.map((r) => r.label).join(", "), view.more) : ""}
      ${line("fresh", counting(said) ? "You chose to count it. It is in the lines above" : "Not counted yet", counting(said) ? said.fresh.total : takenOff(said.fresh.off))}
      ${line("debts", ask ? "A loan needs its monthly payment" : "Loans and credit cards", takenOff(view.debts))}</div>
    <div class="zk-sums">${pair("Counts for Zakat", view.total, "is-strong")}${pair(view.below ? "Zakat, below the nisab" : `Zakat at ${view.rate}`, view.due, "is-strong zk-due")}${view.paid ? pair("Given so far", takenOff(view.paid)) + pair("Left to give", view.left, "is-strong") : ""}</div>
    ${said.notes.map(note).join("")}`, "zk-lines");
}

const states = (x) => { const all = x.countries.flatMap((c) => c.rows), on = all.filter((r) => r.on).length; return `${count(all.length, "account", "accounts")}, ${!on ? (all.length === 1 ? "not included" : "none included") : on === all.length ? "included" : `${on} included`}`; };
function notCountedCard(mine) {
  if (!mine?.notCounted.length) return "";
  return card("Not counted", "", `<p class="muted">Turn on any account you want to include.</p><div class="d-rows">${mine.notCounted.map((x) => `<button type="button" class="d-row" data-action="zakat-open" data-value="notCounted">${badge(...(KINDS[x.id] ?? KINDS.other))}${words(x.name, states(x))}${x.countries.length === 1 ? amount(x.countries[0].total) : `<span class="zk-flags" aria-label="${a(x.countries.map((c) => c.name).join(", "))}" role="img">${x.countries.map((c) => c.flag).join(" ")}</span>`}${icon("right")}</button>`).join("")}</div>`);
}

/** Gold, silver, something else, or a debt: always there to add. */
export const addCard = (disabled) => card("Something else you own?", "", `<p class="muted">Add what is not in Daily, such as cash at home, jewellery or money you lent.</p><div class="zk-adds">${[["gold", "Gold", "sparkles", "#A97418"], ["silver", "Silver", "star.fill", "#5C78B8"], ["own", "Something else", "plus", "#2A7F8C"], ["debt", "A debt", "creditcard.fill", "#C2475A"]].map(([id, text, mark, tint]) => `<button type="button" data-action="zakat-add" data-value="${id}" ${disabled}>${badge(mark, tint)}<span>${text}</span></button>`).join("")}</div>`, "zk-add");

/** Saying yes, or what was said. Nobody's money counts before they have seen what is shared. */
export const peopleCard = ({ said, can, sharing }) => {
  if (!can) return said ? card("People", "", note(`${count(said.people, "person has", "people have")} added their money. You see totals only.`)) : "";
  if (!sharing) return card("Count from your wallets", "", `<p class="muted">Your banks, investments and debts can fill this in by themselves. You see exactly what is shared before you say yes.</p><div><button type="button" class="primary" data-action="zakat-mine">Count my money</button></div>`, "zk-invite");
  return card("People", "", `<button type="button" class="d-row" data-action="zakat-mine">${badge("person", "#3D8A5F")}${words("Your Daily counts here", "Others see only your totals")}${icon("right")}</button>${said?.people > 1 ? note(`${said.people} people have added their money.`) : ""}`);
};

/** @param {{ said: object, mine: object | null, view: object, typed: object[], can: boolean, disabled: string, rules: string, freeze: string }} o */
export const mainPage = ({ said, mine, view, typed, can, sharing, disabled, rules, freeze, frozen }) => `${can && !sharing ? peopleCard({ said, can, sharing }) : ""}
  <div class="zk-two"><div>${linesCard({ said, view, typed, mine })}${countsPicture(said.about.diagrams.counts)}${notCountedCard(mine)}${yearPicture(said.about.diagrams.year)}${frozen ? "" : addCard(disabled)}</div>
  <div>${freeze}${waysCard(said, disabled)}${aboutPanel(said.about.main, { more: said.about.private, open: true })}${rules}${can && !sharing ? "" : peopleCard({ said, can, sharing })}</div></div>`;

/* ---------- The page behind each line ---------- */

const PAGES = {
  cash: ({ said, mine }) => ({
    figure: ["In your accounts today", said.cash.total, `As of ${said.asOf}, all countries together`],
    body: said.cash.countries.map((x) => { const rows = same(mine?.cash, x)?.rows ?? []; return card("", "", country("cash", x, list(rows.map((r) => still(r.name, r.text, { mark: walletMark(r) }))) + whose(said, rows))); }).join("") || card("", "", "<p>No bank or cash counts yet.</p>"),
  }),
  invest: ({ said, mine, disabled }) => {
    const put = said.by === "invested";
    return {
      figure: [put ? "What you put in" : "Worth now", said.invest.total, put ? `Worth now: ${said.invest.worth}` : `What you put in: ${said.invest.put}`],
      body: waysCard(said, disabled) + (said.invest.countries.map((x) => {
        const rows = same(mine?.invest, x)?.rows ?? [];
        const show = (r, mark = "") => still(r.name, put ? r.put : r.worth, { mark, small: r.unsure ? "What you put in is not known, so its worth counts" : put ? `Worth now ${r.worth}` : `Put in ${r.put}` });
        return card("", "", country("invest", x, list(rows.length && said.people === 1 ? rows.map((r) => show(r, walletMark(r))) : x.kinds.map((r) => show(r))) + (said.people > 1 && rows.length ? `<h3 class="zk-head">Your own accounts</h3>${list(rows.map((r) => show(r, walletMark(r))))}${note("Only you see these.")}` : "")));
      }).join("") || card("", "", "<p>No investment counts yet.</p>")),
    };
  },
  fresh: ({ said, mine, locked, busy }) => {
    const { fresh } = said, on = counting(said);
    const section = (id, title, block, less, lead = "") => (!block.countries.length ? "" : card(title, less ? takenOff(block.total) : block.total, `${lead ? `<p class="muted">${lead}</p>` : ""}${block.countries.filter((x) => /[1-9]/.test(x.value)).map((x) => { const rows = same(mine?.fresh?.[id], x)?.rows ?? []; return country(id, x, rows.length ? list(rows.map((r) => still(r.name, r.text, { mark: badge(r.icon || "tag.fill", r.color || "#3D7A9A", "is-small") }))) + whose(said, rows) : ""); }).join("")}`));
    return {
      figure: [on ? "Counted this year" : "Not counted yet", fresh.total, on ? "You chose to count everything you have on your Zakat day." : `New since ${said.from}. Not yours for a full year, so it counts next year.`],
      body: `${freshPicture(said.about.diagrams.fresh)}
        ${section("in", "Money that came in", fresh.in, false)}${section("out", "Money you spent", fresh.out, true)}
        ${card("You saved", fresh.saved, note("What came in, less what you spent."))}
        ${/[1-9]/.test(fresh.away.total) ? section("away", "Went to accounts not counted", fresh.away, true, "Such as retirement. It is not in the total, so it comes off here too.") : ""}
        ${fresh.moved.length ? card("Moved between countries", "", `<p class="muted">Your own money in another place. It is never new money.</p>${fresh.moved.map((x) => country("moved", x, "")).join("")}`) : ""}
        ${sentCard(mine, locked, busy)}
        ${card("New money still with you", fresh.total, fresh.left.countries.map((x) => country("left", x, list([still("In banks and cash", x.cash), ...(/[1-9]/.test(x.invest) ? [still("In investments", x.invest)] : [])]))).join(""))}`,
    };
  },
  metals: ({ said, disabled, prices, zakatRate }) => ({
    figure: ["Counts for Zakat", said.metals.total, said.metals.rows.length && said.metals.rows.every((r) => r.from) ? `Copied from ${said.metals.rows.find((r) => r.from).from}` : "Weight, price and the part you count"],
    body: `${disabled && !prices.shown.length ? "" : card("Today’s price", "", `${prices.shown.length ? `<ul class="d-rows zk-rows">${prices.shown.map((x) => `<li class="d-row is-still">${badge(x.metal === "gold" ? "sparkles" : "star.fill", x.metal === "gold" ? "#A97418" : "#5C78B8")}${words(x.metal === "gold" ? "Gold" : "Silver", x.metal === "gold" ? "1 gram, 24 karat" : "1 gram")}${amount(x.text)}</li>`).join("")}</ul>` : ""}
        <p class="zk-small" role="status">${e(prices.words)}</p>${disabled ? "" : button("zakat-prices", prices.busy ? "Looking it up…" : "Update the price", { mark: "repeat", disabled: prices.busy ? "disabled" : "" })}`)}
      ${["gold", "silver"].map((metal) => {
        const rows = said.metals.rows.filter((r) => r.metal === metal);
        return !rows.length ? "" : card(metal === "gold" ? "Gold" : "Silver", "", rows.map((r) => `<div class="zk-metal"><div class="d-row zk-land">${r.flag ? land(r) : badge("sparkles", "#A97418", "is-small")}<span class="d-row-words"><strong>${e([r.name, /jewel/.test(r.category) ? "jewellery" : ""].filter(Boolean).join(", ") || r.label)}</strong>${r.from ? `<small>From ${e(r.from)}</small>` : ""}</span>${amount(r.counts)}</div>
          ${list([...(r.grams ? [still("Weight", `${r.grams} g`, { small: r.karat }), ...(r.newGrams ? [still("Bought since last Ramadan", `${r.newGrams} g`, { small: counting(said) ? "Counted too" : "Counts next year" })] : []),
            still("Full value", r.full, { small: `${Number((r.grams - (counting(said) ? 0 : r.newGrams)).toFixed(3))} g × ${r.price}${r.ownPrice ? ", your own price" : ""}` }), still("Count", `${r.percent}%`, { small: "Of the full value" })] : []), still("Counts for Zakat", r.counts), still(`Zakat on it, at ${zakatRate}`, r.zakat)])}
          ${disabled ? "" : button("zakat-edit", `Change ${metal}`, { mark: "pencil", more: `data-category="${a(r.category)}" data-id="${a(r.id)}"` })}</div>`).join("<hr />"), "zk-metals");
      }).join("")}
      ${disabled ? "" : card("", "", `${button("zakat-add", "Add gold", { value: "gold" })}${button("zakat-add", "Add silver", { value: "silver" })}${button("zakat-add", "Add gold jewellery", { value: "gold-jewelry" })}${button("zakat-add", "Add silver jewellery", { value: "silver-jewelry" })}`)}`,
  }),
  debts: ({ said, mine, typed, view, disabled, locked, busy }) => ({
    figure: ["Taken off for Zakat", takenOff(view.debts), /[1-9]/.test(view.debts) ? "All countries together" : "Nothing comes off"],
    body: `${said.debts.countries.map((x) => {
      const rows = same(mine?.debts, x)?.rows ?? [], own = rows.map((r) => `<li class="d-row is-still zk-debt">${walletMark({ ...r, icon: r.icon || "creditcard.fill" })}${words(r.name, r.ask ? `Owed ${r.owed}. Type its monthly payment` : r.type === "card" || r.all ? `Owed ${r.owed}, all of it` : `Owed ${r.owed}, next 12 months`)}${amount(takenOff(r.off))}${locked ? "" : `<button type="button" class="zk-pill ${r.ask ? "is-asking" : ""}" data-action="zakat-debt" data-value="${a(r.id)}" ${busy ? "disabled" : ""} aria-label="Change ${a(r.name)}">${r.ask ? "Add" : "Change"}</button>`}</li>`);
      const totals = x.rows.map((r) => still(r.name, takenOff(r.off), { small: r.ask ? `Owed ${r.owed}. A loan needs its monthly payment` : /[1-9]/.test(r.owed) ? `Owed ${r.owed}` : "" }));
      return card("", "", country("debts", x, list(own.length && said.people === 1 ? own : totals) + (own.length && said.people > 1 ? `<h3 class="zk-head">Your own debts</h3>${list(own)}${note("Only you see these.")}` : ""), { value: takenOff(x.value), other: x.other && takenOff(x.other) }));
    }).join("")}${typedCard("Debts you added", typed.filter((r) => r.owed), disabled, true)}
    ${card("", "", `${note("Credit cards come off in full. For a long loan, such as a home loan, only the next 12 months of payments come off.")}${disabled ? "" : button("zakat-add", "Add a debt that is not in Daily", { value: "debt" })}`)}`,
  }),
  more: ({ typed, view, disabled }) => ({
    figure: ["Other things you added", view.more, "Typed by your household"],
    body: `${typedCard("What you added", typed.filter((r) => !r.owed), disabled)}${disabled ? "" : addCard(disabled)}`,
  }),
  notCounted: ({ said, mine, locked, busy, can }) => {
    const put = said.by === "invested", all = mine?.notCounted ?? [], on = all.flatMap((x) => x.countries.flatMap((c) => c.rows)).filter((r) => r.on).length;
    return {
      figure: ["Accounts left out", on ? `${on} included` : said.more.length && !mine ? count(said.more.length, "kind included", "kinds included") : "None included", mine ? "Turn on any account to include it." : ""],
      body: `${all.map((x) => card(x.name, "", x.countries.map((c) => {
        const every = c.rows.every((r) => r.on), ids = c.rows.map((r) => r.id);
        const rows = c.rows.map((r) => `<li><label class="d-toggle zk-toggle">${walletMark(r)}<span class="d-row-words"><span>${e(r.name)}</span><small>${e(r.unsure ? "What it is worth" : put ? `Worth now ${r.worth}` : `Put in ${r.put}`)}</small></span><span class="d-amount">${e(put ? r.put : r.worth)}</span><input type="checkbox" role="switch" data-action="zakat-include" data-value="${a(r.id)}" ${r.on ? "checked" : ""} ${locked || busy ? "disabled" : ""} /></label></li>`).join("");
        return country(`not-${x.id}`, c, `<ul class="zk-rows">${rows}</ul>${ids.length > 1 && !locked ? `<button type="button" class="d-link zk-link" data-action="zakat-include-all" data-value="${a(JSON.stringify(ids))}" data-on="${every ? "" : "1"}" ${busy ? "disabled" : ""}>${icon(every ? "minus" : "check")}<span>${every ? "Leave all out" : "Include all"} in ${e(c.name)}</span></button>` : ""}`, { value: put ? c.total : c.worth, other: put ? c.other : c.worthOther });
      }).join("<hr />"))).join("")}
      ${!mine && said.more.length ? said.more.map((x) => card(x.name, x.total, x.countries.map((c) => country(`more-${x.id}`, c, "")).join("") + note("Included by someone in your household."))).join("") : ""}
      ${!mine && !said.more.length ? card("", "", `<p>${can ? "Count your money first. Then you can include any of these accounts." : "Nobody has included any."}</p>`) : ""}${mine && !all.length ? card("", "", "<p>You have no retirement, children’s or other accounts that are left out.</p>") : ""}`,
    };
  },
};

function typedCard(title, rows, disabled, less = false) {
  return !rows.length ? "" : card(title, "", list(rows.map((r) => still(r.label, less ? takenOff(r.text) : r.text, { mark: badge(r.icon, r.color, "is-small"), small: [r.place, r.notes, r.part].filter(Boolean).join(" · "),
    tools: disabled ? "" : `<span class="zk-tools"><button type="button" class="zk-pill" data-action="zakat-edit" data-category="${a(r.category)}" data-id="${a(r.id)}" aria-label="Change ${a(r.label)}">Change</button><button type="button" class="zk-pill is-danger" data-action="zakat-delete" data-category="${a(r.category)}" data-id="${a(r.id)}" aria-label="Delete ${a(r.label)}">Delete</button></span>` }))));
}
/** Money in a wallet such as "Sent to India": whether it reached the person's own accounts there. */
const sentCard = (mine, locked, busy) => (!mine?.sent.length ? "" : card("Money you sent", "", `<p class="muted">Did it reach your own accounts there? Turn it off for money that went to someone else.</p><ul class="zk-rows">${mine.sent.map((x) => `<li><label class="d-toggle zk-toggle">${badge("arrow.left.arrow.right", "#3D7A9A", "is-small")}<span class="d-row-words"><span>${e(x.name)}</span><small>${e(x.way || "Within one country")}</small></span><span class="d-amount">${e(x.text)}</span><input type="checkbox" role="switch" data-action="zakat-sent" data-value="${a(x.id)}" ${x.arrived ? "checked" : ""} ${locked || busy ? "disabled" : ""} /></label></li>`).join("")}</ul>`));

/** One page behind a line. @returns {{ top: string, body: string }} */
export function linePage(id, given) {
  const { figure: [title, value, detail], body } = PAGES[id](given), { said } = given;
  return {
    top: `<div class="b-top"><button type="button" class="b-round zk-back" data-action="zakat-back" aria-label="Back to Zakat">${icon("left")}</button><h1 tabindex="-1" data-zk-title>${e(LINES[id][0])}</h1><span aria-hidden="true"></span></div>${bigFigure(e(title), e(value), e(detail))}`,
    body: `<div class="b-narrow zk-page">${body}${id === "more" ? "" : aboutPanel(said.about[id], { more: given.mine ? said.about.private : "" })}</div>`,
  };
}

/* ---------- One's own choices ---------- */

const shared = (title, rows) => (rows.length ? `<section class="zk-shared"><h3 class="zk-head">${title}</h3>${rows.map(([label, value, small]) => `<div class="d-pair"><span>${e(label)}</span><strong>${e(value)}${small ? `<small>${e(small)}</small>` : ""}</strong></div>`).join("")}</section>` : "");

/** The same privacy note as on the page, also before anyone shares and the page has notes of its own. */
const PRIVATE = zakatNotes({ said: {}, sheet: {}, usd: {}, money: String }).private;

/** What is shared, in full, before the yes. @param {{ year: string, detail: object, save: (share: boolean) => Promise<void> }} o */
export const openZakatMine = ({ year, detail: d, save }) => sheet({
  title: `Zakat ${year}`,
  save: d.share ? "Take mine out" : "Count my money",
  body: () => {
    const on = d.notCounted.flatMap((x) => x.countries.filter((c) => c.rows.some((r) => r.on)).map((c) => [`${x.name}, ${c.name}`, "Included", "Only the total of what you turned on"]));
    const flow = (id, name) => (d.fresh?.[id] ?? []).map((x) => [`${name}, ${x.name}`, x.total]);
    return `<p class="zk-small">${d.share ? `These totals count in the household’s Zakat from ${e(year)} on. Everyone in Family can see them.` : `If you say yes, everyone in Family can see these totals, from ${e(year)} on, and nothing else from your Daily.`}</p>
      ${shared("Banks and cash", d.cash.map((x) => [x.name, x.total]))}
      ${shared("Investments, by kind such as stocks or funds", d.invest.map((x) => [x.name, x.total, `Put in. Worth now ${x.worth}`]))}
      ${shared("This Zakat year", [...flow("in", "Came in"), ...flow("out", "Spent"), ...flow("away", "Went to accounts not counted"), ...flow("left", "New money")])}
      ${d.sent.length ? shared("Money sent to another country", d.sent.map((x) => [x.way || "Sent", x.text, x.arrived ? "Reached your own accounts" : "Went to someone else"])) : ""}
      <p class="zk-small">Money you moved between your own countries is shared as one total for each.</p>
      ${shared("Debts that come off", d.debts.filter((x) => x.rows.length).map((x) => [x.name, x.total, "Cards and loans apart, with what you owe"]))}
      ${shared("Accounts you included", on)}
      ${!d.cash.length && !d.invest.length && !d.debts.some((x) => x.rows.length) ? "<p>Your Daily has no money that counts yet.</p>" : ""}
      <p class="zk-private">${icon("lock.fill")}<span>${e(PRIVATE)}</span></p>
      <p class="zk-small">Your categories in Daily are never shared either.</p>
      ${d.part ? '<p class="zk-small">Your private wallets are left out. The household sees that some are, not which.</p>' : ""}
      <p class="zk-small">Retirement, children’s accounts, insurance and gift cards are not counted unless you turn them on. You can take your money out at any time, until the year is frozen.</p>`;
  },
  submit: () => save(!d.share),
});

/** How one debt comes off. @param {{ debt: object, symbol: string, save: (choice: object) => Promise<void> }} o */
export function openDebt({ debt, symbol, save }) {
  const now = { type: debt.type, all: debt.all, monthly: debt.monthly === null ? "" : String(debt.monthly) };
  sheet({
    title: debt.name, save: "Save",
    body: () => `<div class="d-pair"><span>You owe</span><strong>${e(debt.owed)}</strong></div>
      <div class="d-segments is-plain" role="radiogroup" aria-label="Kind of debt">${[["card", "Credit card"], ["loan", "Loan"]].map(([id, text]) => `<label><input type="radio" name="type" value="${id}" ${now.type === id ? "checked" : ""} /><span>${text}</span></label>`).join("")}</div>
      ${now.type === "card" ? '<p class="zk-small">All of it comes off.</p>' : `<label class="d-toggle"><span>Take all of it off<small>Otherwise only the next 12 months of payments</small></span><input type="checkbox" role="switch" name="all" ${now.all ? "checked" : ""} /></label>
        ${now.all ? "" : `<label class="d-field"><span>Monthly payment</span><span class="zk-unit"><input name="monthly" inputmode="decimal" autocomplete="off" maxlength="16" value="${a(now.monthly)}" placeholder="0" /><span aria-hidden="true">${e(symbol)}</span></span><small>12 of these come off, never more than you owe</small></label>`}
        <p class="zk-small">Many scholars take off only what is due within the year. Ask a scholar you trust.</p>`}`,
    read: (form) => {
      now.type = form.querySelector('[name="type"]:checked')?.value ?? now.type;
      if (form.elements.all) now.all = form.elements.all.checked;
      if (form.elements.monthly) now.monthly = form.elements.monthly.value;
    },
    on: (event, redraw) => { if (["type", "all"].includes(event.target.name)) redraw(); },
    submit: async () => {
      const monthly = now.monthly.trim() === "" ? null : typedNumber(now.monthly), loan = now.type === "loan";
      if (loan && !now.all && (monthly === null || monthly < 0 || monthly > 1e10)) throw new Error("Type the monthly payment, such as 450.");
      await save({ wallet: debt.id, type: now.type, ...(loan && now.all ? { all: true } : {}), ...(loan && !now.all ? { monthly } : {}) });
    },
  });
}
