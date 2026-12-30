import { createECDH, randomBytes } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { OWNER } from "./household.js";
import { BASE_URL, FAKE_PUSH_PORT } from "../playwright.config.js";
import { expect, expectNoSidewaysScroll, openApp, openPlace, signedIn, test } from "./fixtures.js";

/** Test browsers have no push service, so this one hands out a made-up address. */
async function fakePushManager(page) {
  const ecdh = createECDH("prime256v1");
  const keys = { p256dh: ecdh.generateKeys().toString("base64url"), auth: randomBytes(16).toString("base64url") };
  const endpoint = `https://fcm.googleapis.com/fcm/send/${randomBytes(8).toString("hex")}`;
  await page.addInitScript(({ endpoint, keys }) => {
    const read = () => localStorage.getItem("e2e-push") === "1";
    const sub = {
      endpoint,
      toJSON: () => ({ endpoint, keys }),
      unsubscribe: async () => (localStorage.removeItem("e2e-push"), true),
    };
    PushManager.prototype.getSubscription = async () => (read() ? sub : null);
    PushManager.prototype.subscribe = async () => (localStorage.setItem("e2e-push", "1"), sub);
    let permission = localStorage.getItem("e2e-permission") || "default";
    Object.defineProperty(Notification, "permission", { get: () => permission });
    Notification.requestPermission = async () => {
      permission = window.e2eAnswer || "granted";
      localStorage.setItem("e2e-permission", permission);
      return permission;
    };
  }, { endpoint, keys });
  return async () =>
    (await (await fetch(`http://127.0.0.1:${FAKE_PUSH_PORT}/${encodeURIComponent(endpoint)}`)).json()).length;
}

/** A sign-in of its own, so signing out does not end the other tests' session. */
async function signInAsOwner(page) {
  const res = await page.request.post("/api/auth/login", {
    headers: { origin: BASE_URL },
    data: { email: OWNER.email, password: OWNER.password },
  });
  expect(res.ok(), await res.text()).toBe(true);
}

test.use({ serviceWorkers: "allow" });
signedIn.use({ serviceWorkers: "allow" });

for (const theme of ["light", "dark"]) {
  signedIn(`turn notifications on, send a test and choose alerts (${theme})`, async ({ page }, info) => {
    const delivered = await fakePushManager(page);
    await openApp(page, theme);
    await openPlace(page, "settings/alerts");
    const card = page.locator("[data-push-card]");
    await card.getByRole("button", { name: "Turn on notifications" }).click();
    await expect(card.getByRole("status")).toHaveText("Notifications are on for this device.");
    await card.getByRole("button", { name: "Send a test" }).click();
    await expect(card.getByRole("status")).toContainText("Test sent");
    // Other tests' chats and requests can reach this owner too.
    expect(await delivered()).toBeGreaterThanOrEqual(1);

    await card.getByLabel("Changes to Family").uncheck();
    await expect(card.getByRole("status")).toHaveText("Saved.");
    await card.scrollIntoViewIfNeeded();
    if (process.env.SHOTS) await card.screenshot({ path: `${process.env.SHOTS}/push-${theme}-${info.project.name}.png` });
    expect((await new AxeBuilder({ page }).include("[data-push-card]").analyze()).violations).toEqual([]);
    await expectNoSidewaysScroll(page);

    await page.reload();
    await openPlace(page, "settings/alerts");
    await expect(card.getByLabel("Changes to Family")).not.toBeChecked();
    await expect(card.getByLabel("Messages")).toBeChecked();
  });
}

test("signing out ends this device's notifications", async ({ page }) => {
  await fakePushManager(page);
  await signInAsOwner(page);
  await openApp(page);
  await openPlace(page, "settings/alerts");
  const card = page.locator("[data-push-card]");
  await card.getByRole("button", { name: "Turn on notifications" }).click();
  await expect(card.getByRole("button", { name: "Turn off" })).toBeVisible();
  await page.request.post("/api/auth/logout", { headers: { origin: BASE_URL } });
  await signInAsOwner(page);
  await page.reload();
  await openPlace(page, "settings/alerts");
  await expect(card.getByRole("button", { name: "Turn on notifications" })).toBeVisible();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("e2e-push"))).toBeNull();
});

signedIn("says what to do when notifications are blocked", async ({ page }) => {
  await fakePushManager(page);
  await page.addInitScript(() => (window.e2eAnswer = "denied"));
  await openApp(page);
  await openPlace(page, "settings/alerts");
  const card = page.locator("[data-push-card]");
  await card.getByRole("button", { name: "Turn on notifications" }).click();
  await expect(card).toContainText("Notifications are blocked");
});

signedIn("iPhone in Safari is told to add the app to the Home Screen", async ({ page }) => {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "userAgent", { get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" })
  );
  await openApp(page);
  await openPlace(page, "settings/alerts");
  const card = page.locator("[data-push-card]");
  await card.getByRole("button", { name: "Show me how" }).click();
  await expect(page.locator("[data-pwa-guide]")).toContainText("Add to Home Screen");
});

signedIn("the background worker shows an alert, and the app opens the page it names", async ({ page, context }) => {
  await openApp(page);
  const cdp = await context.newCDPSession(page);
  const registered = new Promise((resolve) =>
    cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId))
  );
  await cdp.send("ServiceWorker.enable");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => true));
  // Headless browsers always refuse notifications: keep what would be shown.
  const worker = context.serviceWorkers()[0];
  await worker.evaluate(() => {
    self.shown = [];
    self.registration.showNotification = async (title, options) => self.shown.push({ title, ...options });
  });
  await cdp.send("ServiceWorker.deliverPushMessage", {
    origin: BASE_URL,
    registrationId: await registered,
    data: JSON.stringify({ title: "Maryam changed Family", body: "Added Rent in 2026", open: "activity", tag: "ledger" }),
  });
  await expect.poll(() => worker.evaluate(() => self.shown)).toMatchObject([
    { title: "Maryam changed Family", body: "Added Rent in 2026", data: { open: "activity" } },
  ]);

  // Tap it while the app is open.
  await worker.evaluate(async () => {
    const tap = new Event("notificationclick");
    let work;
    tap.notification = { ...self.shown[0], close() {} };
    tap.waitUntil = (promise) => (work = promise);
    self.dispatchEvent(tap);
    // Bringing a window forward needs a real tap; the message has been sent by then.
    await work.catch(() => {});
  });
  await expect(page.locator('.tabs [data-tab="activity"]')).toHaveClass(/active/);
  await expect(page).toHaveURL(`${BASE_URL}/`);
});
