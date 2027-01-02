/** The app's own windows: a form, a question and a thing to type. Kept apart from Daily's forms, so other pages need not load those. */
import { applyDataCss } from "../domCss.js";
import { escapeHtml as e } from "../escapeHtml.js";
import { openDialog } from "../formSteps.js";
import { digitsOf } from "../countries.js";
import { countWords, typedValue } from "./book.js";

export const typedText = (amount, currency = "USD") => (Number.isInteger(amount) ? String(amount) : amount.toFixed(Math.max(2, digitsOf(currency))));

/**
 * A form in a window. `body()` is drawn again whenever `redraw()` is called, and typed values are read first.
 * With `foot`, the button is at the bottom under that name, and the window stays open after it.
 * @param {{ title: string, save?: string, body: () => string, read?: (form: HTMLFormElement) => void, ready?: () => boolean,
 *   foot?: () => string, submit?: () => (Promise<void> | void), remove?: { name: string, title: string, words: string, yes: string, run: () => Promise<void> }, on?: (event: Event, redraw: () => void) => void, wide?: boolean }} o
 */
export function sheet(o) {
  const dialog = openDialog(o.title, `<form class="d-form" novalidate><header><button type="button" class="d-link" data-share-cancel>${o.submit && !o.foot ? "Cancel" : "Close"}</button><h2>${e(o.title)}</h2>${o.submit && !o.foot ? `<button type="submit" class="primary">${o.save || "Save"}</button>` : "<span></span>"}</header><p class="d-problem" role="alert"></p><div class="d-form-body"></div>${o.foot ? '<footer class="r-make"><button type="submit" class="primary"></button></footer>' : ""}</form>`, `daily-sheet${o.wide ? " is-wide" : ""}`);
  const form = dialog.querySelector("form");
  const place = form.querySelector(".d-form-body");
  const problem = form.querySelector(".d-problem");
  const save = form.querySelector('[type="submit"]');
  let busy = false;
  const check = () => {
    if (!save) return;
    save.disabled = busy || (o.ready ? !o.ready() : false);
    if (o.foot) save.textContent = busy ? "Making it…" : o.foot();
  };
  const sums = () => form.querySelectorAll(".d-money input").forEach((input) => {
    const read = typedValue(input.value);
    const sum = /\d.*[+\-−]/.test(input.value) ? read : null;
    // Something typed that cannot be read says why, so Save is never greyed out without a reason.
    const why = input.value.trim() && read === null ? (/^[\d.,\s]+$/.test(input.value) && !/\..*\./.test(input.value) ? "That is more than Barakah can keep" : "Use digits, such as 12.50") : "";
    input.nextElementSibling.textContent = why || (sum === null ? "" : `= ${typedText(sum)}`);
  });
  // A field with a limit says how much room is left near the end, and when a paste did not all fit.
  let cutField = "";
  const counts = () => form.querySelectorAll("input[data-count]").forEach((input) => {
    const most = Number(input.maxLength);
    const words = countWords(input.value.length, most, cutField === input.name && input.value.length >= most);
    const note = input.nextElementSibling;
    if (note.textContent !== words) note.textContent = words;
    note.classList.toggle("is-full", input.value.length >= most);
  });
  form.addEventListener("paste", (event) => {
    const input = event.target.closest?.("input[data-count]");
    if (!input) return;
    const pasted = (event.clipboardData?.getData("text") ?? "").replace(/[\r\n]+/g, "");
    const kept = input.value.length - ((input.selectionEnd ?? 0) - (input.selectionStart ?? 0));
    cutField = kept + pasted.length > Number(input.maxLength) ? input.name : "";
  });
  const redraw = () => {
    const at = form.contains(document.activeElement) ? document.activeElement : null;
    const back = at?.name ? `[name="${CSS.escape(at.name)}"]${at.type === "radio" ? `[value="${CSS.escape(at.value)}"]` : ""}` : at?.dataset.go ? `[data-go="${CSS.escape(at.dataset.go)}"]` : null;
    const top = form.scrollTop;
    // Where the caret is, and what is selected: a redraw must not move either while someone types.
    let caret = null;
    try { if (at && typeof at.selectionStart === "number") caret = [at.selectionStart, at.selectionEnd, at.selectionDirection]; } catch { /* some input types have no caret */ }
    place.innerHTML = o.body() + (o.remove ? `<button type="button" class="d-remove" data-go="remove">${o.remove.name}</button>` : "");
    applyDataCss(place);
    if (o.fixed) place.querySelectorAll("input, select, textarea, button[data-go]").forEach((x) => (x.disabled = true));
    form.scrollTop = top;
    if (back) {
      const again = form.querySelector(back);
      again?.focus();
      try { if (again && caret) again.setSelectionRange(...caret); } catch { /* as above */ }
    }
    sums();
    counts();
    check();
  };
  const run = async (work) => {
    busy = true;
    problem.textContent = "";
    form.classList.add("is-busy");
    check();
    try {
      await work();
      if (!o.foot) dialog.close();
    } catch (error) {
      problem.textContent = error?.message || "Something went wrong. Try again.";
      problem.scrollIntoView({ block: "nearest" });
    } finally {
      busy = false;
      form.classList.remove("is-busy");
      check();
    }
  };
  const read = () => o.read?.(form);
  form.addEventListener("input", (event) => {
    // Typing after a paste that was cut: the warning has been seen, unless this is that paste.
    if (event.inputType !== "insertFromPaste" && event.target.name === cutField) cutField = "";
    read();
    o.on?.(event, redraw);
    sums();
    counts();
    check();
  });
  form.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-go]");
    if (!button || busy) return;
    if (button.dataset.go === "remove") {
      if (await confirmDaily(o.remove)) await run(o.remove.run);
    } else {
      read();
      o.on?.(event, redraw);
    }
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!o.submit || busy) return;
    read();
    if (!o.ready || o.ready()) void run(o.submit);
  });
  dialog.addEventListener("cancel", (event) => busy && event.preventDefault());
  redraw();
  // Work that starts as the sheet opens, such as reading a file chosen before it.
  o.start?.(redraw);
  const first = place.querySelector("[data-first]") || place.querySelector('input:not([type="radio"], [type="checkbox"])');
  if (first && (o.focus || matchMedia("(hover: hover)").matches)) first.focus();
  else form.querySelector("[data-share-cancel]").focus();
  return { dialog, redraw, run };
}

/** The app's own question sheet. `safe` for a choice that loses nothing, so its button is not red. */
export function confirmDaily({ title, words, yes, safe = false }) {
  return new Promise((resolve) => {
    const dialog = openDialog(title, `<div class="d-ask" role="alertdialog"><h2>${e(title)}</h2><p>${e(words)}</p><div class="d-buttons"><button type="button" data-share-cancel>Cancel</button><button type="button" class="${safe ? "primary" : "danger"}" data-yes>${e(yes)}</button></div></div>`, "daily-sheet is-small");
    let answer = false;
    dialog.querySelector("[data-share-cancel]").focus();
    dialog.querySelector("[data-yes]").addEventListener("click", () => {
      answer = true;
      dialog.close();
    });
    dialog.addEventListener("close", () => resolve(answer));
  });
}

/**
 * Asks for one thing to be typed, in the app's own dialog (never the browser's prompt box).
 * `check` returns what is wrong with the answer, or nothing when it is fine.
 * @returns {Promise<string|null>} what was typed, or null when cancelled
 */
export function askDaily({ title, words = "", label, value = "", yes, danger = false, type = "text", inputmode = "", maxlength = 0, check = () => "" }) {
  return new Promise((resolve) => {
    const dialog = openDialog(title, `<form class="d-ask" role="alertdialog" novalidate><h2>${e(title)}</h2>${words ? `<p>${e(words)}</p>` : ""}
      <label class="d-field"><span>${e(label)}</span><input name="answer" type="${type}" value="${e(value)}" autocomplete="off" autocapitalize="off" spellcheck="false"${inputmode ? ` inputmode="${inputmode}"` : ""}${maxlength ? ` maxlength="${maxlength}"` : ""} required /></label>
      <p class="d-problem" role="alert" hidden></p>
      <div class="d-buttons"><button type="button" data-share-cancel>Cancel</button><button type="submit" class="${danger ? "danger" : "primary"}">${e(yes)}</button></div></form>`, "daily-sheet is-small");
    let answer = null;
    const form = dialog.querySelector("form"), problem = form.querySelector(".d-problem"), input = form.answer;
    input.focus();
    input.select();
    form.querySelector("[data-share-cancel]").addEventListener("click", () => dialog.close());
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const typed = input.value.trim(), wrong = typed ? check(typed) : "Type an answer first.";
      if (wrong) {
        problem.textContent = wrong;
        problem.hidden = false;
        return void input.focus();
      }
      answer = typed;
      dialog.close();
    });
    dialog.addEventListener("close", () => resolve(answer));
  });
}
