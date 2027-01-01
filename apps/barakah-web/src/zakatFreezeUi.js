/** The Zakat page's own windows: freezing a year, what changed since, and copying from last year. All sums are in zakatYear.js. */
import { confirmDaily, sheet } from "./daily/forms.js";
import { icon } from "./daily/icons.js";
import { badge } from "./daily/views.js";
import { escapeHtml as e } from "./escapeHtml.js";
import { lineSymbol } from "./yearList.js";

const ICE = "#2F7FBF";
const pair = (label, value, more = "") => `<div class="d-pair ${more}"><span>${e(label)}</span><strong>${e(value)}</strong></div>`;
const small = (lines) => lines.map((line) => `<p class="zakat-small">${e(line)}</p>`).join("");

/** The panel over the page: freeze it, or that it is frozen and by whom. */
export function freezePanel({ year, said, canFreeze, owner }) {
  if (said) return `<section class="d-panel zakat-frozen" aria-labelledby="zakat-frozen-title">
      <div class="zakat-frozen-head">${badge("snowflake", ICE)}<div><h2 id="zakat-frozen-title">Frozen</h2><p>${e(said.line)}</p>${said.settledLine ? `<p><strong>${e(said.settledLine)}</strong></p>` : ""}${owner ? "" : `<p class="muted">Only the household owner can unfreeze it.</p>`}</div>
        ${owner ? `<button type="button" class="ghost" data-action="zakat-unfreeze">Unfreeze</button>` : ""}</div>
      ${said.changed ? `<p class="zakat-moved">Your records have changed since you froze this. The frozen figures stay. <button type="button" class="linkish" data-action="zakat-changes">See what changed</button></p>` : ""}
      ${small(said.payments)}
    </section>`;
  if (!owner || !canFreeze) return "";
  return `<section class="d-panel zakat-frozen"><div class="zakat-frozen-head">${badge("snowflake", ICE)}<div><h2>Freeze Zakat</h2><p class="muted">Done with ${e(year)}? Keep its figures as they are now.</p></div><button type="button" class="ghost" data-action="zakat-freeze">Freeze Zakat</button></div></section>`;
}

/** @param {{ year: string, ask: object, freeze: (settled: boolean) => void | Promise<void> }} o */
export function openFreeze({ year, ask, freeze }) {
  let settled = false;
  sheet({
    title: `Freeze Zakat for ${year}?`, save: "Freeze",
    body: () => `<p class="zakat-lead">The figures stay as they are now, whatever changes later in Daily, Family, exchange rates or prices. Family’s income and expenses keep working.</p>
      ${ask.warning ? `<p class="zakat-warning" role="note">${icon("calendar")}<span>${e(ask.warning)}</span></p>` : ""}
      ${pair("Due", ask.due)}${pair("Given", ask.given)}${ask.gapWord ? pair(ask.gapWord, ask.gap, "is-strong") : ""}
      ${small(ask.payments)}
      ${ask.equal ? "" : `<label class="d-toggle"><span>Count as fully given<small>Shows 0 left. What was due and given stays visible, and no transaction is made.</small></span><input type="checkbox" role="switch" name="settled" ${settled ? "checked" : ""} /></label>`}`,
    read: (form) => { settled = Boolean(form.settled?.checked); },
    submit: () => freeze(settled),
  });
}

export const askUnfreeze = (year) => confirmDaily({ title: `Unfreeze Zakat for ${year}?`, words: "The frozen figures go, and Zakat is worked out again from your records today.", yes: "Unfreeze" });

export function openChanges(changes) {
  sheet({
    title: "What changed since you froze it",
    body: () => changes.map((x) => `<div class="d-pair"><span>${e(x.label)}</span><strong>Now ${e(x.now)}<small>Frozen ${e(x.was)}</small></strong></div>`).join("") || "<p>Nothing differs now.</p>",
  });
}

/** @param {{ offer: object, price: (metal: string) => Promise<number>, copy: (picked: { ids: string[], prices: object }) => void }} o */
export function openCopy({ offer, price, copy }) {
  const picked = new Set();
  const prices = {};
  let looking = false, problem = "";
  const metals = [...new Set(offer.rows.map((r) => r.metal).filter(Boolean))];
  const waits = () => offer.rows.some((r) => picked.has(r.id) && r.metal && !prices[r.metal]);
  sheet({
    title: `Copy from ${offer.from}`, save: "Copy",
    body: () => `<p class="zakat-lead">Tick what you still have. Amounts can be changed after.</p>
      ${offer.rows.map((r) => `<label class="d-toggle zakat-copy">${badge(lineSymbol(null, r.category), r.metal === "silver" ? "#6B7FA8" : r.metal ? "#c4a35a" : "#2F7FBF", "is-small")}<span>${e(r.label)}<small>${r.metal ? `${e(r.detail)}. ${prices[r.metal] ? "Priced again with today’s price" : "Today’s price must be looked up first."}` : e(r.value)}</small></span><input type="checkbox" name="row" value="${e(r.id)}" ${picked.has(r.id) ? "checked" : ""} /></label>`).join("")}
      ${metals.some((m) => !prices[m]) ? `<button type="button" class="ghost" data-go="price" ${looking ? "disabled" : ""}>${looking ? "Looking it up…" : "Look up today’s price"}</button>` : ""}
      ${problem ? `<p class="zakat-small" role="alert">${e(problem)}</p>` : ""}`,
    read: (form) => {
      picked.clear();
      form.querySelectorAll('[name="row"]:checked').forEach((x) => picked.add(x.value));
    },
    on: (event, redraw) => {
      if (!event.target.closest?.('[data-go="price"]') || looking) return;
      [looking, problem] = [true, ""];
      event.target.closest("form").querySelector(".d-problem").textContent = "";
      redraw();
      void Promise.all(metals.map(async (metal) => { prices[metal] ||= await price(metal); }))
        .catch(() => { problem = "Could not look up today’s price. Try again in a moment."; })
        .finally(() => { looking = false; redraw(); });
    },
    submit: () => {
      if (!picked.size) throw new Error("Tick at least one.");
      if (waits()) throw new Error("Today’s price must be looked up first.");
      copy({ ids: [...picked], prices });
    },
  });
}
