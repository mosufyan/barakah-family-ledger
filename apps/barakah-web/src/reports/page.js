/** Reports and backup: what to make, then everything else to export, and import. The same page as the iPhone's. */
import { badge } from "../daily/views.js";
import { icon } from "../daily/icons.js";
import { applyDataCss } from "../domCss.js";
import { MONEY } from "../countries.js";
import { PDF_ACCENTS, PDF_DENSITY_OPTIONS, PDF_PRESETS, PDF_SECTION_KEYS } from "../pdfReport.js";
import { makeYear } from "./files.js";
import { openFinished } from "./finished.js";
import { keepTiles, part, pick, tiles, turn } from "./parts.js";

const FORMATS = [
  ["pdf", "PDF report", "To print or keep", "doc", "#E0664C"],
  ["excel", "Excel", "A workbook", "table", "#2FB79A"],
  ["csv", "CSV", "For other apps", "list", "#3D7A9A"],
  ["picture", "Picture", "To share", "photo", "#8C6BB8"],
  ["full", "Full picture", "With every total", "photos", "#C75F93"],
];
const MAKES = { pdf: "the PDF", excel: "the Excel file", csv: "the CSV file", picture: "the picture", full: "the picture" };
const SECURE = { pdf: "Report", excel: "Excel file", csv: "CSV file", picture: "Picture", full: "Picture" };
const SCOPES = [["latest", "One year"], ["all", "All years"], ["range", "From one to another"], ["compare", "Compare two"]];
const ACCENTS = [["teal", "Teal"], ["coral", "Coral"], ["gold", "Gold"], ["slate", "Slate"]];
/** These change which rows there are; the rest keep their own row. */
const REDRAW = ["format", "scope", "preset"];

/** What was chosen, kept while the page behind is drawn again. Another person or year starts afresh. */
let choice = null;
let chosenFor = "";

/** The ready-made report the switches add up to now, if any. */
const presetNow = () => Object.keys(PDF_PRESETS).find((id) => PDF_PRESETS[id].density === choice.density && PDF_SECTION_KEYS.every(([key]) => PDF_PRESETS[id].sections[key] === choice.sections[key])) ?? "";

const moreRow = (action, picture, color, words) => `<button type="button" class="d-row is-tall" data-action="${action}">${badge(picture, color)}<span class="d-row-words"><strong>${words}</strong></span>${icon("right")}</button>`;

function moreHtml({ member, canEdit }) {
  const daily = member ? " and your own Daily" : "";
  return part(canEdit ? "More to export, and import" : "More to export", `${canEdit ? moreRow("backup", "lock.fill", "#DDA033", "Export everything") : ""}${member ? moreRow("export-daily", "calendar", "#2FB79A", "Daily") : ""}
    ${canEdit ? `<label class="d-row is-tall r-file">${badge("import", "#3D7A9A")}<span class="d-row-words"><strong>Import a file</strong></span>${icon("right")}<input type="file" accept=".xlsx,.json,.csv,.tsv,.txt,application/json,text/csv,text/plain,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" data-action="restore" /></label>` : ""}`,
  canEdit ? `Everything is every year${daily}, as a locked Excel file at first. Import brings back any file Barakah makes, and you tick what comes in.`
    : `You can export reports${daily}. Exporting everything and importing are for the owner and editors.`);
}

function pageHtml(o) {
  const c = choice;
  const pdf = c.format === "pdf";
  const years = o.years.map((y) => [y, y]);
  const preset = presetNow();
  return `${tiles(FORMATS, c.format)}${moreHtml(o)}
    ${part("", `${pdf ? "" : pick("year", "Year", years, c.year)}
      ${["csv", "excel"].includes(c.format) ? "" : pick("currency", "Currency", o.currencies.map((code) => [code, { USD: "Dollars", INR: "Rupees" }[code] ?? MONEY.get(code).name]), c.currency)}
      ${pdf ? pick("scope", "Years", SCOPES, c.scope) : ""}
      ${pdf && c.scope === "latest" ? pick("year", "Year", years, c.year) : ""}
      ${pdf && ["range", "compare"].includes(c.scope) ? `${pick("from", c.scope === "range" ? "From" : "First year", years, c.from)}${pick("to", c.scope === "range" ? "To" : "Second year", years, c.to)}` : ""}`)}
    ${pdf ? `${part("What's in it", `${pick("preset", "Choose a ready-made report", [...(preset ? [] : [["", "My own choice"]]), ...Object.entries(PDF_PRESETS).map(([id, x]) => [id, x.label])], preset)}${PDF_SECTION_KEYS.map(([id, name]) => turn(`part-${id}`, name, c.sections[id])).join("")}`)}
      ${part("Look", `${pick("theme", "Paper", [["light", "Light"], ["dark", "Dark"]], c.theme)}${pick("accent", "Colour", ACCENTS, c.accent, PDF_ACCENTS[c.accent].accent)}${pick("density", "Spacing", PDF_DENSITY_OPTIONS, c.density)}`)}` : ""}
    <div class="r-make"><p class="d-problem" role="alert"></p><button type="button" class="primary" data-reports-make>Make ${MAKES[c.format]}</button></div>`;
}

/**
 * @param {HTMLElement} root
 * @param {{ state: () => object, years: string[], year: string, currencies: string[], currency: string, theme: string, member: object|null, canEdit: boolean }} o
 *   `state` gives the ledger with its totals up to date.
 */
export function mountReports(root, o) {
  const now = `${o.member?.id ?? ""} ${o.year}`;
  if (!choice || chosenFor !== now) {
    chosenFor = now;
    choice = { format: "pdf", currency: o.currency, scope: "latest", year: o.year, from: o.years.at(-1), to: o.year, theme: o.theme, accent: "teal", density: "executive", sections: { ...PDF_PRESETS.full.sections } };
  }
  // A year or currency that went away meanwhile.
  for (const key of ["year", "from", "to"]) if (!o.years.includes(choice[key])) choice[key] = o.year;
  if (!o.currencies.includes(choice.currency)) choice.currency = o.currency;
  let busy = false;

  const draw = () => keepTiles(root, () => {
    const at = root.contains(document.activeElement) ? document.activeElement : null;
    const back = at?.name ? `[name="${at.name}"]${at.type === "radio" ? ":checked" : ""}` : "";
    root.innerHTML = pageHtml(o);
    applyDataCss(root);
    if (back) root.querySelector(back)?.focus({ preventScroll: true });
  });

  root.oninput = ({ target }) => {
    const { name, value, checked } = target;
    if (!name) return;
    if (name === "preset") Object.assign(choice, { density: PDF_PRESETS[value].density, sections: { ...PDF_PRESETS[value].sections } });
    else if (name.startsWith("part-")) {
      // A report with nothing in it is not a report, so the last part stays on.
      if (!checked && Object.values(choice.sections).filter(Boolean).length === 1) return void (target.checked = true);
      choice.sections[name.slice(5)] = checked;
    } else choice[name] = value;
    if (REDRAW.includes(name) || name === "accent" || name === "density" || name.startsWith("part-")) draw();
  };
  root.onclick = async ({ target }) => {
    const button = target.closest("[data-reports-make]");
    if (!button || busy) return;
    const problem = root.querySelector(".r-make .d-problem");
    const words = button.textContent;
    busy = true;
    problem.textContent = "";
    button.textContent = "Making it…";
    button.setAttribute("aria-busy", "true");
    try {
      // One frame first, so the button says so before the work starts.
      await new Promise((done) => setTimeout(done, 20));
      const made = await makeYear(o.state(), choice);
      openFinished({ ...made, owner: Boolean(o.member?.isOwner), secureTitle: `${SECURE[choice.format]} ${made.name.replace("Barakah ", "")}` });
    } catch (error) {
      problem.textContent = error?.message || "The file could not be made. Try again.";
    } finally {
      busy = false;
      button.textContent = words;
      button.removeAttribute("aria-busy");
    }
  };
  draw();
}
