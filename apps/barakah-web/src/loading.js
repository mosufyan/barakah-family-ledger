/**
 * Full-screen waiting state: rotating ring + what is happening right now.
 * Used while signing in so the form never looks frozen.
 */
const SLOW_AFTER_MS = 8000;
let slowTimer = 0;

const LOADING_HTML = `<div class="fl-loading-card">
    <span class="fl-loading-ring" aria-hidden="true"></span>
    <p class="fl-loading-text" data-loading-text></p>
    <p class="fl-loading-slow" data-loading-slow hidden>Still working. This is taking longer than usual…</p>
  </div>`;

/** Show the overlay, or change its message when it is already up. */
export function showLoading(message) {
  let el = document.querySelector("[data-loading-overlay]");
  if (!el) {
    el = document.createElement("div");
    el.className = "fl-loading fl-loading--overlay";
    el.dataset.loadingOverlay = "1";
    el.setAttribute("role", "status");
    el.innerHTML = LOADING_HTML;
    document.body.appendChild(el);
    document.querySelector("#app")?.setAttribute("inert", "");
    clearTimeout(slowTimer);
    slowTimer = setTimeout(() => {
      el.querySelector("[data-loading-slow]")?.removeAttribute("hidden");
    }, SLOW_AFTER_MS);
  }
  el.querySelector("[data-loading-text]").textContent = message;
}

export function hideLoading() {
  clearTimeout(slowTimer);
  document.querySelector("[data-loading-overlay]")?.remove();
  document.querySelector("#app")?.removeAttribute("inert");
}

/** The shared ledger could not be loaded: say so and offer another try. */
export function showConnectionProblem(root) {
  hideLoading();
  root.innerHTML = `<main class="fl-loading">
    <div class="fl-loading-card" role="alert">
      <h1>Your family’s money could not be opened</h1>
      <p class="fl-loading-slow">Your data is safe. Wait a moment, then try again.</p>
      <button type="button" class="primary" data-reload>Try again</button>
    </div>
  </main>`;
  root.querySelector("[data-reload]").addEventListener("click", () => location.reload());
}
