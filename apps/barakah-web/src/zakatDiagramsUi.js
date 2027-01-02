/**
 * The three pictures that explain Zakat from 2027 on: what adds up to it, where this year's money went, and the year itself.
 * The numbers and words come from zakatNotes.js. Every picture has its words beside it, so the drawing itself is hidden
 * from screen readers and nothing is told by colour alone.
 */
import { escapeAttr as a, escapeHtml as e } from "./escapeHtml.js";

const percent = (x) => `${(Math.min(1, Math.max(0, Number(x) || 0)) * 100).toFixed(2)}%`;
const figure = (title, words, body, kind) => `<figure class="d-panel zk-figure ${kind}"><figcaption><h2>${e(title)}</h2><p class="muted">${e(words)}</p></figcaption>${body}</figure>`;

/** Each bar begins where the one before it ended, so what is taken off is seen to come off. */
export const countsPicture = (bars) => figure("What adds up to your Zakat", "What you have, less what does not count.", `<ul class="zk-bars">${bars.map((x) => `<li class="${x.less ? "is-less" : x.id === "total" ? "is-total" : ""}" data-css="--tint:${a(x.color)};--from:${percent(x.from)};--size:${percent(x.size)}">
    <span class="zk-bar-words"><span>${e(x.name)}</span><strong>${e(x.text)}</strong></span><span class="zk-bar" aria-hidden="true"><i></i></span></li>`).join("")}</ul>`, "is-counts");

/** What came in, as one stream that parts into what was spent, what went away and what is left. */
export function freshPicture(parts) {
  const [came, ...went] = parts, high = 100, gap = 5;
  const all = went.reduce((sum, x) => sum + x.size, 0);
  if (!all && !came?.size) return "";
  const shown = went.filter((x) => x.size > 0), room = high - gap * Math.max(0, shown.length - 1);
  const start = Math.max(1, came.size * high), top = (high - start) / 2;
  let [left, right] = [top, 0];
  const streams = shown.map((x) => {
    const [from, to] = [(x.size / all) * start, Math.max(1, (x.size / all) * room)];
    const d = `M8 ${left.toFixed(2)}C50 ${left.toFixed(2)} 50 ${right.toFixed(2)} 92 ${right.toFixed(2)}V${(right + to).toFixed(2)}C50 ${(right + to).toFixed(2)} 50 ${(left + from).toFixed(2)} 8 ${(left + from).toFixed(2)}Z`;
    const drawn = `<path d="${d}" fill="${a(x.color)}" opacity="0.38" /><rect x="92" y="${right.toFixed(2)}" width="8" height="${to.toFixed(2)}" rx="1.5" fill="${a(x.color)}" />`;
    left += from;
    right += to + gap;
    return drawn;
  }).join("");
  return figure("Where this year’s money went", "Everything that came in, and what became of it.", `<div class="zk-flow"><svg viewBox="0 0 100 ${high}" preserveAspectRatio="none" aria-hidden="true" focusable="false">${came.size ? `<rect x="0" y="${top.toFixed(2)}" width="8" height="${start.toFixed(2)}" rx="1.5" fill="${a(came.color)}" />` : ""}${streams}</svg>
    <ul class="zk-key">${parts.map((x) => `<li data-css="--tint:${a(x.color)}"><span>${e(x.name)}</span><strong>${e(x.text)}</strong></li>`).join("")}</ul></div>`, "is-flow");
}

/** A moon that fills: a full one for a full year, a growing one for new money, and the thin one of the day itself. */
const MOON = {
  before: '<circle cx="24" cy="24" r="18" fill="var(--tint)" /><g fill="#fff" opacity="0.28"><circle cx="18" cy="18" r="4" /><circle cx="30" cy="28" r="5" /><circle cx="19" cy="32" r="2.5" /></g>',
  during: '<circle cx="24" cy="24" r="18" fill="var(--tint)" opacity="0.25" /><path d="M24 6A18 18 0 0 1 24 42Z" fill="var(--tint)" />',
  day: '<circle cx="24" cy="24" r="18" fill="#232B58" /><path d="M24 6A18 18 0 0 1 24 42A13 18 0 0 0 24 6Z" fill="#FFDC86" /><path d="M14 15l1.200 3 3 1.200-3 1.200-1.200 3-1.200-3-3-1.200 3-1.200z" fill="#FFF6DC" />',
};
export const yearPicture = (steps) => figure("Your Zakat year", "From one Zakat day to the next.", `<ol class="zk-year">${steps.map((x) => `<li data-css="--tint:${a(x.color)}"><svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">${MOON[x.id] ?? MOON.before}</svg><div><strong>${e(x.name)}</strong><p>${e(x.text)}</p></div></li>`).join("")}</ol>`, "is-year");
