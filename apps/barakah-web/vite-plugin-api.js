import {
  DOCUMENT_CSP,
  DOCUMENT_CSP_DEV,
  relaxDocumentCspMetaForViteDev,
} from "./lib/documentCsp.js";
import { DOCUMENT_PERMISSIONS_POLICY, securityHeaders } from "./lib/http.js";
import { initSentryServer } from "./lib/sentry.js";
import { createApiMiddleware } from "./lib/apiRouter.js";

initSentryServer();

/**
 * Dev/preview middleware that maps /api routes to handlers under api/.
 * Handlers export GET/POST/PUT/DELETE (same shape as Cursor Live Apps functions).
 */
export function apiPlugin() {
  return {
    name: "barakah-api",
    configureServer(server) {
      server.middlewares.use(securityHeadersMiddleware(DOCUMENT_CSP_DEV));
      server.middlewares.use(createApiMiddleware(server.config.root, { fresh: true }));
    },
    configurePreviewServer(server) {
      server.middlewares.use(securityHeadersMiddleware(DOCUMENT_CSP));
      server.middlewares.use(createApiMiddleware(server.config.root));
    },
    transformIndexHtml: {
      order: "pre",
      handler(html, ctx) {
        // Only `vite` (serve) injects inline <style> for HMR; build/preview stay strict.
        if (!ctx.server) return html;
        return relaxDocumentCspMetaForViteDev(html);
      },
    },
  };
}

/** Attach baseline security headers to every Vite response (HTML + assets + API). */
function securityHeadersMiddleware(csp) {
  return function familyLedgerSecurityHeaders(_req, res, next) {
    const headers = securityHeaders({
      // HTML pages need a document CSP; APIs still get nosniff / frame deny via securityHeaders().
      // Same policy is mirrored as <meta> CSP in index.html for Live Apps hosting.
      "content-security-policy": csp,
      // Talk and live voice call getUserMedia on the page. JSON APIs keep microphone=().
      "permissions-policy": DOCUMENT_PERMISSIONS_POLICY,
    });
    for (const [key, value] of Object.entries(headers)) {
      if (!res.getHeader(key)) res.setHeader(key, value);
    }
    next();
  };
}
