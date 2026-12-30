/**
 * Device-aware PWA install
 * (usePWAInstall + PWAInstallButton), without the portfolio access gate.
 */

import { brandMarkHtml } from "./brand.js";

/** @typedef {'ios'|'ipados'|'android'|'windows'|'mac'|'linux'|'other'} InstallPlatform */
/** @typedef {'phone'|'tablet'|'desktop'} InstallSurface */

/** @type {BeforeInstallPromptEvent | null} */
let deferredPrompt = null;
let installed = false;
/** @type {Set<() => void>} */
const listeners = new Set();

function notify() {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* ignore subscriber errors */
    }
  }
}

export function detectPlatform() {
  if (typeof window === "undefined") {
    return { platform: /** @type {InstallPlatform} */ ("other"), surface: /** @type {InstallSurface} */ ("desktop") };
  }

  const ua = window.navigator.userAgent.toLowerCase();
  const maxTouchPoints = window.navigator.maxTouchPoints || 0;
  const coarsePointer = window.matchMedia("(pointer: coarse)").matches;
  const narrowViewport = window.matchMedia("(max-width: 900px)").matches;

  const isIPadOSDesktopUa = /macintosh/.test(ua) && maxTouchPoints > 1;
  const isIOSPhone = /iphone|ipod/.test(ua);
  const isIPad = /ipad/.test(ua) || isIPadOSDesktopUa;
  const isAndroid = /android/.test(ua);
  const isWindows = /windows/.test(ua);
  const isMac = /macintosh|mac os x/.test(ua) && !isIPadOSDesktopUa;
  const isLinux = /linux/.test(ua) && !isAndroid;

  /** @type {InstallPlatform} */
  let platform = "other";
  if (isIOSPhone) platform = "ios";
  else if (isIPad) platform = "ipados";
  else if (isAndroid) platform = "android";
  else if (isWindows) platform = "windows";
  else if (isMac) platform = "mac";
  else if (isLinux) platform = "linux";

  /** @type {InstallSurface} */
  let surface = "desktop";
  if (platform === "ios") surface = "phone";
  else if (platform === "ipados") surface = "tablet";
  else if (platform === "android") {
    const looksPhone = /mobile/.test(ua) || (narrowViewport && coarsePointer);
    surface = looksPhone ? "phone" : "tablet";
  } else if (coarsePointer && maxTouchPoints > 1 && narrowViewport) {
    surface = "tablet";
  }

  return { platform, surface };
}

export function isStandaloneDisplay() {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: window-controls-overlay)").matches ||
    /** @type {{ standalone?: boolean }} */ (window.navigator).standalone === true
  );
}

export function initPwaInstall() {
  if (typeof window === "undefined" || initPwaInstall._done) return;
  initPwaInstall._done = true;

  installed = isStandaloneDisplay();

  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPrompt = /** @type {BeforeInstallPromptEvent} */ (e);
    notify();
  });

  window.addEventListener("appinstalled", () => {
    installed = true;
    deferredPrompt = null;
    notify();
  });

  window.addEventListener("visibilitychange", () => {
    if (isStandaloneDisplay()) {
      installed = true;
      deferredPrompt = null;
      notify();
    }
  });
}

/** @param {() => void} fn */
export function onPwaInstallChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function getPwaInstallState() {
  const { platform, surface } = detectPlatform();
  const canDirectInstall = Boolean(deferredPrompt);
  const isInstalled = installed || isStandaloneDisplay();
  const canOfferInstall = !isInstalled;

  let label = "Install app";
  if (isInstalled) label = "Installed";
  else if (canDirectInstall) {
    if (surface === "desktop") label = "Install app";
    else if (surface === "tablet") label = "Install on tablet";
    else label = "Install app";
  } else if (platform === "ios") label = "Install on iPhone";
  else if (platform === "ipados") label = "Install on iPad";
  else if (platform === "android") label = surface === "tablet" ? "Install on tablet" : "Install on Android";
  else if (platform === "mac") label = "Install on Mac";
  else if (platform === "windows") label = "Install on Windows";
  else if (platform === "linux") label = "Install on Linux";

  return {
    canDirectInstall,
    canOfferInstall,
    needsManualInstall: !canDirectInstall && !isInstalled,
    isInstalled,
    platform,
    surface,
    label,
  };
}

/** Native Chromium/Edge prompt — must run on a fresh user gesture. */
export async function promptPwaInstall() {
  if (!deferredPrompt) return false;
  const event = deferredPrompt;
  try {
    await event.prompt();
    const { outcome } = await event.userChoice;
    deferredPrompt = null;
    notify();
    if (outcome === "accepted") {
      installed = true;
      notify();
      return true;
    }
    return false;
  } catch {
    deferredPrompt = null;
    notify();
    return false;
  }
}

/** @param {InstallPlatform} platform @param {InstallSurface} surface */
export function manualInstallSteps(platform, surface) {
  if (platform === "ios") {
    return [
      "Open this site in Safari (required on iPhone).",
      "Tap the Share button in the toolbar.",
      "Scroll and tap Add to Home Screen, then Add.",
    ];
  }
  if (platform === "ipados") {
    return [
      "Open this site in Safari on your iPad.",
      "Tap the Share button in Safari.",
      "Tap Add to Home Screen, then Add.",
    ];
  }
  if (platform === "android") {
    return [
      surface === "tablet"
        ? "Open this site in Chrome on your Android tablet."
        : "Open this site in Chrome on your Android phone.",
      "Tap the browser menu (⋮).",
      "Tap Install app / Add to Home screen, then Install.",
    ];
  }
  if (platform === "mac") {
    return [
      "Open this site in Chrome or Edge on your Mac (best support).",
      "Look for the install icon in the address bar, or open the browser menu.",
      "Choose Install Barakah / Install App.",
    ];
  }
  if (platform === "windows") {
    return [
      "Open this site in Chrome or Edge on Windows.",
      "Click the install icon in the address bar (or browser menu → Apps).",
      "Choose Install and confirm.",
    ];
  }
  if (platform === "linux") {
    return [
      "Open this site in Chrome or Edge on Linux.",
      "Use the install icon in the address bar, or browser menu → Install App.",
      "Confirm Install to add Barakah.",
    ];
  }
  return [
    "Open this site in Chrome or Edge for the best install experience.",
    "Use the install icon in the address bar, or browser menu → Install App.",
    "Confirm Install to add Barakah.",
  ];
}

/** @param {InstallPlatform} platform @param {InstallSurface} surface */
export function installGuideTitle(platform, surface) {
  if (platform === "ios") return "Install on iPhone";
  if (platform === "ipados") return "Install on iPad";
  if (platform === "android" && surface === "tablet") return "Install on Android tablet";
  if (platform === "android") return "Install on Android";
  if (platform === "mac") return "Install on Mac";
  if (platform === "windows") return "Install on Windows";
  if (platform === "linux") return "Install on Linux";
  if (surface === "tablet") return "Install on tablet";
  if (surface === "desktop") return "Install on desktop";
  return "Install Barakah";
}

/**
 * HTML for the Settings “Install app” card body.
 * @param {(s: string) => string} esc
 */
export function renderInstallCardHtml(esc) {
  initPwaInstall();
  const st = getPwaInstallState();
  if (st.isInstalled) {
    return `
      <div class="card section panel-card" data-pwa-card>
        <div class="card-head pwa-install-head">
          ${brandMarkHtml({ className: "brand-mark-pwa", size: 56 })}
          <div><h2>Install app</h2><p class="muted">Barakah is already installed on this device.</p></div>
        </div>
        <p class="muted">You’re using it as an app. It still opens when you have no connection.</p>
      </div>`;
  }

  const deviceHint =
    st.surface === "phone"
      ? "Detected phone"
      : st.surface === "tablet"
        ? "Detected tablet"
        : "Detected desktop";
  const platformHint =
    st.platform === "other" ? "" : ` · ${esc(st.platform === "ipados" ? "iPadOS" : st.platform)}`;

  return `
    <div class="card section panel-card" data-pwa-card>
      <div class="card-head pwa-install-head">
        ${brandMarkHtml({ className: "brand-mark-pwa", size: 56 })}
        <div><h2>Install app</h2><p class="muted">Add Barakah to your Home Screen or desktop, so it opens like an app.</p></div>
      </div>
      <p class="muted pwa-device-hint">${esc(deviceHint)}${platformHint}. It still opens when you have no connection.</p>
      <div class="row">
        <button type="button" class="primary" data-action="pwa-install">${esc(st.label)}</button>
      </div>
    </div>`;
}

export function openInstallGuideModal() {
  const existing = document.querySelector("[data-pwa-guide]");
  if (existing) existing.remove();

  const st = getPwaInstallState();
  const steps = manualInstallSteps(st.platform, st.surface);
  const title = installGuideTitle(st.platform, st.surface);
  const wrap = document.createElement("div");
  wrap.className = "pwa-guide-backdrop";
  wrap.dataset.pwaGuide = "1";
  wrap.innerHTML = `
    <div class="pwa-guide-card" role="dialog" aria-modal="true" aria-labelledby="pwa-guide-title">
      <div class="pwa-guide-head">
        ${brandMarkHtml({ className: "brand-mark-pwa", size: 52 })}
        <div>
          <h3 id="pwa-guide-title">${escapeHtml(title)}</h3>
          <p class="muted">${
            st.canDirectInstall
              ? "Tap Install now to open the native browser prompt."
              : "One-time browser steps for this device."
          }</p>
        </div>
        <button type="button" class="ghost" data-pwa-guide-close aria-label="Close">×</button>
      </div>
      <ol class="pwa-guide-steps">
        ${steps.map((s) => `<li>${escapeHtml(s)}</li>`).join("")}
      </ol>
      <div class="row pwa-guide-actions">
        ${
          st.canDirectInstall
            ? `<button type="button" class="primary" data-pwa-guide-install>Install now</button>
               <button type="button" data-pwa-guide-close>Close</button>`
            : `<button type="button" class="primary" data-pwa-guide-close>Got it</button>`
        }
      </div>
    </div>`;

  const close = () => wrap.remove();
  wrap.addEventListener("click", (e) => {
    if (e.target === wrap) close();
  });
  wrap.querySelectorAll("[data-pwa-guide-close]").forEach((btn) => {
    btn.addEventListener("click", close);
  });
  wrap.querySelector("[data-pwa-guide-install]")?.addEventListener("click", async () => {
    close();
    const ok = await promptPwaInstall();
    if (!ok) openInstallGuideModal();
  });
  document.body.appendChild(wrap);
}

function escapeHtml(s) {
  return String(s || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/**
 * Handle Settings install button click.
 * @returns {Promise<'installed'|'guided'|'noop'>}
 */
export async function handlePwaInstallClick() {
  initPwaInstall();
  const st = getPwaInstallState();
  if (st.isInstalled) return "noop";
  if (st.canDirectInstall) {
    const ok = await promptPwaInstall();
    if (ok) return "installed";
  }
  openInstallGuideModal();
  return "guided";
}
