/**
 * The household's side of the App owner: starting a household from a start link, the paused page,
 * the banner while the App owner may help, and the owner's page that gives or takes back that help.
 */
import {
  cloudBecomeAppOwner, cloudCanBecomeAppOwner, cloudGiveGrant, cloudGrant, cloudHandover,
  cloudStopGrant, cloudStopHandover, cloudUseStart,
} from "../cloud.js";
import { escapeHtml as e } from "../escapeHtml.js";
import { openDialog, steps } from "../formSteps.js";

const PROBLEM = '<p class="secure-share-problem" role="alert" data-share-problem></p>';
const when = (date) => new Date(date).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const day = (date) => new Date(date).toLocaleDateString(undefined, { dateStyle: "long" });
const top = '<header class="shared-top"><img src="./favicon.svg" alt="" width="40" height="40" /><span>Barakah</span></header>';
const HOURS = [[1, "1 hour"], [24, "1 day"], [168, "7 days"]];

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
      </form></section></main>`;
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
      <p>${e(reason || "This household is paused. Ask the App owner.")}</p>
      <p class="muted">Nothing has been deleted. Everything comes back as it was when the App owner resumes it.</p>
      <div class="row stack-mt-10"><button type="button" class="primary" data-paused-retry>Try again</button><button type="button" class="ghost" data-paused-out>Sign out</button></div>
    </section></main>`;
  root.querySelector("h1").focus();
  root.querySelector("[data-paused-retry]").addEventListener("click", () => location.reload());
  root.querySelector("[data-paused-out]").addEventListener("click", () => void signOut());
}

/**
 * What everyone in the household should know about the App owner right now.
 * @param {{ grant?: { until: string } | null, handover?: { due: string, toName: string } | null, isOwner: boolean }} o
 */
export function appHelpBannerHtml({ grant, handover, isOwner }) {
  const out = [];
  if (grant) {
    out.push(`<div class="banner help-banner" role="status" data-help-banner><div><strong>The App owner can see your yearly totals</strong>
      <p class="stack-mt-4">Until ${e(when(grant.until))}. Only totals: never single transactions, notes or anyone's Daily.</p></div>
      ${isOwner ? '<button type="button" class="ghost" data-action="stop-help">Stop now</button>' : ""}</div>`);
  }
  if (handover) {
    out.push(`<div class="banner help-banner help-banner--handover" role="status" data-handover-banner><div><strong>Ownership moves to ${e(handover.toName || "another member")}</strong>
      <p class="stack-mt-4">On ${e(day(handover.due))}, as the App owner arranged. ${isOwner ? "Stop it if this was not your wish." : "The owner can stop it."}</p></div>
      ${isOwner ? '<button type="button" class="ghost" data-action="stop-handover">Stop it</button>' : ""}</div>`);
  }
  return out.join("");
}

/** Takes back help or a handover from the banner. Returns true when it handled the click. */
export async function appHelpAction(action, changed) {
  if (action === "stop-help") await cloudStopGrant();
  else if (action === "stop-handover") await cloudStopHandover();
  else return false;
  await changed();
  return true;
}

/** What the banner needs, for everyone in the household. */
export async function appHelpState() {
  const [grant, handover] = await Promise.all([cloudGrant().catch(() => null), cloudHandover().catch(() => null)]);
  return { grant: grant?.grant || null, handover: handover?.handover || null };
}

function becomeDialog(done) {
  const dialog = openDialog("Become the App owner", `<form class="secure-share-form" novalidate><header><div><h2>Become the App owner</h2>
      <p class="muted">You will look after every household from a separate console. You never see their money, unless an owner lets you for a while.</p></div>
      <button type="button" class="ghost" data-share-cancel aria-label="Close">✕</button></header>
    <div class="field"><label for="become-password">A new password for the console</label><input id="become-password" type="password" autocomplete="new-password" minlength="12" /><small class="muted">At least 12 characters, and not your household password.</small></div>
    <div class="field"><label for="become-code">Code from your authenticator</label><input id="become-code" inputmode="numeric" maxlength="6" autocomplete="one-time-code" /></div>
    ${PROBLEM}<footer><button type="button" class="ghost" data-share-cancel>Cancel</button><button type="submit" class="primary">Become the App owner</button></footer></form>`);
  const run = steps(dialog);
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    void run(event.target.querySelector('[type="submit"]'), "Checking…", async () => {
      await cloudBecomeAppOwner({ password: dialog.querySelector("#become-password").value, code: dialog.querySelector("#become-code").value.trim() });
      dialog.innerHTML = `<div class="secure-share-form"><header><div><h2 tabindex="-1">You are the App owner</h2>
        <p class="muted">Sign in to the console with your email, the console password and a code. It signs you out after 15 minutes. Keep its address to yourself.</p></div></header>
        <footer><button type="button" class="ghost" data-share-cancel>Close</button><a class="button primary" href="./console.html">Open the console</a></footer></div>`;
      dialog.querySelector("h2").focus();
      done();
    });
  });
}

/** The owner's "App owner" page: help with money, a handover, and becoming the App owner once. */
export async function mountAppHelp(root, { changed }) {
  let help = null;
  let become = null;
  const draw = () => {
    const grant = help?.grant;
    root.innerHTML = `<section class="card section panel-card help-card"><h3>Help with money</h3>
      <p class="muted">Let the App owner see this household's yearly totals for a while, if you asked them for help. They never see single transactions, notes or anyone's Daily, and everyone here sees the banner.</p>
      ${!help ? '<p class="muted">Checking…</p>' : grant ? `<p class="help-now"><strong>On until ${e(when(grant.until))}</strong></p>
        <div class="row stack-mt-10"><button type="button" class="ghost danger-text" data-help-stop>Stop now</button></div>`
      : `<fieldset class="help-hours"><legend>For how long</legend>${HOURS.map(([hours, name]) => `<button type="button" data-help-hours="${hours}">${name}</button>`).join("")}</fieldset>`}
      ${PROBLEM}</section>
      ${help?.handover ? `<section class="card section panel-card"><h3>Ownership is moving</h3><p class="muted">To ${e(help.handover.toName || "another member")} on ${e(day(help.handover.due))}.</p>
        <div class="row stack-mt-10"><button type="button" class="ghost danger-text" data-handover-stop>Stop it</button></div></section>` : ""}
      ${become?.available ? `<section class="card section panel-card"><h3>App owner</h3>
        <p class="muted">Barakah can hold more households. One person looks after all of them from a separate console, without seeing their money.</p>
        ${become.needsAuthenticator ? '<p class="muted">Set up your authenticator under Settings first.</p>' : '<div class="row stack-mt-10"><button type="button" class="primary" data-become>Become the App owner</button></div>'}</section>` : ""}
      ${become?.console ? `<section class="card section panel-card"><h3>App console</h3>
        <p class="muted">You are the App owner. The console asks for its own password and a code, and signs you out after 15 minutes.</p>
        <div class="row stack-mt-10"><a class="button primary" href="./console.html">Open the App console</a></div></section>` : ""}`;
  };
  const refresh = async () => {
    [help, become] = await Promise.all([appHelpState(), cloudCanBecomeAppOwner().catch(() => null)]);
    draw();
  };
  const run = steps(root);
  root.onclick = (event) => {
    const hours = event.target.closest("[data-help-hours]");
    if (hours) void run(hours, "Saving…", async () => { await cloudGiveGrant(Number(hours.dataset.helpHours)); await refresh(); await changed(); });
    const stop = event.target.closest("[data-help-stop]");
    if (stop) void run(stop, "Stopping…", async () => { await cloudStopGrant(); await refresh(); await changed(); });
    const handover = event.target.closest("[data-handover-stop]");
    if (handover) void run(handover, "Stopping…", async () => { await cloudStopHandover(); await refresh(); await changed(); });
    if (event.target.closest("[data-become]")) becomeDialog(() => void refresh());
  };
  draw();
  await refresh();
}
