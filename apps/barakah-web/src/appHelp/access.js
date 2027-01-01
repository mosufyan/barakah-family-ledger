/**
 * Letting the Barakah admin see or change something for a while. Two steps: what they can do, then for how long,
 * with the end shown as a real day and time. The iPhone app asks the same way with the same words (GrantView.swift).
 */
import { cloudGiveAccess, cloudGrantQuestion } from "../cloud.js";
import { icon } from "../daily/icons.js";
import { escapeHtml as e } from "../escapeHtml.js";
import { openDialog, steps } from "../formSteps.js";
import { askForPasskey } from "../passkeys/device.js";
import { applyDataCss } from "../domCss.js";
import { deviceProblem, passkeysHere } from "../passkeys/problems.js";

const PROBLEM = '<p class="secure-share-problem" role="alert" data-share-problem></p>';
const BLUE = "#3D7A9A", GOLD = "#DDA033", MINT = "#2FB79A", VIOLET = "#8C6BB8";
export const fullTime = (date) => new Date(date).toLocaleString(undefined, { dateStyle: "full", timeStyle: "short" });

/** What each part is, and what stays closed whatever is chosen. */
export const PARTS = {
  family: { name: "Family and Zakat", inside: "Family and Zakat", color: MINT, icon: "house.fill", about: "Every year, transaction and Zakat line your household has there. Nobody's Daily." },
  daily: { name: "Your Daily", inside: "your Daily", color: VIOLET, icon: "calendar", about: "Your wallets, transactions and notes. Wallets you keep private stay hidden, with everything in them." },
};
export const NEVER = "They can never invite or remove people, change roles or sharing, delete a year, change an exchange rate, export or back up.";
export const CHOICES = {
  view: { name: "View only", about: "They can look. They cannot change anything.", color: BLUE, icon: "search" },
  edit: { name: "View and edit", about: "They can also add, change and delete single transactions. Each change is marked as theirs.", color: GOLD, icon: "pencil" },
};
/** Hours, with the usual choice first. 0 is "Until I turn it off", and only for looking. */
export const LENGTHS = {
  view: [[24, "24 hours"], [1, "1 hour"], [168, "7 days"], [720, "30 days"], [0, "Until I turn it off"]],
  edit: [[1, "1 hour"], [24, "24 hours"], [168, "7 days"]],
};

/** "can look at Family and Zakat", for a banner or a page. */
export const canWords = (what, can) => (can === "totals" ? "can see your yearly totals" : `can ${can === "edit" ? "look at and change" : "look at"} ${PARTS[what].inside}`);
export const endWords = (until) => (until ? `Until ${fullTime(until)}.` : "Until you turn it off.");

const badge = (x) => `<span class="d-badge" data-css="--tint:${x.color}">${icon(x.icon)}</span>`;
const option = (name, value, words, about, on, look) => `<label>${look ? badge(look) : ""}<span><strong>${words}</strong>${about ? `<small>${about}</small>` : ""}</span>
  <input type="radio" name="${name}" value="${value}" ${on ? "checked" : ""} /></label>`;

/**
 * @param {{ what: "family" | "daily", asked?: "view" | "edit", hasCode: boolean, done: () => unknown }} o
 *   `asked` is what the Barakah admin asked for: it is chosen to begin with, and can be changed
 */
export function openAccessDialog({ what, asked = "view", hasCode, done }) {
  const part = PARTS[what];
  let can = asked;
  let hours = LENGTHS[can][0][0];
  const dialog = openDialog(`Barakah admin and ${part.name}`, "", "secure-share access-dialog");
  const run = steps(dialog);
  const frame = (step, title, body, foot) => {
    dialog.innerHTML = `<form class="secure-share-form" novalidate><header>${badge(part)}<div><p class="access-step">${part.name}, step ${step} of 2</p><h2 tabindex="-1">${title}</h2></div>
      <button type="button" class="ghost" data-share-cancel aria-label="Close">✕</button></header>${body}${PROBLEM}<footer>${foot}</footer></form>`;
    applyDataCss(dialog);
    dialog.querySelector("h2").focus();
  };
  const first = () => {
    frame(1, "What can the Barakah admin do?", `<p class="muted">${part.about}</p>
      <fieldset class="secure-share-how access-choices"><legend class="sr-only">What they can do</legend>${Object.entries(CHOICES).map(([id, x]) => option("can", id, x.name, x.about, id === can, x)).join("")}</fieldset>
      <p class="access-never">${icon("lock.fill")}<span>${NEVER}</span></p>`,
    '<button type="button" class="ghost" data-share-cancel>Cancel</button><button type="submit" class="primary">Next</button>');
  };
  const end = () => {
    const place = dialog.querySelector("[data-end]");
    place.innerHTML = hours ? `${icon("clock")}<span>Ends by itself on <strong>${e(fullTime(Date.now() + hours * 3_600_000))}</strong>. You can stop it sooner.</span>`
      : `${icon("clock")}<span><strong>Stays on until you stop it.</strong> We email you once a month while it is on.</span>`;
    dialog.querySelector("[data-proof]").hidden = Boolean(hours);
    const allow = dialog.querySelector('[type="submit"]');
    allow.hidden = !hours && !hasCode;
  };
  const second = () => {
    if (!LENGTHS[can].some(([n]) => n === hours)) hours = LENGTHS[can][0][0];
    const passkey = passkeysHere();
    frame(2, "For how long?", `<p class="access-chosen">${badge(CHOICES[can])}<strong>${CHOICES[can].name}</strong></p>
      <fieldset class="secure-share-how access-lengths"><legend class="sr-only">For how long</legend>${LENGTHS[can].map(([n, words]) => option("hours", n, words, "", n === hours)).join("")}</fieldset>
      <p class="access-end" role="status" data-end></p>
      <div class="access-proof" data-proof hidden><p><strong>Show that it is you</strong></p>
        ${passkey ? `<button type="button" class="ghost access-passkey" data-passkey>${icon("person.badge.key")}Use a passkey</button>` : ""}
        ${hasCode ? `${passkey ? '<p class="muted">Or use your password and authenticator.</p>' : ""}
          <div class="field"><label for="access-password">Your password</label><input id="access-password" type="password" autocomplete="current-password" /></div>
          <div class="field"><label for="access-code">Authenticator or backup code</label><input id="access-code" maxlength="40" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" /></div>`
      : `<p class="muted">${passkey ? "No passkey yet? Add one, or set up your authenticator" : "Set up your authenticator"} under Settings, Sign-in and security.</p>`}</div>`,
    '<button type="button" class="ghost" data-back>Back</button><button type="submit" class="primary">Allow</button>');
    end();
  };
  const allow = async (proof = {}) => {
    await cloudGiveAccess({ what, can, ...(hours ? { hours } : { untilOff: true, ...proof }) });
    dialog.close();
    await done();
  };
  dialog.addEventListener("change", (event) => {
    if (event.target.name === "can") can = event.target.value;
    if (event.target.name === "hours") { hours = Number(event.target.value); end(); }
  });
  dialog.addEventListener("click", (event) => {
    if (event.target.closest("[data-back]")) first();
    const passkey = event.target.closest("[data-passkey]");
    if (passkey) void run(passkey, "Checking…", async () => {
      let answer;
      try { answer = await askForPasskey(cloudGrantQuestion); } catch (reason) { throw new Error(deviceProblem(reason).replace("Sign in with your password.", "Use your authenticator instead."), { cause: reason }); }
      if (answer) await allow({ passkey: answer });
    });
  });
  dialog.addEventListener("submit", (event) => {
    event.preventDefault();
    if (!dialog.querySelector("[data-end]")) return second();
    void run(event.target.querySelector('[type="submit"]'), hours ? "Saving…" : "Checking…", () => allow({ password: dialog.querySelector("#access-password")?.value || "", code: dialog.querySelector("#access-code")?.value.trim() || "" }));
  });
  first();
}
