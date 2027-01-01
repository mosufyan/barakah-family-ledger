/** What Daily's Import asks for: which file, how, and what every column means. The iPhone shows the same words. */
import { escapeHtml as e } from "../escapeHtml.js";
import { IMPORT_COLUMNS, SAMPLE } from "./table.js";
import { badge } from "./views.js";

const STEPS = [
  ["export", "#3D7A9A", "Export from Barakah", "Open Daily tools, then Export. Choose CSV or Excel, and Everything."],
  ["doc.text.fill", "#DDA033", "Choose that file here", "Leave its column names as they are. A file from another app, a bank or a spreadsheet works too."],
  ["check", "#2FB79A", "Check, then import", "You see what will be added first. Nothing is saved until you press Import."],
];

const steps = STEPS.map(([picture, color, title, words], i) => `<li class="d-row is-tall">${badge(picture, color)}<span class="d-row-words"><strong>${i + 1}. ${title}</strong><small>${words}</small></span></li>`).join("");
const columns = IMPORT_COLUMNS.map(([name, need, words, example, picture, color]) => `<li class="d-row is-tall">${badge(picture, color, "is-small")}<span class="d-row-words"><strong>${e(name)}${need ? ` <em class="d-need${need === "Needed" ? " is-must" : ""}">${e(need)}</em>` : ""}</strong><small>${e(words)}</small><small>Example: <code>${e(example)}</code></small></span></li>`).join("");

export const IMPORT_GUIDE = `<h3>The best file is Barakah's own</h3>
  <p class="muted">A CSV or Excel file from Barakah's Export comes back with every transaction, wallet, category and colour, and importing it twice adds nothing twice.</p>
  <ol class="d-rows d-plain">${steps}</ol>`;

export const IMPORT_MORE = `<details class="d-guide"><summary>Every column, and what it means</summary>
    <p class="muted">Only Date and Amount are needed. The first row holds the names, in any order, and each row after it is one transaction.</p>
    <ul class="d-rows d-plain">${columns}</ul>
  </details>
  <button type="button" class="d-link" data-go="sample">Download a sample file</button>
  <details class="d-guide"><summary>What a file does not hold</summary>
    <p class="muted">A PDF or a photo is for reading only and can't be imported. Repeating transactions, your budget, settings and receipt photos are not in a CSV or Excel file from Daily. To keep the first three, use Export everything in Reports and backup.</p>
  </details>`;

export function saveSample() {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob(["\uFEFF", SAMPLE], { type: "text/csv" }));
  link.download = "barakah-import-sample.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}
