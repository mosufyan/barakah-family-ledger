/**
 * Send a one-shot verification error to the Node Sentry project.
 * Usage: SENTRY_DSN=… node scripts/sentry-verify.mjs
 */
import { captureServerException, initSentryServer, getSentry } from "../lib/sentry.js";

if (!initSentryServer()) {
  console.error("SENTRY_DSN is not set");
  process.exit(1);
}

captureServerException(new Error("Sentry node verification error (barakah-web)"), {
  path: "scripts/sentry-verify.mjs",
  requestId: "verify-node",
});

const sdk = getSentry();
await sdk.flush(5000);
console.log("Verification event flushed");
