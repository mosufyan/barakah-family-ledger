/** What the iPhone's export pages are built from: format tiles, cards of rows, and one button that says what it makes. */
import "./reports.css";
import { icon } from "../daily/icons.js";
import { escapeHtml as e } from "../escapeHtml.js";

/** @param {[id: string, title: string, hint: string, icon: string, color: string][]} list */
export const tiles = (list, chosen) => `<fieldset class="r-tiles"><legend class="sr-only">Kind of file</legend>${list.map(([id, title, hint, picture, color]) =>
  `<label class="r-tile"><input type="radio" name="format" value="${id}" ${id === chosen ? "checked" : ""} /><span><i class="d-badge" data-css="--tint:${color}">${icon(picture)}</i><strong>${title}</strong><small>${hint}</small></span></label>`).join("")}</fieldset>`;

/** A card of rows, with its name above and a quiet note below. */
export const part = (title, rows, note = "") => `<section class="r-part">${title ? `<h3>${title}</h3>` : ""}${rows ? `<div class="r-card">${rows}</div>` : ""}${note ? `<p class="r-note">${note}</p>` : ""}</section>`;
export const turn = (name, label, on) => `<label class="d-toggle"><span>${e(label)}</span><input type="checkbox" role="switch" name="${e(name)}" ${on ? "checked" : ""} /></label>`;
/** `color` puts a dot of it beside the name. */
export const pick = (name, label, list, value, color = "") => `<label class="d-field"><span>${e(label)}${color ? ` <i class="r-dot" data-css="--tint:${color}" aria-hidden="true"></i>` : ""}</span><select name="${name}">${list.map(([id, words]) => `<option value="${e(id)}" ${String(id) === String(value) ? "selected" : ""}>${e(words)}</option>`).join("")}</select></label>`;

/** The rows of tiles scroll sideways on a phone: a page drawn again keeps its place, with the chosen tile in view. */
export function keepTiles(root, draw) {
  const left = root.querySelector(".r-tiles")?.scrollLeft ?? 0;
  draw();
  const row = root.querySelector(".r-tiles");
  const tile = row?.querySelector(":checked")?.closest(".r-tile");
  if (!tile) return;
  const [start, end] = [tile.offsetLeft - row.offsetLeft - 16, tile.offsetLeft - row.offsetLeft + tile.offsetWidth + 16];
  row.scrollLeft = Math.min(start, Math.max(left, end - row.clientWidth));
}
