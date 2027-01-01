/** Settings and Manage household: a coloured top, a menu of pages, and tabs inside the bigger ones. */
import { icon } from "../daily/icons.js";
import { escapeHtml as e } from "../escapeHtml.js";

const MINT = "#2FB79A", BLUE = "#3D7A9A", GOLD = "#DDA033", CORAL = "#E0664C", VIOLET = "#8C6BB8", GREY = "#6B7FA8", GREEN = "#5F9A46";

/** `parts` become the tabs of a page. The iPhone app uses the same names, icons and colours. */
export const SPACES = {
  settings: {
    title: "Settings", color: "#2B3A4A",
    groups: [
      ["You", [
        { id: "profile", name: "Profile", about: "Your name, photo and role", icon: "person", color: MINT },
        { id: "security", name: "Sign-in and security", about: "Authenticator, passkeys, password and devices", icon: "lock.fill", color: BLUE, parts: [["authenticator", "Authenticator"], ["passkeys", "Passkeys"], ["password", "Password"], ["devices", "Devices"]] },
        { id: "recovery", name: "If you lose access", about: "Backup codes and the recovery key", icon: "key", color: CORAL },
        { id: "understand", name: "Understand me better", about: "Let an AI service help with how you ask", icon: "sparkles", color: VIOLET },
      ]],
      ["Help", [
        { id: "guides", name: "How to use Barakah", about: "Short demos of everything you can do", icon: "book.fill", color: "#145C5F" },
      ]],
      ["Household", [
        { id: "people", name: "People", about: "Who shares your family’s money", icon: "person.2.fill", color: MINT, notFor: "owner" },
        { id: "apphelp", name: "Barakah admin", about: "Let them see your Daily, for a while", icon: "hands.sparkles.fill", color: GOLD, notFor: "owner" },
        { id: "rates", name: "Currencies and rates", about: "What a dollar buys, year by year", icon: "arrow.left.arrow.right", color: GREEN },
        { id: "backup", name: "Reports and backup", about: "Reports, copies to keep, and files to bring in", icon: "export", color: GOLD },
      ]],
      ["This device", [
        { id: "alerts", name: "Notifications", about: "What this device tells you about", icon: "bell", color: VIOLET },
        { id: "device", name: "Appearance", about: "Light or dark, and installing Barakah", icon: "iphone", color: GREY },
      ]],
    ],
  },
  owner: {
    title: "Manage household", color: "#145C5F",
    groups: [
      ["Today", [
        { id: "overview", name: "Overview", about: "What needs you now", icon: "grid", color: MINT },
        { id: "messages", name: "Chats with you", about: "Family members who asked for you", icon: "chat", color: GOLD },
      ]],
      ["Household", [
        { id: "people", name: "People", about: "Roles, requests and invites", icon: "person.2.fill", color: BLUE, parts: [["members", "Members"], ["requests", "Requests"], ["invites", "Invites"]] },
        { id: "shares", name: "Shared files", about: "Links you sent, and who opened them", icon: "send", color: VIOLET },
        { id: "apphelp", name: "Barakah admin", about: "Let them see or change something, for a while", icon: "hands.sparkles.fill", color: GOLD },
      ]],
      ["Controls", [
        { id: "assistant", name: "Assistant access", about: "Who in the family can use it, and for what", icon: "sparkles", color: CORAL, parts: [["permissions", "People"], ["features", "Options"]] },
        { id: "safety", name: "Alerts", about: "Emails to you, and sign-in activity", icon: "shield", color: CORAL, parts: [["emails", "Emails"], ["sign-ins", "Sign-in activity"]] },
      ]],
    ],
  },
};

const pagesOf = (space, role) => SPACES[space].groups.flatMap(([, pages]) => pages).filter((page) => page.notFor !== role);

/** The page and tab to show. Anything unknown, or not for this person, gives the first page. */
export function placeIn(space, role, wanted = {}) {
  const pages = pagesOf(space, role);
  const page = pages.find((x) => x.id === wanted.page);
  const shown = page || pages[0];
  const parts = shown.parts || [];
  return { page: shown, part: (parts.find(([id]) => id === wanted.part) || parts[0])?.[0] || null, chosen: Boolean(page) };
}

const count = (n, words) => (n ? `<span class="s-count"><span aria-hidden="true">${n > 99 ? "99+" : n}</span><span class="sr-only">, ${n} ${words}</span></span>` : "");

/**
 * @param {{ space: "settings"|"owner", role: string, wanted: { page?: string, part?: string }, counts?: Record<string, number>, hidden?: string[], person: string, body: (page: string, part: string|null) => string }} o
 */
export function spaceHtml({ space, role, wanted, counts = {}, hidden = [], person, body }) {
  const { title, color, groups } = SPACES[space];
  const { page, part, chosen } = placeIn(space, role, wanted);
  const go = (to, tab = "") => `data-action="settings-go" data-space="${space}" data-page="${to}" data-part="${tab}"`;
  const menu = groups.map(([name, pages]) => {
    const rows = pages.filter((x) => x.notFor !== role && !hidden.includes(x.id));
    if (!rows.length) return "";
    return `<h3 id="s-${space}-${name.replace(/ /g, "-")}">${name}</h3><ul aria-labelledby="s-${space}-${name.replace(/ /g, "-")}">${rows.map((x) => `<li><button type="button" class="s-link" ${go(x.id)} ${x.id === page.id ? 'aria-current="page"' : ""}>
      <span class="d-badge" data-css="--tint:${x.color}">${icon(x.icon)}</span><span class="s-words"><strong>${x.name}</strong><small>${x.about}</small></span>${count(counts[x.id], "waiting")}${icon("right")}</button></li>`).join("")}</ul>`;
  }).join("");
  const tabs = page.parts ? `<nav class="d-segments s-tabs" aria-label="${page.name}">${page.parts.map(([id, name]) => `<button type="button" ${go(page.id, id)} aria-pressed="${id === part}">${name}${count(counts[`${page.id}.${id}`], "waiting")}</button>`).join("")}</nav>` : "";
  return `<div class="s-space ${chosen ? "is-open" : ""}">
    <div class="d-hero s-hero" data-css="--page:${color}">
      <div class="d-top"><button type="button" class="d-back" ${go("")}>${icon("left")}${title}</button>
        <h2 class="s-title" tabindex="-1"><span class="s-title-space">${title}</span><span class="s-title-page">${page.name}</span></h2></div>
      <p class="d-hero-note s-person">${e(person)}</p>${tabs}
    </div>
    <div class="s-columns">
      <nav class="s-menu" aria-label="${title}">${menu}</nav>
      <div class="s-page"><header class="s-page-head"><h3>${page.name}</h3><p>${page.about}</p></header>${body(page.id, part)}</div>
    </div>
  </div>`;
}

/** A wrong password, a wrong code, or a passkey that did not match. */
export const FAILED_SIGN_INS = ["login_failed", "mfa_failed", "passkey_failed", "password_failed"];

/** What the owner should look at, most urgent first. Each one opens the page that settles it. */
export function needsOwner({ requests = 0, waiting = 0, ops, recovery, codesLeft, mfa, unprotected = [] }) {
  const list = [];
  const add = (icon, color, title, words, page, part, space = "owner") => list.push({ icon, color, title, words, page, part, space });
  if (requests) add("person.2.fill", BLUE, requests === 1 ? "1 person asks to join" : `${requests} people ask to join`, "Approve or deny them.", "people", "requests");
  if (waiting) add("chat", GOLD, waiting === 1 ? "1 message waits for your reply" : `${waiting} messages wait for your reply`, "Someone asked for a person.", "messages");
  if (recovery && !recovery.ready) add("key", CORAL, "Make the household's recovery key", "Without it, encrypted data is lost if the server loses its key.", "recovery", null, "settings");
  if (mfa && codesLeft < 3) add("key", GOLD, codesLeft ? `Only ${codesLeft} backup ${codesLeft === 1 ? "code" : "codes"} left` : "No backup codes left", "Make new ones in case you lose your phone.", "recovery", null, "settings");
  const day = Date.now() - 24 * 60 * 60 * 1000;
  const failed = Array.isArray(ops?.securityEvents) ? ops.securityEvents.filter((x) => FAILED_SIGN_INS.includes(x.kind) && Date.parse(x.createdAt) > day).length : 0;
  if (failed) add("lock.fill", CORAL, failed === 1 ? "1 failed sign-in today" : `${failed} failed sign-ins today`, "Check that they were yours.", "safety", "sign-ins");
  if (unprotected.length) add("lock.fill", GOLD, `${unprotected.length === 1 ? `${unprotected[0]} has` : `${unprotected.length} people have`} no authenticator`, "A password alone is easier to steal. Ask them to set it up.", "people", "members");
  return list;
}

/** @param {{ needs: ReturnType<typeof needsOwner>, facts: [string, string][], ready: boolean }} o */
export function overviewHtml({ needs, facts, ready }) {
  const rows = needs.map((x) => `<li><button type="button" class="s-link" data-action="settings-go" data-space="${x.space}" data-page="${x.page}" data-part="${x.part || ""}">
    <span class="d-badge" data-css="--tint:${x.color}">${icon(x.icon)}</span><span class="s-words"><strong>${e(x.title)}</strong><small>${e(x.words)}</small></span>${icon("right")}</button></li>`).join("");
  return `<section class="d-panel"><h3>Needs you</h3>${rows ? `<ul class="s-list">${rows}</ul>`
    : `<div class="d-nothing" role="status">${icon(ready ? "check" : "repeat")}<strong>${ready ? "Nothing needs you" : "Checking…"}</strong>${ready ? "<span>Requests, messages and security warnings appear here.</span>" : ""}</div>`}</section>
    <section class="d-panel"><h3>At a glance</h3><dl class="s-facts">${facts.map(([name, value]) => `<div><dt>${e(name)}</dt><dd>${e(value)}</dd></div>`).join("")}</dl></section>`;
}
