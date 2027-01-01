/**
 * The Barakah admin's console: every household's facts and controls, start links, requests, the log
 * and a read-only assistant. It never shows a household's money unless that household's owner
 * granted it, and it signs out after 15 minutes.
 */
import "@fontsource/sora/400.css";
import "@fontsource/sora/600.css";
import "@fontsource/sora/700.css";
import "./console.css";
import { icon } from "../daily/icons.js";
import { escapeHtml as e } from "../escapeHtml.js";
import { accessHtml, MANY, mountAccess } from "./access.js";
import { allowanceFromForm, allowanceHtml, appAssistantFromForm, appAssistantHtml, assistantUseFacts } from "./assistantPage.js";

const root = document.getElementById("console");
const SECTIONS = [
  ["overview", "Overview", "chart.bar.fill"],
  ["health", "Health", "cross.case.fill"],
  ["households", "Households", "house.fill"],
  ["starts", "Start links", "send"],
  ["requests", "Requests", "person.2.fill"],
  ["assistant", "Assistant", "wrench.adjustable.fill"],
  ["log", "Log", "list"],
  ["ask", "Ask", "sparkles"],
  ["signin", "Sign-in", "lock.fill"],
];
const SESSION_MS = 15 * 60 * 1000;

/** What each logged action means, in words. */
const ACTION_WORDS = {
  authenticator_started: "Started setting up the console's authenticator", authenticator_set: "Gave the console its own authenticator",
  authenticator_refused: "A change to the console's authenticator was refused",
  became_app_owner: "Became the Barakah admin", "alert-test": "Sent a test alert", signed_in: "Signed in", signed_out: "Signed out", sign_in_failed: "A console sign-in failed",
  start_made: "Made a start link", start_used: "A start link started a household", start_withdrawn: "Withdrew a start link",
  request_dismissed: "Dismissed a request", request_started: "Sent a start link for a request",
  pause: "Paused the household", resume: "Resumed the household", "pause-member": "Paused a person", "resume-member": "Resumed a person",
  "sign-out": "Signed people out", "require-setup": "Asked for a new authenticator", features: "Changed what the household can use",
  "assistant-limits": "Changed the assistant's daily limit", handover: "Arranged a handover", "stop-handover": "Stopped a handover",
  handover_done: "The handover took place", handover_stopped_by_owner: "The owner stopped the handover",
  handover_stopped_member_left: "The handover stopped: the new owner left", money_viewed: "Looked at the yearly totals",
  family_viewed: "Looked at Family", zakat_viewed: "Looked at Zakat", daily_viewed: "Looked at a person's Daily",
  family_added: "Added a line in Family", family_changed: "Changed a line in Family", family_removed: "Deleted a line in Family",
  zakat_added: "Added a line in Zakat", zakat_changed: "Changed a line in Zakat", zakat_removed: "Deleted a line in Zakat",
  daily_added: "Added a transaction in a person's Daily", daily_changed: "Changed a transaction in a person's Daily", daily_removed: "Deleted a transaction in a person's Daily",
  family_asked: "Asked to see Family and Zakat", daily_asked: "Asked to see a person's Daily",
  console_asked: "Asked the assistant", allowance: "Changed what the household's assistant may do",
  "app-assistant": "Changed the assistant for every household", "household-defaults": "Changed what every household has",
  "cloud-copy-started": "Started a copy to the new server", "cloud-copy": "Copied everything to the new server", "cloud-copy-failed": "A copy to the new server did not finish",
};

let me = null;
let section = "overview";
let chosen = null;
let ticker = 0;

const clock = (when) => new Date(when).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const ago = (when) => {
  if (!when) return "Never";
  const days = Math.floor((Date.now() - new Date(when).getTime()) / 86_400_000);
  return days <= 0 ? "Today" : days === 1 ? "Yesterday" : `${days} days ago`;
};
const size = (bytes) => (bytes < 1024 ? `${bytes} B` : bytes < 1_048_576 ? `${(bytes / 1024).toFixed(1)} KB` : `${(bytes / 1_048_576).toFixed(1)} MB`);
const money = (n) => Number(n).toLocaleString("en-US", { style: "currency", currency: "USD" });

/** Every request: same site only, never kept, and a sign-out sends the person back to sign in. */
async function api(path, { method = "GET", body } = {}) {
  const res = await fetch(path, {
    method, credentials: "same-origin", cache: "no-store",
    headers: { accept: "application/json", ...(body ? { "content-type": "application/json" } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && me) {
    signedOut("You were signed out. Sign in again to carry on.");
    throw new Error("Signed out");
  }
  if (!res.ok) throw Object.assign(new Error(data.error || "That did not work. Try again."), { status: res.status });
  return data;
}

/** A button shows that it is working, and the place for problems says what went wrong. */
async function busy(button, words, work, problem) {
  const was = button?.innerHTML;
  if (button) { button.disabled = true; button.textContent = words; }
  if (problem) problem.textContent = "";
  try {
    return await work();
  } catch (reason) {
    if (problem && reason.message !== "Signed out") problem.textContent = reason.message;
    return undefined;
  } finally {
    if (button?.isConnected) { button.disabled = false; button.innerHTML = was; }
  }
}

function signedOut(notice = "") {
  me = null;
  clearInterval(ticker);
  showSignIn(notice);
}

// ——— Sign-in ———

function showSignIn(notice = "") {
  document.title = "Sign in to the Admin console · Barakah Family Ledger";
  root.innerHTML = `<main class="c-gate">
    <form class="c-gate-card" novalidate>
      <img class="c-gate-mark" src="./favicon.svg" alt="" width="56" height="56" />
      <h1 tabindex="-1">Admin console</h1>
      <p class="c-gate-lede">For the person who looks after every household. Each sign-in lasts 15 minutes.</p>
      ${notice ? `<p class="c-note" role="status">${e(notice)}</p>` : ""}
      <label class="c-field"><span>Email</span><input name="email" type="email" autocomplete="username" required /></label>
      <label class="c-field"><span>Console password</span><input name="password" type="password" autocomplete="current-password" required /></label>
      <label class="c-field"><span>Code from your authenticator</span><input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required /></label>
      <button type="button" class="c-link c-link--quiet" data-recovery>Use a recovery code instead</button>
      <p class="c-problem" role="alert"></p>
      <button type="submit" class="c-btn c-btn--gold">Sign in</button>
    </form></main>`;
  const form = root.querySelector("form");
  root.querySelector("h1").focus();
  // A recovery code has letters and a dash, so the field stops being a six-digit one.
  form.querySelector("[data-recovery]").addEventListener("click", (event) => {
    const recovery = event.currentTarget.dataset.recovery !== "on";
    event.currentTarget.dataset.recovery = recovery ? "on" : "";
    event.currentTarget.textContent = recovery ? "Use a code from your authenticator instead" : "Use a recovery code instead";
    const input = form.code;
    input.value = "";
    input.inputMode = recovery ? "text" : "numeric";
    input.maxLength = recovery ? 11 : 6;
    input.autocomplete = recovery ? "off" : "one-time-code";
    input.autocapitalize = "none";
    input.spellcheck = false;
    input.closest("label").querySelector("span").textContent = recovery ? "Recovery code" : "Code from your authenticator";
    input.focus();
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = new FormData(form);
    void busy(form.querySelector('button[type="submit"]'), "Checking…", async () => {
      await api("./api/console/login", { method: "POST", body: { email: data.get("email"), password: data.get("password"), code: String(data.get("code")).trim() } });
      await start();
    }, form.querySelector(".c-problem"));
  });
}

// ——— The frame ———

function frame() {
  const nav = SECTIONS.map(([id, name, glyph]) => `<button type="button" class="c-nav-item" data-go="${id}" ${id === section ? 'aria-current="page"' : ""}>${icon(glyph)}<span>${name}</span></button>`).join("");
  root.innerHTML = `<div class="c-shell">
    <aside class="c-rail">
      <div class="c-brand"><img src="./favicon.svg" alt="" width="36" height="36" /><span>Barakah<small>Admin console</small></span></div>
      <nav class="c-nav" aria-label="Console">${nav}</nav>
    </aside>
    <div class="c-main">
      <header class="c-top">
        <h1 class="c-title" tabindex="-1">${SECTIONS.find(([id]) => id === section)[1]}</h1>
        <div class="c-session">
          <svg class="c-ring" viewBox="0 0 40 40" aria-hidden="true"><circle class="c-ring-track" cx="20" cy="20" r="17"/><circle class="c-ring-left" cx="20" cy="20" r="17" pathLength="100" stroke-dasharray="100" stroke-dashoffset="0"/></svg>
          <span class="c-session-words"><span class="c-session-left">15:00</span><small>${e(me.email)}</small></span>
          <button type="button" class="c-btn c-btn--quiet" data-sign-out>Sign out</button>
        </div>
      </header>
      ${me.ownAuthenticator === false && section !== "signin" ? `<div class="c-enrol" role="status">${icon("lock.fill")}
        <p><strong>Give the console its own authenticator.</strong> It still takes the codes of your household sign-in, so one lost secret would open both.</p>
        <button type="button" class="c-btn c-btn--gold" data-enrol>Set it up</button></div>` : ""}
      <section class="c-content" data-content></section>
    </div></div>`;
  root.querySelector("[data-enrol]")?.addEventListener("click", () => {
    section = "signin";
    frame();
    root.querySelector(".c-title").focus();
  });
  root.querySelector("[data-sign-out]").addEventListener("click", async () => {
    await fetch("./api/console/logout", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json" }, body: "{}" }).catch(() => {});
    signedOut("You signed out.");
  });
  root.querySelector(".c-nav").addEventListener("click", (event) => {
    const go = event.target.closest("[data-go]");
    if (!go) return;
    section = go.dataset.go;
    chosen = null;
    frame();
    root.querySelector(".c-title").focus();
  });
  tick();
  void show();
}

/** The ring empties over the 15 minutes, and the console signs out when it is empty. */
function tick() {
  clearInterval(ticker);
  const draw = () => {
    const left = Math.max(0, new Date(me.expiresAt).getTime() - Date.now());
    const ring = root.querySelector(".c-ring-left");
    if (!ring) return;
    ring.setAttribute("stroke-dashoffset", String(100 - (left / SESSION_MS) * 100));
    const minutes = Math.floor(left / 60_000);
    root.querySelector(".c-session-left").textContent = `${minutes}:${String(Math.floor((left % 60_000) / 1000)).padStart(2, "0")}`;
    root.querySelector(".c-session").classList.toggle("is-ending", left < 2 * 60_000);
    if (!left) signedOut("The console signed you out after 15 minutes.");
  };
  draw();
  ticker = setInterval(draw, 1000);
}

async function show() {
  const place = root.querySelector("[data-content]");
  place.innerHTML = '<p class="c-muted">Loading…</p>';
  try {
    await ({ overview: showOverview, health: showHealth, households: showHouseholds, starts: showStarts, requests: showRequests, assistant: showAssistant, log: showLog, ask: showAsk, signin: showSignInSetup })[section](place);
  } catch (reason) {
    if (reason.message !== "Signed out") place.innerHTML = `<p class="c-problem" role="alert">${e(reason.message)}</p>`;
  }
}

// ——— Overview: how the app is used. Counts only, never a household's money or words. ———

const count = (value) => Number(value || 0).toLocaleString();
const tile = (value, words) => `<div class="c-stat"><strong>${count(value)}</strong><span>${e(words)}</span></div>`;
const facts = (pairs) => `<dl class="c-facts">${pairs.map(([words, value]) => `<div><dt>${e(words)}</dt><dd>${e(String(value))}</dd></div>`).join("")}</dl>`;
const card = (title, about, body) => `<article class="c-card"><header class="c-card-head"><h2>${e(title)}</h2>${about ? `<p class="c-muted">${e(about)}</p>` : ""}</header>${body}</article>`;
const share = (part, whole) => (whole ? `${Math.round((100 * part) / whole)}%` : "—");

async function showOverview(place) {
  const { metrics: m } = await api("./api/console/health");
  const rows = m.byHousehold.map((h) => `<tr><th scope="row">${e(h.name || h.id)}${h.paused ? ' <span class="c-pill c-pill--stop">Paused</span>' : ""}</th>
      <td>${count(h.members)}</td><td>${count(h.signInsLast7)}</td><td>${e(h.lastSeen ? ago(h.lastSeen) : "Never")}</td>
      <td>${count(h.dailyPeople)}</td><td>${count(h.assistantLast30)}</td><td>${h.failedLast7 ? `<span class="c-pill c-pill--warn">${count(h.failedLast7)}</span>` : "0"}</td></tr>`).join("");
  place.innerHTML = `<div class="c-stats">${tile(m.households.total, "households")}${tile(m.people.total, "people")}${tile(m.people.activeLast7, "active this week")}${tile(m.assistant.last30, "assistant changes this month")}</div>
    <div class="c-grid-2">
      ${card("People", "", facts([["Owners", count(m.people.owners)], ["Editors", count(m.people.editors)], ["Contributors", count(m.people.contributors)], ["Viewers", count(m.people.viewers)], ["New this month", count(m.people.newLast30)], ["Active this month", count(m.people.activeLast30)], ["With an authenticator", `${count(m.people.withAuthenticator)} (${share(m.people.withAuthenticator, m.people.total)})`]]))}
      ${card("Sign-ins", "", facts([["Today", count(m.signIns.today)], ["This week", count(m.signIns.last7)], ["This month", count(m.signIns.last30)], ["Failed today", count(m.signIns.failedToday)], ["Failed this week", count(m.signIns.failedLast7)]]))}
      ${card("Assistant", "Changes people confirmed, and what was asked in the last day.", facts(assistantUseFacts(m.assistant).map(([words, value]) => [words, count(value)])))}
      ${card("Households and more", "", facts([["Households", count(m.households.total)], ["Paused", count(m.households.paused)], ["New this month", count(m.households.newLast30)], ["People using Daily", count(m.daily.people)], ["Daily this week", count(m.daily.activeLast7)], ["Receipts kept", count(m.daily.receipts)], ["Devices with alerts", count(m.other.alertDevices)], ["Open shared files", count(m.other.openShares)], ["Invites waiting", count(m.other.openInvites)], ["Requests waiting", count(m.other.pendingRequests)]]))}
    </div>
    <div class="c-table-wrap" tabindex="0" role="region" aria-label="Each household"><table class="c-table"><caption class="c-caption">Each household</caption>
      <thead><tr><th scope="col">Household</th><th scope="col">People</th><th scope="col">Sign-ins this week</th><th scope="col">Last used</th><th scope="col">Using Daily</th><th scope="col">Assistant changes this month</th><th scope="col">Failed sign-ins this week</th></tr></thead>
      <tbody>${rows || '<tr><td colspan="7" class="c-muted">No households yet.</td></tr>'}</tbody></table></div>
    <p class="c-muted">Counts only. No household's money, transactions or words are ever shown here.</p>`;
}

// ——— Health: how the server is doing, for every household ———

const when = (value) => (value ? new Date(value).toLocaleString() : "Not yet");
const EVENT_WORDS = { login_failed: "Failed sign-in", mfa_failed: "Wrong authenticator code", passkey_failed: "Passkey that did not match", password_failed: "Wrong password while signed in", passkey_added: "Passkey added", passkey_removed: "Passkey removed", app_owner_action: "Barakah admin action", grant_given: "Help given", grant_stopped: "Help stopped", family_view_given: "Family opened to look", family_edit_given: "Family opened to change", daily_view_given: "A Daily opened to look", daily_edit_given: "A Daily opened to change", family_access_stopped: "Access to Family stopped", daily_access_stopped: "Access to a Daily stopped", recovery_key_made: "Recovery key made", recovery_key_used: "Recovery key used", recovery_key_failed: "Recovery key failed", mfa_reset_by_owner: "Authenticator reset by owner" };

async function showHealth(place) {
  const { health: h } = await api("./api/console/health");
  const bad = (n) => (n ? `<span class="c-pill c-pill--stop">${count(n)}</span>` : "0");
  const events = h.securityEvents.map((x) => `<tr><td>${e(EVENT_WORDS[x.kind] || x.kind)}</td><td>${e(x.householdName || "—")}</td><td>${e(when(x.createdAt))}</td></tr>`).join("");
  place.innerHTML = `<div class="c-grid-2">
      ${card("Server", "", `<dl class="c-facts">
        <div><dt>Last time it was well</dt><dd>${e(when(h.lastHealthOk))}</dd></div>
        <div><dt>Last problem</dt><dd>${e(when(h.lastHealthFail))}</dd></div>
        <div><dt>Last outside check</dt><dd>${e(when(h.lastUptimeProbe))}</dd></div>
        <div><dt>Errors in 24 hours</dt><dd>${bad(h.recent5xx)}</dd></div>
        <div><dt>Database problems in 24 hours</dt><dd>${bad(h.recentDbDown)}</dd></div></dl>`)}
      ${card("Alerts", "Where problems are reported.", `${facts([["Error tracking", h.sentryConfigured ? "Set up" : "Not set up"], ["Slack", h.slackConfigured ? "Set up" : "Not set up"], ["Last test alert", when(h.lastAlertSmoke)]])}
        <div class="c-actions"><button type="button" class="c-btn c-btn--gold" data-alert-test>Send a test alert</button><button type="button" class="c-btn c-btn--quiet" data-refresh>Refresh</button></div>
        <p class="c-problem" role="alert" data-problem></p>`)}
    </div>
    <div class="c-table-wrap" tabindex="0" role="region" aria-label="Security events"><table class="c-table"><caption class="c-caption">Security events, every household, last 24 hours</caption>
      <thead><tr><th scope="col">What</th><th scope="col">Household</th><th scope="col">When</th></tr></thead>
      <tbody>${events || '<tr><td colspan="3" class="c-muted">Nothing in the last 24 hours.</td></tr>'}</tbody></table></div>`;
  place.querySelector("[data-refresh]").addEventListener("click", () => void show());
  place.querySelector("[data-alert-test]").addEventListener("click", async (event) => {
    if (!(await confirmed("Send a test alert?", "It goes to error tracking and Slack, where they are set up.", "Send it"))) return;
    await busy(event.target, "Sending…", async () => {
      const said = await api("./api/console/health", { method: "POST", body: {} });
      await show();
      const note = root.querySelector("[data-problem]");
      if (note) note.textContent = said.message || "";
    }, place.querySelector("[data-problem]"));
  });
}

// ——— Households ———

async function showHouseholds(place) {
  const [{ households }, totals] = await Promise.all([api("./api/console/households"), api("./api/console/totals")]);
  const stat = (value, words) => `<div class="c-stat"><strong>${Number(value).toLocaleString()}</strong><span>${words}</span></div>`;
  const rows = households.map((h) => `<li><button type="button" class="c-house" data-house="${e(h.id)}" ${chosen === h.id ? 'aria-current="true"' : ""}>
      <span class="c-house-name">${e(h.name)}<small>${e(h.owner.name || "No owner")}</small></span>
      <span class="c-house-meta"><span class="c-pill c-pill--${h.status === "active" ? "ok" : "stop"}">${h.status === "active" ? "Active" : "Paused"}</span>
        ${h.grant || h.access?.length ? '<span class="c-pill c-pill--gold">Help on</span>' : ""}${h.handover ? '<span class="c-pill c-pill--warn">Handover</span>' : ""}
        <span class="c-house-facts">${h.members} ${h.members === 1 ? "person" : "people"}, used ${ago(h.lastUsedAt).toLowerCase()}</span></span>
      ${icon("right")}</button></li>`).join("");
  place.innerHTML = `<div class="c-stats">${stat(totals.households, "households")}${stat(totals.members, "people")}${stat(totals.signInsLast7, "sign-ins this week")}${stat(totals.assistantUseLast30, "assistant changes this month")}</div>
    <div class="c-split ${chosen ? "has-detail" : ""}">
      <ul class="c-houses" aria-label="Households">${rows || '<li class="c-muted">No households yet. Make a start link to begin one.</li>'}</ul>
      <div class="c-detail" data-detail>${chosen ? "" : '<div class="c-empty">Choose a household to see its facts and controls.</div>'}</div>
    </div>`;
  place.querySelector(".c-houses").addEventListener("click", (event) => {
    const pick = event.target.closest("[data-house]");
    if (!pick) return;
    // Fresh facts every time: a grant or a pause may have changed since the list was drawn.
    chosen = pick.dataset.house;
    void show();
  });
  if (chosen) {
    const house = households.find((h) => h.id === chosen);
    if (house) await showHousehold(place.querySelector("[data-detail]"), house);
  }
}

async function showHousehold(place, house) {
  place.innerHTML = '<p class="c-muted">Loading…</p>';
  const [{ people, allowance, own }, access, totals] = await Promise.all([
    api(`./api/console/household?id=${encodeURIComponent(house.id)}`),
    api(`./api/console/access?household=${encodeURIComponent(house.id)}`),
    house.grant ? api(`./api/console/money?household=${encodeURIComponent(house.id)}`).catch(() => null) : Promise.resolve(null),
  ]);
  const fact = (name, value) => `<div><dt>${name}</dt><dd>${value}</dd></div>`;
  const others = people.filter((p) => p.role !== "owner");
  const person = (p) => `<li><span class="c-person">${e(p.name)}<small>${p.role}${p.authenticator ? ", authenticator on" : ", no authenticator"}${p.status === "paused" ? ", paused" : ""}</small></span>
    <span class="c-person-do">
      <button type="button" class="c-btn c-btn--quiet" data-act="${p.status === "paused" ? "resume-member" : "pause-member"}" data-member="${e(p.id)}">${p.status === "paused" ? "Resume" : "Pause"}</button>
      <button type="button" class="c-btn c-btn--quiet" data-act="sign-out" data-member="${e(p.id)}">Sign out</button>
      <button type="button" class="c-btn c-btn--quiet" data-act="require-setup" data-member="${e(p.id)}">New authenticator</button>
    </span></li>`;
  place.innerHTML = `<article class="c-card">
    <header class="c-card-head"><button type="button" class="c-back" data-back>${icon("left")}Households</button>
      <h2 tabindex="-1">${e(house.name)}</h2><p class="c-muted">Started ${clock(house.createdAt)}</p></header>
    <dl class="c-facts">
      ${fact("Status", house.status === "active" ? "Active" : "Paused")}${fact("People", house.members)}${fact("Last used", ago(house.lastUsedAt))}
      ${fact("Sign-ins this week", house.signInsLast7)}${fact("Failed sign-ins, 14 days", house.failedSignInsLast14)}
      ${fact("Recovery key", house.recoveryKey ? "Made" : "Not made")}${fact("Stored", size(house.storageBytes))}
      ${house.handover ? fact("Handover", clock(house.handover.due)) : ""}
    </dl>
    <section class="c-block c-money ${totals ? "is-open" : ""}" tabindex="0" aria-label="Money">
      <h3>${icon("lock.fill")}Money</h3>
      ${totals ? `<p class="c-muted">${totals.until ? `The owner allowed this until ${clock(totals.until)}.` : "The owner allowed this until they turn it off."} Yearly totals.</p>
        <table class="c-table"><thead><tr><th scope="col">Year</th><th scope="col">Income</th><th scope="col">Expenses</th><th scope="col">Invested</th><th scope="col">Left</th></tr></thead>
        <tbody>${totals.years.map((y) => `<tr><th scope="row">${e(y.year)}</th><td data-label="Income">${money(y.income)}</td><td data-label="Expenses">${money(y.expenses)}</td><td data-label="Invested">${money(y.investments)}</td><td data-label="Left">${money(y.left)}</td></tr>`).join("") || '<tr><td colspan="5">No years yet.</td></tr>'}</tbody></table>`
      : '<p class="c-muted">Locked. Only the household\'s owner can let you see it. You can ask under Access.</p>'}
    </section>
    ${accessHtml({ people, access })}
    <section class="c-block"><h3>People</h3><ul class="c-people ${people.length > MANY ? "is-long" : ""}" aria-label="People" ${people.length > MANY ? 'tabindex="0"' : ""}>${people.map(person).join("")}</ul></section>
    <section class="c-block"><h3>Controls</h3>
      <div class="c-controls">
        <button type="button" class="c-btn ${house.status === "active" ? "c-btn--stop" : "c-btn--gold"}" data-act="${house.status === "active" ? "pause" : "resume"}">${house.status === "active" ? "Pause the household" : "Resume the household"}</button>
        <button type="button" class="c-btn" data-act="sign-out">Sign everyone out</button>
      </div>
      ${others.length ? `<form class="c-inline" data-handover><label class="c-inline-title" for="c-handover">Hand the household to</label>
        <select id="c-handover" name="to">${others.map((p) => `<option value="${e(p.id)}">${e(p.name)} (${p.role})</option>`).join("")}</select>
        <button type="submit" class="c-btn c-btn--quiet">Arrange</button></form>` : ""}
      ${house.handover ? '<button type="button" class="c-btn c-btn--quiet" data-act="stop-handover">Stop the handover</button>' : ""}
      <p class="c-problem" role="alert" data-problem></p>
    </section>
    <section class="c-block"><h3>${icon("sparkles")}What this household has</h3>
      ${Object.keys(own || {}).length
        ? `<p class="c-note">Set apart from the defaults for every household. <button type="button" class="c-link" data-reset>Use the defaults again</button></p>`
        : '<p class="c-muted">Follows the defaults for every household, set on the Assistant page. Change anything here to set this household apart.</p>'}
      <form class="c-allow" data-allowance novalidate>${allowanceHtml(allowance, { prefix: "h" })}</form>
    </section></article>`;
  mountAccess(place, { house, api, busy, confirmed, refresh: show });
  const problem = place.querySelector("[data-problem]");
  const act = (button, body, words) => busy(button, words, async () => {
    await api("./api/console/household", { method: "POST", body: { id: house.id, ...body } });
    await show();
  }, problem);
  place.querySelector("[data-back]").addEventListener("click", () => {
    chosen = null;
    place.closest(".c-split").classList.remove("has-detail");
    place.innerHTML = '<div class="c-empty">Choose a household to see its facts and controls.</div>';
  });
  place.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-act]");
    if (!button) return;
    const action = button.dataset.act;
    const memberId = button.dataset.member;
    const who = people.find((p) => p.id === memberId)?.name;
    const ask = {
      pause: [`Pause ${house.name}?`, "Nobody in it can use Barakah until you resume it. Nothing is deleted.", "Pause"],
      "pause-member": [`Pause ${who}?`, "They are signed out and cannot sign in until you resume them.", "Pause"],
      "sign-out": [memberId ? `Sign ${who} out?` : `Sign everyone in ${house.name} out?`, "They can sign in again straight away.", "Sign out"],
      "require-setup": [`Ask ${who} for a new authenticator?`, "Their authenticator stops working and they are signed out. They set up a new one when they next sign in.", "Ask for it"],
    }[action];
    if (ask && !(await confirmed(...ask))) return;
    await act(button, { action, ...(memberId ? { memberId } : {}) }, "Working…");
  });
  const allowForm = place.querySelector("[data-allowance]");
  allowForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const bad = [...allowForm.querySelectorAll('input[type="number"]')].find((input) => !input.checkValidity());
    const formProblem = allowForm.querySelector("[data-problem]");
    if (bad) {
      formProblem.textContent = `${bad.closest("label").querySelector("span").textContent}: choose a whole number from 0 to ${bad.max}.`;
      bad.focus();
      return;
    }
    void busy(allowForm.querySelector('button[type="submit"]'), "Saving…", async () => {
      await api("./api/console/household", { method: "POST", body: { id: house.id, action: "allowance", replace: true, was: allowance, allowance: allowanceFromForm(allowForm) } });
      await show();
    }, formProblem);
  });
  place.querySelector("[data-reset]")?.addEventListener("click", async (event) => {
    if (!(await confirmed(`Use the defaults for ${house.name}?`, "What you set apart for this household is cleared. It follows the defaults for every household again.", "Use the defaults"))) return;
    await act(event.target, { action: "allowance", allowance: { reset: true } }, "Working…");
  });
  place.querySelector("[data-handover]")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const to = people.find((p) => p.id === event.target.to.value);
    const typed = await confirmed(`Hand ${house.name} to ${to.name}?`, `${to.name} becomes the owner in 7 days. The owner and everyone in the household are told, and the owner can stop it.`, "Arrange the handover", house.name);
    if (typed) await act(event.target.querySelector("button"), { action: "handover", toMemberId: to.id, confirm: true }, "Arranging…");
  });
  place.querySelector("h2").focus();
}

// ——— Assistant ———

async function showAssistant(place) {
  let view = await api("./api/console/assistant");
  let tests = null;
  let testing = false;
  const draw = () => {
    place.innerHTML = `<article class="c-card c-assistant">
      <header class="c-card-head"><h2 tabindex="-1">The assistant for every household</h2>
        <p class="c-muted">Only you can change these. Households never see the services, models, voices or keys.</p></header>
      <form class="c-allow" data-app novalidate>${appAssistantHtml(view, { tests, testing })}</form>
    </article>
    <article class="c-card">
      <header class="c-card-head"><h2>What every household has</h2>
        <p class="c-muted">The defaults. A household you set apart on its own page keeps what you chose for it there.</p></header>
      <form class="c-allow" data-defaults novalidate>${allowanceHtml(view.defaults, { prefix: "d", save: "Save the defaults" })}</form>
    </article>`;
    const app = place.querySelector("[data-app]");
    // A pause switch shows what it will do before it is saved.
    app.addEventListener("change", (event) => {
      if (/^(incidentMode|maintenanceMode)$/.test(event.target.name)) event.target.closest(".c-pause")?.classList.toggle("is-on", event.target.checked);
    });
    app.addEventListener("submit", async (event) => {
      event.preventDefault();
      const next = appAssistantFromForm(app);
      const pausing = (next.incidentMode && !view.assistant.incidentMode) || (next.maintenanceMode && !view.assistant.maintenanceMode);
      if (pausing && !(await confirmed("Pause the assistant for every household?", "Everyone who is signed in sees your message, and the assistant stops until you switch the pause off.", "Pause it"))) return;
      await busy(app.querySelector('button[type="submit"]'), "Saving…", async () => {
        view = await api("./api/console/assistant", { method: "PUT", body: { assistant: next, was: view.assistant } });
        tests = null;
        draw();
        place.querySelector("[data-app] [data-problem]").textContent = "";
        place.querySelector("h2").focus();
      }, app.querySelector("[data-problem]"));
    });
    app.querySelector("[data-test]").addEventListener("click", async () => {
      testing = true;
      draw();
      try {
        tests = (await api("./api/console/assistant", { method: "POST", body: {} })).results;
      } catch (reason) {
        tests = null;
        if (reason.message === "Signed out") return;
        testing = false;
        draw();
        place.querySelector("[data-app] [data-problem]").textContent = reason.message;
        return;
      }
      testing = false;
      draw();
      place.querySelector("[data-test]").focus();
    });
    const defaults = place.querySelector("[data-defaults]");
    defaults.addEventListener("submit", async (event) => {
      event.preventDefault();
      const problem = defaults.querySelector("[data-problem]");
      const bad = [...defaults.querySelectorAll('input[type="number"]')].find((input) => !input.checkValidity());
      if (bad) {
        problem.textContent = `${bad.closest("label").querySelector("span").textContent}: choose a whole number from 0 to ${bad.max}.`;
        bad.focus();
        return;
      }
      await busy(defaults.querySelector('button[type="submit"]'), "Saving…", async () => {
        view = await api("./api/console/assistant", { method: "PUT", body: { defaults: allowanceFromForm(defaults), was: view.defaults } });
        draw();
      }, problem);
    });
  };
  draw();
}

/** Asks before anything that changes a household. `typeThis` makes the person type a name first. */
function confirmed(title, words, yes, typeThis = "") {
  return new Promise((resolve) => {
    const dialog = document.createElement("dialog");
    dialog.className = "c-dialog";
    dialog.innerHTML = `<form method="dialog"><h2>${e(title)}</h2><p>${e(words)}</p>
      ${typeThis ? `<label class="c-field"><span>Type ${e(typeThis)} to confirm</span><input name="typed" autocomplete="off" /></label>` : ""}
      <div class="c-dialog-do"><button type="button" class="c-btn c-btn--quiet" value="no">Cancel</button><button type="submit" class="c-btn c-btn--gold" value="yes" ${typeThis ? "disabled" : ""}>${e(yes)}</button></div></form>`;
    document.body.append(dialog);
    const yesButton = dialog.querySelector('[value="yes"]');
    dialog.querySelector("input")?.addEventListener("input", (event) => { yesButton.disabled = event.target.value.trim() !== typeThis; });
    dialog.querySelector('[value="no"]').addEventListener("click", () => dialog.close("no"));
    dialog.addEventListener("close", () => { resolve(dialog.returnValue === "yes"); dialog.remove(); });
    yesButton.addEventListener("click", () => { dialog.returnValue = "yes"; });
    dialog.showModal();
  });
}

// ——— Start links ———

async function showStarts(place) {
  const { starts } = await api("./api/console/starts");
  const status = { waiting: ["Waiting", "gold"], used: ["Used", "ok"], withdrawn: ["Withdrawn", "stop"], expired: ["Run out", "stop"] };
  place.innerHTML = `<form class="c-card c-make" novalidate>
      <h2>Start a new household</h2><p class="c-muted">The link works once, for 7 days, and only for this email. It is shown only now: copy it and send it yourself.</p>
      <div class="c-row"><label class="c-field"><span>Their email</span><input name="email" type="email" autocomplete="off" required /></label>
        <label class="c-field"><span>Household name</span><input name="householdName" maxlength="80" required /></label></div>
      <p class="c-problem" role="alert"></p><button type="submit" class="c-btn c-btn--gold">Make the link</button>
      <div data-made></div></form>
    <ul class="c-list"></ul>`;
  const list = place.querySelector(".c-list");
  const drawList = (rows) => {
    list.innerHTML = rows.map((s) => `<li><span class="c-person">${e(s.householdName)}<small>${e(s.email)}, made ${clock(s.createdAt)}</small></span>
      <span class="c-pill c-pill--${status[s.status][1]}">${status[s.status][0]}</span>
      ${s.status === "waiting" ? `<button type="button" class="c-btn c-btn--quiet" data-withdraw="${e(s.id)}">Withdraw</button>` : ""}</li>`).join("") || '<li class="c-empty">No start links yet.</li>';
  };
  drawList(starts);
  const form = place.querySelector("form");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void busy(form.querySelector('[type="submit"]'), "Making…", async () => {
      const made = await api("./api/console/starts", { method: "POST", body: { email: form.email.value.trim(), householdName: form.householdName.value.trim() } });
      showMadeLink(form.querySelector("[data-made]"), made.link);
      form.reset();
      drawList((await api("./api/console/starts")).starts);
    }, form.querySelector(".c-problem"));
  });
  list.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-withdraw]");
    if (!button || !(await confirmed("Withdraw this link?", "It stops working at once.", "Withdraw"))) return;
    await busy(button, "Withdrawing…", async () => { await api(`./api/console/starts?id=${encodeURIComponent(button.dataset.withdraw)}`, { method: "DELETE" }); await show(); });
  });
}

function showMadeLink(place, link) {
  place.innerHTML = `<div class="c-made" role="status"><p><strong>Here is the link.</strong> It is not shown again.</p>
    <input class="c-made-link" readonly value="${e(link)}" aria-label="Start link" />
    <button type="button" class="c-btn" data-copy>Copy</button></div>`;
  place.querySelector("[data-copy]").addEventListener("click", async (event) => {
    await navigator.clipboard?.writeText(link).then(() => { event.target.textContent = "Copied"; }, () => place.querySelector("input").select());
  });
}

// ——— Requests ———

async function showRequests(place) {
  const { requests } = await api("./api/console/requests");
  place.innerHTML = `<p class="c-muted c-lede">People who asked to start a household from the public page.</p>
    <ul class="c-list">${requests.map((r) => `<li class="c-request"><span class="c-person">${e(r.name || "Someone")}<small>${e(r.email)}, ${clock(r.createdAt)}</small>${r.reason ? `<q>${e(r.reason)}</q>` : ""}</span>
      <span class="c-person-do"><button type="button" class="c-btn c-btn--gold" data-start="${e(r.id)}">Send a start link</button><button type="button" class="c-btn c-btn--quiet" data-dismiss="${e(r.id)}">Dismiss</button></span>
      <div class="c-request-made" data-made="${e(r.id)}"></div></li>`).join("") || '<li class="c-empty">No requests waiting.</li>'}</ul>
    <p class="c-problem" role="alert"></p>`;
  const problem = place.querySelector(".c-problem");
  place.querySelector(".c-list").addEventListener("click", async (event) => {
    const startButton = event.target.closest("[data-start]");
    const dismissButton = event.target.closest("[data-dismiss]");
    if (startButton) {
      await busy(startButton, "Making…", async () => {
        const made = await api("./api/console/requests", { method: "POST", body: { id: startButton.dataset.start, action: "start" } });
        showMadeLink(place.querySelector(`[data-made="${CSS.escape(startButton.dataset.start)}"]`), made.link);
        startButton.closest(".c-person-do").remove();
      }, problem);
    }
    if (dismissButton && (await confirmed("Dismiss this request?", "They are not told. They can ask again.", "Dismiss"))) {
      await busy(dismissButton, "Dismissing…", async () => { await api("./api/console/requests", { method: "POST", body: { id: dismissButton.dataset.dismiss, action: "dismiss" } }); await show(); }, problem);
    }
  });
}

// ——— Log ———

async function showLog(place, before = null) {
  const { log } = await api(`./api/console/log${before ? `?before=${encodeURIComponent(before)}` : ""}`);
  const rows = log.map((r) => `<tr><td>${clock(r.at)}</td><td>${e(ACTION_WORDS[r.action] || r.action)}</td><td>${e(r.householdName || "")}</td></tr>`).join("");
  if (before) {
    place.querySelector("tbody").insertAdjacentHTML("beforeend", rows);
  } else {
    place.innerHTML = `<p class="c-muted c-lede">Everything done from this console. It can be added to, never changed.</p>
      <div class="c-table-wrap" tabindex="0" role="region" aria-label="Sign-in activity"><table class="c-table"><thead><tr><th scope="col">When</th><th scope="col">What</th><th scope="col">Household</th></tr></thead><tbody>${rows}</tbody></table></div>
      <button type="button" class="c-btn c-btn--quiet" data-older>Older</button>`;
  }
  const older = place.querySelector("[data-older]");
  older.hidden = log.length < 100;
  older.onclick = () => void busy(older, "Loading…", () => showLog(place, log.at(-1)?.at));
}

// ——— Ask ———

async function showAsk(place) {
  place.innerHTML = `<form class="c-card c-ask" novalidate>
      <h2>Ask about the households</h2>
      <p class="c-muted">It reads the same facts you see here, and the totals a household let you see. It cannot change anything.</p>
      <label class="c-field"><span>Your question</span><textarea name="question" rows="3" maxlength="1000" placeholder="Which households have no recovery key?"></textarea></label>
      <p class="c-problem" role="alert"></p><button type="submit" class="c-btn c-btn--gold">Ask</button>
      <div class="c-answer" data-answer aria-live="polite"></div></form>`;
  const form = place.querySelector("form");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void busy(form.querySelector("button"), "Thinking…", async () => {
      const { answer } = await api("./api/console/ask", { method: "POST", body: { question: form.question.value.trim() } });
      form.querySelector("[data-answer]").innerHTML = e(answer).replace(/\n/g, "<br />");
    }, form.querySelector(".c-problem"));
  });
}

// ——— Sign-in: the console's own authenticator ———

/** The key in groups of four, as authenticator apps show it. */
const grouped = (secret) => String(secret).replace(/(.{4})(?=.)/g, "$1 ");

async function showSignInSetup(place) {
  const state = await api("./api/console/authenticator");
  const own = Boolean(state.own);
  place.innerHTML = `<form class="c-card c-own" novalidate>
      <header class="c-card-head"><h2>The console's authenticator</h2>
        <p>${own
          ? `<span class="c-pill c-pill--ok">Its own</span> Only its codes open the console. ${count(state.recoveryCodesLeft)} of 8 recovery codes left.`
          : '<span class="c-pill c-pill--warn">Shared with your household sign-in</span> The console still takes the codes of your household authenticator.'}</p></header>
      <p class="c-muted c-lede">${own
        ? "To move to a new phone, or to get new recovery codes, set it up again. The one in use keeps working until the new one is confirmed."
        : "Set up an authenticator for the console alone. After that, the codes of your household sign-in no longer open the console, and a lost household secret cannot open it."}</p>
      <label class="c-field"><span>Console password</span><input name="password" type="password" autocomplete="current-password" required /></label>
      ${own ? '<label class="c-field"><span>A new code from the console\'s authenticator, or a recovery code</span><input name="code" maxlength="40" autocomplete="off" autocapitalize="none" spellcheck="false" required /></label>' : ""}
      <p class="c-problem" role="alert"></p>
      <div class="c-actions"><button type="submit" class="c-btn c-btn--gold">${own ? "Set it up again" : "Set up the authenticator"}</button></div>
    </form>`;
  const form = place.querySelector("form");
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void busy(form.querySelector('button[type="submit"]'), "Checking…", async () => {
      const made = await api("./api/console/authenticator", { method: "POST", body: { step: "start", password: form.password.value, code: form.code?.value.trim() || "" } });
      showNewAuthenticator(place, made);
    }, form.querySelector(".c-problem"));
  });
}

/** The new key, shown this once, and the code that confirms it. */
function showNewAuthenticator(place, made) {
  const qr = /^data:image\/(png|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(String(made.qrDataUrl || "")) ? made.qrDataUrl : "";
  place.innerHTML = `<form class="c-card c-own" novalidate>
      <header class="c-card-head"><h2 tabindex="-1">Add it to your authenticator app</h2>
        <p class="c-muted">Scan the square, or type the key. The key is shown only this once.</p></header>
      <div class="c-own-key">
        ${qr ? `<img class="c-own-qr" src="${e(qr)}" alt="QR code for the console's authenticator" width="184" height="184" />` : ""}
        <div class="c-own-words"><span class="c-own-label">Key</span><code class="c-own-secret">${e(grouped(made.secret))}</code>
          <button type="button" class="c-btn" data-copy>Copy the key</button></div>
      </div>
      <label class="c-field"><span>Code from the new authenticator</span><input name="code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" required /></label>
      <p class="c-problem" role="alert"></p>
      <div class="c-actions"><button type="submit" class="c-btn c-btn--gold">Confirm</button><button type="button" class="c-btn c-btn--quiet" data-cancel>Cancel</button></div>
    </form>`;
  const form = place.querySelector("form");
  form.querySelector("h2").focus();
  form.querySelector("[data-copy]").addEventListener("click", async (event) => {
    await navigator.clipboard?.writeText(made.secret).then(() => { event.target.textContent = "Copied"; }, () => {});
  });
  form.querySelector("[data-cancel]").addEventListener("click", () => void show());
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    void busy(form.querySelector('button[type="submit"]'), "Checking…", async () => {
      const { recoveryCodes } = await api("./api/console/authenticator", { method: "POST", body: { step: "confirm", code: form.code.value.trim() } });
      me.ownAuthenticator = true;
      showRecoveryCodes(place, recoveryCodes);
    }, form.querySelector(".c-problem"));
  });
}

/** The recovery codes, shown this once. */
function showRecoveryCodes(place, codes) {
  root.querySelector(".c-enrol")?.remove();
  place.innerHTML = `<div class="c-card c-own">
      <header class="c-card-head"><h2 tabindex="-1">The console has its own authenticator</h2>
        <p><span class="c-pill c-pill--ok">Done</span> From now on only its codes open the console.</p></header>
      <p class="c-note" role="status"><strong>Keep these recovery codes somewhere safe.</strong> Each one opens the console once if you lose the authenticator. They are shown only this once.</p>
      <ul class="c-own-codes" aria-label="Recovery codes">${codes.map((code) => `<li><code>${e(code)}</code></li>`).join("")}</ul>
      <div class="c-actions"><button type="button" class="c-btn" data-copy>Copy the codes</button><button type="button" class="c-btn c-btn--gold" data-done>I have saved them</button></div>
    </div>`;
  place.querySelector("h2").focus();
  place.querySelector("[data-copy]").addEventListener("click", async (event) => {
    await navigator.clipboard?.writeText(codes.join("\n")).then(() => { event.target.textContent = "Copied"; }, () => {});
  });
  place.querySelector("[data-done]").addEventListener("click", () => void show());
}

async function start() {
  try {
    me = await api("./api/console/me");
    document.title = "Admin console";
    frame();
  } catch {
    signedOut();
  }
}

void start();
