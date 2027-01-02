/** Ways back in: backup codes, the household's recovery key, locked backups, and opening locked data. */
import { cloudDaily, cloudMakeRecoveryKey, cloudNewSignInCodes, cloudRecovery, cloudResetMemberMfa, cloudSaveDaily, cloudUnlockData } from "../cloud.js";
import { openBackup, readBackup } from "../backupLock.js";
import { escapeHtml } from "../escapeHtml.js";
import { openDialog, steps } from "../formSteps.js";
import { justAsItIs } from "../daily/book.js";
import { giveFile } from "../saveFile.js";
import { confirmDaily } from "../daily/sheet.js";

const day = (date) => new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" });
export const PROBLEM = `<p class="secure-share-problem" role="alert" data-share-problem></p>`;
export const head = (title, text) => `<header><div><h2>${title}</h2><p class="muted">${text}</p></div>
  <button type="button" class="ghost" data-share-cancel aria-label="Close">✕</button></header>`;

/** Asks for the password, and a code when the authenticator is on, then runs `work` with them. */
export function askProof({ title, text, action, hasCode, danger = false, fields = "" }, work) {
  const dialog = openDialog(title, `<form class="secure-share-form" novalidate>${head(title, text)}${fields}
    <div class="field"><label for="proof-password">Your password</label><input id="proof-password" type="password" autocomplete="current-password" /></div>
    ${hasCode ? `<div class="field"><label for="proof-code">Authenticator or backup code</label><input id="proof-code" maxlength="40" autocomplete="one-time-code" autocapitalize="off" spellcheck="false" /></div>` : ""}
    ${PROBLEM}<footer><button type="button" class="ghost" data-share-cancel>Cancel</button><button type="submit" class="${danger ? "ghost danger-text" : "primary"}">${action}</button></footer></form>`);
  const run = steps(dialog);
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    void run(event.target.querySelector('[type="submit"]'), "Checking…", () =>
      work({ password: dialog.querySelector("#proof-password").value, code: dialog.querySelector("#proof-code")?.value.trim() || "" }, dialog));
  });
}

/** Shows something that is never shown again. It closes only with the button that says it was saved. */
function showOnce(dialog, { title, text, lines, file }) {
  dialog.innerHTML = `<div class="secure-share-form"><header><div><h2 tabindex="-1">${title}</h2><p class="muted">${text}</p></div></header>
    <ul class="recovery-codes">${lines.map((line) => `<li>${escapeHtml(line)}</li>`).join("")}</ul>
    <div class="row"><button type="button" data-copy>Copy</button><button type="button" data-file>Save as a file</button></div>
    <footer><button type="button" class="primary" data-share-cancel>I saved ${lines.length > 1 ? "them" : "it"}</button></footer></div>`;
  dialog.addEventListener("cancel", (event) => event.preventDefault());
  dialog.querySelector("h2").focus();
  dialog.querySelector("[data-copy]").addEventListener("click", async (event) => {
    await navigator.clipboard?.writeText(lines.join("\n")).then(() => (event.target.textContent = "Copied"), () => {});
  });
  dialog.querySelector("[data-file]").addEventListener("click", () => void giveFile(`${title}\n\n${lines.join("\n")}\n`, file, "text/plain"));
}

/** The eight codes that stand in for the authenticator, over the page. */
const CODES = { title: "Your backup codes", text: "Each one works once. They are shown only now, so keep them somewhere safe.", file: "Barakah backup codes.txt" };
export function showBackupCodes(codes) {
  showOnce(openDialog(CODES.title, ""), { ...CODES, lines: codes });
}

/** The "If you lose access" card in Settings. */
export async function mountRecovery(root, { member, changed }) {
  const left = member.recoveryCodesLeft || 0;
  let key = null;
  const draw = () => {
    root.innerHTML = `<ul class="share-list">
      <li><div><strong>Backup codes</strong><small>${member.mfaEnabled
        ? `${left ? `${left} left.` : "None left."} Each one works once in place of your authenticator, if you lose your phone.`
        : "Turn on the authenticator first. You get eight backup codes with it."}</small></div>
        ${member.mfaEnabled ? `<button type="button" class="${left < 3 ? "primary" : "ghost"}" data-new-codes>Make new backup codes</button>` : ""}</li>
      <li><div><strong>Forgotten password</strong><small>Choose Forgot password when you sign in. A link goes to ${escapeHtml(member.email)}.</small></div></li>
      ${member.isOwner ? `<li><div><strong>Recovery key for the household's data</strong><small>${key == null ? "Checking…" : key.error ? escapeHtml(key.error)
        : key.ready ? `Made ${escapeHtml(day(key.createdAt))}. It opens your encrypted data if the server ever loses its own key.`
          : "Not made yet. Without it, nobody can open your encrypted data if the server ever loses its own key."}</small></div>
        ${key && !key.error ? `<button type="button" class="${key.ready ? "ghost" : "primary"}" data-new-key>${key.ready ? "Make a new key" : "Make the key"}</button>` : ""}</li>` : ""}
    </ul>`;
  };
  draw();
  root.onclick = (event) => {
    if (event.target.closest("[data-new-codes]")) {
      askProof({ title: "Make new backup codes", text: "The backup codes you saved before stop working.", action: "Make new backup codes", hasCode: true }, async (proof, dialog) => {
        const { recoveryCodes } = await cloudNewSignInCodes(proof);
        member.recoveryCodesLeft = recoveryCodes.length;
        changed?.();
        showOnce(dialog, { ...CODES, lines: recoveryCodes });
      });
    }
    if (event.target.closest("[data-new-key]")) {
      askProof({ title: "Make a recovery key", text: key.ready ? "The key you saved before stops working." : "One key for the whole household. Keep it away from your phone and computer, such as on paper or in a password manager.", action: "Make the key", hasCode: member.mfaEnabled }, async (proof, dialog) => {
        key = await cloudMakeRecoveryKey(proof);
        const { code } = key;
        delete key.code;
        draw();
        showOnce(dialog, { title: "Your recovery key", text: "Anyone with this key and the stored data can read it. It is shown only now, and we cannot find it for you later.", lines: [code], file: "Barakah recovery key.txt" });
      });
    }
  };
  if (member.isOwner) {
    key = await cloudRecovery().catch((reason) => ({ error: reason.message }));
    draw();
  }
}

export function resetAuthenticator({ id, name, hasCode, done }) {
  askProof({ title: "Reset their authenticator", text: `${escapeHtml(name)} is signed out everywhere, then signs in with only their password and sets up a new authenticator. Their passkeys are removed too. Do this only after you have spoken to them.`, action: "Reset authenticator", hasCode, danger: true }, async (proof, dialog) => {
    const { message } = await cloudResetMemberMfa({ id, ...proof });
    dialog.close();
    done(message);
  });
}

/** Opens a backup and asks which parts should replace what is there now. */
export async function restoreBackup(file, { signedIn, replaceLedger, done }) {
  let read;
  let wrong = "";
  try {
    read = readBackup(await file.text());
  } catch (reason) {
    wrong = reason.message;
  }
  const dialog = openDialog("Restore a backup", `<form class="secure-share-form" novalidate>${head("Restore a backup", escapeHtml(file.name))}<div data-backup-step></div>${PROBLEM}
    <footer><button type="button" class="ghost" data-share-cancel>${wrong ? "Close" : "Cancel"}</button>${wrong ? "" : `<button type="submit" class="primary">Open</button>`}</footer></form>`);
  dialog.querySelector("[data-share-problem]").textContent = wrong;
  if (wrong) return;
  const step = dialog.querySelector("[data-backup-step]");
  const button = dialog.querySelector('[type="submit"]');
  const run = steps(dialog);
  let content = read.content;
  const choose = () => {
    const entries = signedIn ? content.daily?.entries?.length : 0;
    step.innerHTML = `<fieldset class="secure-share-how"><legend>What should it replace?</legend>
      <label><input type="checkbox" name="ledger" ${entries ? "" : "checked"} /><span><strong>Family</strong><small>${escapeHtml(Object.keys(content.ledger.years).sort().join(", "))}. For everyone. What is there now is lost.</small></span></label>
      ${entries ? `<label><input type="checkbox" name="daily" /><span><strong>My Daily</strong><small>${entries} ${entries === 1 ? "transaction" : "transactions"}. Only yours. What is there now is lost.</small></span></label>` : ""}</fieldset>`;
    button.className = "ghost danger-text";
  };
  if (content) choose();
  else {
    step.innerHTML = `<div class="field"><label for="backup-open">Password for this file</label><input id="backup-open" type="password" autocomplete="off" /></div>`;
    step.querySelector("input").focus();
  }
  button.textContent = content ? "Replace" : "Open";
  dialog.querySelector("form").addEventListener("submit", (event) => {
    event.preventDefault();
    const opening = !content;
    void run(button, opening ? "Opening…" : "Restoring…", async () => {
      if (opening) {
        content = await openBackup(read.locked, step.querySelector("#backup-open").value);
        choose();
        return;
      }
      const chosen = (name) => Boolean(step.querySelector(`[name="${name}"]`)?.checked);
      const [household, mine] = [chosen("ledger"), chosen("daily")];
      if (!household && !mine) throw new Error("Choose what to replace.");
      const sure = await confirmDaily({
        title: household && mine ? "Replace Family and your Daily?" : household ? "Replace everything in Family?" : "Replace your Daily?",
        words: `${household ? "Everything in Family now is replaced for the whole household." : ""} ${mine ? "Everything in your Daily now is replaced." : ""}`.trim(), yes: "Replace",
      });
      if (!sure) return;
      if (mine) await cloudSaveDaily(justAsItIs(content.daily), (await cloudDaily()).updatedAt);
      if (household) await replaceLedger(content.ledger);
      dialog.close();
      done();
    }).then(() => {
      if (opening && content) button.textContent = "Replace";
    });
  });
}

/** Shown in place of the app when the server cannot open the household's data. */
export function openLockedPage(root, { isOwner, retry }) {
  root.innerHTML = `<main class="shared-page"><header class="shared-top"><img src="./favicon.svg" alt="" width="40" height="40" /><span>Barakah</span></header>
    <section class="shared-card"><h1 tabindex="-1">Your data is locked, and safe</h1>
      ${isOwner ? `<p>The server cannot find the key that opens it. Enter the recovery key you saved to unlock everything.</p>
        <form novalidate><div class="field"><label for="recovery-key">Recovery key</label><input id="recovery-key" maxlength="120" autocomplete="off" autocapitalize="characters" spellcheck="false" /></div>
        ${PROBLEM}<button type="submit" class="primary">Unlock</button></form>
        <p class="muted">No recovery key? Putting the server's earlier key back also unlocks it. Nothing has been deleted.</p>`
    : `<p>The owner of your household can unlock it with their recovery key. Nothing has been deleted.</p>${PROBLEM}<button type="button" class="primary" data-locked-retry>Try again</button>`}
    </section></main>`;
  const run = steps(root);
  root.querySelector("input, h1").focus();
  root.querySelector("[data-locked-retry]")?.addEventListener("click", (event) => void run(event.target, "Checking…", retry));
  root.querySelector("form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    void run(event.target.querySelector("button"), "Unlocking…", async () => {
      await cloudUnlockData(root.querySelector("#recovery-key").value);
      await retry();
    });
  });
}
