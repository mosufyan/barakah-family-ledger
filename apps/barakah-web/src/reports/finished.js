/** A finished file: a look at it first, then the ways to keep it or send it on. Like the iPhone's. */
import { icon } from "../daily/icons.js";
import { escapeHtml as e } from "../escapeHtml.js";
import { sheetsPreviewHtml } from "../exportFormats.js";
import { openDialog, steps } from "../formSteps.js";
import { loadReportIntoFrame, printReport } from "../pdfReport.js";
import { giveFile } from "../saveFile.js";
import "./reports.css";

const way = (name, picture, words, hint, kind = "") => `<button type="button" class="r-way ${kind}" data-way="${name}"><span>${icon(picture)}<b data-way-words>${words}</b></span>${hint ? `<small>${hint}</small>` : ""}</button>`;

/** Not every browser passes files on, and some refuse certain kinds. */
const canSend = (file) => Boolean(navigator.share && navigator.canShare?.({ files: [file] }));

/**
 * @param {{ name: string, file: File, html?: string, sheets?: [string, any[][]][], note?: string, owner?: boolean, secureTitle: string }} made
 *   `html` is a PDF's page: it is printed or saved as a PDF from the browser's own print window, so only the locked copy is a file.
 */
export function openFinished({ name, file, html = "", sheets = null, note = "", owner = false, secureTitle }) {
  const url = file.type.startsWith("image/") ? URL.createObjectURL(file) : "";
  const look = html ? `<iframe class="r-paper" title="Preview of ${e(name)}" sandbox="allow-same-origin" referrerpolicy="no-referrer"></iframe>`
    : url ? `<div class="r-look" tabindex="0" role="group" aria-label="Preview"><img alt="${e(name)}" /></div>`
      : `<div class="r-look is-sheet">${sheetsPreviewHtml(sheets ?? [])}</div>`;
  const dialog = openDialog(name, `<div class="d-form r-finished"><header><span></span><h2>${e(name)}</h2><button type="button" class="d-link" data-share-cancel>Done</button></header>
    <div class="d-form-body">${look}
      ${html ? "" : `<p class="r-note is-middle">${e(file.name)}</p>`}${note ? `<p class="r-note is-middle">${note}</p>` : ""}
      <p class="r-note is-middle">This holds your family's figures. Check who you are sending it to.</p>
      <p class="r-said" role="status"></p><p class="d-problem" role="alert" data-share-problem></p></div>
    <footer class="r-make">${html ? way("print", "doc", "Print or save as PDF", "", "primary") : way("save", "import", "Download", "", "primary")}
      ${!html && canSend(file) ? way("send", "export", "Share with an app", "WhatsApp, Messages or any app that takes files") : ""}
      ${owner ? way("lock", "lock.fill", "Share securely", "Locked, by email address, with a code to open it") : ""}</footer></div>`, "daily-sheet is-wide");
  if (url) dialog.querySelector("img").src = url;
  dialog.addEventListener("close", () => url && URL.revokeObjectURL(url));
  if (html) void loadReportIntoFrame(dialog.querySelector("iframe"), html);
  dialog.querySelector("[data-way]").focus();
  const said = (words) => (dialog.querySelector(".r-said").textContent = words);
  const run = steps(dialog);
  dialog.addEventListener("click", (event) => {
    const button = event.target.closest("[data-way]");
    if (!button) return;
    said("");
    const words = button.querySelector("[data-way-words]");
    if (button.dataset.way === "save") {
      void giveFile(file, file.name, file.type).then(said);
    } else if (button.dataset.way === "print") {
      void run(words, "Opening…", async () => {
        if (!(await printReport(html))) throw new Error("This browser could not open its print window. Try Excel or a picture.");
        said("Choose Save as PDF in the print window");
      });
    } else if (button.dataset.way === "send") {
      // Straight from the press: browsers open the share window only then.
      navigator.share({ files: [file], title: file.name }).catch((error) => {
        if (error?.name !== "AbortError") dialog.querySelector("[data-share-problem]").textContent = "Could not share. Download it and send it from there.";
      });
    } else {
      void run(words, "Opening…", async () => {
        const { openShareSheet } = await import("../share/ui.js");
        openShareSheet({ title: secureTitle, theme: document.documentElement.dataset.theme, makeFile: async () => file });
      });
    }
  });
  return dialog;
}
