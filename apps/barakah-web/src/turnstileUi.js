/** Lightweight Cloudflare Turnstile loader for login + access forms. */

const SCRIPT_ID = "cf-turnstile-script";
const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";

let loadPromise = null;

export function loadTurnstile() {
  if (typeof window === "undefined") return Promise.resolve(null);
  if (window.turnstile) return Promise.resolve(window.turnstile);
  if (loadPromise) return loadPromise;
  loadPromise = new Promise((resolve, reject) => {
    const existing = document.getElementById(SCRIPT_ID);
    if (existing) {
      existing.addEventListener("load", () => resolve(window.turnstile || null));
      existing.addEventListener("error", () => reject(new Error("Turnstile failed to load")));
      return;
    }
    const s = document.createElement("script");
    s.id = SCRIPT_ID;
    s.src = SCRIPT_SRC;
    s.async = true;
    s.defer = true;
    s.onload = () => resolve(window.turnstile || null);
    s.onerror = () => reject(new Error("Turnstile failed to load"));
    document.head.appendChild(s);
  });
  return loadPromise;
}

/**
 * Render (or re-render) a Turnstile widget into `el`.
 * @returns {Promise<string|null>} widget id
 */
export async function mountTurnstile(el, siteKey, { theme = "auto" } = {}) {
  if (!el || !siteKey) return null;
  const api = await loadTurnstile();
  if (!api?.render) return null;
  el.innerHTML = "";
  return api.render(el, {
    sitekey: siteKey,
    theme,
    appearance: "always",
  });
}

export function readTurnstileToken(el) {
  if (!el) return "";
  const input = el.querySelector('input[name="cf-turnstile-response"]');
  return String(input?.value || "").trim();
}

export function resetTurnstile(widgetId) {
  try {
    if (widgetId != null && window.turnstile?.reset) window.turnstile.reset(widgetId);
  } catch {
    // ignore
  }
}
