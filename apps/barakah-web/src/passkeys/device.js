/**
 * Passkeys on this device: asking the browser to make one or to sign in with one.
 * The browser's helper is loaded only when it is needed, so the first page stays quick.
 */
import { cloudPasskeyQuestion } from "../cloud.js";
import { passkeysHere, wasCancelled } from "./problems.js";

const helper = () => import("@simplewebauthn/browser");
/** A question lasts five minutes on the server. A new one is asked for a little before that. */
export const FRESH_FOR_MS = 4.5 * 60 * 1000;

/** A name to start with, such as "iPhone". The person can change it. */
export function deviceName({ userAgent = "", maxTouchPoints = 0 } = globalThis.navigator || {}) {
  if (/iPhone/.test(userAgent)) return "iPhone";
  if (/iPad/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1)) return "iPad";
  if (/Android/.test(userAgent)) return /Mobile/.test(userAgent) ? "Android phone" : "Android tablet";
  if (/Macintosh/.test(userAgent)) return "Mac";
  if (/Windows/.test(userAgent)) return "Windows computer";
  if (/CrOS/.test(userAgent)) return "Chromebook";
  return "My device";
}

/**
 * @param {() => Promise<{ token: string, options: object }>} [question] where the server's question comes from: signing in, or proving it is them
 * @returns the answer to send to the server, or null when the person closed the device's window
 */
export async function askForPasskey(question = cloudPasskeyQuestion) {
  stopOffering();
  const { startAuthentication } = await helper();
  const { token, options } = await question();
  try {
    return { token, response: await startAuthentication({ optionsJSON: options }) };
  } catch (reason) {
    if (wasCancelled(reason)) return null;
    throw reason;
  }
}

/** Makes a passkey from the server's question. Null when the person closed the device's window. */
export async function makePasskey(options) {
  const { startRegistration } = await helper();
  try {
    return await startRegistration({ optionsJSON: options });
  } catch (reason) {
    if (wasCancelled(reason)) return null;
    throw reason;
  }
}

let offering = 0;
let timer = 0;

/**
 * Lets the browser show passkeys among its suggestions in the email box. It waits quietly until the
 * person picks one, and asks for a new question before the old one runs out.
 * @param {(answer: { token: string, response: object }) => void} picked
 */
export async function offerPasskeys(picked) {
  if (offering || !passkeysHere()) return;
  const mine = Date.now() + Math.random();
  offering = mine;
  const current = () => offering === mine;
  try {
    const { browserSupportsWebAuthnAutofill, startAuthentication, WebAuthnAbortService } = await helper();
    if (!(await browserSupportsWebAuthnAutofill()) || !current()) return;
    const { token, options } = await cloudPasskeyQuestion();
    if (!current()) return;
    timer = setTimeout(() => {
      if (!current()) return;
      WebAuthnAbortService.cancelCeremony();
      offering = 0;
      // A page nobody looks at asks for nothing until it is looked at again.
      if (!document.hidden) return void offerPasskeys(picked);
      document.addEventListener("visibilitychange", () => void offerPasskeys(picked), { once: true });
    }, FRESH_FOR_MS);
    const response = await startAuthentication({ optionsJSON: options, useBrowserAutofill: true });
    if (!current()) return;
    stopOffering();
    picked({ token, response });
  } catch {
    // Nothing was picked, or this browser cannot offer them. The button and the password still work.
    if (!current()) return;
    clearTimeout(timer);
    offering = 0;
  }
}

export function stopOffering() {
  clearTimeout(timer);
  if (!offering) return;
  offering = 0;
  void helper().then(({ WebAuthnAbortService }) => {
    if (!offering) WebAuthnAbortService.cancelCeremony();
  });
}
