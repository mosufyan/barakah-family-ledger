/**
 * Server-side Sentry init for Live App / Vite API handlers.
 * DSN comes from process.env.SENTRY_DSN (never hardcode).
 */
import * as Sentry from "@sentry/node";
import { isHosted } from "./hosting.js";
import { serverRelease } from "./release.js";

let initialized = false;

export function initSentryServer() {
  if (initialized) return Sentry;
  const dsn = String(process.env.SENTRY_DSN || "").trim();
  if (!dsn) return null;

  const isProd = process.env.NODE_ENV === "production" || isHosted();
  Sentry.init({
    dsn,
    environment: isProd ? "production" : "development",
    release: serverRelease(process.env),
    // Tracing + Logs (see Sentry Node.js guide).
    tracesSampleRate: isProd ? 0.2 : 1.0,
    enableLogs: true,
    sendDefaultPii: false,
  });
  initialized = true;
  return Sentry;
}

export function getSentry() {
  return initialized ? Sentry : null;
}

/** Capture an exception if the SDK is live; otherwise no-op. */
export function captureServerException(err, extras = {}) {
  const sdk = initSentryServer();
  if (!sdk) return;
  sdk.withScope((scope) => {
    for (const [k, v] of Object.entries(extras)) {
      if (v != null) scope.setExtra(k, v);
    }
    sdk.captureException(err);
  });
}

export function captureServerMessage(message, extras = {}) {
  const sdk = initSentryServer();
  if (!sdk) return;
  sdk.withScope((scope) => {
    for (const [k, v] of Object.entries(extras)) {
      if (v != null) scope.setExtra(k, v);
    }
    sdk.captureMessage(String(message).slice(0, 500), "error");
  });
}
