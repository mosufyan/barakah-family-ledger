/**
 * Whether this browser can use passkeys, and what to say when one does not work.
 * On its own, so the iPhone app's page does not load the website's code with it.
 */
export const passkeysHere = () => typeof window !== "undefined" && Boolean(window.isSecureContext) && typeof window.PublicKeyCredential === "function";

/** Closing the device's window, or letting it run out, is a choice and not a fault: nothing is said about it. */
export const wasCancelled = (reason) => ["NotAllowedError", "AbortError"].includes(reason?.name) || reason?.code === "ERROR_CEREMONY_ABORTED";

/** What went wrong on the device, in plain words. */
export function deviceProblem(reason, doing = "use") {
  if (reason?.status) return reason.message;
  if (reason?.name === "InvalidStateError") return "This device already has a passkey for your account.";
  if (reason?.name === "SecurityError") return "Passkeys do not work at this address.";
  return doing === "add" ? "This device could not make a passkey. Check that it has a screen lock, then try again." : "This device could not use a passkey. Sign in with your password.";
}
