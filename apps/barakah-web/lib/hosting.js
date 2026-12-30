/**
 * Where this server is running. The security rules for the real site (secure cookies, Turnstile,
 * stricter rate limits, no in-memory database) turn on on Google Cloud Run, which sets K_SERVICE
 * on every instance. Tests switch them on with CURSOR_APP_ID, a name kept from the site's first host.
 */

/** The site's public address, on Cloud Run. */
export const CLOUD_RUN_ORIGIN = "https://barakah.mohammedsufyan.com";
/** The only public address this site answers on. */
export const KNOWN_ORIGINS = Object.freeze([CLOUD_RUN_ORIGIN]);

/** True on Google Cloud Run. */
export function onCloudRun() {
  return Boolean(process.env.K_SERVICE);
}

/** True on the real site (Cloud Run, or a test that sets CURSOR_APP_ID), never on a local dev server. */
export function isHosted() {
  return Boolean(process.env.CURSOR_APP_ID) || onCloudRun();
}

/** The site's own public address when APP_ORIGIN is not set. */
export function defaultOrigin() {
  return CLOUD_RUN_ORIGIN;
}

/** True when `hostname` is one of the site's own public hosts. */
export function isKnownHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  return KNOWN_ORIGINS.some((origin) => new URL(origin).hostname === host);
}
