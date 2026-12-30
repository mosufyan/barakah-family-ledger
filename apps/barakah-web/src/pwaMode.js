/** True when the app is running as an installed PWA / iOS home-screen app. */
export function isInstalledPwa(win = typeof window !== "undefined" ? window : undefined) {
  if (!win) return false;
  try {
    if (win.matchMedia?.("(display-mode: standalone)")?.matches) return true;
    if (win.matchMedia?.("(display-mode: fullscreen)")?.matches) return true;
    // iOS Safari "Add to Home Screen"
    if (win.navigator?.standalone === true) return true;
  } catch {
    /* ignore */
  }
  return false;
}
