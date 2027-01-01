/** Shows the pages of a spreadsheet as tables: values only, a few hundred rows at a time. */
import { DATA_PAGE } from "../barakahData.js";
import { escapeAttr, escapeHtml } from "../escapeHtml.js";

const AT_ONCE = 300;
const LONG = 40;

/** Without the tail a computer adds to some sums, as in 0.30000000000000004. */
const shown = (cell) => (typeof cell === "number" ? String(Number(cell.toPrecision(15))) : String(cell ?? ""));

/** @param {{ view: HTMLElement, tools: HTMLElement, name: string, sheets: [string, (string|number)[][]][] }} given */
export function showTables({ view, tools, name, sheets }) {
  const open = (at) => {
    const [title, rows] = sheets[at];
    if (title === DATA_PAGE) {
      view.innerHTML = `<p class="shared-plain">This sheet is not for reading. Barakah uses it to bring the file back in.</p>`;
      return;
    }
    const wide = rows.reduce((most, row) => Math.max(most, row.length), 0);
    if (!wide) {
      view.innerHTML = `<p class="shared-plain">This sheet is empty.</p>`;
      return;
    }
    view.innerHTML = `<div class="shared-table" tabindex="0" role="region" aria-label="${escapeAttr(sheets.length > 1 ? `${name}, ${title}` : name)}"><table><tbody></tbody></table></div>
      <button type="button" class="shared-more" data-more hidden>Show more rows</button>`;
    const body = view.querySelector("tbody");
    const more = view.querySelector("[data-more]");
    let done = 0;
    const add = () => {
      for (const row of rows.slice(done, done + AT_ONCE)) {
        const line = body.insertRow();
        for (let n = 0; n < wide; n += 1) {
          const cell = line.insertCell();
          cell.textContent = shown(row[n]);
          if (typeof row[n] === "number") cell.className = "is-number";
          else if (cell.textContent.length > LONG) cell.className = "is-long";
        }
      }
      done += AT_ONCE;
      more.hidden = done >= rows.length;
    };
    more.addEventListener("click", add);
    add();
  };
  if (sheets.length > 1) {
    tools.innerHTML = `<label class="shared-sheet"><span>Sheet</span><select>${sheets.map(([title], at) => `<option value="${at}">${escapeHtml(title)}</option>`).join("")}</select></label>`;
    tools.querySelector("select").addEventListener("change", (event) => open(Number(event.target.value)));
  }
  open(0);
}
