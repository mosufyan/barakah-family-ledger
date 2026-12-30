/**
 * Document CSP for the SPA HTML shell.
 * Applied via Vite response headers (dev/preview) and a matching
 * <meta http-equiv="Content-Security-Policy"> so Cursor Live Apps
 * (which do not run vite-plugin-api middleware) still enforce script-src.
 *
 * Note: frame-ancestors is ignored in meta CSP per HTML; Live Apps already
 * send frame-ancestors via platform headers.
 */
const DOCUMENT_CSP_DIRECTIVES = [
  "default-src 'self'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  // No 'unsafe-inline': SPA uses stylesheets + CSSOM (data-css → setProperty).
  // blob: lets PDF preview/print frames attach a stylesheet when constructed
  // StyleSheets reject @page / are unavailable under inherited srcdoc CSP.
  "style-src 'self' blob:",
  // theme + SW are same-origin; Turnstile widget loads from Cloudflare.
  "script-src 'self' https://challenges.cloudflare.com",
  // FX fetch, metal spot (XAUS), Turnstile, and Sentry ingest / Session Replay workers.
  "connect-src 'self' https://api.frankfurter.dev https://open.er-api.com https://xaus.com https://challenges.cloudflare.com https://*.ingest.sentry.io https://*.ingest.us.sentry.io https://api.x.ai wss://api.x.ai",
  "frame-src https://challenges.cloudflare.com",
  "child-src https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "manifest-src 'self'",
];

export const DOCUMENT_CSP = DOCUMENT_CSP_DIRECTIVES.join("; ");

/**
 * Vite `npm run dev` injects CSS as inline `<style>` tags for HMR.
 * Production / preview / Live Apps keep the strict policy (linked sheets only).
 * Meta + header both need the relax — CSP is intersection when both apply.
 */
export const DOCUMENT_CSP_DEV = DOCUMENT_CSP_DIRECTIVES.map((d) =>
  d.startsWith("style-src ") ? "style-src 'self' 'unsafe-inline' blob:" : d
).join("; ");

/** Rewrite the index.html meta CSP for Vite serve (dev) only. */
export function relaxDocumentCspMetaForViteDev(html) {
  return String(html || "").replace(
    /style-src 'self' blob:/g,
    "style-src 'self' 'unsafe-inline' blob:"
  );
}
