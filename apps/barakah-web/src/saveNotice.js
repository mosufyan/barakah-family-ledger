/** What to do when a browser inside another app cannot save a file. */
import { openDialog } from "./formSteps.js";
import { SAID } from "./saveFile.js";

/** @param {{ again?: boolean }} [about] `again` when opening the link once more uses one of its allowed times */
export const noticeHtml = ({ again = false } = {}) => `<p><strong>This app's browser can't save files. Open the link in Safari or Chrome.</strong></p>
  ${again ? "<p>Opening it again uses one of the times you are allowed.</p>" : ""}
  <button type="button" data-copy-link>Copy link</button><p role="status" data-copy-said></p>`;

/** The link is asked for only when the button is tapped, and goes nowhere but the clipboard. */
export function wireNotice(root, link) {
  const button = root.querySelector("[data-copy-link]");
  button.addEventListener("click", async () => {
    const said = root.querySelector("[data-copy-said]");
    try {
      await navigator.clipboard.writeText(link());
      said.textContent = "Copied. Paste it in Safari or Chrome.";
    } catch {
      said.textContent = "The link could not be copied. Go back to where you got it, and open it in Safari or Chrome.";
    }
  });
}

/** For the app's own exports. */
export function openSaveNotice(how, save) {
  const dialog = openDialog(how === "tap" ? "Your file is ready" : "Save the file", `<div class="secure-share-form"><header><div><h2>${how === "tap" ? "Your file is ready" : "Save the file"}</h2></div>
    <button type="button" class="ghost" data-share-cancel aria-label="Close">✕</button></header><div class="save-notice" data-notice></div></div>`);
  const notice = dialog.querySelector("[data-notice]");
  const blocked = () => {
    notice.innerHTML = noticeHtml();
    wireNotice(notice, () => location.origin + location.pathname);
  };
  if (how === "blocked") return blocked();
  notice.innerHTML = `<button type="button" class="primary" data-save-now>Save the file</button><p role="status" data-save-said></p>`;
  notice.querySelector("[data-save-now]").addEventListener("click", async () => {
    const now = await save();
    if (now === "tap" || now === "blocked") blocked();
    else notice.querySelector("[data-save-said]").textContent = SAID[now] || "";
  });
}
