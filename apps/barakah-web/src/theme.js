/** Site theme: data-theme on the page, the choice kept in localStorage. */

export const THEME_STORAGE_KEY = "family-ledger-theme";

/** @typedef {"light"|"dark"} SiteTheme */

/** @returns {SiteTheme} */
export function readStoredTheme() {
  try {
    if (typeof window === "undefined" || !window.localStorage) return "light";
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // ignore
  }
  return systemTheme();
}

/** What the device is set to, until someone picks a theme here. @returns {SiteTheme} */
export function systemTheme() {
  try {
    return window.matchMedia?.("(prefers-color-scheme: dark)")?.matches ? "dark" : "light";
  } catch {
    return "light";
  }
}

function chosenHere() {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    return stored === "light" || stored === "dark";
  } catch {
    return false;
  }
}

/** @param {SiteTheme} theme */
export function applyThemeToDocument(theme) {
  const root = document.documentElement;
  root.setAttribute("data-theme", theme);
  root.classList.toggle("dark", theme === "dark");
  root.classList.toggle("light", theme === "light");
  // Scrollbars, date pickers and checkboxes follow the theme too.
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", theme === "dark" ? "#071618" : "#0C3D42");
  }
}

/** @param {SiteTheme} theme */
export function setTheme(theme) {
  const next = theme === "dark" ? "dark" : "light";
  applyThemeToDocument(next);
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // ignore
  }
  window.dispatchEvent(new CustomEvent("fl-theme", { detail: { theme: next } }));
  return next;
}

export function getTheme() {
  try {
    if (typeof document !== "undefined") {
      const attr = document.documentElement.getAttribute("data-theme");
      if (attr === "dark" || attr === "light") return attr;
    }
  } catch {
    // ignore (Node unit tests / non-DOM)
  }
  return readStoredTheme();
}

export function toggleTheme() {
  return setTheme(getTheme() === "dark" ? "light" : "dark");
}

/** Compact sun/moon toggle control used on landing + app chrome. */
export function themeToggleHtml({ compact = false } = {}) {
  const theme = getTheme();
  const isDark = theme === "dark";
  const label = isDark ? "Switch to light mode" : "Switch to dark mode";
  const text = isDark ? "Light" : "Dark";
  return `
    <button
      type="button"
      class="theme-toggle${compact ? " theme-toggle-compact" : ""}"
      data-action="toggle-theme"
      data-lp-theme="1"
      aria-label="${label}"
      title="${label}"
    >
      <span class="theme-toggle-icon" aria-hidden="true">${isDark ? sunSvg() : moonSvg()}</span>
      <span class="theme-toggle-text">${text}</span>
    </button>
  `;
}

function sunSvg() {
  return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>`;
}

function moonSvg() {
  return `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M21 14.5A8.5 8.5 0 1 1 9.5 3 7 7 0 0 0 21 14.5z"/></svg>`;
}

/** Call once at boot before first paint of themed UI. */
export function initTheme() {
  applyThemeToDocument(readStoredTheme());
  // Follow the device as it changes (sunset, Control Centre) until a theme is picked here.
  try {
    window.matchMedia?.("(prefers-color-scheme: dark)")?.addEventListener?.("change", () => {
      if (!chosenHere()) {
        applyThemeToDocument(systemTheme());
        window.dispatchEvent(new CustomEvent("fl-theme", { detail: { theme: systemTheme() } }));
      }
    });
  } catch {
    // ignore
  }
}
