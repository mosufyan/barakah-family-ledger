/**
 * The version named on error reports. The image is built with RELEASE=<commit> (Dockerfile), and the
 * browser's build (vite.config.js) and the server (lib/sentry.js) both name it from here, so one
 * version of the site is one release in Sentry. A build with uncommitted changes ends in "-dirty".
 */

const APP = "barakah-web";
/** What an image tag and a Sentry release both accept. */
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/;

/**
 * @param {string | undefined} value a version, with or without "barakah-web@"
 * @returns {string} "barakah-web@<version>", or "" when there is no usable version
 */
export function releaseName(value) {
  const version = String(value || "").trim().replace(/^barakah-web@/, "");
  return VERSION.test(version) ? `${APP}@${version}` : "";
}

/** The browser's build. Without a commit, the time it was built. */
export function browserRelease(env, now = new Date()) {
  return releaseName(env.RELEASE) || releaseName(env.VITE_RELEASE) || `${APP}@${now.toISOString().slice(0, 16).replace(":", "")}`;
}

/** The server. The commit in the image wins, so a setting left in the secrets cannot rename it. */
export function serverRelease(env) {
  return releaseName(env.RELEASE) || String(env.SENTRY_RELEASE || "").trim() || env.K_REVISION || APP;
}
