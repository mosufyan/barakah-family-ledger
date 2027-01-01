/** The page that shows an opened file, and saves it. Everything here happens on this device. */
import "./file.css";
import { icon } from "../daily/icons.js";
import { applyDataCss } from "../domCss.js";
import { escapeAttr, escapeHtml } from "../escapeHtml.js";
import { isLocked } from "../officeLock.js";
import { loadReportIntoFrame } from "../pdfReport.js";
import { readWorkbook } from "../readWorkbook.js";
import { SAID, insideApp, saveFile } from "../saveFile.js";
import { noticeHtml, wireNotice } from "../saveNotice.js";
import { showTables } from "./table.js";

/** Only these are given back as what they say they are; anything else is a plain download. */
const KINDS = {
  "application/pdf": { show: "pdf", icon: "doc.text.fill", color: "#E0664C" },
  "image/png": { show: "picture", icon: "camera.fill", color: "#8C6BB8" },
  "image/jpeg": { show: "picture", icon: "camera.fill", color: "#8C6BB8" },
  "text/csv": { show: "table", icon: "list", color: "#3D7A9A" },
  "text/html": { show: "report", icon: "chart.pie.fill", color: "#DDA033" },
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { show: "sheet", icon: "grid", color: "#2FA08A" },
};
const OTHER = { show: "", icon: "doc.text.fill", color: "#4F8FBF" };

/** A reason in plain words, for the person. */
const plain = (words) => Object.assign(new Error(words), { plain: true });
const sizeOf = (bytes) => (bytes < 1_000_000 ? `${Math.max(1, Math.round(bytes / 1000))} KB` : `${(bytes / 1_000_000).toFixed(1)} MB`);

/** Rows and cells of a CSV file, with quoted cells. */
function rowsOf(text) {
  const rows = [[""]];
  let quoted = false;
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i++) {
    const c = text[i];
    const row = rows.at(-1);
    if (quoted && c === '"' && text[i + 1] === '"') row[row.length - 1] += text[++i];
    else if (c === '"') quoted = !quoted;
    else if (c === "," && !quoted) row.push("");
    else if (c === "\n" && !quoted) rows.push([""]);
    else if (c !== "\r" || quoted) row[row.length - 1] += c;
  }
  return rows.filter((row) => row.some(Boolean));
}

/** A PDF's own password is asked for here and used only here. */
function askPassword(view, wrong) {
  return new Promise((done) => {
    view.innerHTML = `<form class="shared-ask" novalidate><p>This PDF has its own password. Ask the person who shared it if you do not have it.</p>
      <div class="field"><label for="pdf-password">Password for this PDF</label><input id="pdf-password" type="password" autocomplete="off" /></div>
      <p class="secure-share-problem" role="alert">${wrong ? "That password does not open this PDF." : ""}</p><button type="submit" class="primary">Show the PDF</button></form>`;
    view.querySelector("input").focus();
    view.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      // The page's own forms are heard higher up, and this is not one of them.
      event.stopPropagation();
      const { value } = view.querySelector("input");
      waiting(view);
      done(value);
    });
  });
}

const waiting = (view) => {
  view.innerHTML = `<div class="shared-wait" role="status"><span class="fl-loading-ring" aria-hidden="true"></span><p>Getting the file ready…</p></div>`;
};

/** Each one ends only when the file is on the screen. */
const SHOW = {
  async pdf({ view, tools, file }) {
    const { showPdf } = await import("./pdf.js");
    await showPdf({ view, tools, data: file.data, name: file.name, askPassword: (wrong) => askPassword(view, wrong) }).catch((error) => {
      throw error?.name === "InvalidPDFException" ? plain("This PDF is damaged, so it cannot be shown. Ask for it to be sent again.") : error;
    });
  },
  async picture({ view, file, blob }) {
    const image = new Image();
    image.alt = file.name;
    image.src = URL.createObjectURL(blob);
    await image.decode().catch(() => { throw plain("This picture is damaged, so it cannot be shown. Ask for it to be sent again."); });
    view.replaceChildren(image);
  },
  async report({ view, file }) {
    const frame = document.createElement("iframe");
    frame.title = file.name;
    frame.setAttribute("sandbox", "allow-same-origin allow-modals");
    view.replaceChildren(frame);
    if (!(await loadReportIntoFrame(frame, new TextDecoder().decode(file.data)))) throw new Error("The report did not load");
  },
  table({ view, tools, file }) {
    showTables({ view, tools, name: file.name, sheets: [[file.name, rowsOf(new TextDecoder().decode(file.data))]] });
  },
  sheet({ view, tools, file }) {
    if (isLocked(file.data)) throw plain("This Excel file has a password or is an old kind, so it cannot be shown here. Save it, then open it in Excel, Numbers or Google Sheets.");
    let sheets;
    try {
      sheets = readWorkbook(file.data);
    } catch {
      throw plain("This Excel file cannot be shown here. Save it, then open it in Excel, Numbers or Google Sheets.");
    }
    showTables({ view, tools, name: file.name, sheets });
  },
};

/**
 * @param {HTMLElement} card where it goes
 * @param {{ name: string, type: string, data: Uint8Array }} file
 * @param {() => string} link makes the whole link again, only for "Copy link"
 */
export async function showFile(card, file, link) {
  const kind = KINDS[file.type] ?? OTHER;
  const name = file.name.replace(/[/\\]/g, "-");
  const blob = new Blob([file.data], { type: kind === OTHER ? "application/octet-stream" : file.type });
  // A browser inside another app has no print window, so the report itself is saved there.
  const print = kind.show === "report" && !insideApp();
  const label = print ? "Print or save as PDF" : "Save the file";
  card.innerHTML = `<div class="shared-name"><span class="d-badge is-large" data-css="--tint:${kind.color}">${icon(kind.icon)}</span>
      <div><h1 tabindex="-1">${escapeHtml(file.name)}</h1><p class="muted">Only on this device. Closing this page removes it.</p></div></div>
    <div class="shared-bar"><div class="shared-tools"><span>${sizeOf(file.data.length)}</span></div>
      <button type="button" class="primary" data-shared-save ${print ? `aria-label="${escapeAttr(label)}, at the top"` : ""}>${print ? "Print" : "Save"}</button>
      <div class="shared-said" data-shared-said role="status"></div></div>
    <div class="shared-view"></div>
    <div class="shared-end"><h2>Do you want to save this file?</h2><button type="button" class="primary" data-shared-save>${label}</button></div>`;
  applyDataCss(card);
  card.querySelector("h1").focus();
  const view = card.querySelector(".shared-view");
  const tools = card.querySelector(".shared-tools");
  const said = card.querySelector("[data-shared-said]");

  const save = async () => {
    if (print) return void view.querySelector("iframe")?.contentWindow.print();
    said.textContent = "";
    const how = await saveFile(blob, name);
    if (how === "blocked" || how === "tap") {
      said.innerHTML = `<div class="save-notice">${noticeHtml({ again: true })}</div>`;
      wireNotice(said, link);
    } else said.textContent = SAID[how] || "";
  };
  for (const button of card.querySelectorAll("[data-shared-save]")) button.addEventListener("click", save);

  const show = async () => {
    waiting(view);
    try {
      if (!kind.show) throw plain("Barakah cannot show this kind of file. Save it, then open it on your device.");
      await SHOW[kind.show]({ view, tools, file, blob });
    } catch (error) {
      view.innerHTML = `<div class="shared-wait" role="alert"><span class="d-badge is-large" data-css="--tint:#DDA033">${icon("alert")}</span>
        <p><strong>${escapeHtml(file.name)}, ${sizeOf(file.data.length)}</strong></p>
        <p>${escapeHtml(error?.plain ? error.message : "This file could not be shown. Check your connection and try again, or save it and open it on your device.")}</p>
        ${error?.plain ? "" : '<button type="button" data-shared-retry>Try again</button>'}</div>`;
      applyDataCss(view);
      view.querySelector("[data-shared-retry]")?.addEventListener("click", show);
    }
  };
  await show();
}
