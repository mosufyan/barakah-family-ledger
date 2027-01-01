/** Daily's Export: a designed PDF, a picture or a spreadsheet. The same page as the iPhone's. */
import { sheet } from "./forms.js";
import { makeDay, monthHolding, monthLength, movePeriod, partsOf } from "./day.js";
import { reportFigures, reportPage, reportPicture, reportSheets } from "./report.js";
import { daily } from "./store.js";
import { tableRows, writeTable } from "./table.js";
import { TYPES } from "./book.js";
import { openFinished } from "../reports/finished.js";
import { keepTiles, part, pick, tiles, turn } from "../reports/parts.js";
import { makeWorkbook, XLSX } from "../workbook.js";

const FORMATS = [
  ["pdf", "PDF", "Charts and every transaction", "doc", "#E0664C"],
  ["short", "Short photo", "The main figures and charts", "photo", "#8C6BB8"],
  ["full", "Full photo", "Every chart in one tall picture", "photos", "#C75F93"],
  ["excel", "Excel", "Figures on separate pages", "table", "#2FB79A"],
  ["csv", "CSV", "One plain table for any app", "list", "#3D7A9A"],
];
const NOUNS = { pdf: "PDF", short: "photo", full: "photo", excel: "Excel file", csv: "CSV file" };
/** What can go in a report, and the files it can be in. Wallets and net worth wait to be asked for. */
const PARTS = {
  rates: ["Rates and giving", ["pdf", "short", "full", "excel"]],
  countries: ["Each country", ["pdf", "full", "excel"]],
  budget: ["Budget", ["pdf", "full", "excel"]],
  list: ["Transactions", ["pdf", "excel"]],
  wallets: ["Wallets and balances", ["pdf", "full", "excel"]],
  worth: ["Net worth", ["pdf", "full", "excel"]],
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

/** @param {{ member: { isOwner?: boolean } }} given */
export function exportForm({ member }) {
  const today = daily.sums.today;
  const [thisYear, thisMonth] = partsOf(today);
  const choice = { format: "pdf", span: "month", rates: true, countries: true, budget: true, wallets: false, worth: false, list: true, from: makeDay(thisYear, thisMonth, 1), to: today, details: true, kinds: new Set(Object.keys(TYPES)), only: new Set() };
  const table = () => ["csv", "excel"].includes(choice.format);
  const mine = (x) => !choice.only.size || choice.only.has(x.wallet) || choice.only.has(x.to);
  // The kinds are for a list of transactions; the figures and charts always count every kind.
  const lists = () => table() || (choice.format === "pdf" && choice.list);
  const chosen = (x) => mine(x) && (!lists() || choice.kinds.has(x.type));
  const shown = () => Object.fromEntries([...Object.entries(PARTS).map(([id, [, formats]]) => [id, choice[id] && formats.includes(choice.format)]), ["kinds", [...choice.kinds]]]);
  const walletsOut = () => (choice.details ? daily.sums.book.wallets.filter((w) => !choice.only.size || choice.only.has(w.id)) : []);
  // A wallet's row says what was in it as the first day began, so a file of one month brings the right balance back.
  const rowsOf = () => ({ wallets: walletsOut(), now: daily.sums.today, from: period().start, rates: daily.sums.rates });
  const whole = () => choice.span === "all" && choice.details && !choice.only.size && choice.kinds.size === Object.keys(TYPES).length && !daily.sums.country;
  const period = () => spanOf(choice.span, { start: choice.from, end: choice.to });
  const entries = () => (period().start <= period().end ? daily.sums.entriesIn(period()).filter(chosen) : []);
  const figures = () => reportFigures(daily.book, daily.sums.rates, daily.sums.today, period(), daily.country, { only: [...choice.only] });
  const picture = () => reportPicture(figures(), { mode: choice.format === "short" ? "short" : "full", ...shown() });
  const name = () => (choice.span === "all" ? "everything" : figures().name.replaceAll(",", ""));

  async function make() {
    const [title, { format }] = [`Barakah Daily ${name()}`, choice];
    const made = { name: title, owner: Boolean(member?.isOwner), secureTitle: `Daily, ${name()}` };
    if (format === "csv") return { ...made, sheets: [["Transactions", tableRows(daily.book, entries(), rowsOf())]], file: new File(["\uFEFF", writeTable(daily.book, entries(), rowsOf())], `${title}.csv`, { type: "text/csv" }) };
    if (format === "excel") {
      const sheets = [...reportSheets(figures(), shown()), ["For import", tableRows(daily.book, entries(), rowsOf())]];
      return { ...made, sheets, note: "The For import page is the one Barakah reads back.", file: new File([makeWorkbook(sheets)], `${title}.xlsx`, { type: XLSX }) };
    }
    if (format === "pdf") {
      const html = reportPage(figures(), shown());
      return { ...made, html, file: new File([html], `${title}.html`, { type: "text/html" }) };
    }
    return { ...made, file: new File([await png(picture())], `${title}${format === "full" ? " in full" : ""}.png`, { type: "image/png" }) };
  }
  const counted = () => {
    const count = entries().length;
    if (period().start > period().end) return "The first day is after the last.";
    return !count ? "Nothing was added in this time. Choose another." : count === 1 ? "1 transaction" : `${count.toLocaleString("en-US")} transactions`;
  };
  const day = (id, label) => `<label class="d-field"><span>${label}</span><input type="date" name="${id}" value="${choice[id]}" /></label>`;
  const form = sheet({
    title: "Export", wide: true, foot: () => `Make the ${NOUNS[choice.format]}`, ready: () => entries().length > 0,
    body: () => `${tiles(FORMATS, choice.format)}
      ${part("", `${pick("span", "Time", Object.entries(SPANS), choice.span)}${choice.span === "days" ? `${day("from", "From")}${day("to", "To")}` : ""}`, counted())}
      ${choice.format === "csv" ? "" : part("What to include", Object.entries(PARTS).filter(([, [, formats]]) => formats.includes(choice.format)).map(([id, [label]]) => turn(id, label, choice[id])).join(""))}
      ${lists() ? part("Which transactions", Object.entries(TYPES).map(([id, label]) => turn(`kind-${id}`, label, choice.kinds.has(id))).join("")) : ""}
      ${part("Which wallets", `${turn("all-wallets", "All wallets", !choice.only.size)}${daily.sums.book.wallets.map((w) => turn(`wallet-${w.id}`, w.name, choice.only.has(w.id))).join("")}`)}
      ${table() ? part("", turn("details", "Wallet and category details", choice.details), whole() ? "This file holds all your transactions, wallets and categories. Import brings them back just the same." : "Import brings this file back too. To move all of Daily, choose Everything, with every kind, every wallet and their details.")
        : part("", "", "For reading only. To bring transactions back into Barakah, choose Excel or CSV.")}`,
    read({ elements: at }) {
      choice.format = at.format.value || choice.format;
      choice.span = at.span.value || choice.span;
      for (const id of Object.keys(PARTS)) if (at[id]) choice[id] = at[id].checked;
      if (at.details) choice.details = at.details.checked;
      for (const id of Object.keys(TYPES)) if (at[`kind-${id}`]) choice.kinds[at[`kind-${id}`].checked ? "add" : "delete"](id);
      if (at.from?.value) choice.from = at.from.value;
      if (at.to?.value) choice.to = at.to.value;
    },
    on(event, redraw) {
      if (event.type !== "input") return;
      const picked = event.target.name ?? "";
      if (picked === "all-wallets") choice.only.clear();
      else if (picked.startsWith("wallet-")) choice.only[event.target.checked ? "add" : "delete"](picked.slice(7));
      keepTiles(form.dialog, redraw);
    },
    submit: async () => void openFinished(await make()),
  });
  return form;
}
