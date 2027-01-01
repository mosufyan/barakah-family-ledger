/**
 * "Everything in Barakah": one file with every year and the person's own Daily, and the Import that
 * brings back any file Barakah makes. A locked Excel file is the usual choice: Excel, Numbers and
 * Google Sheets open it with the password, and so does Barakah.
 */
import { cloudDaily, cloudRates, cloudSaveDaily } from "../cloud.js";
import { BACKUP_PASSWORD_LENGTH, lockBackup } from "../backupLock.js";
import { bringYears, importPlan, readData } from "../barakahData.js";
import { freshBook, justAsItIs } from "../daily/book.js";
import { confirmDaily } from "../daily/forms.js";
import { importInto, readImport, tableRows } from "../daily/table.js";
import { escapeHtml } from "../escapeHtml.js";
import { buildWholeSheets } from "../exportFormats.js";
import { openDialog, steps } from "../formSteps.js";
import { webCipher } from "../officeCipher.js";
import { isLocked, lockWorkbook, openWorkbook } from "../officeLock.js";
import { pageAsCsv, readWorkbook } from "../readWorkbook.js";
import { giveFile } from "../saveFile.js";
import { XLSX, makeWorkbook } from "../workbook.js";

const PROBLEM = `<p class="secure-share-problem" role="alert" data-share-problem></p>`;
const head = (title, text) => `<header><div><h2>${title}</h2><p class="muted">${text}</p></div>
  <button type="button" class="ghost" data-share-cancel aria-label="Close">✕</button></header>`;
const today = () => new Date().toLocaleDateString("en-CA");
/** Bigger than any Barakah file; stops a wrong choice before it is read. */
export const IMPORT_MOST = 32_000_000;
/** "2024", "2024 and 2025" or "2024, 2025 and 2026". */
const listed = (names) => new Intl.ListFormat("en-GB", { type: "conjunction" }).format(names);
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString("en-US")} ${n === 1 ? one : many}`;

/** The workbook for everything: every year, this person's Daily, and the page Barakah reads back. */
export function wholeWorkbook(state, book) {
  const rows = book ? tableRows(book, book.entries, { wallets: book.wallets }) : [];
  return makeWorkbook(buildWholeSheets(state, { book, rows }));
}

/**
 * Saves everything as one file. Locked Excel is chosen first.
 * @param {{ state: object, signedIn: boolean, done: () => void }} o
 */
export function saveEverything({ state, signedIn, done }) {
  const dialog = openDialog("Export everything", `<form class="secure-share-form" novalidate>${head("Export everything", signedIn ? "Every year and your own Daily, in one file. Receipt photos are not in it: they stay with your account." : "Every year, in one file.")}
    <fieldset class="secure-share-how"><legend>Kind of file</legend>
      <label><input type="radio" name="kind" value="locked-excel" checked /><span><strong>Locked Excel</strong><small>Opens in Excel, Numbers or Google Sheets with the password. Barakah can bring it back.</small></span></label>
      <label><input type="radio" name="kind" value="backup" /><span><strong>Locked Barakah file</strong><small>Opens only in Barakah. The strongest lock.</small></span></label>
      <label><input type="radio" name="kind" value="excel" /><span><strong>Excel, not locked</strong><small>Anyone who gets the file can read every amount in it.</small></span></label>
    </fieldset>
    <div data-password>
      <div class="field"><label for="whole-password">Password for this file</label><input id="whole-password" type="password" autocomplete="new-password" aria-describedby="whole-help" />
        <p class="muted" id="whole-help">At least ${BACKUP_PASSWORD_LENGTH} characters. Nobody can open the file without it, and we cannot recover it.</p></div>
      <div class="field"><label for="whole-again">The same password again</label><input id="whole-again" type="password" autocomplete="new-password" /></div>
    </div>
    ${PROBLEM}<footer><button type="button" class="ghost" data-share-cancel>Cancel</button><button type="submit" class="primary">Export</button></footer></form>`);
  const form = dialog.querySelector("form");
  const kind = () => form.querySelector('[name="kind"]:checked').value;
  form.addEventListener("change", () => {
    form.querySelector("[data-password]").hidden = kind() === "excel";
  });
  const run = steps(dialog);
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const chosen = kind();
    void run(form.querySelector('[type="submit"]'), chosen === "excel" ? "Making…" : "Locking…", async () => {
      const password = form.querySelector("#whole-password").value;
      if (chosen !== "excel") {
        if (password.length < BACKUP_PASSWORD_LENGTH) throw new Error(`Use at least ${BACKUP_PASSWORD_LENGTH} characters.`);
        if (password !== form.querySelector("#whole-again").value) throw new Error("The two passwords are different.");
      }
      const book = signedIn ? (await cloudDaily()).book || null : null;
      const { ownerPassHash: _hash, ...ledger } = state;
      let said;
      if (chosen === "backup") said = await giveFile(await lockBackup({ ledger, daily: book }, password), `Barakah backup ${today()}.json`, "application/json");
      else {
        const workbook = wholeWorkbook(state, book);
        const file = chosen === "excel" ? workbook : await lockWorkbook(workbook, password, webCipher);
        said = await giveFile(file, `Barakah ${chosen === "excel" ? "" : "locked "}${today()}.xlsx`, XLSX);
      }
      // Closed without saving: the password typed here is kept for another try.
      if (!said) return;
      dialog.close();
      done(`${chosen === "excel" ? "Exported" : "Exported and locked"}. ${said}`);
    });
  });
}

/**
 * Adds a file's own Daily to the one here. The file keeps each transaction's own id, so ones already here,
 * typed or imported, are not added twice, and taking out earlier imports leaves every one the file has.
 * Wallets already here stay as they are.
 */
export function addToDaily(theirs, mine, { name, replace = false, rates } = {}) {
  const have = new Set(mine.entries.map((x) => x.id));
  const fresh = theirs.entries.filter((x) => !have.has(x.id));
  const rows = tableRows(theirs, fresh, { wallets: theirs.wallets ?? [] });
  if (rows.length < 2) return { book: mine, added: 0, removed: 0, setUp: [], full: "" };
  return importInto(Object.assign(readImport(pageAsCsv(rows)), { name, replace }), mine, undefined, { rates, keep: theirs.entries.map((x) => x.id) });
}

/**
 * Opens an Excel file that Barakah made, asks for its password if it is locked, then shows what is
 * in it with a tick for each part. A file with no Barakah data goes to Daily's import.
 * @param {File} file
 * @param {{ state: () => object, signedIn: boolean, replaceLedger: (s: object) => Promise<void>, toDaily: (f: File) => void, done: (words: string) => void }} o
 */
export async function importExcel(file, { state, signedIn, replaceLedger, toDaily, done }) {
  if (file.size > IMPORT_MOST) throw new Error("This file is too big to be one Barakah made.");
  let bytes = new Uint8Array(await file.arrayBuffer());
  let data = null;
  const dialog = openDialog("Import", `<form class="secure-share-form" novalidate>${head("Import", escapeHtml(file.name))}<div data-import-step></div>${PROBLEM}
    <footer><button type="button" class="ghost" data-share-cancel>Cancel</button><button type="submit" class="primary">Open</button></footer></form>`);
  const step = dialog.querySelector("[data-import-step]");
  const button = dialog.querySelector('[type="submit"]');
  const problem = dialog.querySelector("[data-share-problem]");
  const run = steps(dialog);

  const look = () => {
    const pages = readWorkbook(bytes);
    data = readData(pages);
    if (!data) {
      dialog.close();
      toDaily(new File([pageAsCsv((pages.find(([n]) => /^(for import|daily)$/i.test(n)) ?? pages[0])[1])], file.name.replace(/\.xlsx$/i, ".csv"), { type: "text/csv" }));
      return;
    }
    const plan = importPlan(state(), data);
    const daily = signedIn && plan.daily;
    step.innerHTML = `<p class="muted">${data.kind === "whole" ? "Everything" : "One year"} from Barakah${data.made ? `, made ${escapeHtml(data.made)}` : ""}. Tick what to bring in.</p>
      <fieldset class="secure-share-how"><legend>Years</legend>${plan.years.map((y) => `<label><input type="checkbox" name="year" value="${escapeHtml(y.id)}" ${y.here ? "" : "checked"} /><span><strong>${escapeHtml(y.label)}</strong><small>${plural(y.lines, "transaction")}. ${y.here ? "Already here: ticking it replaces this year, for everyone." : "New here."}</small></span></label>`).join("")}</fieldset>
      ${daily ? `<fieldset class="secure-share-how"><legend>Your Daily</legend>
        <label><input type="radio" name="daily" value="" checked /><span><strong>Leave it as it is</strong></span></label>
        <label><input type="radio" name="daily" value="add" /><span><strong>Add the file's transactions</strong><small>${plural(plan.daily.entries, "transaction")} and ${plural(plan.daily.wallets, "wallet")}. Ones already here are skipped, and wallets already here stay as they are. You can remove this import later in Daily.</small></span></label>
        <label><input type="radio" name="daily" value="replace" /><span><strong>Replace my Daily with the file's</strong><small>What is in your Daily now is lost.</small></span></label>
        <label data-earlier hidden><input type="checkbox" name="earlier" /><span><strong>Also remove earlier imports</strong><small>Takes out transactions earlier imports brought in that are not in this file. Ones you typed stay.</small></span></label>
      </fieldset>` : ""}`;
    button.textContent = "Bring in";
    ready();
  };
  const picked = () => ({
    years: [...step.querySelectorAll('[name="year"]:checked')].map((x) => x.value),
    way: step.querySelector('[name="daily"]:checked')?.value ?? "",
  });
  /** Nothing to bring in until something is ticked. */
  const ready = () => {
    if (!data) return;
    const { years, way } = picked();
    button.disabled = !years.length && !way;
    const earlier = step.querySelector("[data-earlier]");
    if (earlier) earlier.hidden = way !== "add";
  };
  step.addEventListener("change", ready);

  const open = async () => {
    if (isLocked(bytes)) {
      const password = step.querySelector("#import-password")?.value ?? "";
      if (!step.querySelector("#import-password")) {
        step.innerHTML = `<div class="field"><label for="import-password">Password for this file</label><input id="import-password" type="password" autocomplete="off" /></div>`;
        step.querySelector("input").focus();
        return;
      }
      bytes = await openWorkbook(bytes, password, webCipher);
    }
    look();
  };

  const bring = async () => {
    const { years, way: dailyWay } = picked();
    if (!years.length && !dailyWay) throw new Error("Tick what to bring in.");
    const replacing = importPlan(state(), data).years.filter((y) => y.here && years.includes(y.id)).map((y) => y.label);
    if (replacing.length || dailyWay === "replace") {
      const words = [replacing.length ? `${listed(replacing)} will be replaced for the whole household.` : "", dailyWay === "replace" ? "Your Daily will be replaced." : ""].filter(Boolean).join(" ");
      if (!(await confirmDaily({ title: "Replace what is there now?", words, yes: "Replace" }))) return;
    }
    const said = [];
    if (dailyWay) {
      const { book, updatedAt } = await cloudDaily();
      if (dailyWay === "replace") {
        await cloudSaveDaily(justAsItIs(data.daily), updatedAt);
        said.push("Daily replaced");
      } else {
        const given = await cloudRates().catch(() => ({}));
        const result = addToDaily(data.daily, book ?? freshBook(), { name: file.name, replace: Boolean(step.querySelector('[name="earlier"]')?.checked), rates: { ...given.rates, months: given.months } });
        if (result.full) throw new Error(result.full);
        if (!result.added && !result.removed && !result.setUp.length) said.push("Daily already had every transaction");
        else {
          await cloudSaveDaily(result.book, updatedAt);
          said.push(`${plural(result.added, "Daily transaction")} added${result.removed ? `, ${result.removed.toLocaleString("en-US")} taken out` : ""}`);
        }
      }
    }
    if (years.length) {
      const result = bringYears(state(), data, { years, replace: true });
      await replaceLedger(result.state);
      said.push(`${plural(years.length, "year")} brought in`);
    }
    dialog.close();
    done(said.join(", "));
  };

  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const opening = !data;
    // The busy label gives back the one from before, so the next step's name is set after it.
    void run(button, opening ? "Opening…" : "Bringing in…", () => (opening ? open() : bring())).then(() => {
      if (opening && data) button.textContent = "Bring in";
      ready();
    });
  });
  try {
    if (isLocked(bytes)) await open();
    else look();
  } catch (error) {
    problem.textContent = error?.readable ? error.message : "Barakah could not read this file.";
    button.hidden = true;
  }
}
