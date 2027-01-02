/** Zakat from what people have, on the website: the panel, and saying yes or no for one's own Daily. Sums are in zakatYear.js and on the server. */
import { sheet } from "./daily/forms.js";
import { badge } from "./daily/views.js";
import { escapeHtml as e } from "./escapeHtml.js";

const LEAF = "#3D8A5F", CHART = "#5B63A8";
const figure = (label, value, more = "") => `<div class="${more}"><dt>${e(label)}</dt><dd>${e(value)}</dd></div>`;
const row = (name, mark, x, now, off) => `<div class="zakat-have"><h3>${mark}<span>${e(name)}</span></h3>
  <dl>${figure(now, x.now)}${figure(off, `−${x.off}`)}${figure("Counts", x.counts, "is-strong")}</dl></div>`;
const ways = (x, disabled) => (!x.ways ? "" : `<div class="zakat-ways"><span id="zakat-ways">Investments count from</span>
  <div class="d-segments" role="group" aria-labelledby="zakat-ways">${[["worth", "Worth now"], ["invested", "What I put in"]].map(([id, text]) => `<button type="button" data-action="zakat-by" data-value="${id}" aria-pressed="${id === x.by}" ${disabled}>${text}<small>Zakat ${e(x.ways[id])}</small></button>`).join("")}</div></div>`);

/** @param {{ said: object | null, can: boolean, disabled: string }} o `can`: this person's own Daily can count. */
export function savingsPanel({ said, can, disabled }) {
  const own = can ? `<div class="d-pills"><button type="button" data-action="zakat-mine">${said ? "Your own money" : "Add your money"}</button></div>` : "";
  if (!said) return can ? `<section class="d-panel zakat-haves" aria-labelledby="zakat-haves"><h2 id="zakat-haves">Count from your wallets</h2>
    <p class="muted">Your balance today, less what you saved this Zakat year. You see what is shared before you say yes.</p>${own}</section>` : "";
  return `<section class="d-panel zakat-haves" aria-labelledby="zakat-haves"><h2 id="zakat-haves">Cash and investments</h2>
    <p class="muted">${e(said.span)}, all countries together. As of ${e(said.asOf)}.</p>
    ${row("Cash and savings", badge("banknote.fill", LEAF), said.cash, "Balance today", "Saved this year")}
    ${said.invest ? row("Investments", badge("chart.line.uptrend.xyaxis", CHART), said.invest, said.by === "worth" ? "Worth now" : "Put in", "Put in this year") : ""}
    ${ways(said, disabled)}
    <p class="zakat-small">${said.people === 1 ? "1 person has" : `${said.people} people have`} added their money.</p>${said.notes.map((x) => `<p class="zakat-small">${e(x)}</p>`).join("")}${own}</section>`;
}

/** @param {{ year: string, offer: object, save: (share: boolean) => Promise<void> }} o */
export const openZakatMine = ({ year, offer, save }) => sheet({
  title: offer.share ? "Your money in Zakat" : "Add your money to Zakat?",
  save: offer.share ? "Take mine out" : "Yes, add it",
  body: () => `<p class="zakat-lead">${offer.share ? `These totals count in the household’s Zakat for ${e(year)}.` : `Only these totals go to the household’s Zakat, from ${e(year)} on. Wallet names and transactions stay in your Daily.`}</p>
    ${offer.lines.map((x) => `<div class="d-pair"><span>${e(x.name)}</span><strong>${e(x.text)}${x.off ? `<small>${e(x.off)}</small>` : ""}</strong></div>`).join("") || "<p>Your Daily has no cash or investments that count yet.</p>"}
    ${offer.part ? '<p class="zakat-small">Your private wallets are left out.</p>' : ""}
    <p class="zakat-small">Retirement, children’s accounts and wallets left out of net worth are not counted.</p>`,
  submit: () => save(!offer.share),
});
