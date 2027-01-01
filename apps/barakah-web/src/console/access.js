/**
 * What a household lets the Barakah admin see or change, and asking for it. The server checks the access again at
 * every look and every change (lib/adminAccess.js); this page only shows what it answers.
 */
import { icon } from "../daily/icons.js";
import { escapeHtml as e } from "../escapeHtml.js";

const clock = (when) => new Date(when).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" });
const amount = (value, currency) => Number(value).toLocaleString(undefined, { style: "currency", currency });
const today = () => { const d = new Date(); return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 10); };
const monthName = (month) => new Date(`${month}-15T12:00:00Z`).toLocaleDateString(undefined, { month: "long", year: "numeric", timeZone: "UTC" });
const dayName = (date) => new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" });
const LISTS = { expense: "expenses", income: "income", invest: "investments" };
/** With more people than this a list scrolls by itself, so the rest of the page stays in reach. */
export const MANY = 8;
export const CAN_WORDS = { totals: "Yearly totals only", view: "View only", edit: "View and edit" };
const untilWords = (grant) => (grant.until ? `until ${clock(grant.until)}` : "until they turn it off");

/** @param {{ house: object, people: object[], access: { grants: object[], asks: object[] } }} o */
export function accessHtml({ people, access }) {
  const row = ({ what, person = null, name, about, glyph, opens }) => {
    const same = (x) => x.what === what && (x.person || null) === person;
    const grant = access.grants.find(same);
    const ask = access.asks.find(same);
    const lines = grant && grant.can !== "totals";
    const to = `data-what="${what}" data-person="${e(person || "")}" data-name="${e(name)}"`;
    return `<li class="c-access ${lines ? "is-open" : ""}"><span class="c-access-icon c-access-icon--${what}">${icon(glyph)}</span>
      <span class="c-person">${e(name)}<small>${grant ? `<span class="c-pill c-pill--${grant.can === "edit" ? "gold" : "ok"}">${CAN_WORDS[grant.can]}</span> ${e(untilWords(grant))}` : `${icon("lock.fill")}Locked. ${about}`}</small>
        ${ask ? `<small>You asked to ${ask.can === "edit" ? "look and change" : "look"} on ${e(clock(ask.at))}. No answer yet.</small>` : ""}</span>
      <span class="c-person-do">${lines ? opens.map(([page, words]) => `<button type="button" class="c-btn c-btn--gold" data-open="${page}" ${to}>${words}</button>`).join("") : ""}
        ${ask ? "" : `${lines ? "" : `<button type="button" class="c-btn c-btn--quiet" data-ask="view" ${to}>Ask to look</button>`}${grant?.can === "edit" ? "" : `<button type="button" class="c-btn c-btn--quiet" data-ask="edit" ${to}>Ask to change</button>`}`}</span></li>`;
  };
  return `<section class="c-block" data-access><h3>${icon("hands.sparkles.fill")}Access</h3>
    <p class="c-muted">Only the household's owner can open Family and Zakat to you, and only each person their own Daily. You can ask; they choose. Every look and change is listed in their Activity.</p>
    <ul class="c-rows ${people.length > MANY ? "is-long" : ""}" aria-label="Access" ${people.length > MANY ? 'tabindex="0"' : ""}>
      ${row({ what: "family", name: "Family and Zakat", about: "The owner chooses.", glyph: "house.fill", opens: [["family", "Open Family"], ["zakat", "Open Zakat"]] })}
      ${people.map((p) => row({ what: "daily", person: p.id, name: `${p.name}'s Daily`, about: "They choose.", glyph: "calendar", opens: [["daily", "Open"]] })).join("")}
    </ul><p class="c-problem" role="alert" data-access-problem></p><div data-look></div></section>`;
}

/** One line's form, in a small window. `save` gets what was typed; a problem is shown beside it. */
function lineForm({ title, fields, words = "Save", save }) {
  const dialog = document.createElement("dialog");
  dialog.className = "c-dialog c-line-form";
  dialog.setAttribute("aria-label", title);
  // One that is no longer offered stays, rather than becoming another without a word.
  const kept = (options, value) => (value && !options.some(([id]) => id === value) ? [[value, "Keep as it is"], ...options] : options);
  const field = ({ name, label, type = "text", value = "", options, max }) => `<label class="c-field"><span>${label}</span>${options
    ? `<select name="${name}">${kept(options, value).map(([id, text]) => `<option value="${e(id)}" ${id === value ? "selected" : ""}>${e(text)}</option>`).join("")}</select>`
    : `<input name="${name}" type="${type}" value="${e(String(value))}" ${type === "number" ? 'min="0" step="any" inputmode="decimal"' : ""} ${max ? `maxlength="${max}"` : ""} ${type === "text" ? "" : "required"} />`}</label>`;
  dialog.innerHTML = `<form novalidate><h2>${e(title)}</h2>${fields.map(field).join("")}<p class="c-problem" role="alert"></p>
    <div class="c-dialog-do"><button type="button" class="c-btn c-btn--quiet" data-close>Cancel</button><button type="submit" class="c-btn c-btn--gold">${words}</button></div></form>`;
  const from = document.activeElement;
  document.body.append(dialog);
  dialog.addEventListener("close", () => { dialog.remove(); from?.focus?.(); });
  dialog.querySelector("[data-close]").addEventListener("click", () => dialog.close());
  dialog.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const problem = dialog.querySelector(".c-problem");
    const given = Object.fromEntries(new FormData(event.target));
    if (!String(given.amount).trim() || !Number.isFinite(Number(given.amount)) || Number(given.amount) < 0) {
      problem.textContent = "Type an amount of 0 or more.";
      return;
    }
    const button = event.target.querySelector('[type="submit"]');
    button.disabled = true;
    problem.textContent = "";
    try {
      await save({ ...given, amount: Number(given.amount) });
      dialog.close();
    } catch (reason) {
      problem.textContent = reason.message;
      button.disabled = false;
    }
  });
  dialog.showModal();
}

/**
 * @param {Element} place the household's card
 * @param {{ house: object, api: Function, busy: Function, confirmed: Function, refresh: () => Promise<void> }} tools the console's own
 */
export function mountAccess(place, { house, api, busy, confirmed, refresh }) {
  const block = place.querySelector("[data-access]");
  const look = block.querySelector("[data-look]");
  const problem = block.querySelector("[data-access-problem]");
  let at = null;
  let data = null;
  const from = (more) => new URLSearchParams({ household: house.id, ...more }).toString();
  const load = async () => {
    const { page, person, chosen } = at;
    try {
      data = page === "daily" ? await api(`./api/console/daily?${from({ person, month: chosen, today: today() })}`) : await api(`./api/console/family?${from({ page, year: chosen })}`);
    } catch (reason) {
      // Stopped or ended: what was on the screen goes at once.
      look.innerHTML = `<p class="c-problem" role="alert">${e(reason.message)}</p>`;
      at = null;
      return;
    }
    draw();
  };
  const edits = () => data.access.can === "edit" && !data.frozen;
  const line = (x, { title, small, value, own = false }) => `<li><span class="c-person">${e(title)}<small>${e(small)}</small></span><span class="c-line-end"><strong>${e(value)}</strong>
    ${edits() && !own ? `<button type="button" class="c-btn c-btn--round c-btn--change" data-change="${e(x.id)}" aria-label="Change ${e(title)}">${icon("pencil")}</button><button type="button" class="c-btn c-btn--round c-btn--stop" data-remove="${e(x.id)}" aria-label="Delete ${e(title)}">${icon("minus")}</button>` : ""}</span></li>`;
  const group = (title, kind, rows) => (rows.length || edits() ? `<section class="c-lines" data-kind="${kind}"><header><h4>${e(title)}</h4>${edits() ? `<button type="button" class="c-btn c-btn--quiet" data-add>${icon("plus")}Add</button>` : ""}</header>
    <ul class="c-rows">${rows.join("") || '<li class="c-muted">Nothing here.</li>'}</ul></section>` : "");
  const draw = () => {
    const daily = at.page === "daily";
    const picks = daily ? data.months.map((m) => [m, monthName(m)]) : data.years.map((y) => [y, y]);
    const body = daily
      ? `${data.wallets.length ? `<dl class="c-facts">${data.wallets.filter((w) => !w.archived).map((w) => `<div><dt>${e(w.name)}</dt><dd>${e(amount(w.balance, w.currency))}</dd></div>`).join("")}</dl>` : ""}
        ${data.sums.map((s) => `<p class="c-note">Income ${e(amount(s.income, s.currency))}, spending ${e(amount(s.expenses, s.currency))}</p>`).join("")}
        ${group("Transactions", "daily", data.entries.map((x) => line(x, { title: x.title, small: `${dayName(x.date)}, ${x.walletName}${x.note && x.note !== x.title ? `, ${x.note}` : ""}`, value: `${x.type === "income" ? "+" : ""}${amount(x.amount, x.currency)}`, own: x.type === "transfer" })))}`
      : at.page === "zakat" ? group("Zakat", "zakat", data.lines.map((x) => line(x, { title: x.label || x.categoryName, small: [x.categoryName, x.notes].filter(Boolean).join(", "), value: amount(x.amount, x.currency) })))
        : data.lists.map((l) => group(`${l.place} ${LISTS[l.type]}`, l.kind, l.lines.map((x) => line(x, { title: x.label, small: `${x.categoryName}${x.fromDaily ? ", from Daily" : ""}`, value: amount(x.amount, l.currency), own: x.fromDaily })))).join("");
    look.innerHTML = `<article class="c-look"><header class="c-look-head"><div><h3 tabindex="-1">${e(at.title)}</h3><p class="c-muted">${CAN_WORDS[data.access.can]}, ${e(untilWords(data.access))}</p></div>
      <button type="button" class="c-btn c-btn--quiet" data-shut>Close</button></header>
      ${picks.length ? `<label class="c-field c-pick"><span>${daily ? "Month" : "Year"}</span><select data-pick>${picks.map(([id, words]) => `<option value="${e(id)}" ${id === (daily ? data.month : data.year) ? "selected" : ""}>${e(words)}</option>`).join("")}</select></label>` : ""}
      ${data.frozen ? `<p class="c-note">Frozen on ${e(dayName(data.frozen))}. Only the household owner can unfreeze it.</p>` : ""}
      ${body || '<p class="c-muted">Nothing here yet.</p>'}</article>`;
  };
  const save = async (action, given, kind) => {
    const base = { household: house.id, action, line: given, updatedAt: data.updatedAt };
    if (at.page === "daily") await api("./api/console/daily", { method: "POST", body: { ...base, person: at.person, today: today() } });
    else await api("./api/console/family", { method: "POST", body: { ...base, page: at.page, year: data.year, ...(at.page === "family" ? { kind } : {}) } });
    await load();
  };
  const pairs = (list) => list.map((c) => [c.id, c.label ?? c.name]);
  const form = (kind, was, type = was?.type || "expense") => {
    const title = was ? "Change this line" : "Add a line";
    const done = (given) => save(was ? "change" : "add", { ...given, ...(was ? { id: was.id } : {}) }, kind);
    const sum = { name: "amount", label: "Amount", type: "number", value: was?.amount ?? "" };
    if (kind === "daily") {
      const wallets = data.wallets.filter((w) => !w.archived || w.id === was?.wallet);
      const fields = [sum, { name: "category", label: "Category", value: was?.category, options: pairs(data.categories.filter((c) => c.type === type)) }, { name: "wallet", label: "Wallet", value: was?.wallet, options: wallets.map((w) => [w.id, `${w.name} (${w.currency})`]) },
        { name: "date", label: "Day", type: "date", value: was?.date || today() }, { name: "note", label: "Note", value: was?.note || "", max: 200 }];
      return lineForm({ title: was ? title : `Add ${type === "income" ? "income" : "spending"}`, fields, save: (given) => done({ ...given, type }) });
    }
    if (kind === "zakat") {
      return lineForm({ title, save: done, fields: [{ name: "label", label: "Name", value: was?.label || "", max: 120 }, sum, { name: "category", label: "Category", value: was?.category, options: pairs(data.categories) },
        { name: "currency", label: "Currency", value: was?.currency || "USD", options: data.currencies.map((c) => [c, c]) }, { name: "notes", label: "Notes", value: was?.notes || "", max: 500 }] });
    }
    return lineForm({ title, save: done, fields: [{ name: "label", label: "Name", value: was?.label || "", max: 120 }, sum, { name: "category", label: "Category", value: was?.category, options: pairs(data.lists.find((l) => l.kind === kind).categories) }] });
  };
  block.addEventListener("change", (event) => {
    if (!event.target.matches("[data-pick]")) return;
    at.chosen = event.target.value;
    void load();
  });
  block.addEventListener("click", async (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { what, person, name } = button.dataset;
    if (button.dataset.ask) {
      const can = button.dataset.ask;
      if (!(await confirmed(`Ask to ${can === "edit" ? "look at and change" : "look at"} ${name}?`, `${what === "family" ? "The owner" : "They"} see your request in Barakah and choose. Nothing opens until they do.`, "Ask"))) return;
      await busy(button, "Asking…", async () => {
        await api("./api/console/access", { method: "POST", body: { household: house.id, what, can, ...(person ? { person } : {}) } });
        await refresh();
      }, problem);
      return;
    }
    if (button.dataset.open) {
      at = { page: button.dataset.open, person, chosen: "", title: what === "daily" ? name : button.dataset.open === "zakat" ? "Zakat" : "Family" };
      await busy(button, "Opening…", load, problem);
      look.querySelector("h3")?.focus();
      return;
    }
    if (button.matches("[data-shut]")) { at = null; data = null; look.innerHTML = ""; return; }
    const kind = button.closest("[data-kind]")?.dataset.kind;
    if (!kind || !data) return;
    const rows = kind === "daily" ? data.entries : kind === "zakat" ? data.lines : data.lists.find((l) => l.kind === kind).lines;
    if (button.dataset.type) return form("daily", null, button.dataset.type);
    if (button.matches("[data-add]")) return kind === "daily" ? chooseType(button) : form(kind, null);
    const was = rows.find((x) => x.id === (button.dataset.change ?? button.dataset.remove));
    if (!was) return;
    if (button.dataset.change) return form(kind, was);
    if (!(await confirmed("Delete this line?", "It goes from the household's books. They see in Activity that you deleted a line.", "Delete"))) return;
    await busy(button, "…", () => save("remove", { id: was.id }, kind), problem);
  });
  /** Spending or income first, because each has its own categories. */
  const chooseType = (button) => {
    button.insertAdjacentHTML("afterend", '<span class="c-person-do"><button type="button" class="c-btn c-btn--quiet" data-type="expense">Spending</button><button type="button" class="c-btn c-btn--quiet" data-type="income">Income</button></span>');
    button.nextElementSibling.querySelector("button").focus();
    button.remove();
  };
}
