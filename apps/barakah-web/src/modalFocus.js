/**
 * The website's own pop-ups (not native <dialog>, which does this itself): while one is open the page
 * behind is inactive, focus starts inside it, Escape closes it as tapping outside would, and focus goes
 * back to where it was when it closes. One watcher for every pop-up, so a new one gets this for free.
 */
const DIALOG = '[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]';
const FOCUSABLE = 'button:not([disabled]), [href], input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The button that opened it, or, if the page redrew meanwhile, the new button that does the same. */
function backTo(element, root) {
  if (element?.isConnected) return element;
  const action = element?.dataset?.action;
  if (!action || !root) return null;
  const value = element.dataset.value;
  const same = [...root.querySelectorAll(`[data-action="${CSS.escape(action)}"]`)].filter((el) => el.dataset.value === value && el.offsetParent !== null);
  return same[0] || null;
}

/** What Tab can reach inside a pop-up, in order. */
const stops = (host) => [...host.querySelectorAll(FOCUSABLE)].filter((el) => el.offsetParent !== null || el === document.activeElement);

export function watchModals({ root, body = document.body } = {}) {
  const open = [];
  // Where focus last was on the page itself: a pop-up often moves focus into itself before this sees it.
  let lastOnPage = null;
  // Safari's Tab passes over buttons and links, so it can leave a pop-up before the last control is reached.
  let tabbed = null;
  const bringBack = () => {
    const top = open[open.length - 1]?.host;
    const items = top && tabbed ? stops(top) : [];
    if (items.length && !top.contains(document.activeElement)) items[tabbed.back ? items.length - 1 : 0].focus();
  };
  const onFocus = (event) => {
    if (!open.length && root?.contains(event.target)) lastOnPage = event.target;
    bringBack();
  };
  const onKeyUp = (event) => {
    if (event.key !== "Tab") return;
    bringBack();
    tabbed = null;
  };
  document.addEventListener("focusin", onFocus);
  const isModal = (node) => node?.nodeType === 1 && node.parentElement === body && node.tagName !== "DIALOG" && Boolean(node.matches?.(DIALOG) || node.querySelector?.(DIALOG));
  const settle = () => {
    if (root) root.inert = open.length > 0;
  };
  const observer = new MutationObserver((records) => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!isModal(node)) continue;
        const here = document.activeElement;
        open.push({ host: node, back: root?.contains(here) ? here : lastOnPage });
        settle();
        const dialog = node.matches(DIALOG) ? node : node.querySelector(DIALOG);
        // A pop-up that already placed focus keeps it.
        if (!node.contains(document.activeElement)) (dialog.querySelector("[autofocus]") || dialog.querySelector(FOCUSABLE) || dialog)?.focus?.();
      }
      for (const node of record.removedNodes) {
        const at = open.findIndex((x) => x.host === node);
        if (at < 0) continue;
        const [gone] = open.splice(at, 1);
        settle();
        if (!open.length) backTo(gone.back, root)?.focus?.();
      }
    }
  });
  observer.observe(body, { childList: true });
  const onKey = (event) => {
    if (!open.length) return;
    if (event.key === "Tab") {
      // Round and round inside the pop-up, never out to the page or the assistant button.
      const top = open[open.length - 1].host;
      tabbed = { back: event.shiftKey };
      const items = stops(top);
      if (!items.length) return;
      const [first, last] = [items[0], items[items.length - 1]];
      const here = document.activeElement;
      if (!top.contains(here) || (event.shiftKey ? here === first : here === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
      return;
    }
    if (event.key !== "Escape") return;
    const top = open[open.length - 1].host;
    event.preventDefault();
    const outside = top.querySelector(".auth-backdrop");
    if (outside) outside.click();
    if (top.isConnected) top.remove();
  };
  document.addEventListener("keydown", onKey);
  document.addEventListener("keyup", onKeyUp);
  return () => {
    observer.disconnect();
    document.removeEventListener("keydown", onKey);
    document.removeEventListener("keyup", onKeyUp);
    document.removeEventListener("focusin", onFocus);
    if (root) root.inert = false;
  };
}
