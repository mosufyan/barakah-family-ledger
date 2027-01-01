/** The year's bars and facts, drawn the same in Daily's Year and in Family's transactions. */
import { escapeHtml as e } from "../escapeHtml.js";
import { colourful, icon } from "./icons.js";

export const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Each month beside the same month a year before. `say` words an amount. */
export function yearBars({ months, before }, year, say) {
  const both = before.some((x) => x !== 0);
  // A month can come to less than zero; then each month gets a half above a zero line and a half below it.
  const signed = [...months, ...before].some((x) => x < 0);
  const top = Math.max(1, ...[...months, ...before].map(Math.abs));
  const bar = (value) => `data-css="--share:${Math.max(0, value / top) * 100}%"`;
  const pairOf = (m, sign) => `${both ? `<i class="is-before" ${bar(sign * before[m])}></i>` : ""}<i ${bar(sign * months[m])}></i>`;
  const column = (m) => (signed ? `<span class="is-signed"><b>${pairOf(m, 1)}</b><b>${pairOf(m, -1)}</b></span>` : `<span>${pairOf(m, 1)}</span>`);
  return `<div class="d-months" aria-hidden="true">${months.map((value, m) => `<div data-css="--m:${m}" title="${e(`${MONTHS[m]}: ${say(value)}${both ? `, ${say(before[m])} in ${year - 1}` : ""}`)}">${column(m)}<small>${MONTHS[m][0]}</small></div>`).join("")}</div>
    ${yearKey(year, both)}`;
}
export const yearKey = (year, both) => `<p class="d-key" aria-hidden="true"><span class="is-now">${year}</span>${both ? `<span class="is-before">${year - 1}</span>` : ""}</p>`;

const tile = (name, color, title, said, value) => `<div data-css="--tint:var(--on-${color})"><span>${icon(name)}<span class="sr-only">${said} </span>${e(title)}</span><strong>${e(value)}</strong></div>`;
export const facts = (tiles) => `<div class="d-facts">${tiles.map((x) => tile(...x)).join("")}</div>`;

/** The usual month, the highest and the lowest. `unfinished` is this month (0 to 11), never called the lowest. */
export function yearFacts({ months }, unfinished, say) {
  const used = months.map((amount, m) => ({ amount, m })).filter((x) => x.amount !== 0);
  if (used.length < 2) return "";
  const high = used.reduce((a, b) => (b.amount > a.amount ? b : a));
  const over = used.filter((x) => x.m !== unfinished);
  const low = over.length ? over.reduce((a, b) => (b.amount < a.amount ? b : a)) : high;
  const short = (x) => MONTHS[x.m].slice(0, 3);
  return facts([
    ["equal", "mint", "Average", "", say(used.reduce((sum, x) => sum + x.amount, 0) / used.length)],
    ["up", "gold", short(high), "Highest month:", say(high.amount)],
    ...(low === high ? [] : [["down", "sky", short(low), "Lowest month:", say(low.amount)]]),
  ]);
}

/** Each part of the year in its own colour: [{ amount, color }]. Anything under 2% shares the last piece. */
export function shareStrip(parts) {
  const all = parts.reduce((sum, s) => sum + Math.max(0, s.amount), 0);
  if (all <= 0) return "";
  const shown = parts.filter((s) => s.amount / all >= 0.02);
  const rest = 1 - shown.reduce((sum, s) => sum + s.amount, 0) / all;
  const piece = (share, color) => `<i data-css="--share:${(share * 100).toFixed(2)};--tint:${e(color)}"></i>`;
  return `<div class="d-shares" aria-hidden="true">${shown.map((s) => piece(s.amount / all, colourful(s.color))).join("")}${rest > 0.001 ? piece(rest, "#CDB8FF") : ""}</div>`;
}
