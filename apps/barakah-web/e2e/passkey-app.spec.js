/** The page the iPhone app opens for a passkey. This test plays the app: it keeps the token and reads the link that comes back. */
import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { request as newRequest } from "@playwright/test";
import { AUTH_STATE } from "./household.js";
import { expect, expectNoSidewaysScroll, test } from "./fixtures.js";
import { BASE_URL } from "../playwright.config.js";
import { APP_ANSWER, packed } from "../src/passkeys/appRequest.js";

const SITE = BASE_URL.replace("127.0.0.1", "localhost");
test.describe.configure({ mode: "serial" });
test.use({ baseURL: SITE });

/** A made-up person of their own, because passkeys.spec.js counts the owner's passkeys at the same moment. */
async function someone() {
  const headers = { origin: SITE };
  const email = `app-${randomUUID().slice(0, 8)}@example.test`;
  const password = "e2e-only-app-person-1";
  const owner = await newRequest.newContext({ baseURL: BASE_URL, storageState: AUTH_STATE });
  const invited = await owner.post("/api/invites", { headers: { origin: BASE_URL }, data: { email, name: "App Person", role: "viewer" } });
  expect(invited.ok(), await invited.text()).toBe(true);
  const inviteToken = decodeURIComponent((await invited.text()).match(/#invite=([^"\\&]+)/)[1]);
  await owner.dispose();
  const member = await newRequest.newContext({ baseURL: SITE, extraHTTPHeaders: headers });
  const joined = await member.post("/api/auth/register", { data: { email, name: "App Person", password, inviteToken } });
  expect(joined.ok(), await joined.text()).toBe(true);
  await member.dispose();
  return { email, password };
}

async function start(page) {
  await page.route((url) => url.origin === SITE, (route) => route.continue());
  const links = [];
  const ask = async (asked) => {
    await page.goto("about:blank");
    // The pretend device answers at once, so the page can be on its way back to the app before it has "loaded".
    await page.goto(`${SITE}/passkey-app.html#${packed(asked)}`, { waitUntil: "commit" });
  };
  const answer = async () => {
    await expect.poll(() => links.length).toBeGreaterThan(0);
    return JSON.parse(Buffer.from(links.shift().slice(APP_ANSWER.length), "base64url").toString());
  };
  const post = async (path, data) => {
    const res = await page.request.post(`${SITE}/api/auth/${path}`, { data, headers: { origin: SITE } });
    return { status: res.status(), ...(await res.json()) };
  };
  if (page.context().browser().browserType().name() !== "chromium") {
    // Safari's and Firefox's engines: Playwright's pretend device, and the page's own word for where it is going.
    await page.exposeBinding("e2eLeaving", (_source, url) => { if (url.startsWith(APP_ANSWER)) links.push(url); });
    await page.addInitScript(() => window.navigation?.addEventListener("navigate", (e) => window.e2eLeaving(e.destination.url)));
    await page.context().credentials.install();
    // Playwright's device never says no. A browser says it with this error.
    const person = (agrees) => agrees || page.addInitScript(() => {
      const no = () => Promise.reject(new DOMException("The person did not confirm", "NotAllowedError"));
      Object.assign(navigator.credentials, { create: no, get: no });
    });
    return { ask, answer, person, post, links };
  }
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Page.enable");
  cdp.on("Page.frameRequestedNavigation", ({ url }) => { if (url.startsWith(APP_ANSWER)) links.push(url); });
  await cdp.send("WebAuthn.enable", { enableUI: false });
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  const person = (isUserVerified) => cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified });
  return { ask, answer, person, post, links };
}

test("the app adds a passkey and signs in with it, and the page alone signs nobody in", async ({ page }) => {
  const faults = [];
  page.on("console", (m) => { if (m.type() === "error" && !/familyledger|status of 400/.test(m.text())) faults.push(m.text()); });
  const me = await someone();
  const { ask, answer, post, links } = await start(page);
  expect((await post("login", { email: me.email, password: me.password })).status).toBe(200);
  const adding = await post("passkeys/add", { password: me.password, app: true });
  // A link that somebody else made, even with the right person in it, is not acted on.
  const { challenge, user } = adding.options;
  await ask({ do: "add", asked: packed({ challenge, person: user.id, name: user.name, known: [], until: Date.now() + 60_000 }), mark: adding.page.mark });
  await expect(page.locator("#words")).toHaveText("Go back to the Barakah app and try again.");
  expect(links).toEqual([]);
  await ask({ do: "add", ...adding.page });
  const made = await answer();
  const { passkey } = await post("passkeys/save", { token: adding.token, response: made, name: "Test iPhone" });
  expect(passkey.name).toBe("Test iPhone");

  // Signed out in the app: only the cookie that says this phone is known is left.
  const known = (await page.context().cookies()).filter((c) => c.name === "fl_device");
  await page.context().clearCookies();
  // A hostile app has no key of this phone's, so it only gets the website's question. The page's answer does not fit it.
  const hostile = await post("passkeys/sign-in-options", {});
  await ask({ do: "sign-in", challenge: hostile.options.challenge });
  expect((await post("passkeys/sign-in", { token: hostile.token, response: await answer() })).status).toBe(401);
  expect((await post("passkeys/sign-in-options", { app: true })).status).toBe(403);
  await page.context().addCookies(known);
  const signing = await post("passkeys/sign-in-options", { app: true });
  await ask({ do: "sign-in", challenge: signing.options.challenge });
  const signed = await answer();
  // The question does not stay in the address, and the page signed nobody in.
  expect(page.url()).toBe(`${SITE}/passkey-app.html`);
  expect((await page.context().cookies()).filter((c) => c.name.includes("session"))).toEqual([]);
  // Another app that caught the answer has no token, and one of its own does not fit.
  const others = await post("passkeys/sign-in-options", {});
  expect((await post("passkeys/sign-in", { response: signed })).status).toBe(400);
  expect((await post("passkeys/sign-in", { token: others.token, response: signed })).status).toBe(401);
  expect((await post("passkeys/sign-in", { token: signing.token, response: signed })).member.email).toBe(me.email);
  // Once only.
  expect((await post("passkeys/sign-in", { token: signing.token, response: signed })).status).toBe(400);
  expect(faults).toEqual([]);

  const removed = await page.request.delete(`${SITE}/api/auth/passkeys`, { data: { id: passkey.id, password: me.password }, headers: { origin: SITE } });
  expect(removed.status()).toBe(200);
});

test("this page leaves the website's own styles whole, with the page rules loaded last", async ({ page }) => {
  const html = await (await page.request.get(`${SITE}/index.html`)).text();
  const styles = [...html.matchAll(/assets\/([\w-]+)-[\w-]{8}\.css/g)].map((m) => m[1]);
  expect(styles).toEqual(["siteControlsUi", "main"]);
});

test("closing iPhone's window says nothing and leaves a way to go on", async ({ page }) => {
  const { ask, links, person } = await start(page);
  await person(false);
  // No passkey on this device, which looks the same to the page as closing the window.
  await ask({ do: "sign-in", challenge: "AQIDBAUGBwgJCgsMDQ4PEA" });
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByRole("heading", { name: "Sign in to Barakah" })).toBeVisible();
  await expect(page.locator("#words")).toBeEmpty();
  expect(links).toEqual([]);
});

test("opened without the app, it only says what it is for", async ({ page }) => {
  await start(page);
  for (const hash of ["", "#nonsense", `#${packed({ do: "add", asked: packed({ challenge: "AQID" }), mark: "0".repeat(64) })}`]) {
    await page.goto("about:blank");
    await page.goto(`${SITE}/passkey-app.html${hash}`);
    await expect(page.locator("#words")).toHaveText("Open the Barakah app on your iPhone to use a passkey there.");
    await expect(page.getByRole("button")).toHaveCount(0);
  }
});

for (const colorScheme of ["light", "dark"]) {
  test(`it is readable on every screen (${colorScheme})`, async ({ page }) => {
    await page.emulateMedia({ colorScheme });
    await page.addInitScript(() => { if (navigator.credentials) navigator.credentials.create = () => Promise.reject(new DOMException("closed", "NotAllowedError")); });
    const { ask } = await start(page);
    // What is looked at here is the page: that only the server's own requests count is tested above.
    await page.route("**/api/auth/passkeys/app-page", (route) => route.fulfill({ json: { ok: true } }));
    for (const [width, height] of [[320, 568], [402, 874], [874, 402], [820, 1180], [1440, 900], [3840, 2160]]) {
      await page.setViewportSize({ width, height });
      await ask({ do: "add", asked: packed({ challenge: "AQID", person: "bWU", name: "a-rather-long-name-for-an-account@a-long-address.example.test", known: [] }), mark: "0".repeat(64) });
      const go = page.getByRole("button", { name: "Continue" });
      await expect(go).toBeInViewport({ ratio: 1 });
      expect((await go.boundingBox()).height).toBeGreaterThanOrEqual(44);
      await expectNoSidewaysScroll(page);
      if (process.env.PASSKEY_SHOTS) await page.screenshot({ path: `${process.env.PASSKEY_SHOTS}/app-${colorScheme}-${width}.png` });
    }
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => v.id)).toEqual([]);
  });
}
