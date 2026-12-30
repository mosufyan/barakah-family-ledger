/** The Export window: a designed PDF, pictures, or a spreadsheet, saved here or sent on. */
import { escapeHtml as e } from "../escapeHtml.js";
import { sheet } from "./forms.js";
import { makeDay, monthHolding, monthLength, movePeriod, partsOf } from "./day.js";
import { reportFigures, reportPage, reportPicture, reportSheets } from "./report.js";
import { daily } from "./store.js";
import { tableRows, writeTable } from "./table.js";
import { TYPES } from "./book.js";
import { makeWorkbook, XLSX } from "../workbook.js";

const FORMATS = {
  pdf: ["PDF", "Charts, budget and every transaction, ready to print"],
  short: ["Short photo", "The main figures and charts in one picture"],
  full: ["Full photo", "Every chart, category and wallet in one tall picture"],
  excel: ["Excel", "Figures on separate pages, for Excel, Numbers or Google Sheets"],
  csv: ["CSV", "One plain table that any app can read"],
};
const SPANS = { month: "This month", last: "Last month", year: "This year", all: "Everything", days: "Choose days" };

function spanOf(span, given) {
  const { book, sums } = daily;
  const here = monthHolding(sums.today, book.budget.startDay);
  const [year] = partsOf(sums.today);
  if (span === "month") return here;
  if (span === "last") return movePeriod(here, -1);
  if (span === "year") return { start: makeDay(year, 1, 1), end: makeDay(year, 12, 31) };
  if (span === "days") return given;
  const days = book.entries.map((x) => x.date);
  const last = days.reduce((most, x) => (x > most ? x : most), sums.today);
  const [y, m] = partsOf(last);
  return { start: days.reduce((least, x) => (x < least ? x : least), sums.today), end: last > sums.today ? makeDay(y, m, monthLength(y, m)) : last };
}

/** Draws the picture's shapes into a PNG. */
async function png({ svg, wide, high }) {
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try {
    const image = new Image(wide, high);
    image.src = url;
    await image.decode();
    const canvas = Object.assign(document.createElement("canvas"), { width: wide, height: high });
    canvas.getContext("2d").drawImage(image, 0, 0, wide, high);
    const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
    if (!blob) throw new Error("This browser could not draw the picture. Try the PDF.");
    return blob;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function saveFile(file) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** @param {{ member: { isOwner?: boolean }, toast: Function }} given */
export function exportForm({ member, toast }) {
  const start = spanOf("month");
  const choice = { format: "pdf", span: "month", wallets: false, list: true, from: start.start, to: daily.sums.today, details: true, kinds: new Set(Object.keys(TYPES)), only: new Set() };
  // Spreadsheets can hold some wallets or kinds only; the PDF and photos always show the whole picture.
  const table = () => ["csv", "excel"].includes(choice.format);
  const chosen = (x) => !table() || (choice.kinds.has(x.type) && (!choice.only.size || choice.only.has(x.wallet) || choice.only.has(x.to)));
  const walletsOut = () => (choice.details ? daily.book.wallets.filter((w) => !choice.only.size || choice.only.has(w.id)) : []);
  let seen = "";
  const period = () => spanOf(choice.span, { start: choice.from, end: choice.to });
  const entries = () => (period().start <= period().end ? daily.sums.entriesIn(period()).filter(chosen) : []);
  const figures = () => reportFigures(daily.book, daily.sums.rates, daily.sums.today, period(), daily.country);
  const picture = () => reportPicture(figures(), { mode: choice.format === "full" ? "full" : "short", wallets: choice.wallets });
  const name = () => (choice.span === "all" ? "everything" : figures().name.replaceAll(",", ""));

  async function make(asPage = false) {
    const [title, { format, wallets, list }] = [`Barakah Daily ${name()}`, choice];
    if (format === "csv") return new File(["\uFEFF", writeTable(daily.book, entries(), { wallets: walletsOut() })], `${title}.csv`, { type: "text/csv" });
    if (format === "excel") {
      const rows = tableRows(daily.book, entries(), { wallets: walletsOut() });
      return new File([makeWorkbook([...reportSheets(figures(), { wallets }), ["For import", rows]])], `${title}.xlsx`, { type: XLSX });
    }
    if (format === "pdf") return asPage ? new File([reportPage(figures(), { wallets, list })], `${title}.html`, { type: "text/html" }) : null;
    return new File([await png(picture())], `${title}${format === "full" ? " in full" : ""}.png`, { type: "image/png" });
  }
  const canSend = () => {
    const [end, type] = { csv: ["csv", "text/csv"], excel: ["xlsx", XLSX], short: ["png", "image/png"], full: ["png", "image/png"] }[choice.format] ?? [];
    return Boolean(end && navigator.share && navigator.canShare?.({ files: [new File(["x"], `a.${end}`, { type })] }));
  };
  const look = () => {
    if (seen) URL.revokeObjectURL(seen);
    seen = "";
    if (!entries().length) return `<p class="muted">${period().start > period().end ? "The first day is after the last." : "Nothing was added in this time. Choose another."}</p>`;
    // The PDF opens with the same figures and charts.
    const { svg, wide, high } = reportPicture(figures(), { mode: choice.format === "full" ? "full" : "short", wallets: choice.wallets });
    seen = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
    const sheets = choice.format === "excel" ? [...reportSheets(figures(), { wallets: choice.wallets }).map(([page]) => page), "For import"] : [];
    return `${sheets.length ? `<p class="muted">Pages: ${sheets.join(", ")}. Barakah can import the For import page back.</p>` : ""}${choice.format === "csv" ? `<p class="muted">Date, type, amount, currency, category, group, wallets and note${choice.details ? ", with each wallet's details first" : ""}. Barakah can import it back.</p>` : ""}
      ${["excel", "csv"].includes(choice.format) ? "" : `<div class="d-look" tabindex="0" role="group" aria-label="How it will look"><img src="${seen}" width="${wide}" height="${high}" alt="The report for ${e(name())}" /></div>`}`;
  };

  const radio = (group, id, label, hint = "") => `<label class="d-option"><input type="radio" name="${group}" value="${id}" ${choice[group] === id ? "checked" : ""} /><span><b>${label}</b>${hint ? `<small>${hint}</small>` : ""}</span></label>`;
  const toggle = (id, label) => `<label class="d-toggle"><span>${label}</span><input type="checkbox" role="switch" name="${id}" ${choice[id] ? "checked" : ""} /></label>`;
  const form = sheet({
    title: "Export", save: "Save", wide: true, ready: () => entries().length > 0,
    body: () => `
      <fieldset class="d-options"><legend>What to make</legend>${Object.entries(FORMATS).map(([id, [label, hint]]) => radio("format", id, label, hint)).join("")}</fieldset>
      <fieldset class="d-options is-short"><legend>Which time</legend>${Object.entries(SPANS).map(([id, label]) => radio("span", id, label)).join("")}</fieldset>
      ${choice.span === "days" ? `<div class="d-two"><label class="d-field"><span>From</span><input type="date" name="from" value="${choice.from}" /></label><label class="d-field"><span>To</span><input type="date" name="to" value="${choice.to}" /></label></div>` : ""}
      ${["short", "csv"].includes(choice.format) ? "" : toggle("wallets", "Include wallets, balances and net worth")}${choice.format === "pdf" ? toggle("list", "Include every transaction") : ""}
      ${table() ? `<fieldset class="d-options is-short"><legend>Which transactions</legend>${Object.entries(TYPES).map(([id, label]) => `<label class="d-option"><input type="checkbox" name="kind-${id}" ${choice.kinds.has(id) ? "checked" : ""} /><span><b>${label}</b></span></label>`).join("")}</fieldset>
      <fieldset class="d-options is-short"><legend>Which wallets</legend><label class="d-option"><input type="checkbox" name="all-wallets" ${choice.only.size ? "" : "checked"} /><span><b>All wallets</b></span></label>${daily.book.wallets.map((w) => `<label class="d-option"><input type="checkbox" name="wallet-${e(w.id)}" ${choice.only.has(w.id) ? "checked" : ""} /><span><b>${e(w.name)}</b></span></label>`).join("")}</fieldset>
      ${toggle("details", "Include each wallet's details: order, colour, icon, kind and net worth")}` : ""}
      <p>${entries().length.toLocaleString("en-US")} transaction${entries().length === 1 ? "" : "s"}</p>
      ${look()}
      ${entries().length && (canSend() || member?.isOwner) ? `<div class="d-send-on">${canSend() ? '<button type="button" data-go="send">Send to an app</button>' : ""}${member?.isOwner ? '<button type="button" data-go="lock">Share securely</button>' : ""}</div>` : ""}
      <p class="muted">Anyone you send the file to can read it. Share securely locks it for the people you name.</p>`,
    read({ elements: at }) {
      choice.format = at.format.value || choice.format;
      choice.span = at.span.value || choice.span;
      if (at.wallets) choice.wallets = at.wallets.checked;
      if (at.list) choice.list = at.list.checked;
      if (at.details) choice.details = at.details.checked;
      for (const id of Object.keys(TYPES)) if (at[`kind-${id}`]) choice.kinds[at[`kind-${id}`].checked ? "add" : "delete"](id);
      if (at.from?.value) choice.from = at.from.value;
      if (at.to?.value) choice.to = at.to.value;
    },
    async on(event, redraw) {
      const go = event.target.closest?.("[data-go]")?.dataset.go;
      const picked = event.type === "input" ? event.target.name ?? "" : "";
      if (picked === "all-wallets") choice.only.clear();
      else if (picked.startsWith("wallet-")) choice.only[event.target.checked ? "add" : "delete"](picked.slice(7));
      if (go === "send") {
        try {
          const file = await make();
          await navigator.share({ files: [file], title: file.name });
        } catch (error) {
          if (error?.name !== "AbortError") toast("Could not send it from here. Save it, then send the file.", 5000);
        }
      } else if (go === "lock") {
        const { openShareSheet } = await import("../share/ui.js");
        openShareSheet({ title: `Daily, ${name()}`, theme: document.documentElement.dataset.theme, makeFile: () => make(true) });
      } else redraw();
    },
    async submit() {
      if (choice.format === "pdf") {
        const { printReport } = await import("../pdfReport.js");
        if (!(await printReport(reportPage(figures(), choice)))) throw new Error("This browser could not open its print window. Try a photo or Excel.");
        toast("Choose Save as PDF in the print window", 5000);
      } else {
        saveFile(await make());
        toast("Saved to your downloads");
      }
    },
  });
  form.dialog.addEventListener("close", () => seen && URL.revokeObjectURL(seen));
  return form;
}
