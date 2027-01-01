/** Makes a year's files. Each one is the same file whichever screen asks for it. */
import { buildCsvExport, buildExcelSheets } from "../exportFormats.js";
import { buildPdfHtml, drawShareCard } from "../report.js";
import { makeWorkbook, XLSX } from "../workbook.js";

export { printReport } from "../pdfReport.js";

/** What a PDF covers, in words: "2026", "All years", "2024 to 2026" or "2024 and 2026". */
export function yearsName({ scope, year, from, to }) {
  if (scope === "all") return "All years";
  if (scope !== "range" && scope !== "compare") return String(year);
  const [first, last] = [from, to].map(String).sort();
  return `${first} ${scope === "range" ? "to" : "and"} ${last}`;
}

async function picture(state, { year, format, currency }) {
  if (document.fonts?.ready) await document.fonts.ready;
  const mode = format === "full" ? "full" : "summary";
  const canvas = document.createElement("canvas");
  drawShareCard(canvas, state, year, mode, currency);
  // PNG keeps the card's small labels sharp.
  const blob = await new Promise((done) => canvas.toBlob(done, "image/png"));
  if (!blob) throw new Error("The picture could not be made.");
  return new File([blob], `barakah-${state.years[year].label}-${mode}-${currency.toLowerCase()}.png`, { type: "image/png" });
}

/**
 * @param {object} state the ledger
 * @param {{ format: "pdf"|"excel"|"csv"|"picture"|"full", year: string, currency: string, scope?: string, from?: string, to?: string,
 *   theme?: string, density?: string, accent?: string, sections?: Record<string, boolean> }} choice
 * @returns {Promise<{ name: string, file: File, html?: string, sheets?: [string, any[][]][] }>} a PDF comes as its page, which the print window turns into the PDF
 */
export async function makeYear(state, choice) {
  const { format, year } = choice;
  const { label } = state.years[year];
  const name = `Barakah ${format === "pdf" ? yearsName({ ...choice, year: label }) : label}`;
  if (format === "csv" || format === "excel") {
    const pages = buildExcelSheets(state, year);
    // The last page is for Barakah to read back, not for people.
    const sheets = pages.slice(0, -1);
    const file = format === "csv"
      ? new File([buildCsvExport(state, year)], `barakah-${label}.csv`, { type: "text/csv" })
      : new File([makeWorkbook(pages)], `barakah-${label}.xlsx`, { type: XLSX });
    return { name, file, sheets };
  }
  if (format !== "pdf") return { name, file: await picture(state, choice) };
  const { currency, scope = "latest", from, to, theme, density, accent, sections } = choice;
  const html = buildPdfHtml(state, { currency, scope, yearId: year, fromYear: from, toYear: to, yearA: from, yearB: to, theme, density, accent, sections });
  return { name, html, file: new File([html], `${name}.html`, { type: "text/html" }) };
}
