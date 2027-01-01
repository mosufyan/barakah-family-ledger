/**
 * The household's side of the Barakah admin: starting a household from a start link, the paused page,
 * the banner while the Barakah admin may help, and the owner's page that gives or takes back that help.
 */
import {
  cloudBecomeAppOwner, cloudCanBecomeAppOwner, cloudDeclineAccess, cloudGrant, cloudHandover,
  cloudStopGrant, cloudStopHandover, cloudUseStart,
} from "../cloud.js";
import { icon } from "../daily/icons.js";
import { applyDataCss } from "../domCss.js";
import { escapeHtml as e } from "../escapeHtml.js";
import { openDialog, steps } from "../formSteps.js";
import { goodToKnowHtml } from "../roleView.js";
import { canWords, endWords, NEVER, openAccessDialog, PARTS } from "./access.js";

const PROBLEM = '<p class="secure-share-problem" role="alert" data-share-problem></p>';
const day = (date) => new Date(date).toLocaleDateString(undefined, { dateStyle: "long" });
const top = '<header class="shared-top"><img src="./favicon.svg" alt="" width="40" height="40" /><span>Barakah</span></header>';

/** The page for a start link: the person it was made for sets up the new household's owner account. */
export function openStartPage(root, { token, householdName, done }) {
  root.innerHTML = `<main class="shared-page">${top}
    <section class="shared-card start-card"><h1 tabindex="-1">Start ${e(householdName)}</h1>
      <p>You were invited to start a new household on Barakah. You will be its owner, and only the people you invite can see it.</p>
      <form novalidate>
        <div class="field"><label for="start-email">Your email</label><input id="start-email" type="email" autocomplete="email" required /><small class="muted">The address this link was sent to.</small></div>
        <div class="field"><label for="start-name">Your name</label><input id="start-name" autocomplete="name" maxlength="80" /></div>
        <div class="field"><label for="start-password">Choose a password</label><input id="start-password" type="password" autocomplete="new-password" minlength="8" required /><small class="muted">At least 8 characters.</small></div>
        ${PROBLEM}<button type="submit" class="primary">Start the household</button>
      </form>${goodToKnowHtml({ role: "owner" })}</section></main>`;
  const run = steps(root);
  root.querySelector("h1").focus();
  root.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    void run(event.target.querySelector("button"), "Starting…", async () => {
      await cloudUseStart({
        token,
        email: root.querySelector("#start-email").value.trim(),
        name: root.querySelector("#start-name").value.trim(),
        password: root.querySelector("#start-password").value,
      });
      await done();
    });
  });
}

/** Shown in place of the app while the household or this person is paused. */
export function openPausedPage(root, { reason, signOut }) {
  root.innerHTML = `<main class="shared-page">${top}
    <section class="shared-card paused-card" role="alert"><span class="paused-mark" aria-hidden="true"></span>
      <h1 tabindex="-1">${/account/i.test(reason) ? "Your account is paused" : "This household is paused"}</h1>
      <p>${e(reason || "This household is paused. Ask the Barakah admin.")}</p>
      <p class="muted">Nothing has been deleted. Everything comes back as it was when the Barakah admin resumes it.</p>
      <div class="row stack-mt-10"><button type="button" class="primary" data-paused-retry>Try again</button><button type="button" class="ghost" data-paused-out>Sign out</button></div>
    </section></main>`;
  root.querySelector("h1").focus();
  root.querySelector("[data-paused-retry]").addEventListener("click", () => location.reload());
  root.querySelector("[data-paused-out]").addEventListener("click", () => void signOut());
}

/** Every help this person can stop or answer from a banner. */
export const HELP_ACTIONS = ["stop-help", "stop-help-daily", "stop-handover", "choose-help-family", "choose-help-daily", "refuse-help-family", "refuse-help-daily"];
const badge = (x) => `<span class="d-badge" data-css="--tint:${x.color}">${icon(x.icon)}</span>`;
const nobody = { family: null, daily: null, asks: [] };

/**
 * What this person should know about the Barakah admin right now.
 * @param {{ help?: { family: object | null, daily: object | null, asks: object[] }, handover?: { due: string, toName: string } | null, isOwner: boolean }} o
 */
export function appHelpBannerHtml({ help, handover, isOwner }) {
  const { family, daily, asks } = help || nobody;
  const out = [];
  for (const [what, open, action] of [["family", family, isOwner && "stop-help"], ["daily", daily, "stop-help-daily"]]) {
    // One that has ended since it was read is no longer true.
    if (!open || (open.until && new Date(open.until) <= new Date())) continue;
    out.push(`<div class="banner help-banner" role="status" data-help-banner="${what}">${badge(PARTS[what])}<div><strong>The Barakah admin ${canWords(what, open.can)}</strong>
      <p class="stack-mt-4">${e(action ? endWords(open.until) : open.until ? endWords(open.until) : "Until the owner turns it off.")}${open.can === "totals" ? " Only totals: never single transactions, notes or anyone's Daily." : what === "daily" ? " Your private wallets stay hidden." : ""}</p></div>
      ${action ? `<button type="button" class="ghost" data-action="${action}" aria-label="Stop: the Barakah admin ${canWords(what, open.can)}">Stop</button>` : ""}</div>`);
  }
  for (const ask of asks) {
    out.push(`<div class="banner help-banner help-banner--ask" role="status" data-help-ask="${ask.what}">${badge(PARTS[ask.what])}<div><strong>The Barakah admin asks to ${ask.can === "edit" ? "look at and change" : "look at"} ${PARTS[ask.what].inside}</strong>
      <p class="stack-mt-4">Nothing is shared unless you choose it. You decide what, and for how long.</p></div>
      <div class="help-banner-do"><button type="button" class="ghost" data-action="refuse-help-${ask.what}">Not now</button><button type="button" class="primary" data-action="choose-help-${ask.what}">Choose</button></div></div>`);
  }
  if (handover) {
    out.push(`<div class="banner help-banner help-banner--handover" role="status" data-handover-banner><div><strong>Ownership moves to ${e(handover.toName || "another member")}</strong>
      <p class="stack-mt-4">On ${e(day(handover.due))}, as the Barakah admin arranged. ${isOwner ? "Stop it if this was not your wish." : "The owner can stop it."}</p></div>
      ${isOwner ? '<button type="button" class="ghost" data-action="stop-handover">Stop it</button>' : ""}</div>`);
  }
  return out.join("");
}

/**
 * What a button on a banner does.
 * @param {{ help?: { asks: object[] }, hasCode: boolean, changed: () => unknown }} o
 */
export async function appHelpAction(action, { help, hasCode, changed }) {
  const [, does, what] = /^(choose|refuse)-help-(family|daily)$/.exec(action) || [];
  if (does === "choose") return openAccessDialog({ what, asked: help?.asks.find((x) => x.what === what)?.can, hasCode, done: changed });
  if (does === "refuse") await cloudDeclineAccess(what);
  if (action === "stop-help") await cloudStopGrant("family");
  if (action === "stop-help-daily") await cloudStopGrant("daily");
  if (action === "stop-handover") await cloudStopHandover();
  await changed();
}

/** What the banners need. */
export async function appHelpState() {
  const [grant, handover] = await Promise.all([cloudGrant().catch(() => null), cloudHandover().catch(() => null)]);
  return { help: grant?.help || nobody, handover: handover?.handover || null };
}

function becomeDialog(done) {
  const dialog = openDialog("Become the Barakah admin", `<form class="secure-share-form" novalidate><header><div><h2>Become the Barakah admin</h2>
      <p class="muted">You will look after every household from a separate console. You never see their money, unless an owner lets you for a while.</p></div>
      <button type="button" class="ghost" data-share-cancel aria-label="Close">✕</button></header>
    <div class="field"><label for="become-password">A new password for the console</label><input id="become-password" type="password" autocomplete="new-password" minlength="12" /><small class="muted">At least 12 characters, and not your household password.</small></div>
    <div class="field"><label for="become-code">Code from your authenticator</label><input id="become-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" /></div>
    ${PROBLEM}<footer><button type="button" class="ghost" data-share-cancel>Cancel</button><button type="submit" class="primary">Become the Barakah admin</button></footer></form>`);
  const run = steps(dialog);
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    void run(event.target.querySelector('[type="submit"]'), "Checking…", async () => {
      await cloudBecomeAppOwner({ password: dialog.querySelector("#become-password").value, code: dialog.querySelector("#become-code").value.trim() });
      dialog.innerHTML = `<div class="secure-share-form"><header><div><h2 tabindex="-1">You are the Barakah admin</h2>
        <p class="muted">Sign in to the console with your email, the console password and a code. It signs you out after 15 minutes. Keep its address to yourself.</p></div></header>
        <footer><button type="button" class="ghost" data-share-cancel>Close</button><a class="button primary" href="./console.html">Open the console</a></footer></div>`;
      dialog.querySelector("h2").focus();
      done();
    });
  });
}

/** The "Barakah admin" page: access to Family and to one's own Daily; for the owner also a handover, and becoming the Barakah admin once. */
export async function mountAppHelp(root, { isOwner, hasCode, changed }) {
  let help = null;
  let become = null;
  const part = (what, open) => `<section class="card section panel-card help-card" data-help-part="${what}"><header class="help-head">${badge(PARTS[what])}<div><h3>${PARTS[what].name}</h3><p class="muted">${PARTS[what].about}</p></div></header>
      ${!help ? '<p class="muted">Checking…</p>' : open ? `<div class="help-now"><strong>On: they ${canWords(what, open.can)}</strong><span>${e(endWords(open.until))}</span></div>
        <div class="row"><button type="button" data-help-give="${what}">Change</button><button type="button" class="ghost danger-text" data-help-stop="${what}">Stop</button></div>`
      : `<div class="help-off">${icon("lock.fill")}<span>Closed. The Barakah admin sees nothing here.</span></div>
        <div class="row"><button type="button" class="primary" data-help-give="${what}">Give access</button></div>`}</section>`;
  const draw = () => {
    root.innerHTML = `${PROBLEM}<p class="muted help-lede">If you ask the Barakah admin for help, you can let them see what they need for a while. Everything they open or change is listed in Activity. ${NEVER}</p>
      ${isOwner ? part("family", help?.help.family) : ""}${part("daily", help?.help.daily)}
      ${help?.handover ? `<section class="card section panel-card"><h3>Ownership is moving</h3><p class="muted">To ${e(help.handover.toName || "another member")} on ${e(day(help.handover.due))}.</p>
        <div class="row stack-mt-10"><button type="button" class="ghost danger-text" data-handover-stop>Stop it</button></div></section>` : ""}
      ${become?.available ? `<section class="card section panel-card"><h3>Barakah admin</h3>
        <p class="muted">Barakah can hold more households. One person looks after all of them from a separate console, without seeing their money.</p>
        ${become.needsAuthenticator ? '<p class="muted">Set up your authenticator under Settings first.</p>' : '<div class="row stack-mt-10"><button type="button" class="primary" data-become>Become the Barakah admin</button></div>'}</section>` : ""}
      ${become?.console ? `<section class="card section panel-card"><h3>Admin console</h3>
        <p class="muted">You are the Barakah admin. The console asks for its own password and a code, and signs you out after 15 minutes.</p>
        <div class="row stack-mt-10"><a class="button primary" href="./console.html">Open the Admin console</a></div></section>` : ""}`;
    applyDataCss(root);
  };
  const refresh = async () => {
    [help, become] = await Promise.all([appHelpState(), isOwner ? cloudCanBecomeAppOwner().catch(() => null) : null]);
    draw();
  };
  const run = steps(root);
  root.onclick = (event) => {
    const again = async () => { await refresh(); await changed(); };
    const give = event.target.closest("[data-help-give]")?.dataset.helpGive;
    if (give) openAccessDialog({ what: give, asked: (help?.help[give]?.can === "edit" && "edit") || help?.help.asks.find((x) => x.what === give)?.can, hasCode, done: again });
    const stop = event.target.closest("[data-help-stop]");
    if (stop) void run(stop, "Stopping…", async () => { await cloudStopGrant(stop.dataset.helpStop); await again(); });
    const handover = event.target.closest("[data-handover-stop]");
    if (handover) void run(handover, "Stopping…", async () => { await cloudStopHandover(); await refresh(); await changed(); });
    if (event.target.closest("[data-become]")) becomeDialog(() => void refresh());
  };
  draw();
  await refresh();
}
