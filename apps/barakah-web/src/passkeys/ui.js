/** Settings, Sign-in and security, Passkeys: add one, see where they are, name them, remove them. */
import { cloudPasskeyAdd, cloudPasskeyRemove, cloudPasskeyRename, cloudPasskeys, cloudPasskeySave } from "../cloud.js";
import { icon } from "../daily/icons.js";
import { applyDataCss } from "../domCss.js";
import { escapeHtml } from "../escapeHtml.js";
import { openDialog, steps } from "../formSteps.js";
import { askProof, head, PROBLEM } from "../recovery/ui.js";
import { deviceName, FRESH_FOR_MS, makePasskey } from "./device.js";
import { deviceProblem, passkeysHere } from "./problems.js";

const COLORS = ["#8C6BB8", "#1F8F78", "#3D7A9A", "#E0664C", "#A97418"];
const day = (date) => new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" });
const nameField = (value) => `<div class="field"><label for="passkey-name">Name</label><input id="passkey-name" maxlength="40" value="${escapeHtml(value)}" autocomplete="off" /></div>`;
/** Kept between redraws of the page, for the person it belongs to only. */
let kept = { of: "", list: null, most: 10 };

export function mountPasskeys(root, { member, done }) {
  if (kept.of !== member.id) kept = { of: member.id, list: null, most: 10 };
  let problem = "";
  const draw = () => {
    if (!root.isConnected) return;
    const { list, most } = kept;
    const rows = (list || []).map((x, i) => `<li><span class="d-badge" data-css="--tint:${COLORS[i % COLORS.length]}">${icon("person.badge.key")}</span>
      <div><strong>${escapeHtml(x.name)}</strong><small>Added ${escapeHtml(day(x.createdAt))}. ${x.lastUsedAt ? `Last used ${escapeHtml(day(x.lastUsedAt))}.` : "Not used yet."}</small></div>
      <span class="pk-actions">${x.broken ? "" : `<button type="button" class="ghost" data-rename="${escapeHtml(x.id)}" aria-label="Rename ${escapeHtml(x.name)}">Rename</button>`}<button type="button" class="ghost danger-text" data-remove="${escapeHtml(x.id)}" aria-label="Remove ${escapeHtml(x.name)}">Remove</button></span></li>`).join("");
    root.innerHTML = problem ? `<p class="muted" role="alert">${escapeHtml(problem)}</p>`
      : !list ? '<p class="muted" role="status">Loading…</p>'
        : `${rows ? `<ul class="share-list pk-list">${rows}</ul>` : `<div class="pk-none"><span class="d-badge is-large" data-css="--tint:${COLORS[0]}">${icon("person.badge.key")}</span><strong>No passkeys yet</strong><span>Add one on this device to sign in with your face, fingerprint or screen lock.</span></div>`}
      ${!passkeysHere() ? '<p class="muted">This browser does not support passkeys. Open Barakah in a newer browser to add one.</p>'
        : list.length >= most ? `<p class="muted">You have ${most} passkeys, the most you can have. Remove one to add another.</p>`
          : `<div class="row stack-mt-10"><button type="button" class="primary" data-add>Add a passkey</button></div>`}`;
    applyDataCss(root);
  };
  const load = async () => {
    try {
      const { passkeys, most } = await cloudPasskeys();
      if (kept.of === member.id) kept = { of: member.id, list: passkeys, most };
      problem = "";
    } catch (reason) {
      problem = reason.message;
    }
    draw();
  };
  const settled = async (dialog, words) => {
    dialog.close();
    await load();
    done(words);
    // The button that opened the window was drawn again.
    root.querySelector("[data-add], [data-rename]")?.focus();
  };
  const hasCode = Boolean(member.mfaEnabled);

  const add = () => {
    let asked = null;
    askProof({ title: "Add a passkey", text: "First show that it is you. Your device then asks for your face, fingerprint or screen lock.", action: "Continue", hasCode, fields: nameField(deviceName()) }, async (proof, dialog) => {
      // Closing the device's window and trying again uses the same question: a code works only once.
      if (!asked || Date.now() - asked.at > FRESH_FOR_MS) asked = { ...(await cloudPasskeyAdd(proof)), at: Date.now() };
      let response;
      try {
        response = await makePasskey(asked.options);
      } catch (reason) {
        throw new Error(deviceProblem(reason, "add"), { cause: reason });
      }
      if (!response) return;
      const { token } = asked;
      asked = null;
      await cloudPasskeySave({ token, response, name: dialog.querySelector("#passkey-name").value });
      await settled(dialog, "Passkey added");
    });
  };
  const rename = ({ id, name }) => {
    const dialog = openDialog("Rename this passkey", `<form class="secure-share-form" novalidate>${head("Rename this passkey", "Use a name that tells you which device it is on.")}${nameField(name)}
      ${PROBLEM}<footer><button type="button" class="ghost" data-share-cancel>Cancel</button><button type="submit" class="primary">Save</button></footer></form>`);
    const run = steps(dialog);
    dialog.querySelector("form").addEventListener("submit", (event) => {
      event.preventDefault();
      void run(event.target.querySelector('[type="submit"]'), "Saving…", async () => {
        await cloudPasskeyRename({ id, name: dialog.querySelector("#passkey-name").value });
        await settled(dialog, "Name saved");
      });
    });
  };
  const remove = ({ id, name }) => askProof({ title: "Remove this passkey?", text: `${escapeHtml(name)} can no longer sign in. Delete it from your password manager too.`, action: "Remove", hasCode, danger: true }, async (proof, dialog) => {
    await cloudPasskeyRemove({ id, ...proof });
    await settled(dialog, "Passkey removed");
  });

  root.onclick = (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { rename: named, remove: removed } = button.dataset;
    if ("add" in button.dataset) add();
    const chosen = kept.list?.find((x) => x.id === (named || removed));
    if (chosen) (named ? rename : remove)(chosen);
  };
  draw();
  void load();
}
