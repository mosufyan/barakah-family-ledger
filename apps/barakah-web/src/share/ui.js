/** Sending a locked file, the list of what was sent, and the page the other person opens. */
import { escapeAttr, escapeHtml } from "../escapeHtml.js";
import { cloudOpenShare, cloudRequestShareCode, cloudShareFile, cloudShares, cloudStopShare } from "../cloud.js";
import { downloadBlob } from "../exportFormats.js";
import { steps } from "../formSteps.js";
import { loadReportIntoFrame } from "../pdfReport.js";
import { lockFile, shareLink, unlockFile } from "./crypto.js";

const LASTS = [[1, "1 hour"], [24, "1 day"], [72, "3 days"], [168, "7 days"], [720, "30 days"]];
const OPENS = [[1, "Once"], [3, "3 times"], [10, "10 times"]];
const MAX_FILE = 3_000_000;
const options = (list, chosen) => list.map(([value, label]) => `<option value="${value}" ${value === chosen ? "selected" : ""}>${label}</option>`).join("");
const when = (date) => new Date(date).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

async function copy(text, button) {
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = "Copied";
  } catch {
    button.closest(".share-link-row")?.querySelector("input")?.select();
  }
}

/**
 * @param {{ title: string, makeFile: () => Promise<File|null>, theme: string, onDone?: () => void }} what
 */
export function openShareSheet({ title, makeFile, theme, onDone }) {
  const from = document.activeElement;
  const dialog = document.createElement("dialog");
  dialog.className = "secure-share";
  dialog.setAttribute("aria-labelledby", "secure-share-title");
  dialog.innerHTML = `
    <form class="secure-share-form" novalidate>
      <header>
        <div><h2 id="secure-share-title">Share securely</h2><p class="muted">${escapeHtml(title)}</p></div>
        <button type="button" class="ghost" data-share-cancel aria-label="Close">✕</button>
      </header>
      <div class="field"><label for="share-emails">Who is it for?</label>
        <textarea id="share-emails" rows="2" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="name@example.com" aria-describedby="share-emails-help"></textarea>
        <p class="muted" id="share-emails-help">One or more email addresses. Each person must enter a code we send to that address.</p></div>
      <div class="fields-grid secure-share-limits">
        <div class="field"><label for="share-hours">Link works for</label><select id="share-hours">${options(LASTS, 24)}</select></div>
        <div class="field"><label for="share-opens">Each person can open it</label><select id="share-opens">${options(OPENS, 3)}</select></div>
      </div>
      <div class="field"><label for="share-password">Extra password (optional)</label>
        <input id="share-password" type="text" autocomplete="off" autocapitalize="none" spellcheck="false" aria-describedby="share-password-help" />
        <p class="muted" id="share-password-help">Tell them this yourself, by phone or message. We never see it and cannot recover it.</p></div>
      <fieldset class="secure-share-how"><legend>How should they get the link?</legend>
        <label><input type="radio" name="share-how" value="email" checked /><span><strong>Email it for me</strong><small>The key to the file is part of the link, so it passes through our server and their email. Add a password if you want neither to be enough.</small></span></label>
        <label><input type="radio" name="share-how" value="copy" /><span><strong>I'll send the link myself</strong><small>Most private. The key never leaves this device until you send the link.</small></span></label>
      </fieldset>
      <p class="secure-share-problem" role="status" data-share-no-email></p>
      <p class="secure-share-problem" role="alert" data-share-problem></p>
      <footer><button type="button" class="ghost" data-share-cancel>Cancel</button><button type="submit" class="primary">Send link by email</button></footer>
    </form>`;
  document.body.appendChild(dialog);
  const form = dialog.querySelector("form");
  const send = form.querySelector('[type="submit"]');
  const run = steps(dialog);
  cloudShares().then(({ canEmail }) => {
    if (canEmail === false) form.querySelector("[data-share-no-email]").textContent = "Email is not set up on the server yet, so nobody could get their code. Set it up before you share.";
  }, () => {});
  dialog.addEventListener("close", () => {
    dialog.remove();
    from?.focus?.();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target.closest("[data-share-cancel]")) dialog.close();
    const copier = event.target.closest("[data-share-copy]");
    if (copier) void copy(copier.dataset.shareCopy, copier);
  });
  form.addEventListener("change", () => {
    send.textContent = form.elements["share-how"].value === "email" ? "Send link by email" : "Make the link";
  });
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const byEmail = form.elements["share-how"].value === "email";
    void run(send, byEmail ? "Locking and sending…" : "Locking…", async () => {
      const emails = form.querySelector("#share-emails").value.split(/[\s,;]+/).filter(Boolean);
      if (!emails.length) throw new Error("Add at least one email address.");
      const password = form.querySelector("#share-password").value;
      let file = await makeFile();
      if (!file) throw new Error("The file could not be made.");
      if (file.size > MAX_FILE && file.type === "image/png") file = await lighter(file);
      if (file.size > MAX_FILE) throw new Error("The file is too large to share this way. The limit is 3 MB.");
      const { key, ...locked } = await lockFile({ name: file.name, type: file.type, data: new Uint8Array(await file.arrayBuffer()), password });
      const made = await cloudShareFile({
        ...locked, title, emails, theme,
        hours: Number(form.querySelector("#share-hours").value),
        maxOpens: Number(form.querySelector("#share-opens").value),
        ...(byEmail ? { emailKey: key } : {}),
      });
      done(dialog, { made, emails, byEmail, password, link: shareLink(made.origin || location.origin, { ...locked, key }) });
      onDone?.();
    });
  });
  dialog.showModal();
  form.querySelector("#share-emails").focus();
}

function done(dialog, { made, emails, byEmail, password, link }) {
  const sent = byEmail && made.emailed === emails.length;
  const some = byEmail && made.emailed > 0 && !sent;
  dialog.innerHTML = `
    <div class="secure-share-form">
      <header><div><h2 id="secure-share-title" tabindex="-1">${sent ? "Sent" : some ? "Sent to some of them" : "Your link is ready"}</h2>
        <p class="muted">${sent ? `${escapeHtml(emails.join(", "))} can open it until ${escapeHtml(when(made.expiresAt))}.` : byEmail ? `The email reached ${made.emailed} of ${plural(emails.length, "person", "people")}. Send the others this link yourself.` : `Send it to ${escapeHtml(emails.join(", "))}. It works until ${escapeHtml(when(made.expiresAt))}.`}</p></div></header>
      <div class="share-link-row"><input readonly value="${escapeAttr(link)}" aria-label="Link" /><button type="button" class="${sent ? "" : "primary"}" data-share-copy="${escapeAttr(link)}">Copy link</button></div>
      <p class="muted">This is the only time the link is shown.${password ? " Remember to tell them the password." : ""} You can stop sharing at any time in Settings.</p>
      <footer><button type="button" class="${sent ? "primary" : "ghost"}" data-share-cancel>Done</button></footer>
    </div>`;
  dialog.querySelector("h2").focus();
}

const STATUS = { active: "Active", expired: "Ended", stopped: "Stopped" };

/** The owner's list of shares, inside Settings. */
export async function mountShares(root) {
  if (!root) return;
  const draw = async () => {
    let shares;
    try {
      ({ shares } = await cloudShares());
    } catch (reason) {
      root.innerHTML = `<p class="muted" role="alert">${escapeHtml(reason.message)}</p>`;
      return;
    }
    root.innerHTML = shares.length
      ? `<p class="secure-share-problem" role="alert" data-share-problem></p><ul class="share-list">${shares.map((share) => `
        <li><div><strong>${escapeHtml(share.title)}</strong>
          <span class="share-status is-${share.status}">${STATUS[share.status]}</span>
          <small>${share.status === "active" ? `Until ${escapeHtml(when(share.expiresAt))}` : `Shared ${escapeHtml(when(share.createdAt))}`}${share.hasPassword ? ", with a password" : ""}</small>
          ${share.people.map((p) => `<small>${escapeHtml(p.email)}: ${p.opens ? `opened ${plural(p.opens, "time")}, last ${escapeHtml(when(p.lastOpenedAt))}` : "not opened yet"}${p.blocked ? ". Blocked after too many wrong codes" : ""}</small>`).join("")}</div>
          ${share.status === "active" ? `<button type="button" class="ghost danger-text" data-share-stop="${escapeAttr(share.id)}">Stop sharing</button>` : ""}</li>`).join("")}</ul>`
      : `<p class="muted">Nothing shared yet. Open Export, choose a file, then choose Share securely.</p>`;
  };
  const run = steps(root);
  root.onclick = (event) => {
    const button = event.target.closest("[data-share-stop]");
    if (button) {
      void run(button, "Stopping…", async () => {
        await cloudStopShare(button.dataset.shareStop);
        await draw();
      });
    }
  };
  await draw();
}

/** Rows and cells of a CSV file, with quoted cells. */
function rowsOf(text) {
  const rows = [[""]];
  let quoted = false;
  for (let i = text.charCodeAt(0) === 0xfeff ? 1 : 0; i < text.length; i++) {
    const c = text[i];
    const row = rows.at(-1);
    if (quoted && c === '"' && text[i + 1] === '"') row[row.length - 1] += text[++i];
    else if (c === '"') quoted = !quoted;
    else if (c === "," && !quoted) row.push("");
    else if (c === "\n" && !quoted) rows.push([""]);
    else if (c !== "\r" || quoted) row[row.length - 1] += c;
  }
  return rows.filter((row) => row.some(Boolean));
}

/** A picture too large to share, a little more compressed. */
async function lighter(file) {
  const picture = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  canvas.width = picture.width;
  canvas.height = picture.height;
  canvas.getContext("2d").drawImage(picture, 0, 0);
  const blob = await new Promise((done) => canvas.toBlob(done, "image/jpeg", 0.92));
  return blob ? new File([blob], file.name.replace(/\.png$/, ".jpg"), { type: "image/jpeg" }) : file;
}

/** Only these are given back as what they say they are; anything else is a plain download. */
const KINDS = {
  "application/pdf": "pdf", "image/png": "picture", "image/jpeg": "picture", "text/csv": "table", "text/html": "report",
  "application/vnd.ms-excel": "sheet", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "sheet",
};

/** The page for someone who got a link. They have no account and see nothing else of the app. */
export function openSharedPage(root, link, theme) {
  const run = steps(root);
  let email = "";
  let opened = null;
  const page = (body, wide = false) => {
    root.innerHTML = `<main class="shared-page ${wide ? "is-wide" : ""}"><header class="shared-top"><img src="./favicon.svg" alt="" width="40" height="40" /><span>Barakah</span></header><section class="shared-card">${body}<p class="secure-share-problem" role="alert" data-share-problem></p></section></main>`;
    root.querySelector("input, h1")?.focus();
  };
  const askEmail = () => page(`
    <h1 tabindex="-1">A private file for you</h1><p class="muted">Enter the email address it was shared with. We will send you a code to show it is you.</p>
    <form data-step="email"><div class="field"><label for="shared-email">Email</label><input id="shared-email" type="email" inputmode="email" autocomplete="email" autocapitalize="none" required value="${escapeAttr(email)}" /></div>
    <button type="submit" class="primary">Send me a code</button></form>`);
  const askCode = (message) => page(`
    <h1 tabindex="-1">Enter your code</h1><p class="muted">${escapeHtml(message)}</p>
    <form data-step="code"><div class="field"><label for="shared-code">6-digit code</label><input id="shared-code" class="shared-code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" required /></div>
    <button type="submit" class="primary">Open the file</button></form>
    <div class="row"><button type="button" class="ghost" data-shared-again>Send a new code</button><button type="button" class="ghost" data-shared-back>Use another address</button></div>`);
  const askPassword = () => page(`
    <h1 tabindex="-1">One more step</h1><p class="muted">The person who shared this added a password. Ask them for it if you do not have it.</p>
    <form data-step="password"><div class="field"><label for="shared-password">Password</label><input id="shared-password" type="password" autocomplete="off" required /></div>
    <button type="submit" class="primary">Open the file</button></form>`);

  const show = async (password) => {
    let file;
    try {
      file = await unlockFile({ ...link, ...opened, password });
    } catch {
      throw new Error(password ? "That password does not open this file." : "This link is not complete. Ask for a new one.");
    }
    history.replaceState({}, "", location.pathname);
    const kind = KINDS[file.type];
    const blob = new Blob([file.data], { type: kind ? file.type : "application/octet-stream" });
    page(`<div class="shared-file-top"><div><h1 tabindex="-1">${escapeHtml(file.name)}</h1><p class="muted">Opened on this device only. Save it if you need it later: closing this page removes it.</p></div>
      <div class="row">${kind === "report" ? `<button type="button" class="primary" data-shared-print>Print or save as PDF</button>` : `<button type="button" class="primary" data-shared-save>Save the file</button>`}</div></div><div class="shared-view"></div>`, true);
    const view = root.querySelector(".shared-view");
    let frame = null;
    if (kind === "picture") {
      const image = new Image();
      image.alt = file.name;
      image.src = URL.createObjectURL(blob);
      view.append(image);
    } else if (kind === "report") {
      frame = document.createElement("iframe");
      frame.title = file.name;
      frame.setAttribute("sandbox", "allow-same-origin allow-modals");
      view.append(frame);
      await loadReportIntoFrame(frame, new TextDecoder().decode(file.data));
    } else if (kind === "table") {
      const rows = rowsOf(new TextDecoder().decode(file.data));
      view.innerHTML = `<div class="shared-table" tabindex="0" role="region" aria-label="${escapeAttr(file.name)}"><table><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
    } else view.remove();
    root.querySelector("[data-shared-save]")?.addEventListener("click", () => downloadBlob(blob, file.name.replace(/[/\\]/g, "-"), blob.type));
    root.querySelector("[data-shared-print]")?.addEventListener("click", () => frame.contentWindow.print());
  };

  root.onsubmit = (event) => {
    event.preventDefault();
    const { step } = event.target.dataset;
    const button = event.target.querySelector('[type="submit"]');
    const value = event.target.querySelector("input").value;
    void run(button, step === "email" ? "Sending…" : "Opening…", async () => {
      if (step === "email") {
        email = value.trim();
        const { message } = await cloudRequestShareCode({ ...link, key: undefined, email, theme });
        askCode(message);
      } else if (step === "code") {
        opened = await cloudOpenShare({ ...link, key: undefined, email, code: value });
        if (opened.hasPassword) askPassword();
        else await show("");
      } else await show(value);
    });
  };
  root.onclick = (event) => {
    if (event.target.closest("[data-shared-back]")) askEmail();
    const again = event.target.closest("[data-shared-again]");
    if (again) void run(again, "Sending…", async () => askCode((await cloudRequestShareCode({ ...link, key: undefined, email, theme })).message));
  };
  askEmail();
}
