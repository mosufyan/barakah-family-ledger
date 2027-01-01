/**
 * "How your investments count", in Family's Transactions: one list of a person's own investments by kind, and what
 * each brings. The server does every sum (api/daily.js); this draws its answer and sends what is chosen.
 */
import { escapeAttr, escapeHtml } from "./escapeHtml.js";
import { icon } from "./daily/icons.js";
import { COUNTS, SHOWS } from "./daily/familyInvest.js";

const HINTS = {
  all: "All money moved in, less what you took out.",
  invested: "Leaves out cash still waiting in the wallet.",
  pick: "Tick transfers, or type amounts.",
  none: "Nothing from here goes into Family.",
};
const gain = (x) => (x ? `<span class="d-gain ${{ Gain: "is-up", Loss: "is-down" }[x.word] ?? ""}">${x.amount ? icon(x.amount > 0 ? "arrowUp" : "arrowDown") : ""}<span>${escapeHtml(x.word)}${x.amount ? ` ${escapeHtml(x.text)}` : ""}</span></span>` : "");
const waits = (g) => (g.waiting ? `<small>${escapeHtml(g.waiting.label)} ${escapeHtml(g.waiting.text)}</small>` : "");
const badge = '<span class="d-badge" data-css="--tint:#5B63A8" aria-hidden="true">' + icon("chart.line.uptrend.xyaxis") + "</span>";

/** The list on the page. `got` is null while it loads. */
export function investPanel(got, { failed = false, skip = [] } = {}) {
  const head = `<h2 id="count-title">How your investments count</h2><p class="muted">Each person chooses for their own Daily.</p>`;
  const shell = (body) => `<section class="d-panel y-count" aria-labelledby="count-title">${head}${body}</section>`;
  if (failed) return shell(`<p>This could not be loaded.</p><div><button type="button" data-action="invest-count-again">Try again</button></div>`);
  if (!got) return shell('<p class="muted" role="status">Loading…</p>');
  const rows = got.groups.map((g) => `<button type="button" class="d-row" data-action="invest-count" data-value="${escapeAttr(g.kind)}">${badge}
      <span class="d-row-words"><span>${escapeHtml(g.name)}</span><small>${escapeHtml(g.mixed ? "Mixed" : g.countText)}</small></span>
      <span class="d-row-end"><small>${escapeHtml(g.big.label)}</small><span class="d-amount">${escapeHtml(g.big.text)}</span>${g.under ? `<small>${escapeHtml(g.under.label)} ${escapeHtml(g.under.text)}</small>` : ""}${waits(g)}${gain(g.gain)}</span></button>`).join("");
  const more = got.more.filter((x) => !skip.includes(x.kind));
  return shell(`${rows ? `<div class="d-rows">${rows}</div>` : '<p>Your Daily has no investments here yet. Money moved into an investment, retirement or children wallet shows here.</p>'}
    ${more.length ? `<label class="y-count-more"><span>Something without a wallet? Type it yourself.</span><select data-invest-more><option value="">Choose its kind</option>${more.map((x) => `<option value="${escapeAttr(x.kind)}">${escapeHtml(x.name)}</option>`).join("")}</select></label>` : ""}`);
}

/** What everyone in the household sees of worth that someone chose to show. */
export const worthPanel = (rows) => (!rows.length ? "" : `<section class="d-panel y-count" aria-labelledby="worth-title"><h2 id="worth-title">${SHOWS.worth}</h2>
  <div class="d-rows">${rows.map((x) => `<div class="d-row is-still">${badge}<span class="d-row-words"><span>${escapeHtml(x.name)}</span><small>${escapeHtml(x.investedText)}</small></span><span class="d-row-end"><span class="d-amount">${escapeHtml(x.worthText)}</span>${gain(x.gain)}</span></div>`).join("")}</div>
  <p class="muted">Totals always use what was invested.</p></section>`);

const radios = (name, legend, choices, chosen, suggest) => `<fieldset class="y-count-choices"><legend>${legend}</legend>${choices.map(([id, text, hint]) => `<label><input type="radio" name="${name}" value="${id}" ${id === chosen ? "checked" : ""} /><span><strong>${escapeHtml(text)}${id === suggest ? ' <em class="y-count-tip">Suggested</em>' : ""}</strong>${hint ? `<small>${escapeHtml(hint)}</small>` : ""}</span></label>`).join("")}</fieldset>`;

/** One kind's choices. Each change is sent as it is made. */
export function groupForm(g, year) {
  const wallets = g.wallets.map((w, i) => `<div class="y-count-wallet"><div class="d-between"><strong>${escapeHtml(w.name)}</strong><span class="y-count-sum"><span class="d-amount">${escapeHtml(w.text)}</span>${w.label ? `<small>${escapeHtml(w.label)}</small>` : ""}</span></div>
    ${g.wallets.length > 1 || w.own ? `<label><span class="sr-only">How ${escapeHtml(w.name)} counts</span><select data-count-wallet="${escapeAttr(w.id)}"><option value="">Same as the group</option>${g.choices.map((x) => `<option value="${x}" ${w.own && w.count === x ? "selected" : ""}>${COUNTS[x]}</option>`).join("")}</select></label>` : ""}
    ${(w.cash ?? []).map((c) => `<form data-count-cash="${escapeAttr(w.id)}" data-year="${escapeAttr(c.year)}"><label for="cash-${i}-${escapeAttr(c.year)}">${escapeHtml(c.label)}</label><div class="y-count-cash"><input id="cash-${i}-${escapeAttr(c.year)}" inputmode="decimal" autocomplete="off" value="${escapeAttr(c.amount ?? "")}" placeholder="${escapeAttr(w.currency)}" />${c.suggest === undefined ? "" : `<button type="button" class="primary" data-count-use="${escapeAttr(c.suggest)}">${escapeHtml(c.suggestText)}</button>`}<button type="submit">Save</button></div></form>`).join("")}
    ${w.notes.map((x) => `<p class="${w.unsure ? "y-count-hint" : "muted"}">${escapeHtml(x)}</p>`).join("")}</div>`).join("");
  return `<div class="y-count-form">
    <div class="y-count-now"><div><small>${escapeHtml(g.big.label)}</small><strong>${escapeHtml(g.big.text)}</strong>${g.under ? `<small>${escapeHtml(g.under.label)} ${escapeHtml(g.under.text)}</small>` : ""}${waits(g)}</div>${gain(g.gain)}</div>
    ${g.notes.map((x) => `<p class="muted">${escapeHtml(x)}</p>`).join("")}
    ${radios("count", `What counts in ${year}`, g.choices.map((x) => [x, COUNTS[x], HINTS[x]]), g.count, g.suggest)}
    ${g.canShow && g.wallets.length ? radios("show", "Show in Family", [["invested", SHOWS.invested, ""], ["worth", SHOWS.worth, "Everyone in Family sees this group’s total. Never wallet names or balances."]], g.show) : ""}
    ${wallets ? `<div class="y-count-wallets"><h3>${g.wallets.length > 1 ? "One wallet can be different" : "Your wallet"}</h3>${wallets}</div>` : ""}
    <p class="form-error" role="alert" hidden></p>
    <div class="auth-actions"><button type="button" class="primary" data-action="invest-close">Done</button></div></div>`;
}

/** Before and after, for a yes. */
export const changeForm = (c) => `<dl class="y-count-change"><div><dt>Before</dt><dd>${escapeHtml(c.beforeText)}</dd></div><div><dt>After</dt><dd>${escapeHtml(c.afterText)}</dd></div></dl>
  ${c.years.length ? `<p><strong>Also changes</strong></p>${c.years.map((y) => `<p>${escapeHtml(y.year)}: ${escapeHtml(y.beforeText)} to ${escapeHtml(y.afterText)}</p>`).join("")}` : ""}
  ${c.notes.map((x) => `<p class="muted">${escapeHtml(x)}</p>`).join("")}
  <p class="form-error" role="alert" hidden></p>
  <div class="auth-actions"><button type="button" class="primary" data-action="invest-count-yes">Yes, change it</button><button type="button" data-action="invest-count-no">Cancel</button></div>`;
