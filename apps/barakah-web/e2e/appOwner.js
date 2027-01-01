/** The made-up Barakah admin for the in-memory test server. Never real data. */
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { test } from "@playwright/test";
import { codeFor } from "../tests/helpers/totp.js";

export const APP_PASSWORD = "e2e-only-console-password";
const PORT = process.env.E2E_PORT || 3019;
export const APP_STATE = `e2e/.auth/app-${PORT}.json`;
const LOCK = `e2e/.auth/app-${PORT}.lock`;
const STEP_MS = 30_000;
const nowStep = () => Math.floor(Date.now() / STEP_MS);

/**
 * The test owner turns on an authenticator, becomes the Barakah admin, then turns it off again with a
 * sign-in code, so every other test still signs in with a password alone.
 */
export async function makeAppOwner(api, owner) {
  const setup = await api.post("/api/auth/mfa/setup", { data: { password: owner.password } });
  if (!setup.ok()) throw new Error(`Authenticator setup failed: ${setup.status()} ${await setup.text()}`);
  const { secret } = await setup.json();
  // Both codes must still be good when the server reads them: near the end of a 30-second step, wait for the next.
  const left = STEP_MS - (Date.now() % STEP_MS);
  if (left < 10_000) await new Promise((done) => setTimeout(done, left + 200));
  const step = nowStep();
  const enable = await api.post("/api/auth/mfa/enable", { data: { code: codeFor(secret, { stepOffset: -1 }), secret } });
  if (!enable.ok()) throw new Error(`Authenticator enable failed: ${enable.status()} ${await enable.text()}`);
  const { recoveryCodes } = await enable.json();
  const become = await api.post("/api/console/become", { data: { password: APP_PASSWORD, code: codeFor(secret, { now: step * STEP_MS }) } });
  if (!become.ok()) throw new Error(`Becoming the Barakah admin failed: ${become.status()} ${await become.text()}`);
  const off = await api.post("/api/auth/mfa/disable", { data: { password: owner.password, code: recoveryCodes[0] } });
  if (!off.ok()) throw new Error(`Authenticator off failed: ${off.status()} ${await off.text()}`);
  await mkdir("e2e/.auth", { recursive: true });
  await rm(LOCK, { recursive: true, force: true });
  await writeFile(APP_STATE, JSON.stringify({ email: owner.email, secret, lastStep: step }));
}

/** A code the console has never seen: each 30-second step is used once, across every test worker. */
export async function freshCode() {
  for (;;) {
    try {
      await mkdir(LOCK);
      break;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  try {
    const state = JSON.parse(await readFile(APP_STATE, "utf8"));
    const step = Math.max(state.lastStep + 1, nowStep() - 1);
    // A code is accepted one step either side of now: wait until this one is.
    const wait = (step - 1) * STEP_MS - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait + 500));
    await writeFile(APP_STATE, JSON.stringify({ ...state, lastStep: step }));
    return { email: state.email, code: codeFor(state.secret, { now: step * STEP_MS }) };
  } finally {
    await rm(LOCK, { recursive: true, force: true });
  }
}

/** Signs in to the console on this page. */
export async function signInToConsole(page) {
  // Waiting for an unused code is the authenticator's time, not the site's, and with several tests in the queue it can
  // take longer than a test may. So the test gets the time back while it waits: afterwards is too late.
  const info = test.info();
  const [own, began] = [info.timeout, Date.now()];
  const giveBack = () => info.setTimeout(own + Date.now() - began);
  const ticking = setInterval(giveBack, 1000);
  const { email, code } = await freshCode().finally(() => clearInterval(ticking));
  giveBack();
  await page.goto("/console.html");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Console password").fill(APP_PASSWORD);
  await page.getByLabel("Code from your authenticator").fill(code);
  await page.getByRole("button", { name: "Sign in" }).click();
}
