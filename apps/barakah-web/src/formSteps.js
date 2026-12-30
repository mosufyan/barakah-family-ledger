/** Runs one step of a form at a time and shows what went wrong beside it. */
export function steps(root) {
  let busy = false;
  return async (button, label, work) => {
    if (busy) return;
    busy = true;
    const problem = root.querySelector("[data-share-problem]");
    const before = button.textContent;
    button.disabled = true;
    button.textContent = label;
    if (problem) problem.textContent = "";
    try {
      await work();
    } catch (reason) {
      if (problem) problem.textContent = reason?.message || "Something went wrong. Try again.";
    } finally {
      busy = false;
      button.disabled = false;
      button.textContent = before;
    }
  };
}

/** A small window over the page. Gives the keyboard back to where it was when it closes. */
export function openDialog(name, body, kind = "secure-share") {
  const from = document.activeElement;
  const dialog = document.createElement("dialog");
  dialog.className = kind;
  dialog.setAttribute("aria-label", name);
  dialog.innerHTML = body;
  document.body.appendChild(dialog);
  dialog.addEventListener("close", () => {
    dialog.remove();
    from?.focus?.();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target.closest("[data-share-cancel]")) dialog.close();
  });
  dialog.showModal();
  dialog.querySelector("input, textarea, select")?.focus();
  return dialog;
}
