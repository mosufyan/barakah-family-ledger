/** Daily on the website: one tab of Barakah that each member sees only their own of. */
import "./daily.css";
import { applyDataCss } from "../domCss.js";
import { showColors } from "../pageColors.js";
import { exportForm } from "./exports.js";
import { budgetForm, givingGoalForm, categoryForm, countriesForm, drawColors, entryForm, oldFixedForm, pickColorPage, resetColors, shareForm, groupForm, importForm, saveColor, saveSetting, sectionForm, sendForm, settingsBody, valueForm, walletForm } from "./forms.js";
import { sheet } from "./sheet.js";
import { openWallets, showIn, stopSending, walletOf } from "./book.js";
import { partsOf, today } from "./day.js";
import { bringOldCategories, changeDaily, chooseCountry, closeDaily, configureDaily, daily, hideOldCategoriesHere, hideOldFixedHere, refreshDaily, visitDaily } from "./store.js";
export { refreshDaily };
import { act, comingRow, dailyPage, dayWords, entryList, nothing, panel } from "./views.js";

const freshView = () => ({
  place: "overview", part: { overview: "overview", budget: "remaining" }, trail: [], flow: "expense", split: false, opened: new Set(), search: "", everywhere: false, type: "", most: 200, archived: false, everything: false,
  year: partsOf(today())[0], send: { country: "", year: partsOf(today())[0], month: 0 }, canEdit: false, waiting: () => [],
});
let view = freshView();
let host = null;
let options = null;

/** @param {HTMLElement} place @param {{ member: object, rate: () => number, canEdit: boolean, plan: Function, send: Function, toast: Function }} given */
export function mountDaily(place, given) {
  options = given;
  view.canEdit = given.canEdit;
  view.waiting = given.waiting;
  // The bar chooses the page. Pressing it again goes back to that page's start.
  if (given.place !== view.place || given.fresh) Object.assign(view, { place: given.place, trail: [], search: "", everywhere: false, most: 200 });
  // A guide's "Try it" names the part of the page it is about, such as the List.
  if (given.part) view.part[given.place] = given.part;
  if (host !== place) {
    host = place;
    listen(place);
  }
  configureDaily({ rate: given.rate, years: given.years, changed: paint, filled: given.filled, old: given.old });
  paint();
  void refreshDaily();
}
export function forgetDaily() {
  closeDaily();
  view = freshView();
  host = null;
  lastHtml = "";
  document.querySelectorAll("dialog.daily-sheet").forEach((x) => x.remove());
}
/** After coming back to the page, or after midnight. */
document.addEventListener("visibilitychange", () => {
  if (host?.isConnected && document.visibilityState === "visible") void refreshDaily();
});

window.addEventListener("fl-theme", () => host?.isConnected && drawColors(host));

let lastScreen = "";
let lastHtml = "";
function paint() {
  if (!host?.isConnected) return;
  if (daily.phase === "ready" && !daily.whose) options.started?.(daily.book.wallets.length > 0);
  const at = host.contains(document.activeElement) ? document.activeElement : null;
  const mark = at?.dataset.d ? `[data-d="${CSS.escape(at.dataset.d)}"][data-v="${CSS.escape(at.dataset.v)}"]` : at?.name ? `[name="${CSS.escape(at.name)}"]` : null;
  const caret = at?.type === "search" ? at.selectionStart : null;
  // A background check that finds nothing new leaves the page exactly as it is: no redraw at all.
  if (daily.phase === "ready") showColors(view.place, daily.book.settings);
  const html = dailyPage(view);
  if (html === lastHtml && host.firstElementChild) return;
  lastHtml = html;
  // Entrance animations play when a screen first opens, not on every refresh of the same screen.
  const screen = JSON.stringify(view);
  host.classList.toggle("d-replay-off", screen === lastScreen);
  lastScreen = screen;
  host.innerHTML = html;
  const settings = host.querySelector("[data-daily-settings]");
  if (settings) settings.innerHTML = settingsBody();
  drawColors(host);
  applyDataCss(host);
  if (mark) {
    const next = host.querySelector(mark);
    next?.focus({ preventScroll: true });
    if (caret !== null) next?.setSelectionRange?.(caret, caret);
  }
}
/** A new page starts at its top, and a reader hears where it is. */
function turn() {
  Object.assign(view, { search: "", everywhere: false, most: 200 });
  paint();
  const top = host.getBoundingClientRect().top + scrollY - (document.querySelector(".chrome-sticky")?.offsetHeight ?? 0) - 12;
  if (scrollY > top) scrollTo({ top: Math.max(0, top) });
}
const find = (list, id) => list.find((x) => x.id === id);

const does = {
  again: () => refreshDaily(),
  everywhere(on) {
    view.everywhere = Boolean(on);
    paint();
  },
  part(id) {
    view.part[view.place] = id;
    turn();
  },
  open(id) {
    view.trail.push(id);
    turn();
    host.querySelector(".d-back")?.focus({ preventScroll: true });
  },
  back() {
    view.trail.pop();
    turn();
  },
  country(code) {
    chooseCountry(code);
    turn();
  },
  countries: () => countriesForm(),
  month(by) {
    daily.month = by === "0" ? 0 : daily.month + Number(by);
    view.everywhere = false;
    paint();
  },
  year(by) {
    view.year += Number(by);
    paint();
  },
  flow(id) {
    view.flow = id;
    paint();
  },
  split(id) {
    view.split = id === "true";
    paint();
  },
  unfold(id) {
    if (!view.opened.delete(id)) view.opened.add(id);
    paint();
  },
  more() {
    view.most = view.most < 200 ? 200 : view.most + 500;
    paint();
  },
  archived() {
    view.archived = !view.archived;
    paint();
  },
  everything() {
    view.everything = !view.everything;
    paint();
  },
  // The currency all countries are shown in together, kept like the one in Daily's settings.
  money: (currency) => changeDaily((next) => showIn(next, currency, daily.sums.rates)),
  add: () => entryForm({ type: "expense" }),
  "add-expense": (wallet) => entryForm({ type: "expense", wallet }),
  "add-income": (wallet) => entryForm({ type: "income", wallet }),
  "add-transfer": (wallet) => entryForm({ type: "transfer", wallet }),
  transfer: () => entryForm({ type: "transfer" }),
  "bill-new": () => entryForm({ type: "expense", repeats: "month" }),
  entry: (id) => entryForm({ entry: find(daily.book.entries, id) }),
  "old-fixed": () => oldFixedForm(options),
  "old-fixed-hide"() {
    hideOldFixedHere();
    options.toast("Hidden on this device");
    host.querySelector(".d-back")?.focus({ preventScroll: true });
  },
  async "old-categories"() {
    try {
      const count = await bringOldCategories();
      options.toast(`${count} ${count === 1 ? "category" : "categories"} added to Daily`);
    } catch (error) {
      options.toast(error.message);
    }
    host.querySelector(".d-back")?.focus({ preventScroll: true });
  },
  "old-categories-hide"() {
    hideOldCategoriesHere();
    options.toast("Hidden on this device");
    host.querySelector(".d-back")?.focus({ preventScroll: true });
  },
  bill: (id) => entryForm({ bill: find(daily.book.bills, id) }),
  "wallet-new": () => walletForm(null),
  wallet: (id) => walletForm(walletOf(daily.book, id)),
  value: (id) => valueForm(walletOf(daily.book, id)),
  "put-in": (id) => walletForm(walletOf(daily.book, id), "putIn"),
  "category-new": () => categoryForm(null),
  category: (id) => categoryForm(find(daily.book.categories, id)),
  group: (id) => groupForm(id ? find(daily.book.groups, id) : null),
  section: (id) => sectionForm(id ? find(daily.book.budget.sections, id) : null),
  "budget-settings": () => budgetForm(),
  "giving-goal": () => givingGoalForm(),
  import: () => importForm((words) => {
    daily.month = 0;
    paint();
    options.toast(words);
  }),
  export: () => exportForm(options),
  share: () => shareForm(),
  day: (day) => dayForm(day),
  "send-review"() {
    const { countries, years } = daily.sums;
    const picked = host.querySelector('[data-d="send-pick"][data-v="country"]').value;
    const year = years.includes(view.send.year) ? view.send.year : years[0];
    if (countries.includes(picked)) sendForm({ country: picked, year, month: view.send.month }, options);
  },
  "colour-page"(page) {
    pickColorPage(page);
    settingsAgain();
  },
  "colours-reset": () => saving(resetColors().then(() => {
    settingsAgain();
    options.toast("Page colours are back to the original");
  })),
  "send-stop": (country) => saving(changeDaily((next) => stopSending(next, country))),
};
/** Settings are drawn once and then left alone, so this draws them again from what is saved. */
function settingsAgain() {
  lastHtml = "";
  paint();
}
async function saving(work) {
  try {
    await work;
  } catch (error) {
    options.toast(error.message);
  }
}

/** Daily's Export or Import, opened from Settings. `file` is a file already chosen there, for the import. */
export async function openDailyForm(given, name, file = null) {
  options = given;
  if (!host?.isConnected) configureDaily({ rate: given.rate, years: given.years, changed: () => {}, filled: given.filled, old: given.old });
  await refreshDaily();
  if (daily.phase !== "ready") throw new Error(daily.problem || "Daily could not be opened. Try again.");
  if (name === "import") importForm((words) => given.toast(words), file);
  else exportForm(given);
}

/** The same check, opened from Barakah's own Transactions page. */
export async function bringFromDaily(given, { country, year }) {
  options = given;
  if (!host?.isConnected) configureDaily({ rate: given.rate, years: given.years, changed: () => {}, filled: given.filled, old: given.old });
  await refreshDaily();
  if (daily.phase !== "ready") throw new Error(daily.problem || "Daily could not be opened. Try again.");
  sendForm({ country, year }, given);
}

function dayForm(day) {
  const form = sheet({
    title: dayWords(day),
    body() {
      const entries = daily.sums.book.entries.filter((x) => x.date === day);
      const due = daily.sums.upcoming(60).filter((x) => x.entry.date === day && x.bill);
      return `${entries.length ? entryList(entries) : ""}${due.length ? panel("Coming up", due.map(comingRow).join("")) : ""}${entries.length || due.length ? "" : nothing("Nothing on this day", "Add what you spent or earned.")}
        <button type="button" class="primary" ${act("add-on", day)} ${openWallets(daily.book).length ? "" : "disabled"}>Add a transaction</button>`;
    },
  });
  form.dialog.addEventListener("click", (event) => {
    const button = event.target.closest("[data-d]");
    if (!button) return;
    form.dialog.close();
    if (button.dataset.d === "add-on") entryForm({ type: "expense", date: day });
    else does[button.dataset.d]?.(button.dataset.v);
  });
}

function listen(place) {
  place.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-d]");
    if (button) does[button.dataset.d]?.(button.dataset.v);
  });
  let typing = 0;
  place.addEventListener("input", (event) => {
    const { target } = event;
    // A colour being picked shows in the little page at once, and is saved when it is chosen.
    if (target.type === "color") drawColors(host, target);
    if (target.closest(".d-settings")) return;
    if (target.dataset.d === "search") {
      view.search = target.value;
      if (!target.value.trim()) view.everywhere = false;
      clearTimeout(typing);
      typing = setTimeout(paint, 120);
    }
    if (target.dataset.d === "country-pick") does.country(target.value);
    if (target.dataset.d === "whose") {
      view.trail = [];
      daily.notice = "";
      void visitDaily(daily.others.find((p) => p.id === target.value) ?? null);
      paint();
    }
    if (target.dataset.d === "type") {
      view.type = target.value;
      paint();
    }
    if (target.dataset.d === "send-pick") {
      const name = target.dataset.v;
      view.send[name] = name === "country" ? target.value : Number(target.value);
      paint();
    }
  });
  place.addEventListener("change", (event) => {
    if (!event.target.closest(".d-settings")) return;
    const save = event.target.closest(".d-colours") ? saveColor(event.target, host) : saveSetting(event.target);
    save.then(() => options.toast("Saved"), (error) => {
      settingsAgain();
      options.toast(error.message, 5000);
    });
  });
  // Pointing at the month's line, or moving along it with the arrow keys, reads a day.
  place.addEventListener("pointermove", (event) => {
    const line = event.target.closest(".d-line");
    if (line) readDay(line, (event.clientX - line.getBoundingClientRect().left) / line.clientWidth);
    const slice = event.target.closest("[data-slice]")?.dataset.slice;
    readSlice(slice);
  });
  place.addEventListener("pointerout", (event) => {
    const line = event.target.closest(".d-line");
    if (line && !line.contains(event.relatedTarget)) paint();
    if (!event.relatedTarget?.closest?.("[data-slice]")) readSlice();
  });
  place.addEventListener("keydown", (event) => {
    const line = event.target.closest(".d-line");
    if (!line) return;
    const by = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!by) return;
    event.preventDefault();
    const days = JSON.parse(line.dataset.line);
    const now = Number(line.getAttribute("aria-valuenow")) - 1;
    readDay(line, Math.max(0, Math.min(days.length - 1, now + by)) / Math.max(1, days.length - 1));
  });
}

function readDay(line, share) {
  const days = JSON.parse(line.dataset.line);
  const at = Math.round(Math.max(0, Math.min(1, share)) * (days.length - 1));
  const [name, sum, spent, usual, x, y] = days[at];
  const words = [name, sum, `${spent} that day${usual ? `, usually ${usual} by then` : ""}`];
  const place = line.parentElement.querySelector("[data-line-words]");
  [...place.children].forEach((node, i) => (node.textContent = words[i]));
  const rule = line.querySelector(".d-rule");
  rule.hidden = false;
  rule.style.setProperty("--x", `${x}%`);
  rule.style.setProperty("--y", `${y}%`);
  line.setAttribute("aria-valuenow", at + 1);
  line.setAttribute("aria-valuetext", words.join(", "));
}
let picked = null;
function readSlice(id = null) {
  if (id === picked) return;
  picked = id;
  const ring = host.querySelector("[data-ring]");
  if (!ring) return;
  const words = ring.querySelector("[data-ring-words]");
  ring.dataset.before ??= words.innerHTML;
  const slice = JSON.parse(ring.dataset.ring)[id];
  if (slice) [...words.children].forEach((node, i) => (node.textContent = slice[i]));
  else words.innerHTML = ring.dataset.before;
  host.querySelectorAll("circle[data-slice]").forEach((x) => x.classList.toggle("is-dim", Boolean(slice) && x.dataset.slice !== id));
}
