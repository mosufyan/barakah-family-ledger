/** The windows that change a Daily. Each saves one change, and stays open with the reason if it cannot. */
import { applyDataCss } from "../domCss.js";
import { escapeHtml as e } from "../escapeHtml.js";
import { openDialog } from "../formSteps.js";
import { LIMITS } from "../limits.js";
import { ROLES } from "../roles.js";
import { COUNTRIES, countryName, currencyOf, digitsOf, flagOf, MONEY } from "../countries.js";
import {
  billEntry, categoryOf, countWords, NOTE_MOST, coins, HOLDS_CASH, countriesOf, countryOf, dailySums, exchange, FLOWS, frequent, INSIGHTS, insightsOf, INVESTING, investingGuess, keepSending, KINDS, moneyText, newId, openCategories, openWallets, postBills, put, removeWallet, sectionCountry, sendAsks, settle, showIn, shownBalance, stopSending, symbolOf, typedValue, TYPES, usualCategory, usualWallet, walletOf, wantedBalance,
} from "./book.js";
import { addDays, addMonths, dateOf, firstTime, makeDay, monthLength, nextTime, REPEATS, weekday } from "./day.js";
import { allColors, COLOR_PAGES, fillColor, isDarkened, originalColors, pageColors, shadesOf } from "../pageColors.js";
import { getTheme } from "../theme.js";
import { COLORS, icon, iconName, ICONS, PAGE_COLORS } from "./icons.js";
import { changeDaily, daily, liveRates, nameOf, oldFixedFirst, oldFixedLines, shareDaily } from "./store.js";
import { feeEntry, lastRate, pairOf, rememberRate, todaysRate, TransferRate, usedMyRate } from "./transferRate.js";
import { addRepeating } from "./oldFixed.js";
import { cloudAddReceipt, cloudReceipt, cloudReceipts, cloudRemoveReceipt } from "../cloud.js";
import { pageAsCsv, readWorkbook } from "../readWorkbook.js";
import { DATA_PAGE } from "../barakahData.js";
import { FIELDS, fileText, IMPORT_MAX_BYTES, importInto, importsOf, readImport, removeImport, wasImported, wrongFile } from "./table.js";
import { IMPORT_GUIDE, IMPORT_MORE, saveSample } from "./importGuide.js";
import { badge, categoryBadge, changesPanel, dayWords, firstWeekday, whenText } from "./views.js";

const typedText = (amount, currency = "USD") => (Number.isInteger(amount) ? String(amount) : amount.toFixed(Math.max(2, digitsOf(currency))));
const field = (label, control, hint = "") => `<label class="d-field"><span>${label}</span>${control}${hint ? `<small>${hint}</small>` : ""}</label>`;
const text = (name, value, more = "") => `<input name="${name}" value="${e(value)}" ${more} />`;
const toggle = (name, label, on, more = "") => `<label class="d-toggle"><span>${label}</span><input type="checkbox" role="switch" name="${name}" ${on ? "checked" : ""} ${more} /></label>`;
const options = (list, value) => list.map(([id, name]) => `<option value="${e(id)}" ${String(id) === String(value ?? "") ? "selected" : ""}>${e(name)}</option>`).join("");
const select = (name, list, value, more = "") => `<select name="${name}" ${more}>${options(list, value)}</select>`;
const money = (name, currency, value, label, more = "") => `<span class="d-money"><i>${symbolOf(currency)}</i><input name="${name}" value="${e(value)}" ${more} inputmode="decimal" autocomplete="off" placeholder="0" aria-label="${e(label)} in ${e(MONEY.get(currency)?.name ?? currency)}" /><output></output></span>`;
const radios = (name, list, value) => `<div class="d-segments is-plain" role="radiogroup">${list.map(([id, label]) => `<label><input type="radio" name="${name}" value="${id}" ${id === value ? "checked" : ""} /><span>${label}</span></label>`).join("")}</div>`;
const swatches = (name, list, value) => `<fieldset class="d-swatches"><legend>Colour</legend>${Object.entries({ ...list, ...(list[value] ? {} : { [value]: "Now" }) }).map(([color, label]) => `<label data-css="--tint:${e(color)}" title="${label}"><input type="radio" name="${name}" value="${e(color)}" ${color === value ? "checked" : ""} aria-label="${label}" /></label>`).join("")}</fieldset>`;
const icons = (value, color) => `<fieldset class="d-icons" data-css="--tint:${e(color)}"><legend>Icon</legend>${ICONS.map((name) => `<label title="${iconName(name)}"><input type="radio" name="icon" value="${name}" ${name === value ? "checked" : ""} aria-label="${iconName(name)}" />${icon(name)}</label>`).join("")}</fieldset>`;
const flagged = (code) => `${flagOf(code)} ${countryName(code)}`;
const categoryOptions = (flow, keep) => daily.book.groups.filter((g) => g.type === flow).map((g) => {
  const list = daily.book.categories.filter((c) => c.group === g.id && (!c.removed || c.id === keep));
  return list.length ? `<optgroup label="${e(g.name)}">${options(list.map((c) => [c.id, c.name]), keep)}</optgroup>` : "";
}).join("");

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

const RECEIPT_LIMIT = LIMITS.receiptBytes;
/**
 * A large photo is drawn smaller as JPEG until it fits, as the iPhone does.
 * A PDF, or anything else, goes as it is and must already fit.
 */
async function fitReceipt(file) {
  // HEIC (an iPhone camera photo) is not kept as it is, so it always becomes JPEG.
  const heic = /^image\/hei[cf]$/.test(file.type) || /\.hei[cf]$/i.test(file.name);
  if (file.size <= RECEIPT_LIMIT && !heic) return { blob: file, name: file.name };
  if (!heic && !/^image\/(jpeg|png|webp)$/.test(file.type)) throw new Error("That file is over 1.4 MB. Try a smaller PDF, or a photo.");
  const image = await createImageBitmap(file).catch(() => { throw new Error(heic ? "This browser cannot open HEIC photos. Try a JPEG or PNG, or add it from the iPhone app." : "That photo could not be opened. Try a JPEG or PNG."); });
  let scale = Math.min(1, 2400 / Math.max(image.width, image.height));
  for (let round = 0; round < 6; round++) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.6, 0.45]) {
      const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (blob && blob.size <= RECEIPT_LIMIT) return { blob, name: file.name.replace(/\.[^.]*$/, "") + ".jpg" };
    }
    scale *= 0.7;
  }
  throw new Error("That photo is too large. Try a smaller one.");
}

/**
 * Shows a receipt inside the app. A new tab opened after loading would be blocked by Safari,
 * and the file stays in this page's memory until the viewer closes.
 */
function showReceipt(file) {
  const bytes = Uint8Array.from(atob(file.data), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: file.kind }));
  const pdf = file.kind === "application/pdf";
  const dialog = openDialog(file.name, `<div class="d-receipt-view"><header><h2>${e(file.name)}</h2><button type="button" class="d-link" data-share-cancel>Close</button></header>
    ${pdf ? `<p class="d-receipt-pdf">${icon("doc.text.fill")}<span>PDF receipt</span></p>` : `<img alt="${e(file.name)}" />`}
    <a class="primary" download="${e(file.name)}">${pdf ? "Open or save" : "Save a copy"}</a></div>`, "daily-sheet is-wide");
  dialog.querySelector("a").href = url;
  dialog.querySelector("img")?.setAttribute("src", url);
  dialog.addEventListener("close", () => URL.revokeObjectURL(url));
  dialog.querySelector("[data-share-cancel]").focus();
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

/**
 * Before something hard to undo: the website cannot use Face ID, so it asks for the password,
 * and the authenticator code for someone who has one. The server checks both.
 * @returns {Promise<boolean>}
 */
export function proveItsYou(title, words) {
  return new Promise((resolve) => {
    const dialog = openDialog(title, `<form class="d-ask" role="alertdialog" novalidate><h2>${e(title)}</h2><p>${e(words)}</p>
      <label class="d-field"><span>Password</span><input type="password" name="password" autocomplete="current-password" required /></label>
      <label class="d-field"><span>Authenticator code</span><input name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="40" /><small>Only if you use an authenticator app.</small></label>
      <p class="d-problem" role="alert" hidden></p>
      <div class="d-buttons"><button type="button" data-share-cancel>Cancel</button><button type="submit" class="danger">Confirm</button></div></form>`, "daily-sheet is-small");
    let answer = false;
    const form = dialog.querySelector("form");
    const problem = form.querySelector(".d-problem");
    form.querySelector('[name="password"]').focus();
    form.querySelector("[data-share-cancel]").addEventListener("click", () => dialog.close());
    form.addEventListener("submit", async (event) => {
      event.preventDefault();
      const button = form.querySelector('[type="submit"]');
      button.disabled = true;
      try {
        const res = await fetch("./api/auth/confirm", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" },
          body: JSON.stringify({ password: form.password.value, code: form.code.value }) });
        const out = await res.json().catch(() => ({}));
        if (res.ok && out.ok) {
          answer = true;
          return void dialog.close();
        }
        problem.textContent = out.error || "That did not match. Try again.";
      } catch {
        problem.textContent = "Could not check that. Try again.";
      }
      problem.hidden = false;
      button.disabled = false;
    });
    dialog.addEventListener("close", () => resolve(answer));
  });
}

/* ---------- One transaction, or one that repeats ---------- */

/** @param {{ entry?: object, bill?: object, type?: string, wallet?: string, category?: string, date?: string, repeats?: string }} from */
/** A row that opens a picker, like the category row. */
const pickRow = (go, name, look, value, hint = "") =>
  `<button type="button" class="d-pick" data-go="${go}"><span>${name}</span><strong>${look}${e(value)}</strong></button>${hint ? `<small class="d-pick-hint">${e(hint)}</small>` : ""}`;
const walletRow = (go, name, id) => {
  const w = walletOf(daily.book, id);
  return pickRow(go, name, w ? badge(w.icon, w.color, "is-small") : badge("wallet.pass.fill", "#6B7FA8", "is-small"), w ? w.name : "Choose");
};
const rhythmOf = (id) => RHYTHMS.flatMap(([, list]) => list).find(([x]) => x === id)?.slice(1) ?? ["1×", "#8C6BB8"];

export function entryForm(from) {
  const { book, sums } = daily;
  const isNew = !from.entry && !from.bill;
  const type = from.type ?? "expense";
  const entry = from.bill ? { ...billEntry(from.bill, from.bill.next) } : from.entry ? { ...from.entry } : {
    id: newId(), type, amount: 0, wallet: from.wallet ?? (usualWallet(book, daily.sums.country) ?? usualWallet(book))?.id ?? "", category: from.category ?? usualCategory(book, type), note: "", date: from.date ?? sums.today,
  };
  const day = entry.date;
  const madeBill = newId();
  const moneyIn = (id) => walletOf(daily.book, id)?.currency;
  let typed = isNew ? "" : typedText(entry.amount, moneyIn(entry.wallet));
  let repeats = from.bill?.repeats ?? from.repeats ?? "";
  const exchanged = () => Boolean(entry.type === "transfer" && moneyIn(entry.wallet) && moneyIn(entry.to)) && moneyIn(entry.wallet) !== moneyIn(entry.to);
  const cross = new TransferRate({ mine: isNew && usedMyRate(), first: !isNew && exchanged()
    ? { amount: typedValue(typed, moneyIn(entry.wallet)), toAmount: entry.toAmount, arrived: sums.arrived(entry), from: moneyIn(entry.wallet), to: moneyIn(entry.to) } : undefined });
  const madeFee = newId();
  let feeText = "";
  const pair = () => [moneyIn(entry.wallet), moneyIn(entry.to)];
  const todays = () => todaysRate(liveRates(), ...pair());
  const follow = () => {
    if (!exchanged()) return;
    if (cross.from && cross.from !== moneyIn(entry.wallet)) feeText = "";
    cross.follow(...pair(), typedValue(typed, moneyIn(entry.wallet)), () => (cross.mode === "mine" ? lastRate(daily.book, ...pair()) ?? todays() : null));
  };
  const fitTransfer = () => {
    if (entry.type !== "transfer") {
      delete entry.to;
    } else if (!entry.to) {
      const from = walletOf(daily.book, entry.wallet);
      const others = openWallets(daily.book).filter((w) => w.id !== entry.wallet);
      const near = others.filter((w) => from && countryOf(w) === countryOf(from));
      entry.to = (near.find((w) => w.kind === "savings") ?? near[0] ?? others.find((w) => w.kind === "savings") ?? others[0])?.id;
    }
  };
  fitTransfer();
  const ready = () => typedValue(typed) > 0 && moneyIn(entry.wallet) && categoryOf(daily.book, entry.category) && /^\d{4}-\d\d-\d\d$/.test(entry.date) &&
    (entry.type !== "transfer" || (moneyIn(entry.to) && entry.to !== entry.wallet)) && (!exchanged() || !cross.problem(todays())) && (!takesFee() || !feeText.trim() || typedValue(feeText) >= 0);
  const lower = (words) => (["Today", "Tomorrow", "Yesterday"].includes(words) ? words.toLowerCase() : words);
  // A later date can count now ("Add now", as in Buddy) or wait for its day ("Schedule").
  // A new one counts now; one already saved keeps what it was.
  let addNow = from.entry && !isNew ? from.entry.now === true : true;
  const later = () => !repeats && !from.bill && entry.date > sums.today;
  // A fee is one more expense, so only for a new transfer that happens once and counts now.
  const takesFee = () => isNew && exchanged() && !repeats && !(later() && !addNow);
  const arrivesText = () => {
    const sum = cross.arrived(todays());
    return sum > 0 && !cross.problem(todays()) ? moneyText(moneyIn(entry.to), sum) : "–";
  };
  const feeWords = () => (typedValue(feeText) < 0 ? "Use a number above 0." : `Optional. Saved as an expense of its own in ${walletOf(daily.book, entry.wallet).name}.`);
  const crossing = () => {
    const { one, more } = pairOf(...pair());
    const words = `<small id="d-rate-words" role="status" class="${cross.problem(todays()) ? "is-bad" : ""}">${e(cross.words(todays()))}</small>`;
    const mine = cross.mode === "mine";
    return `<div class="d-field d-rate" role="group" aria-label="Exchange rate">${radios("rate", [["today", "Today's rate"], ["mine", "My rate"]], cross.mode)}${mine ? "" : words}</div>
      ${mine ? field(`1 ${one} =`, money("myRate", more, cross.rateText, `1 ${MONEY.get(one)?.name ?? one}`)) + field("Arrives as", money("arrived", moneyIn(entry.to), cross.arrivedText, "Amount that arrives")).replace("</label>", `${words}</label>`)
        : `<div class="d-pair"><span>Arrives as</span><strong id="d-arrives">${e(arrivesText())}</strong></div>`}
      ${takesFee() ? field("Fee", money("fee", moneyIn(entry.wallet), feeText, "Fee"), e(feeWords())) : ""}`;
  };
  const whenWords = () => (addNow ? `It is in your wallet now, dated ${lower(dayWords(entry.date))}.` : `It counts in your wallet from ${lower(dayWords(entry.date))}.`);
  const repeatWords = () => {
    if (!repeats) return "";
    const first = firstTime(repeats, entry.date);
    return `${first === entry.date ? "Starts" : "First"} ${lower(dayWords(first))}, then ${REPEATS[repeats].toLowerCase()}.`;
  };
  // Receipts, such as a donation's tax receipt: only on one's own saved expense.
  const receiptsHere = !isNew && !from.bill && !daily.whose && entry.type === "expense";
  let receipts = null;
  let receiptNote = "";
  let receiptBusy = false;
  const sizeText = (n) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
  const receiptsPart = () => `<section class="d-receipts" aria-label="Receipts"><h3>Receipts</h3>
    ${receipts === null ? '<p class="muted">Loading…</p>' : receipts.map((r) => `<div class="d-receipt">${badge(r.kind === "application/pdf" ? "doc.text.fill" : "camera.fill", "#5F9A46", "is-small")}<button type="button" class="d-link" data-go="receipt-open" data-id="${e(r.id)}">${e(r.name)}</button><small>${sizeText(r.size)}</small><button type="button" class="d-link" data-go="receipt-remove" data-id="${e(r.id)}" aria-label="Delete ${e(r.name)}">${icon("close")}</button></div>`).join("")}
    ${receipts && receipts.length < 5 ? `<label class="d-receipt-add ${receiptBusy ? "is-busy" : ""}"><input type="file" name="receipt-file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,application/pdf" ${receiptBusy ? "disabled" : ""} />${icon("plus")}${receiptBusy ? "Adding…" : "Add a receipt"}</label>` : ""}
    <small class="muted" role="status">${e(receiptNote || "A photo or PDF up to 1.4 MB. Only you can see it, and it is stored encrypted.")}</small></section>`;
  const name = entry.type;
  // Someone who may only look sees it with nothing to save.
  const looking = Boolean(daily.whose && !daily.whose.canEdit);
  const marked = (from.bill ?? from.entry)?.by ? `<p class="d-by">Changed by ${e(nameOf((from.bill ?? from.entry).by))}, ${whenText((from.bill ?? from.entry).at)}</p>` : "";
  const form = sheet({
    fixed: looking,
    title: looking ? (from.bill ? `Repeating ${name}` : name[0].toUpperCase() + name.slice(1)) : from.bill ? `Edit repeating ${name}` : `${isNew ? "New" : "Edit"} ${name}`, ready, focus: !looking,
    body: () => `${follow() ?? ""}${radios("type", Object.entries(TYPES), entry.type)}
      <div class="d-big-money">${money("amount", moneyIn(entry.wallet) ?? "USD", typed, "Amount")}</div>
      ${entry.type === "transfer" ? "" : `<button type="button" class="d-pick" data-go="category"><span>Category</span><strong>${categoryBadge(entry.category, "is-small")}${e(categoryOf(daily.book, entry.category)?.name ?? "Choose")}</strong></button>`}
      ${walletRow("wallet", entry.type === "transfer" ? "From" : "Wallet", entry.wallet)}
      ${entry.type === "transfer" ? `${walletRow("to", "To", entry.to)}<button type="button" class="d-link" data-go="swap">Swap the two wallets</button>` : ""}
      ${exchanged() ? crossing() : ""}
      ${field("Note", `${text("note", entry.note, `maxlength="${NOTE_MOST}" data-count autocomplete="off" aria-describedby="d-note-count"`)}<small class="d-count" id="d-note-count" role="status"></small>`)}
      ${pickRow("date", from.bill ? "Next on" : "Date", badge("calendar", entry.date === sums.today ? "#2FB79A" : "#4A7FB5", "is-small"), dayWords(entry.date))}
      ${pickRow("repeats", "Repeat", rhythmBadge(...rhythmOf(repeats)), repeats ? REPEATS[repeats] : "Never", repeatWords())}
      ${later() ? `<div class="d-field d-when" role="group" aria-label="When it counts"><span>When</span>${radios("when", [["now", "Add now"], ["later", "Schedule"]], addNow ? "now" : "later")}<small>${whenWords()}</small></div>` : ""}
      ${toggle("off", "Leave out of the budget", entry.off)}${marked}${receiptsHere ? receiptsPart() : ""}`,
    start: !receiptsHere ? undefined : (redraw) => {
      cloudReceipts(entry.id).then((answer) => { receipts = answer.receipts || []; }, () => { receipts = []; receiptNote = "Could not load receipts."; }).finally(redraw);
    },
    read(form) {
      const at = form.elements;
      entry.note = at.note.value.slice(0, NOTE_MOST);
      typed = at.amount.value;
      if (at.fee) feeText = at.fee.value;
      // Only one of the two boxes was typed in: the other still shows what it was given.
      if (at.myRate && at.myRate.value !== cross.rateText) cross.typeRate(at.myRate.value);
      else if (at.arrived && at.arrived.value !== cross.arrivedText) cross.typeArrived(at.arrived.value);
      follow();
      for (const [box, value] of [[at.myRate, cross.rateText], [at.arrived, cross.arrivedText]]) if (box && box.value !== value) box.value = value;
      const words = form.querySelector("#d-rate-words");
      if (words) {
        const say = cross.words(todays());
        if (words.textContent !== say) words.textContent = say;
        words.classList.toggle("is-bad", Boolean(cross.problem(todays())));
      }
      const arrives = form.querySelector("#d-arrives");
      if (arrives) arrives.textContent = arrivesText();
      const feeHint = at.fee?.closest(".d-field").querySelector("small");
      if (feeHint) feeHint.textContent = feeWords();
      if (at.when) addNow = at.when.value === "now";
      if (at.off.checked) entry.off = true;
      else delete entry.off;
    },
    on(event, redraw) {
      const go = event.target.closest?.("[data-go]")?.dataset.go;
      if (event.target.name === "receipt-file") {
        const file = event.target.files?.[0];
        if (!file || receiptBusy) return null;
        receiptBusy = true;
        receiptNote = "";
        redraw();
        let size = 0;
        const known = new Set((receipts || []).map((r) => r.id));
        fitReceipt(file).then(({ blob, name }) => blob.arrayBuffer().then((buffer) => {
          size = buffer.byteLength;
          const bytes = new Uint8Array(buffer);
          let text = "";
          for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          return cloudAddReceipt(entry.id, name, btoa(text));
        })).then((answer) => {
          // The same file chosen again comes back as the receipt already there.
          receipts = [...(receipts || []).filter((r) => r.id !== answer.receipt.id), answer.receipt];
          receiptNote = known.has(answer.receipt.id) ? "That receipt is already here." : "Receipt added.";
        }, async (reason) => {
          receiptNote = reason?.message || "Could not add the receipt.";
          if (!size) return; // It never left this device.
          // The server may have kept it and failed only to say so: show what is really there.
          const answer = await cloudReceipts(entry.id).catch(() => null);
          if (!answer) return;
          receipts = answer.receipts || [];
          if (receipts.some((r) => !known.has(r.id) && r.size === size)) receiptNote = "Receipt added.";
        })
          .finally(() => { receiptBusy = false; redraw(); });
        return null;
      }
      if (event.type === "click" && go === "receipt-open") {
        const id = event.target.closest("[data-go]").dataset.id;
        cloudReceipt(id).then(showReceipt, (reason) => { receiptNote = reason?.message || "Could not open the receipt."; redraw(); });
        return null;
      }
      if (event.type === "click" && go === "receipt-remove") {
        const id = event.target.closest("[data-go]").dataset.id;
        confirmDaily({ title: "Delete this receipt?", words: "It is deleted for good. The transaction stays.", yes: "Delete" }).then((yes) => {
          if (!yes) return;
          cloudRemoveReceipt(id).then(() => { receipts = receipts.filter((r) => r.id !== id); receiptNote = "Receipt deleted."; }, (reason) => { receiptNote = reason?.message || "Could not delete the receipt. Try again."; }).finally(redraw);
        });
        return null;
      }
      if (event.type === "click") {
        if (go === "category") return pickCategory(entry.type, entry.category, (id) => { entry.category = id; redraw(); });
        if (go === "wallet" || go === "to") {
          const other = go === "wallet" ? entry.to : entry.wallet;
          return pickWallet(go === "to" ? "To wallet" : entry.type === "transfer" ? "From wallet" : "Wallet", entry[go], (id) => {
            entry[go] = id;
            fitTransfer();
            redraw();
          }, entry.type === "transfer" ? other : "");
        }
        if (go === "date") return pickDay(from.bill ? "Next on" : "Date", entry.date, (day) => { entry.date = day; redraw(); });
        if (go === "repeats") return pickRepeat(repeats, (id) => { repeats = id; redraw(); }, !from.bill);
        if (go === "swap") {
          [entry.wallet, entry.to] = [entry.to, entry.wallet];
        }
        return redraw();
      }
      if (event.target.name === "type") {
        entry.type = event.target.value;
        entry.category = usualCategory(daily.book, entry.type);
        fitTransfer();
        form.dialog.querySelector("h2").textContent = from.bill ? `Edit repeating ${entry.type}` : `${isNew ? "New" : "Edit"} ${entry.type}`;
      }
      if (event.target.name === "rate") cross.choose(event.target.value, todays() ?? lastRate(daily.book, ...pair()));
      if (["type", "when", "rate"].includes(event.target.name)) redraw();
      return null;
    },
    submit: looking ? null : () => {
      const amount = typedValue(typed, moneyIn(entry.wallet));
      const saved = { ...entry, amount, note: entry.note.trim() };
      // Only a later date that was added now keeps the mark.
      if (later() && addNow) saved.now = true;
      else delete saved.now;
      // Kept with the entry, so a later change of rate does not move an old balance.
      if (exchanged()) saved.toAmount = cross.toSave(todays());
      if (!exchanged() || saved.toAmount === undefined) delete saved.toAmount;
      if (exchanged() && isNew) rememberRate(cross.mode);
      const paid = takesFee() ? typedValue(feeText, moneyIn(entry.wallet)) : 0;
      if (!repeats) return changeDaily((next) => {
        put(next.entries, saved);
        if (paid > 0) put(next.entries, feeEntry(next, saved, paid, madeFee, usualCategory(next, "expense")));
      });
      const first = firstTime(repeats, saved.date);
      const bill = from.bill ? { ...from.bill } : { id: madeBill, start: first, next: first };
      // Only a new day or rhythm moves the start: the 31st stays the 31st.
      if (from.bill && (saved.date !== day || repeats !== bill.repeats)) Object.assign(bill, { start: first, next: first });
      for (const key of ["type", "amount", "wallet", "to", "toAmount", "category", "note", "off"]) {
        if (saved[key] === undefined) delete bill[key];
        else bill[key] = saved[key];
      }
      bill.repeats = repeats;
      // A transaction that already exists is its own first time.
      const keeps = !from.bill && !isNew;
      if (keeps) {
        saved.bill = bill.id;
        bill.start = saved.date;
        bill.next = first > saved.date ? first : nextTime(repeats, saved.date, saved.date);
      }
      return changeDaily((next) => {
        if (keeps) put(next.entries, { ...saved });
        // Made twice after a lost answer, it must not go back to its first day.
        const known = !from.bill && next.bills.find((x) => x.id === bill.id);
        put(next.bills, { ...bill, next: known ? known.next : bill.next });
        postBills(next, sums.today);
      });
    },
    remove: isNew || looking ? null : from.bill
      ? { name: "Stop repeating", title: "Stop repeating this?", words: "Transactions it already added stay.", yes: "Stop", run: () => changeDaily((next) => { next.bills = next.bills.filter((x) => x.id !== from.bill.id); }) }
      : { name: "Delete", title: "Delete this transaction?", words: "The wallet's balance changes back, and any receipts on it are deleted too.", yes: "Delete", run: () => changeDaily((next) => { next.entries = next.entries.filter((x) => x.id !== entry.id); }) },
  });
  return form;
}

/** Family's old fixed costs, to make repeating here. Nothing is chosen at first, and Family's own list is never changed. */
export function oldFixedForm({ toast }) {
  const first = oldFixedFirst();
  const list = oldFixedLines().map((line) => ({ ...line, on: false, made: newId(), typed: line.amount > 0 ? typedText(line.amount, line.currency) : "", wallet: line.wallets[0] ?? "", date: first }));
  const chosen = () => list.filter((x) => x.on);
  const complete = (x) => typedValue(x.typed, x.currency) > 0 && walletOf(daily.book, x.wallet) && categoryOf(daily.book, x.category) && x.date >= daily.sums.today;
  const row = (x, i) => `<section class="d-old-line ${x.on ? "is-on" : ""}" aria-label="${e(x.name)}">
    <label class="d-toggle"><span><strong>${e(x.name)}</strong><small>${x.flag} ${e(x.place)} · ${e(x.was)}</small>${x.wallets.length ? "" : `<small class="d-old-need">Add a wallet in ${e(x.moneyName)} first.</small>`}</span><input type="checkbox" role="switch" name="on-${i}" ${x.on ? "checked" : ""} ${x.wallets.length ? "" : "disabled"} /></label>
    ${x.on ? `${field("Amount a month", money(`amount-${i}`, x.currency, x.typed, `${x.name}, amount a month`))}
      ${walletRow(`wallet-${i}`, "Wallet", x.wallet)}
      ${pickRow(`category-${i}`, "Category", categoryBadge(x.category, "is-small"), categoryOf(daily.book, x.category)?.name ?? "Choose")}
      ${pickRow(`date-${i}`, "First on", badge("calendar", "#4A7FB5", "is-small"), dayWords(x.date))}` : ""}</section>`;
  return sheet({
    title: "Old fixed costs", save: "Add", wide: true,
    ready: () => chosen().length > 0 && chosen().every(complete),
    body: () => `<h3>From your old fixed costs</h3><p class="muted">Family no longer keeps fixed costs. Choose what you still pay, and Daily adds it every month.</p>
      <p class="d-old-note">${badge("alert", "#DDA033", "is-small")}<span>These become real expenses. Leave out anything you already record, or it counts twice.</span></p>${list.map(row).join("")}`,
    read(form) {
      list.forEach((x, i) => {
        const at = form.elements[`on-${i}`], amount = form.elements[`amount-${i}`];
        if (at) x.on = at.checked && x.wallets.length > 0;
        if (amount) x.typed = amount.value;
      });
    },
    on(event, redraw) {
      if (event.type === "input") return event.target.name.startsWith("on-") ? redraw() : null;
      const [go, i] = (event.target.closest("[data-go]")?.dataset.go ?? "").split("-"), x = list[i];
      if (!x) return null;
      const set = (key) => (value) => { x[key] = value; redraw(); };
      if (go === "wallet") return pickWallet("Wallet", x.wallet, set("wallet"), "", x.wallets);
      if (go === "category") return pickCategory("expense", x.category, set("category"));
      return pickDay("First on", x.date, set("date"), daily.sums.today);
    },
    async submit() {
      const picks = chosen().map((x) => ({ id: x.made, name: x.name, amount: typedValue(x.typed, x.currency), wallet: x.wallet, category: x.category, date: x.date }));
      await changeDaily((next) => addRepeating(next, picks, daily.sums.today));
      toast(`${picks.length} repeating ${picks.length === 1 ? "transaction" : "transactions"} added`);
    },
  });
}

const flowOf = (type) => (type === "transfer" ? "savings" : type);

/** Shows every choice as a tile, the way categories are, and hands back the one tapped. */
function pickTiles({ title, search, rows }, done) {
  let words = "";
  const form = sheet({
    title, wide: true,
    body: () => `${search ? `<div class="d-search">${icon("search")}<input type="search" name="words" placeholder="${search}" aria-label="${search}" autocomplete="off" /></div>` : ""}<div data-rows>${rows(words)}</div>`,
    on(event, redraw) {
      if (event.type === "input" && event.target.name === "words") {
        words = event.target.value;
        const place = form.dialog.querySelector("[data-rows]");
        place.innerHTML = rows(words);
        applyDataCss(place);
        return;
      }
      const button = event.target.closest?.("[data-go]");
      if (event.type !== "click" || !button) return;
      if (button.dataset.go === "pick") {
        form.dialog.close();
        done(button.dataset.id);
      } else if (button.dataset.go.startsWith("page")) {
        rows.turn?.(Number(button.dataset.go.slice(4)));
        redraw();
      }
    },
  });
  return form;
}
const tile = (id, chosen, look, name, more = "") =>
  `<button type="button" class="d-chip" data-go="pick" data-id="${e(id)}" ${id === chosen ? 'aria-current="true"' : ""}>${look}<span class="d-chip-words"><span>${e(name)}</span>${more ? `<small>${more}</small>` : ""}</span></button>`;
const tiles = (title, list) => (list.length ? `${title ? `<h3>${title}</h3>` : ""}<div class="d-chips">${list.join("")}</div>` : "");

/** A wallet, chosen from tiles: the ones used most first, then each country or kind. `only` keeps to the ones with these ids. */
export function pickWallet(title, chosen, done, leaveOut = "", only = null) {
  const { book, sums } = daily;
  const balances = sums.balances();
  const open = book.wallets.filter((w) => w.id !== leaveOut && (!w.archived || w.id === chosen) && (!only || only.includes(w.id)));
  const one = (w) => tile(w.id, chosen, badge(w.icon, w.color, "is-small"), w.name, e(moneyText(w.currency, balances.get(w.id) ?? 0, book.settings.decimals)));
  const used = new Map();
  book.entries.slice(-300).forEach((x) => used.set(x.wallet, (used.get(x.wallet) ?? 0) + 1));
  const often = open.filter((w) => used.has(w.id)).sort((a, b) => used.get(b.id) - used.get(a.id)).slice(0, 6);
  const countries = sums.countries.length > 1 ? [...sums.countries].sort((a, b) => (b === sums.country) - (a === sums.country)) : [];
  return pickTiles({
    title, search: open.length > 8 ? "Search wallets" : "",
    rows(words) {
      const fits = (w) => w.name.toLowerCase().includes(words.trim().toLowerCase());
      const top = words.trim() ? "" : tiles("Most used", often.map(one));
      const groups = countries.length
        ? countries.map((code) => [e(flagged(code)), open.filter((w) => countryOf(w) === code)])
        : Object.entries(KINDS).map(([kind, name]) => [name, open.filter((w) => w.kind === kind)]);
      const body = groups.map(([name, list]) => tiles(name, list.filter(fits).map(one))).join("");
      return top + (body || `<p class="muted">No wallet is called that.</p>`);
    },
  }, done);
}

/** How often it repeats, chosen from tiles. */
const RHYTHMS = [
  ["", [["", "1×", "#8C6BB8"]]],
  ["Days", [["day", "1D", "#2FB79A"], ["workday", "M–F", "#2FB79A"]]],
  ["Weeks", [["week", "1W", "#4F8FBF"], ["week2", "2W", "#4F8FBF"], ["week3", "3W", "#4F8FBF"], ["week4", "4W", "#4F8FBF"]]],
  ["Months", [["month", "1M", "#8C6BB8"], ["month2", "2M", "#8C6BB8"], ["month3", "3M", "#8C6BB8"], ["month4", "4M", "#8C6BB8"], ["monthStart", "1st", "#8C6BB8"], ["monthEnd", "End", "#8C6BB8"]]],
  ["Years", [["halfYear", "6M", "#DDA033"], ["year", "1Y", "#DDA033"]]],
];
const rhythmBadge = (short, color) => `<span class="d-badge is-small is-words" data-css="--tint:${color}" aria-hidden="true">${e(short)}</span>`;
export function pickRepeat(chosen, done, never = true) {
  return pickTiles({
    title: "Repeat",
    rows: () => RHYTHMS.filter(([name]) => never || name).map(([name, list]) =>
      tiles(name, list.map(([id, short, color]) => tile(id, chosen, rhythmBadge(short, color), id ? REPEATS[id] : "Never")))).join(""),
  }, done);
}

/** A day, chosen from quick tiles or a month laid out as a calendar. */
const monthWords = new Intl.DateTimeFormat(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const dayLetters = new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" });
const dayFull = new Intl.DateTimeFormat(undefined, { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" });
/** `from` is the earliest day that can be chosen, when there is one. */
export function pickDay(title, chosen, done, from = "") {
  const now = daily.sums.today;
  let shown = (chosen || now).slice(0, 7);
  const rows = () => {
    const [year, month] = shown.split("-").map(Number);
    const first = makeDay(year, month, 1);
    const start = firstWeekday;
    const blanks = (weekday(first) - start + 7) % 7;
    const heads = Array.from({ length: 7 }, (_, i) => dayLetters.format(dateOf(addDays("2024-09-01", (start - 1 + i) % 7))));
    const days = Array.from({ length: monthLength(year, month) }, (_, i) => makeDay(year, month, i + 1));
    const quick = [["Today", now], ["Yesterday", addDays(now, -1)], ["Tomorrow", addDays(now, 1)]].filter(([, day]) => day >= from);
    return `${tiles("", quick.map(([name, day]) => tile(day, chosen, badge("calendar", day === now ? "#2FB79A" : "#4A7FB5", "is-small"), name, e(dayFull.format(dateOf(day))))))}
      <div class="d-calendar" role="group" aria-label="${e(monthWords.format(dateOf(first)))}">
        <div class="d-calendar-head"><button type="button" data-go="page-1" aria-label="Month before">${icon("left")}</button><strong>${e(monthWords.format(dateOf(first)))}</strong><button type="button" data-go="page1" aria-label="Month after">${icon("right")}</button></div>
        <div class="d-calendar-grid">${heads.map((h) => `<span class="d-calendar-day" aria-hidden="true">${e(h)}</span>`).join("")}${"<span></span>".repeat(blanks)}${days.map((day) => `<button type="button" data-go="pick" data-id="${day}" ${day === chosen ? 'aria-current="true"' : ""} ${day === now ? 'class="is-today"' : ""} ${day < from ? "disabled" : ""} aria-label="${e(dayWords(day))}">${Number(day.slice(8))}</button>`).join("")}</div>
      </div>`;
  };
  rows.turn = (by) => { shown = addMonths(`${shown}-01`, by).slice(0, 7); };
  return pickTiles({ title, rows }, done);
}

export function pickCategory(type, chosen, done) {
  const flow = flowOf(type);
  let words = "";
  const same = (name) => name.toLowerCase().includes(words.trim().toLowerCase());
  const row = (c) => `<button type="button" class="d-chip" data-go="pick" data-id="${e(c.id)}" ${c.id === chosen ? 'aria-current="true"' : ""}>${categoryBadge(c.id)}<span>${e(c.name)}</span></button>`;
  const rows = () => {
    const { book } = daily;
    const often = words.trim() ? [] : frequent(book, type);
    // The kind that fits comes first, but nothing is out of reach.
    const groups = [...book.groups.filter((g) => g.type === flow), ...book.groups.filter((g) => g.type !== flow)];
    return (often.length ? `<h3>Most used</h3><div class="d-chips">${often.map(row).join("")}</div>` : "") + groups.map((g) => {
      const list = openCategories(book).filter((c) => c.group === g.id && same(c.name));
      return list.length ? `<h3>${e(g.name)}</h3><div class="d-chips">${list.map(row).join("")}</div>` : "";
    }).join("");
  };
  const form = sheet({
    title: "Category", wide: true,
    body: () => `<div class="d-search">${icon("search")}<input type="search" name="words" placeholder="Search categories" aria-label="Search categories" autocomplete="off" /></div><button type="button" class="d-link" data-go="new">New category</button><div data-rows>${rows()}</div>`,
    on(event) {
      if (event.type === "input") {
        words = event.target.value;
        const place = form.dialog.querySelector("[data-rows]");
        place.innerHTML = rows();
        applyDataCss(place);
        return;
      }
      const button = event.target.closest("[data-go]");
      const pick = (id) => {
        form.dialog.close();
        done(id);
      };
      if (button.dataset.go === "new") categoryForm(null, flow, pick);
      else pick(button.dataset.id);
    },
  });
}

/* ---------- Wallets ---------- */

const STARTS = [
  ["Bank account", "spending", "building.columns.fill", "#3D7A9A"], ["Credit card", "spending", "creditcard.fill", "#E0664C"], ["Cash", "spending", "banknote.fill", "#5F9A46"],
  ["Savings", "savings", "chart.line.uptrend.xyaxis", "#2FB79A"], ["Rainy day fund", "savings", "umbrella.fill", "#4F8FBF"], ["Trip", "savings", "airplane", "#8C6BB8"], ["House", "savings", "house.fill", "#DDA033"],
  ["Investments", "investing", "chart.line.uptrend.xyaxis", "#1F9E7A"], ["Retirement", "retirement", "leaf.fill", "#6B8E3D"], ["Child's education", "children", "graduationcap.fill", "#C75F93"],
  ["Loan", "debt", "building.columns.fill", "#6B7FA8"], ["Personal debt", "debt", "person.2.fill", "#C75F93"], ["Car loan", "debt", "car.fill", "#5B63A8"],
];

/** What to store as put in before a wallet's transactions, when all of it so far comes to `typed`. */
const startFor = (book, id, typed, { rates, today }) => {
  const plain = { ...walletOf(book, id), start: 0 };
  return coins(plain.currency, typed - dailySums(book, rates, today).investing([plain]).each.get(id).putIn);
};
const CASH_HINT = "Part of what it is worth now, not extra.";

/** What an investing wallet is worth today and how much of it is cash, saved together. What was put in stays as it is. */
export function valueForm(wallet) {
  const say = (amount) => typedText(amount, wallet.currency);
  let worth = say(coins(wallet.currency, daily.balances.get(wallet.id) || 0));
  let cash = wallet.cash >= 0 ? say(wallet.cash) : "";
  const read = (text) => typedValue(text, wallet.currency);
  return sheet({
    title: "Update value", ready: () => read(worth) !== null && (!cash.trim() || read(cash) >= 0 && read(cash) !== null),
    body: () => `${field("Worth now", money("worth", wallet.currency, worth, "Worth now"))}${field("Cash in it", money("cash", wallet.currency, cash, "Cash in it"), CASH_HINT)}`,
    read({ elements: at }) { [worth, cash] = [at.worth.value, at.cash.value]; },
    submit() {
      const { rates, today } = daily.sums;
      return changeDaily((next) => {
        const now = walletOf(next, wallet.id);
        if (!now) return;
        now.opening = coins(now.currency, read(worth) - (dailySums(next, rates, today).balances().get(now.id) - now.opening));
        if (cash.trim()) now.cash = read(cash);
        else delete now.cash;
        now.valuedOn = today;
      });
    },
  });
}

/** @param {object | null} given the wallet to change, or nothing for a new one @param {string} [first] the field to start in */
export function walletForm(given, first = "") {
  const { book } = daily;
  const isNew = !given;
  const wallet = given ? { ...given } : { id: newId(), name: "", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", country: daily.sums.country || daily.sums.countries[0], currency: "", opening: 0, inNetWorth: true, archived: false };
  wallet.country ??= countryOf(wallet);
  wallet.currency ||= currencyOf(wallet.country);
  const now = daily.balances.get(wallet.id) || 0;
  /** The balance as each type shows it, until someone types another. */
  const untouched = (kind) => (isNew ? "" : typedText(shownBalance(given.kind, kind, coins(wallet.currency, now)), wallet.currency));
  let kindShown = wallet.kind;
  let typed = untouched(kindShown);
  let goal = wallet.goal ? typedText(wallet.goal, wallet.currency) : "";
  let cashTyped = wallet.cash >= 0 ? typedText(wallet.cash, wallet.currency) : "";
  const putNow = given ? daily.sums.investing([given]).each.get(given.id)?.putIn ?? null : null;
  const putShown = putNow === null ? "" : typedText(putNow, wallet.currency);
  let putTyped = putShown;
  const invests = () => HOLDS_CASH.includes(wallet.kind);
  let usual = !isNew && book.settings.wallet === wallet.id;
  const count = book.entries.filter((x) => x.wallet === wallet.id || x.to === wallet.id).length;
  let secret = daily.sharing.private.includes(wallet.id);
  return sheet({
    title: isNew ? "New wallet" : "Edit wallet", focus: Boolean(first), ready: () => Boolean(wallet.name.trim()) && (!invests() || !putTyped.trim() || typedValue(putTyped, wallet.currency) !== null),
    body: () => `${isNew ? `<div class="d-starts" role="group" aria-label="Start from">${STARTS.map(([name, , picture, color], i) => `<button type="button" data-go="start" data-id="${i}" aria-pressed="${wallet.name === name}">${badge(picture, color)}<span>${name}</span></button>`).join("")}</div>` : ""}
      ${field("Name", text("name", wallet.name, 'maxlength="60" autocomplete="off"'))}
      ${field("Type", select("kind", Object.entries(KINDS), wallet.kind))}
      ${field("Country", `<select name="country"><optgroup label="Yours">${options(daily.sums.countries.map((c) => [c, flagged(c)]), wallet.country)}</optgroup><optgroup label="More countries">${options([...COUNTRIES.values()].filter((c) => !daily.sums.countries.includes(c.code)).map((c) => [c.code, `${flagOf(c.code)} ${c.name}`]), wallet.country)}</optgroup></select>`)}
      ${field("Currency", select("currency", currencyChoices(wallet.country, wallet.currency), wallet.currency, count ? "disabled" : ""), count ? "The currency can't change once a wallet has transactions." : "")}
      ${field(wallet.kind === "debt" ? "Still to pay" : invests() ? "Worth now" : isNew ? "In it today" : "Balance now", money("balance", wallet.currency, typed, invests() ? "Worth now" : "Balance"))}
      ${invests() ? field("You put in so far", money("putIn", wallet.currency, putTyped, "You put in so far", first === "putIn" ? "data-first" : ""), "Everything you have moved in, less what you took out. Leave empty if you don't know.") + field("Cash in it", money("cash", wallet.currency, cashTyped, "Cash in it"), CASH_HINT) : ""}
      ${wallet.kind === "debt" ? "" : field("Goal", money("goal", wallet.currency, goal, "Goal"))}
      ${wallet.kind === "debt" ? "" : field("Investment", select("invest", [["", "No"], ...INVESTING], wallet.invest ?? ""), wallet.invest ? "Money you move into this wallet can fill Investments in Barakah." : wallet.kind === "investing" ? "Say what it holds, and money you move into it can fill Investments in Barakah." : "")}
      ${toggle("inNetWorth", "Count in net worth", wallet.inNetWorth)}${toggle("usual", "Use for new transactions", usual)}
      ${daily.sharing.on ? `${toggle("private", "Private", secret)}<small class="muted">Nobody you share with sees this wallet or its transactions.</small>` : ""}
      ${isNew ? "" : `${toggle("archived", "Archive", wallet.archived)}<small class="muted">An archived wallet is hidden from lists. Its history stays.</small>`}
      ${swatches("color", COLORS, wallet.color)}${icons(wallet.icon, wallet.color)}`,
    read({ elements: at }) {
      if (at.private) secret = at.private.checked;
      Object.assign(wallet, { name: at.name.value, kind: at.kind.value, country: at.country.value, currency: at.currency.value, inNetWorth: at.inNetWorth.checked, archived: Boolean(at.archived?.checked), color: at.color.value, icon: at.icon.value || wallet.icon });
      if (at.invest?.value) wallet.invest = at.invest.value;
      else delete wallet.invest;
      typed = at.balance.value;
      if (at.goal) goal = at.goal.value;
      if (at.cash) cashTyped = at.cash.value;
      if (at.putIn) putTyped = at.putIn.value;
      usual = at.usual.checked;
    },
    on(event, redraw) {
      const start = event.target.closest?.('[data-go="start"]');
      if (start) [wallet.name, wallet.kind, wallet.icon, wallet.color] = STARTS[start.dataset.id];
      if (typed === untouched(kindShown)) typed = untouched(wallet.kind);
      kindShown = wallet.kind;
      if (event.target.name === "country" && !count) wallet.currency = currencyOf(wallet.country);
      if (start || ["country", "kind", "currency", "color", "invest"].includes(event.target.name)) redraw();
    },
    submit() {
      const saved = { ...wallet, name: wallet.name.trim() };
      const target = wallet.kind === "debt" ? null : typedValue(goal, wallet.currency);
      if (target > 0) saved.goal = target;
      else delete saved.goal;
      const cash = invests() && cashTyped.trim() ? typedValue(cashTyped, wallet.currency) : null;
      if (cash >= 0 && cash !== null) saved.cash = cash;
      else delete saved.cash;
      const wanted = wantedBalance(wallet.kind, typedValue(typed, wallet.currency) ?? 0, isNew ? null : coins(wallet.currency, now));
      const { rates, today } = daily.sums;
      // Made private before it is saved, so nobody else sees it, even for a moment.
      const { on, private: hidden } = daily.sharing;
      const keep = () => (on && secret !== hidden.includes(saved.id) ? shareDaily(on, secret ? [...hidden, saved.id] : hidden.filter((id) => id !== saved.id)) : Promise.resolve());
      const save = () => changeDaily((next) => {
        // The first wallet somewhere new must not move the limits already set.
        if (!countriesOf(next).includes(saved.country) && (next.wallets.length || next.settings.countries)) settle(next, rates);
        const old = walletOf(next, saved.id);
        // What was in it at the start moves, so its transactions stay as they are.
        const moved = isNew || !old ? 0 : dailySums(next, rates, today).balances().get(saved.id) - old.opening;
        const wallet = { ...saved, opening: wanted === null ? old?.opening ?? saved.opening : coins(saved.currency, wanted - moved) };
        // Taken out with null: leaving one out says nothing, as an older app does (lib/dailyBook.js).
        const note = (name, value) => { if (value != null) wallet[name] = value; else if (old?.[name] != null) wallet[name] = null; else delete wallet[name]; };
        note("valuedOn", !invests() ? null : (isNew ? typed.trim() : wanted !== null) ? today : old?.valuedOn);
        note("start", invests() ? old?.start : null);
        put(next.wallets, wallet);
        const all = putTyped.trim() ? typedValue(putTyped, saved.currency) : isNew && !wanted ? 0 : null;
        if (invests() && (isNew || putTyped !== putShown)) note("start", all === null ? null : startFor(next, saved.id, all, { rates, today }));
        if (usual) next.settings.wallet = saved.id;
        else if (next.settings.wallet === saved.id) delete next.settings.wallet;
      });
      // Private first; shown again only once the wallet is saved.
      return secret ? keep().then(save) : save().then(keep);
    },
    remove: isNew ? null : {
      name: "Delete wallet", title: `Delete ${given.name}?`, yes: "Delete",
      words: count ? `Its ${count} transaction${count === 1 ? "" : "s"} go too, and this can't be undone. To keep them, archive it instead.` : "This can't be undone.",
      run: () => changeDaily((next) => removeWallet(next, wallet.id, daily.sums.today, daily.sums.rates)),
    },
  });
}

/** A country's own currency first, then the person's others, then the rest. */
function currencyChoices(country, keep) {
  const near = [...new Set([currencyOf(country), keep, ...daily.sums.countries.map(currencyOf), "USD"])].filter(Boolean);
  return [...near, ...[...MONEY.keys()].filter((x) => !near.includes(x))].map((x) => [x, `${MONEY.get(x).name} (${x})`]);
}

/**
 * Ticks countries in a list that can be searched. Daily and the yearly pages share it.
 * @param {{ chosen: string[], intro: string, note: string, most: number, detail: (code: string) => string, locked: (code: string) => boolean, save: (list: string[]) => Promise<void> | void }} o
 */
export function chooseCountries(o) {
  const chosen = new Set(o.chosen);
  let search = "";
  const row = ({ code, name, currency }) => `<label class="d-toggle"><span>${flagOf(code)} ${e(name)}<small>${[MONEY.get(currency).name, o.detail(code)].filter(Boolean).map(e).join(", ")}</small></span><input type="checkbox" name="country-${code}" ${chosen.has(code) ? "checked" : ""} ${o.locked(code) || (chosen.size >= o.most && !chosen.has(code)) ? "disabled" : ""} /></label>`;
  return sheet({
    title: "Your countries", ready: () => chosen.size > 0,
    body() {
      const words = search.trim().toLowerCase();
      const all = [...COUNTRIES.values()];
      const found = all.filter((c) => !chosen.has(c.code) && [c.name, c.short, c.currency, MONEY.get(c.currency).name].some((x) => x.toLowerCase().includes(words)));
      return `<p>${e(o.intro)}</p>
        ${[...chosen].map((c) => row(COUNTRIES.get(c))).join("")}
        ${[...chosen].some(o.locked) ? `<p class="muted">${e(o.note)}</p>` : ""}
        <div class="d-search">${icon("search")}<input type="search" name="search" value="${e(search)}" placeholder="Search countries or currencies" aria-label="Search countries or currencies" autocomplete="off" /></div>
        ${chosen.size >= o.most ? `<p class="muted">You can have ${o.most} countries.</p>` : ""}
        ${found.map(row).join("") || '<p class="muted">No country by that name.</p>'}`;
    },
    on(event, redraw) {
      const { name = "", checked, value } = event.target;
      if (event.type !== "input") return;
      if (name === "search") search = value;
      if (name.startsWith("country-")) chosen[checked ? "add" : "delete"](name.slice(8));
      redraw();
    },
    submit: () => o.save([...chosen]),
  });
}

/** Which countries someone keeps money in. */
export function countriesForm() {
  const { book } = daily;
  const used = (code) => book.wallets.filter((w) => countryOf(w) === code).length;
  const limits = (code) => book.budget.sections.some((s) => s.country === code);
  return chooseCountries({
    chosen: daily.sums.countries, most: 40,
    intro: "Choose every country you keep or spend money in. Daily then shows each one in its own currency, and all of them together.",
    note: "A country stays while it has wallets or budget limits.",
    detail: (code) => (used(code) ? `${used(code)} wallet${used(code) === 1 ? "" : "s"}` : ""),
    locked: (code) => used(code) > 0 || limits(code),
    save(list) {
      const { rates } = daily.sums;
      return changeDaily((next) => {
        if (next.wallets.length || next.budget.sections.length) settle(next, rates);
        // Someone starting out sees totals in the money of the country they chose.
        else if (!next.entries.length) next.settings.currency = currencyOf(list[0]);
        next.settings.countries = list;
      });
    },
  });
}

/* ---------- Categories and groups ---------- */

export function categoryForm(given, flow = "expense", done) {
  const { book } = daily;
  const category = given ? { ...given } : { id: newId(), name: "", group: (book.groups.find((g) => g.type === flow) ?? book.groups[0])?.id ?? "", icon: "tag.fill" };
  return sheet({
    title: given ? "Edit category" : "New category", ready: () => Boolean(category.name.trim() && category.group),
    body: () => `${field("Name", text("name", category.name, 'maxlength="60" autocomplete="off"'))}${field("Group", select("group", daily.book.groups.map((g) => [g.id, g.name]), category.group), "Its colour comes from the group.")}
      ${given ? `${toggle("removed", "Hidden", category.removed)}<small class="muted">A hidden category keeps its old transactions and is not offered for new ones.</small>` : ""}${icons(category.icon, daily.book.groups.find((g) => g.id === category.group)?.color ?? "#6B7FA8")}`,
    read({ elements: at }) {
      Object.assign(category, { name: at.name.value, group: at.group.value, icon: at.icon.value || category.icon });
      if (at.removed?.checked) category.removed = true;
      else delete category.removed;
    },
    on: (event, redraw) => event.target.name === "group" && redraw(),
    async submit() {
      const saved = { ...category, name: category.name.trim() };
      await changeDaily((next) => put(next.categories, saved));
      done?.(saved.id);
    },
  });
}

export function groupForm(given) {
  const group = given ? { ...given } : { id: newId(), name: "", color: "#3D7A9A", type: "expense" };
  const used = daily.book.categories.some((c) => c.group === group.id);
  return sheet({
    title: given ? "Edit group" : "New group", ready: () => Boolean(group.name.trim()),
    body: () => `${field("Name", text("name", group.name, 'maxlength="60" autocomplete="off"'))}${field("For", select("type", Object.entries(FLOWS), group.type))}${swatches("color", COLORS, group.color)}${given && used ? '<small class="muted">To delete this group, move its categories to another group first.</small>' : ""}`,
    read({ elements: at }) {
      Object.assign(group, { name: at.name.value, type: at.type.value, color: at.color.value });
    },
    submit: () => changeDaily((next) => put(next.groups, { ...group, name: group.name.trim() })),
    remove: !given || used ? null : {
      name: "Delete group", title: `Delete ${given.name}?`, words: "It has no categories in it.", yes: "Delete",
      run: () => changeDaily((next) => { if (!next.categories.some((c) => c.group === group.id)) next.groups = next.groups.filter((g) => g.id !== group.id); }),
    },
  });
}

/* ---------- Budget ---------- */

export function sectionForm(given) {
  const { book, sums } = daily;
  const several = sums.countries.length > 1;
  const section = given ? structuredClone(given) : { id: newId(), name: "", fixed: false, lines: [] };
  // With more than one country, each section is one country's, in its money.
  let country = given ? sectionCountry(book, given) : sums.country || sums.countries[0];
  const moneyNow = () => (several || section.country ? currencyOf(country) : book.settings.currency);
  const was = section.country ? currencyOf(section.country) : book.settings.currency;
  const typed = Object.fromEntries(section.lines.map((x) => [x.category, x.amount > 0 ? typedText(coins(moneyNow(), exchange(sums.rates, x.amount, was, moneyNow())), moneyNow()) : ""]));
  // A category has one limit in each country, so those in its other sections are taken.
  const taken = () => new Set(daily.book.budget.sections.filter((s) => s.id !== section.id && (!several || sectionCountry(daily.book, s) === country)).flatMap((s) => s.lines).map((x) => x.category));
  let problem = "";
  return sheet({
    title: given ? "Edit section" : "New section", ready: () => Boolean(section.name.trim()),
    body: () => `${field("Name", text("name", section.name, 'maxlength="60" autocomplete="off" placeholder="Such as Bills"'))}${several ? (given ? `<div class="d-pair"><span>Country</span><strong>${flagged(country)}</strong></div>` : field("Country", select("country", sums.countries.map((c) => [c, flagged(c)]), country))) : ""}${toggle("fixed", "Fixed costs", section.fixed)}<small class="muted">Fixed costs, such as rent, are taken off what is left even before you pay them.</small>
      <h3>Limits for each month</h3>${section.lines.map((x) => { const name = categoryOf(daily.book, x.category)?.name ?? "Other"; return `<div class="d-limit">${categoryBadge(x.category, "is-small")}<span>${e(name)}</span>${money(`limit-${x.category}`, moneyNow(), typed[x.category], `Limit for ${name}`)}<button type="button" class="d-link" data-go="drop" data-id="${e(x.category)}" aria-label="Take out ${e(name)}">${icon("close")}</button></div>`; }).join("")}
      ${problem ? `<p class="d-problem">${problem}</p>` : ""}<button type="button" data-go="add">${icon("plus")}Add a category</button>`,
    read({ elements: at }) {
      section.name = at.name.value;
      section.fixed = at.fixed.checked;
      if (at.country) country = at.country.value;
      for (const x of section.lines) typed[x.category] = at[`limit-${x.category}`]?.value ?? "";
    },
    on(event, redraw) {
      if (event.target.name === "country") redraw();
      const button = event.type === "click" && event.target.closest("[data-go]");
      if (!button) return;
      problem = "";
      if (button.dataset.go === "drop") section.lines = section.lines.filter((x) => x.category !== button.dataset.id);
      else {
        pickCategory("expense", "", (id) => {
          if (taken().has(id)) problem = "That category already has a limit in another section.";
          else if (!section.lines.some((x) => x.category === id)) section.lines.push({ category: id, amount: 0 });
          redraw();
        });
      }
      redraw();
    },
    submit() {
      const saved = { ...section, name: section.name.trim(), lines: section.lines.map((x) => ({ category: x.category, amount: Math.max(0, typedValue(typed[x.category] || "", moneyNow()) ?? 0) })) };
      if (several) saved.country = country;
      return changeDaily((next) => {
        if (several) settle(next, sums.rates);
        put(next.budget.sections, saved);
      });
    },
    remove: !given ? null : { name: "Delete section", title: "Delete this section?", words: "Its limits go. Your transactions stay.", yes: "Delete", run: () => changeDaily((next) => { next.budget.sections = next.budget.sections.filter((s) => s.id !== section.id); }) },
  });
}

/**
 * A monthly giving goal: the limit on a giving category, read as an amount to reach.
 * It lives in the budget, so the website and the iPhone share it with nothing new to store.
 */
export function givingGoalForm() {
  const { book, sums } = daily;
  const several = sums.countries.length > 1;
  const giving = book.categories.filter((c) => c.group === "giving" && !c.removed);
  if (!giving.length) return sheet({ title: "Giving goal", ready: () => false, body: () => '<p class="muted">Add a category to the Giving group first, such as Charity.</p>', read() {}, submit() {} });
  let country = sums.country || sums.countries[0];
  let category = (giving.find((c) => c.id === "charity") || giving[0]).id;
  const inCountry = (b, s) => !several || sectionCountry(b, s) === country;
  const found = (b) => b.budget.sections.filter((s) => inCountry(b, s)).find((s) => s.lines.some((x) => x.category === category));
  const moneyFor = (section) => (section?.country ? currencyOf(section.country) : several ? currencyOf(country) : book.settings.currency);
  const typedFor = () => {
    const section = found(book);
    const line = section?.lines.find((x) => x.category === category);
    return line?.amount > 0 ? typedText(line.amount, moneyFor(section)) : "";
  };
  let typed = typedFor();
  const existing = () => Boolean(found(book)?.lines.find((x) => x.category === category)?.amount > 0);
  return sheet({
    title: "Giving goal", ready: () => (typedValue(typed, moneyFor(found(book))) ?? 0) > 0,
    body: () => `<p class="muted">How much you hope to give each month. Barakah shows how close you are, and going past it counts as good news.</p>
      ${several ? field("Country", select("country", sums.countries.map((c) => [c, flagged(c)]), country)) : ""}
      ${giving.length > 1 ? field("Counts giving to", select("category", giving.map((c) => [c.id, c.name]), category)) : ""}
      ${field("Each month", money("goal", moneyFor(found(book)), typed, "Monthly giving goal"))}`,
    read({ elements: at }) {
      typed = at.goal.value;
    },
    on(event, redraw) {
      if (!["country", "category"].includes(event.target.name)) return;
      if (event.target.name === "country") country = event.target.value;
      else category = event.target.value;
      typed = typedFor();
      redraw();
    },
    submit() {
      const amount = Math.max(0, typedValue(typed, moneyFor(found(book))) ?? 0);
      return changeDaily((next) => {
        if (several) settle(next, sums.rates);
        let section = found(next);
        if (!section) {
          section = next.budget.sections.filter((s) => inCountry(next, s)).find((s) => s.name === "Giving") || { id: newId(), name: "Giving", fixed: false, lines: [], ...(several ? { country } : {}) };
          if (!next.budget.sections.includes(section)) next.budget.sections.push(section);
        }
        const line = section.lines.find((x) => x.category === category);
        if (line) line.amount = coins(moneyFor(section), amount);
        else section.lines.push({ category, amount: coins(moneyFor(section), amount) });
      });
    },
    // Asked again for each category and country chosen above.
    get remove() { return !existing() ? null : {
      name: "Delete goal", title: "Delete this giving goal?", words: "Your giving stays in your transactions.", yes: "Delete",
      run: () => changeDaily((next) => {
        const section = found(next);
        if (!section) return;
        section.lines = section.lines.filter((x) => x.category !== category);
        if (!section.lines.length && section.name === "Giving") next.budget.sections = next.budget.sections.filter((s) => s !== section);
      }),
    }; },
  });
}

export function budgetForm() {
  const { sections: _sections, ...rules } = structuredClone(daily.book.budget);
  rules.order = insightsOf(rules);
  return sheet({
    title: "Budget settings",
    body: () => `${field("Month starts on day", select("startDay", Array.from({ length: 28 }, (_, i) => [i + 1, i + 1]), rules.startDay), "Choose your payday to follow the month from one salary to the next.")}
      <h3>Take off what is left</h3>${toggle("other", "Spending outside the plan", rules.other)}${toggle("savings", "Money moved to savings", rules.savings)}${toggle("debt", "Money paid off debts", rules.debt)}
      <h3>Insight cards</h3>${rules.order.map((id, i) => `<div class="d-order">${toggle(`show-${id}`, INSIGHTS[id], !rules.hidden.includes(id))}<button type="button" class="d-link" data-go="up-${id}" aria-label="Move ${INSIGHTS[id]} up" ${i ? "" : "disabled"}>${icon("up")}</button></div>`).join("")}`,
    read({ elements: at }) {
      Object.assign(rules, { startDay: Number(at.startDay.value), other: at.other.checked, savings: at.savings.checked, debt: at.debt.checked, hidden: rules.order.filter((id) => !at[`show-${id}`].checked) });
    },
    on(event, redraw) {
      const go = event.type === "click" && event.target.closest("[data-go]")?.dataset.go;
      if (!go) return;
      const place = rules.order.indexOf(go.slice(3));
      rules.order.splice(place - 1, 0, ...rules.order.splice(place, 1));
      redraw();
    },
    submit: () => changeDaily((next) => Object.assign(next.budget, structuredClone(rules))),
  });
}

/* ---------- Settings, on their own page. Each change saves at once. ---------- */

export function settingsBody() {
  const { settings } = daily.book;
  const { rates, countries } = daily.sums;
  const others = [...new Set([...countries.map(currencyOf), ...daily.book.wallets.map((w) => w.currency)])].filter((x) => x !== settings.currency);
  const about = others.slice(0, 4).map((x) => {
    // The stronger money is the one that counts as 1: ₹85 for $1, never $0.01 for ₹1.
    const [one, more] = exchange(rates, 1, settings.currency, x) >= 1 ? [settings.currency, x] : [x, settings.currency];
    return `${moneyText(more, exchange(rates, 1, one, more))} for ${moneyText(one, 1)}`;
  }).join(", ");
  return `<form class="d-settings"><section class="d-panel"><h3>Countries</h3>${countries.map((c) => `<div class="d-pair"><span>${flagged(c)}</span><strong>${e(MONEY.get(currencyOf(c)).name)}</strong></div>`).join("")}<button type="button" data-d="countries" data-v="">Add or remove countries</button></section>
    <section class="d-panel">${field(countries.length > 1 ? "Show all countries together in" : "Currency", select("currency", [...new Set([settings.currency, ...countries.map(currencyOf), "USD", "INR"])].map((x) => [x, MONEY.get(x).name]), settings.currency), `${countries.length > 1 ? "Each country on its own is always in its own currency." : "Totals are shown in this currency."}${about ? ` Exchange rates now: ${about}.` : ""}`)}${toggle("decimals", "Show cents", settings.decimals)}${toggle("roundTotals", "Round totals", settings.roundTotals)}</section>
    <section class="d-panel"><h3>New transactions start with</h3>${field("Expense", `<select name="expenseCategory">${categoryOptions("expense", settings.expenseCategory)}</select>`)}${field("Income", `<select name="incomeCategory">${categoryOptions("income", settings.incomeCategory)}</select>`)}
      ${field("Wallet", select("wallet", [["", "First spending wallet"], ...openWallets(daily.book).map((w) => [w.id, w.name])], settings.wallet))}</section>
    ${colorsPanel()}</form>`;
}

/* Page colours. The rows and the little pages are drawn from `picked`, so a choice shows before it is saved. */
let colorPage = "overview";
let picked = {};
export const pickColorPage = (page) => { colorPage = page; };
const colorRow = (key, title) => `<fieldset class="d-swatches" data-row="${key}"><legend>${title}</legend>${Object.entries(PAGE_COLORS).map(([color, name]) => `<label data-css="--tint:${color}" title="${name}"><input type="radio" name="${key}" value="${color}" aria-label="${name}" /></label>`).join("")}
  <label class="d-any"><span><input type="color" name="${key}-any" aria-label="${title}, any colour" /></span>Any colour</label></fieldset>
  <p class="d-darkened" data-darkened="${key}" role="status"></p>`;
const miniPage = (id) => `<span class="d-mini" data-mini="${id}" aria-hidden="true"><i class="is-top"><b></b><b></b></i><i class="is-card"><b></b><b></b><b></b><b></b><b></b><u></u></i><i class="is-card"><s></s><s></s></i><i class="is-button"></i></span>`;
function colorsPanel() {
  picked = allColors(daily.book.settings);
  const { name, top, rest } = COLOR_PAGES[colorPage];
  return `<section class="d-panel d-colours"><h3>Page colours</h3><p class="muted">Yours alone, on every device you use. Choose a page, then its colours.</p>
    <div class="d-minis" role="group" aria-label="Page to colour">${Object.entries(COLOR_PAGES).map(([id, page]) => `<button type="button" data-d="colour-page" data-v="${id}" aria-pressed="${id === colorPage}">${miniPage(id)}${page.name}</button>`).join("")}</div>
    <div class="d-colour-rows" role="group" aria-label="${name} colours">${colorRow(top, "Top")}${toggle(`${rest}-match`, "Match the top", !picked[rest])}<div data-rest>${colorRow(rest, "Rest of the page")}</div></div>
    <button type="button" class="d-link" data-d="colours-reset" data-v="">Reset to original</button></section>`;
}
/** Shows what is picked: the ring on the chosen colour, the second row, and the little pages. */
export function drawColors(host, picking = null) {
  const panel = host.querySelector(".d-colours");
  if (!panel) return;
  if (picking) picked[picking.name.replace("-any", "")] = picking.value.toUpperCase();
  const { top, rest } = COLOR_PAGES[colorPage];
  panel.querySelector("[data-rest]").hidden = !picked[rest];
  for (const key of [top, rest]) {
    const color = (picked[key] || picked[top]).toUpperCase();
    for (const radio of panel.querySelectorAll(`[type="radio"][name="${key}"]`)) radio.checked = radio.value === color;
    const any = panel.querySelector(`[name="${key}-any"]`);
    if (any !== picking) any.value = color.toLowerCase();
    any.parentElement.classList.toggle("is-chosen", !PAGE_COLORS[color]);
    any.parentElement.style.setProperty("--tint", color);
    const words = isDarkened(color) ? "Darkened a little so white text stays readable." : "";
    const note = panel.querySelector(`[data-darkened="${key}"]`);
    if (note.textContent !== words) note.textContent = words;
  }
  for (const mini of panel.querySelectorAll("[data-mini]")) {
    const colors = pageColors(picked, mini.dataset.mini);
    mini.style.setProperty("--mini-top", fillColor(colors.top));
    for (const [name, value] of Object.entries(shadesOf(colors.rest, getTheme() === "dark"))) mini.style.setProperty(`--mini-${name}`, value);
  }
}
const keepPicked = (change) => changeDaily((next) => Object.assign(next.settings, change));
export function saveColor(input, host) {
  const { top } = COLOR_PAGES[colorPage];
  const key = input.name.replace(/-(any|match)$/, "");
  picked[key] = input.type === "checkbox" ? (input.checked ? "" : picked[top]) : input.value.toUpperCase();
  drawColors(host, input.type === "color" ? input : null);
  return keepPicked({ [key]: picked[key] });
}
export const resetColors = () => keepPicked(originalColors());
export function saveSetting(input) {
  const { name, value, checked, type } = input;
  const { rates } = daily.sums;
  return changeDaily((next) => {
    if (name === "currency") showIn(next, value, rates);
    else if (name === "wallet" && !value) delete next.settings.wallet;
    else next.settings[name] = type === "checkbox" ? checked : value;
  });
}

/* ---------- Files ---------- */

async function readText(file) {
  if (file.size > IMPORT_MAX_BYTES) throw new Error("This file is too big. Export a shorter time and import it in parts.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x50 && bytes[1] === 0x4b) return excelText(bytes);
  const wrong = wrongFile(bytes);
  if (wrong) throw new Error(wrong);
  return fileText(bytes);
}

/** The page of an Excel file that holds transactions, as CSV: Barakah's own page first, then the first page with rows. */
function excelText(bytes) {
  let pages;
  try {
    pages = readWorkbook(bytes);
  } catch (error) {
    throw new Error(error?.readable ? error.message : "Barakah could not read this Excel file. Save it again as .xlsx or CSV.", { cause: error });
  }
  const named = (name) => pages.find(([page]) => page.toLowerCase() === name.toLowerCase());
  const page = named("For import") ?? named("Daily") ?? (named(DATA_PAGE) ? null : pages.find(([, rows]) => rows.filter((r) => r.length).length > 1));
  if (!page) throw new Error(named(DATA_PAGE) ? "This file holds years, not Daily. Open Reports and backup, then Import, to bring it in." : "This Excel file has no rows to import.");
  return pageAsCsv(page[1]);
}

export function importForm(done, chosen = null) {
  let file = null;
  let name = "";
  let result = null;
  let problem = "";
  const count = () => (result = importInto(file, daily.book, daily.sums.today, { rates: daily.sums.rates }));
  const earlier = () => {
    const list = importsOf(daily.book);
    if (!list.length) return "";
    const when = (x) => (x.at ? new Date(x.at * 1000).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : "Before Dec 2026");
    return `<h3>Earlier imports</h3><p class="muted">Remove takes out only what that import added. Transactions you typed and other imports stay.</p><div class="d-rows">${list.map((x) => `<div class="d-pair"><span>${e(x.name)}<small>${when(x)}, ${x.left.toLocaleString("en-US")} ${x.left === 1 ? "transaction" : "transactions"}</small></span><button type="button" class="d-link" data-go="forget:${e(x.id)}" aria-label="Remove ${e(x.name)}">Remove</button></div>`).join("")}</div>`;
  };
  const take = async (chosenFile) => {
    try {
      [name, file, problem] = [chosenFile.name, Object.assign(readImport(await readText(chosenFile)), { name: chosenFile.name }), ""];
      count();
    } catch (error) {
      [file, problem] = [null, error.message];
    }
  };
  const names = (title, list) => (list.length ? `<div class="d-pair"><span>${title}: ${list.length}<small>${list.map(e).join(", ")}</small></span></div>` : "");
  const form = sheet({
    title: "Import", save: "Import", wide: true,
    start: (redraw) => chosen && void take(chosen).then(redraw), ready: () => Boolean(result && !result.full && (result.added || result.removed || result.setUp.length || result.newCategories.length)),
    body: () => !file ? `<label class="d-file primary"><input type="file" name="file" accept=".csv,.tsv,.txt,.xlsx,text/csv,text/plain,text/tab-separated-values,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" />Choose a file</label>${problem ? `<p class="d-problem" role="alert">${e(problem)}</p>` : ""}<p class="muted">A CSV or Excel file.</p>${IMPORT_GUIDE}${IMPORT_MORE}${earlier()}`
      : `<h3>${e(name)}</h3>${result.full ? `<p class="d-problem" role="alert">${result.full}</p>` : ""}${!result.added && result.known && !result.skipped.length ? '<p class="muted">Everything in this file is already here.</p>' : ""}<div class="d-pair"><span>Will be added</span><strong>${result.added}</strong></div>${result.known ? `<div class="d-pair"><span>Already here</span><strong>${result.known}</strong></div>` : ""}${result.removed ? `<div class="d-pair"><span>Earlier imports taken out</span><strong>${result.removed}</strong></div>` : ""}${names("Wallets set up", result.setUp)}${names("New wallets", result.newWallets.filter((n) => !result.setUp.includes(n)))}${names("New categories", result.newCategories)}
        ${result.shortened ? `<p class="d-count is-full">${result.shortened} ${result.shortened === 1 ? "note is" : "notes are"} longer than ${NOTE_MOST} characters. Only the first ${NOTE_MOST} of each will be kept.</p>` : ""}
        ${result.skipped.length ? `<details class="d-guide" ${result.added ? "" : "open"}><summary>${result.skipped.length.toLocaleString("en-US")} left out, and how to fix ${result.skipped.length === 1 ? "it" : "them"}</summary>${result.skipped.slice(0, 50).map((x) => `<p class="muted">Row ${x.row}. ${e(x.reason)}</p>`).join("")}${result.skipped.length > 50 ? `<p class="muted">And ${(result.skipped.length - 50).toLocaleString("en-US")} more.</p>` : ""}</details>` : ""}
        ${daily.book.entries.some(wasImported) ? `${toggle("replace", "Replace earlier imports", file.replace)}<p class="muted">Takes out transactions you imported before that are not in this file. Ones you typed in stay.</p>` : ""}
        ${file.dayUnsure ? field("Dates are written", select("dayFirst", [["", "Month first"], ["1", "Day first"]], file.dayFirst ? "1" : ""), "The dates in this file could be read either way. Check the first ones below.") : ""}
        ${result.added ? `<h3>The first few</h3>${result.book.entries.slice(-result.added).slice(0, 4).map((x) => `<div class="d-pair"><span>${e(x.note || categoryOf(result.book, x.category)?.name || TYPES[x.type])}<small>${TYPES[x.type]}, ${dayWords(x.date)}, ${e(walletOf(result.book, x.wallet)?.name ?? "")}</small></span><strong>${moneyText(walletOf(result.book, x.wallet)?.currency ?? "USD", x.amount)}</strong></div>`).join("")}` : ""}
        <h3>Columns</h3>${Object.entries(FIELDS).map(([id, [label]]) => field(label, select(`column-${id}`, [["", "Not in the file"], ...file.heads.map((h, i) => [i, h || `Column ${i + 1}`])], file.columns[id]))).join("")}<p class="muted">Barakah guessed these from the names in the file. ${result.setUp.length ? "Wallet balances come from the file." : "New wallets start at zero, so set each one's balance after the import."}</p>`,
    async on(event, redraw) {
      const { name: at, value, files, checked } = event.target;
      const go = event.target.closest?.("[data-go]")?.dataset.go ?? "";
      if (event.type === "click" && go === "sample") {
        return void saveSample();
      }
      if (event.type === "click" && go.startsWith("forget:")) {
        const x = importsOf(daily.book).find((y) => y.id === go.slice(7));
        if (!x) return;
        const sure = await confirmDaily({ title: `Remove ${x.name}?`, words: `Takes out the ${x.left.toLocaleString("en-US")} ${x.left === 1 ? "transaction" : "transactions"} this import added, and any wallet or category it made that nothing else uses. You can import the file again later.`, yes: "Remove" });
        if (!sure || !(await proveItsYou("Confirm it's you", `To remove ${x.name}, enter your password.`))) return;
        let gone = 0;
        try {
          await changeDaily((next) => {
            const out = removeImport(next, x.id);
            gone = out.removed;
            Object.assign(next, out.book);
          });
          problem = "";
        } catch (error) {
          problem = error?.message || "Could not remove it. Try again.";
          return redraw();
        }
        redraw();
        return void done(gone === 1 ? "1 transaction removed" : `${gone.toLocaleString("en-US")} transactions removed`, true);
      }
      if (event.type !== "input") return;
      if (at === "file") {
        if (!files[0]) return;
        await take(files[0]);
      } else if (at === "dayFirst") file.dayFirst = Boolean(value);
      else if (at === "replace") file.replace = checked;
      else if (at?.startsWith("column-")) {
        if (value === "") delete file.columns[at.slice(7)];
        else file.columns[at.slice(7)] = Number(value);
      }
      if (file) count();
      redraw();
    },
    async submit() {
      const { added } = result;
      if (result.removed && !(await proveItsYou("Confirm it's you", `This import takes out ${result.removed.toLocaleString("en-US")} earlier imported ${result.removed === 1 ? "transaction" : "transactions"}. Enter your password to go on.`))) {
        throw new Error("Nothing was imported. Taking out earlier imports needs your password.");
      }
      // Read again onto the newest book, so nothing from another device is lost.
      await changeDaily((next) => {
        const made = importInto(file, next, daily.sums.today, { rates: daily.sums.rates });
        if (made.full) throw new Error(made.full);
        Object.assign(next, made.book);
      });
      done(added === 1 ? "1 transaction added" : `${added.toLocaleString("en-US")} transactions added`);
    },
  });
  return form;
}

/* ---------- Totals to the family ledger ---------- */

/**
 * Income, expenses and investments for one country, checked before they go into Barakah.
 * @param {{ country: string, year: number, month?: number }} given
 * @param {{ plan: Function, send: Function }} ledger
 */
export function sendForm({ country, year, month }, ledger) {
  // The wallets that hold investments, chosen here and kept with the wallets.
  const could = daily.book.wallets.filter((w) => w.kind !== "debt" && countryOf(w) === country);
  const marked = new Map(could.filter((w) => w.invest).map((w) => [w.id, w.invest]));
  const start = JSON.stringify([...marked].sort());
  const chose = () => JSON.stringify([...marked].sort()) !== start;
  const moved = daily.sums.movedInto(country, year, month);
  // Ticked ones first, then those that money was moved into. Everything else is one tap away.
  const order = [...could].sort((a, b) => Number(marked.has(b.id)) - Number(marked.has(a.id)) || (moved.get(b.id) ?? 0) - (moved.get(a.id) ?? 0));
  const near = new Set(order.filter((w) => marked.has(w.id) || (investingGuess(w.name) !== "other" && moved.get(w.id) > 0)).map((w) => w.id));
  const before = daily.book.settings.sends?.find((x) => x.country === country);
  // What was copied into Daily is the same money, so it starts as replaced.
  const [skip, replace] = [new Set(before?.skip), new Set(month ? [] : ledger.copied?.(daily.book.entries.map((x) => x.id), country, year) ?? [])];
  const to = Object.fromEntries((before?.to ?? []).map((x) => [x.category, x.to]));
  let keep = Boolean(before);
  const all = () => sendAsks(daily.sums, country, year, month, marked).map((ask) => ({ ...ask, skip: [...skip], to, replace: [...replace] }));
  const flip = (set, id, on) => (on ? set.add(id) : set.delete(id));
  const row = (name, value, strong) => `<div class="d-pair ${strong ? "is-strong" : ""}"><span>${name}</span><strong>${e(value)}</strong></div>`;
  const opened = new Set();
  const typed = (rows) => rows.map((x) => toggle(`replace-${x.id}`, `${e(x.label)}<small>${e(x.value)}</small>`, x.on)).join("");
  const list = (plan) => (!plan.lines.length && !plan.gone.length ? "" : `<section class="d-send-list"><h3>${plan.title}</h3>
    ${row("From Daily", plan.sum)}${row("In Family now", plan.before)}${row("After this", plan.after, true)}
    ${plan.lines.map((x) => `<div class="d-send">${toggle(`on-${x.category}`, `${e(x.label)}<small><b>${e(x.value)}</b>${x.was ? `, ${x.same ? "already there" : `was ${e(x.was)}`}` : ""}</small>`, x.on)}${x.on ? `<select name="to-${e(x.category)}" aria-label="Category for ${e(x.label)}">${options(plan.categories.map((c) => [c.id, `${c.icon} ${c.label}`]), x.to)}</select>` : ""}</div>`).join("")}
    ${plan.typed.length ? `<h4>Is this the same money?</h4>${typed(plan.typed.filter((x) => x.likely))}${plan.typed.some((x) => !x.likely) ? `<details ${opened.has(plan.type) ? "open" : ""} data-other="${plan.type}"><summary>Other transactions typed in (${plan.typed.filter((x) => !x.likely).length})</summary>${typed(plan.typed.filter((x) => !x.likely))}</details>` : ""}<p class="muted">These were typed into Family. Turn one on if it is the same money: it will be taken out, so nothing counts twice.</p>` : ""}
    ${plan.gone.length ? `<h4>Will be taken out</h4>${plan.gone.map((x) => row(e(x.label), x.value)).join("")}<p class="muted">Brought in earlier, and now changed or covered by this.</p>` : ""}</section>`);
  const movedWords = (amount) => (amount ? `${moneyText(currencyOf(country), Math.abs(amount))} moved ${amount > 0 ? "in" : "out"}` : "Nothing moved");
  const walletRow = (w) => `<div class="d-send">${toggle(`invest-${w.id}`, `${e(w.name)}<small>${e(movedWords(moved.get(w.id) ?? 0))}</small>`, marked.has(w.id))}${marked.has(w.id) ? `<select name="kind-${e(w.id)}" aria-label="Kind of investment in ${e(w.name)}">${options([...INVESTING], marked.get(w.id))}</select>` : ""}</div>`;
  const wallets = () => {
    const rest = order.filter((w) => !near.has(w.id));
    return !could.length ? "" : `<section class="d-send-list"><h3>Investment wallets</h3><p class="muted">Turn on each wallet that holds investments. What you moved into it, less what you moved out, counts as invested. Moves between two of them do not.</p>
      ${order.filter((w) => near.has(w.id)).map(walletRow).join("")}${rest.length ? `<details ${opened.has("wallets") || !near.size ? "open" : ""} data-other="wallets"><summary>${near.size ? "Other wallets" : "Your wallets"} (${rest.length})</summary>${rest.map(walletRow).join("")}</details>` : ""}</section>`;
  };
  return sheet({
    title: "Check before adding", save: "Add", wide: true,
    ready: () => {
      const plan = ledger.plan(all());
      return plan.ok && (plan.changes || chose() || (!month && keep !== Boolean(before)));
    },
    body() {
      const plan = ledger.plan(all());
      if (!plan.ok) return `<div class="d-nothing">${icon("alert")}<strong>Can't add this</strong><p>${e(plan.problem)}</p></div>`;
      return `<p class="d-send-where">${flagged(country)}, ${e(plan.name)}</p>
        ${plan.plans.map(list).join("") || `<p>Daily has nothing for ${e(countryName(country))} in ${e(plan.name)}.</p>`}
        ${plan.changes || !plan.plans.some((x) => x.lines.length) ? "" : "<p>Family already has these totals.</p>"}
        ${wallets()}
        <p class="muted">Everyone in your household sees these totals. Your single transactions, notes and wallets stay private in Daily.</p>
        ${month ? "" : `${toggle("keep", "Keep Family up to date", keep)}<p class="muted">From now on these totals change by themselves when your Daily changes, with the choices you made here. You can turn it off at any time.</p>`}`;
    },
    on(event, redraw) {
      const { name = "", checked, value } = event.target;
      if (event.type !== "input") return;
      if (name === "keep") keep = checked;
      event.currentTarget.querySelectorAll("[data-other]").forEach((x) => flip(opened, x.dataset.other, x.open));
      if (name.startsWith("invest-")) {
        const id = name.slice(7);
        if (checked) marked.set(id, investingGuess(could.find((w) => w.id === id)?.name));
        else marked.delete(id);
      }
      if (name.startsWith("kind-")) marked.set(name.slice(5), value);
      if (name.startsWith("on-")) flip(skip, name.slice(3), !checked);
      if (name.startsWith("to-")) to[name.slice(3)] = value;
      if (name.startsWith("replace-")) flip(replace, name.slice(8), checked);
      redraw();
    },
    async submit() {
      const given = all();
      const newly = chose();
      const follow = !month && (keep || Boolean(before));
      if (ledger.plan(given).changes) await ledger.send(given);
      if (newly || follow) await changeDaily((next) => {
        if (newly) for (const w of next.wallets.filter((x) => could.some((y) => y.id === x.id))) {
          if (marked.has(w.id)) w.invest = marked.get(w.id);
          else delete w.invest;
        }
        if (follow) keep ? keepSending(next, { country, from: year, skip: [...skip], to }) : stopSending(next, country);
      });
    },
  });
}

const RIGHTS = [["view", "Can view"], ["edit", "Can view and edit"]];
const SEES = [["me", "lock.fill", "#7A5BB5", "Only me", "Nobody else can open it"], ["people", "person.2.fill", "#2F8F83", "People I choose", "You pick each person"], ["everyone", "house.fill", "#C27A2C", "Everyone", "The whole household, and people who join later"]];
/** More people than this get a search field and a list that scrolls by itself. */
const FEW = 8;

/** Who else can see this Daily, and what stays private. Off until its person shares it. */
export function shareForm() {
  const { book, sharing } = daily;
  const hidden = new Set(sharing.private);
  const chosen = new Map((sharing.people ?? []).map((p) => [p.id, p.edit]));
  let sees = !sharing.on ? "me" : sharing.everyone ? "everyone" : "people";
  let every = Boolean(sharing.everyone?.edit);
  let search = "", said = "", stopping = false;
  // The owner first, then by name.
  const everyoneElse = () => daily.people.filter((p) => p.id !== daily.me)
    .sort((a, b) => (b.role === "owner") - (a.role === "owner") || a.name.localeCompare(b.name));
  const who = () => ({ everyone: sees === "everyone" ? { edit: every } : null, people: sees === "people" ? [...chosen].map(([id, edit]) => ({ id, edit })) : [] });
  const rights = (name, edit, whom) => `<div class="d-segments is-plain" role="radiogroup" aria-label="What ${e(whom)} can do">${RIGHTS.map(([id, label]) => `<label><input type="radio" name="${e(name)}" value="${id}" ${(id === "edit") === edit ? "checked" : ""} /><span>${label}</span></label>`).join("")}</div>`;
  const button = (go, words, label, kind) => `<button type="button" class="d-share-button ${kind}" data-go="${e(go)}" aria-label="${e(label)}" ${stopping ? "disabled" : ""}>${words}</button>`;
  const person = (p, press, more = "") => {
    const role = Object.hasOwn(ROLES, p.role) ? p.role : "viewer";
    return `<li class="d-share-row rv-${role}"><span class="rv-icon" aria-hidden="true">${ROLES[role].icon}</span><span class="d-share-name"><strong>${e(p.name)}</strong><small>${ROLES[role].name}</small></span>${press}${more}</li>`;
  };
  const list = (label, rows) => `<ul class="d-share-list ${rows.length > FEW ? "is-long" : ""}" aria-label="${label}" ${rows.length > FEW ? 'tabindex="0"' : ""}>${rows.join("")}</ul>`;
  const peoplePart = () => {
    const all = everyoneElse();
    if (!all.length) return '<section class="d-panel"><p class="muted">Nobody else is in the household yet.</p></section>';
    const words = all.length > FEW ? search.trim().toLowerCase() : "";
    const found = all.filter((p) => `${p.name} ${ROLES[p.role]?.name ?? ""}`.toLowerCase().includes(words));
    const on = found.filter((p) => chosen.has(p.id)), off = found.filter((p) => !chosen.has(p.id));
    const sharedRow = (p) => person(p, button(`stop:${p.id}`, "Stop", `Stop sharing with ${p.name}`, "is-stop"),
      p.role === "viewer" ? '<small class="d-share-only">Can view. A Viewer never changes a Daily shared with them.</small>' : rights(`right:${p.id}`, chosen.get(p.id), p.name));
    return `${all.length > FEW ? `<div class="d-search">${icon("search")}<input type="search" name="search" value="${e(search)}" placeholder="Search people" aria-label="Search people" autocomplete="off" /></div>` : ""}
      ${found.length ? "" : '<p class="muted">No one by that name.</p>'}
      ${on.length || !words ? `<section class="d-panel"><h3>Can see it (${chosen.size})</h3>${on.length ? list("Can see it", on.map(sharedRow)) : '<p class="muted">Add at least one person below.</p>'}</section>` : ""}
      ${off.length ? `<section class="d-panel"><h3>Add people</h3>${list("Add people", off.map((p) => person(p, button(`add:${p.id}`, "Add", `Add ${p.name}`, "is-add"))))}</section>` : ""}`;
  };
  const everyonePart = () => `<section class="d-panel"><h3>Can see it</h3><ul class="d-share-list"><li class="d-share-row">${badge("house.fill", "#C27A2C")}<span class="d-share-name"><strong>Everyone</strong><small>People who join later too</small></span>${daily.sharing.everyone ? button("stop:everyone", "Stop", "Stop sharing with everyone", "is-stop") : ""}${rights("right-everyone", every, "everyone")}</li></ul>
    ${every ? '<p class="muted">Viewers can only view.</p>' : ""}</section>`;
  /** Draws again without moving the lists that scroll by themselves. */
  const draw = (form, redraw) => {
    const tops = new Map([...form.querySelectorAll(".d-share-list")].map((x) => [x.ariaLabel, x.scrollTop]));
    redraw();
    form.querySelectorAll(".d-share-list").forEach((x) => (x.scrollTop = tops.get(x.ariaLabel) ?? 0));
  };
  /** Takes effect at once, whatever else is still being chosen here. */
  async function stop(id, form, redraw) {
    const { everyone, people = [], private: kept } = daily.sharing;
    const problem = form.querySelector(".d-problem");
    problem.textContent = said = "";
    if (id === "everyone" ? everyone : people.some((p) => p.id === id)) {
      const left = id === "everyone" ? [] : people.filter((p) => p.id !== id);
      stopping = true;
      draw(form, redraw);
      try {
        await shareDaily(left.length > 0, kept, { everyone: null, people: left });
        said = id === "everyone" ? "Stopped. Nobody else can see your Daily now." : `Stopped. ${nameOf(id)} can't see your Daily any more.`;
      } catch (error) {
        problem.textContent = error?.message || "Something went wrong. Try again.";
      }
      stopping = false;
    }
    if (!problem.textContent) {
      chosen.delete(id);
      if (id === "everyone" || !chosen.size) sees = "me";
    }
    draw(form, redraw);
    (form.querySelector(".d-share-said") ?? form.querySelector('[name="sees"]:checked')).focus();
  }
  return sheet({
    title: "Sharing", ready: () => !stopping && (sees !== "people" || chosen.size > 0), submit: () => shareDaily(sees !== "me", [...hidden], who()),
    body: () => `${said ? `<p class="d-visit d-share-said" role="status" tabindex="-1">${badge("lock.fill", "#7A5BB5", "is-small")}<span>${e(said)}</span></p>` : ""}
      <fieldset class="d-options d-share-who"><legend>Who can see my Daily</legend>${SEES.map(([id, picture, color, name, about]) => `<label class="d-option"><input type="radio" name="sees" value="${id}" ${id === sees ? "checked" : ""} /><span>${badge(picture, color)}<span><strong>${name}</strong><small>${about}</small></span></span></label>`).join("")}</fieldset>
      ${sees === "me" ? "" : `${sees === "people" ? peoplePart() : everyonePart()}
      <p class="muted">Someone who can edit may add and change transactions, and each change shows their name. Wallets, categories, the budget and settings stay yours to change.</p>
      <section class="d-panel"><h3>Private wallets</h3><p class="muted">Nobody else can open a private wallet or see its transactions. If your Daily counts in Family, its money is still part of Family's totals.</p>
        ${book.wallets.map((w) => toggle(`private-${w.id}`, `${badge(w.icon, w.color, "is-small")} ${e(w.name)}`, hidden.has(w.id))).join("")}</section>`}
      ${changesPanel(daily.sharing.log)}`,
    read({ elements: at }) {
      for (const w of book.wallets) if (at[`private-${w.id}`]) at[`private-${w.id}`].checked ? hidden.add(w.id) : hidden.delete(w.id);
    },
    on(event, redraw) {
      if (stopping) return;
      const form = event.target.closest("form");
      const go = event.type === "click" ? event.target.closest("[data-go]").dataset.go : "";
      const id = go.slice(go.indexOf(":") + 1);
      if (go.startsWith("stop:")) void stop(id, form, redraw);
      if (go.startsWith("add:")) {
        chosen.set(id, false);
        said = "";
        draw(form, redraw);
        // On to what they can do, or for a Viewer their Stop button.
        ([...form.elements].find((x) => x.name === `right:${id}` && x.checked) ?? [...form.elements].find((x) => x.dataset.go === `stop:${id}`))?.focus();
      }
      if (go) return;
      const { name, value } = event.target;
      if (name.startsWith("right:")) chosen.set(name.slice(6), value === "edit");
      if (name === "search") search = value;
      if (name === "sees") [sees, said] = [value, ""];
      if (name === "right-everyone") every = value === "edit";
      if (["search", "sees", "right-everyone"].includes(name)) draw(form, redraw);
    },
  });
}
