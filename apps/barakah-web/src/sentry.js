/**
 * Browser Sentry for the Vite SPA (project: barakah-web).
 * Browser DSNs are public by design; prefer VITE_SENTRY_DSN when set.
 */
import * as Sentry from "@sentry/browser";
import { scrubAll, scrubBreadcrumb, scrubEvent } from "./scrub.js";

const PUBLIC_WEB_DSN =
  import.meta.env.VITE_SENTRY_DSN ||
  "https://18cba953799da3eb981b95a8c8ed60a9@o4512468691976192.ingest.us.sentry.io/4512585064906752";

const isProd = Boolean(import.meta.env.PROD);

/** Sends reports as usual, with every address in them cleaned first. */
function cleanTransport(options) {
  const transport = Sentry.makeFetchTransport(options);
  return { ...transport, send: (envelope) => transport.send(scrubAll(envelope)) };
}

Sentry.init({
  dsn: PUBLIC_WEB_DSN,
  environment: isProd ? "production" : "development",
  release: import.meta.env.VITE_RELEASE || "barakah-web",
  // No session replays: a recording of a money app is not worth the risk, even masked.
  integrations: [Sentry.browserTracingIntegration()],
  tracesSampleRate: isProd ? 0.2 : 1.0,
  tracePropagationTargets: ["localhost", /^https:\/\/barakah\.mohammedsufyan\.com\/api/, /^\.\.?\/api/],
  enableLogs: true,
  sendDefaultPii: false,
  transport: cleanTransport,
  beforeSend: scrubEvent,
  beforeSendTransaction: scrubEvent,
  beforeBreadcrumb: scrubBreadcrumb,
});

export { Sentry };

/** Dev/QA helper: throw a captured verification error when ?sentry_test=1. */
export function maybeTriggerSentryTest() {
  try {
    if (import.meta.env.PROD) return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("sentry_test") !== "1") return;
    const err = new Error("Sentry browser verification error (barakah-web)");
    Sentry.captureException(err);
    // Also surface uncaught for default handlers.
    setTimeout(() => {
      throw err;
    }, 0);
  } catch {
    // ignore
  }
}
