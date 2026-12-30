/** Passkeys in a real browser, with a pretend device: real keys, real signatures, real server checks. */
import AxeBuilder from "@axe-core/playwright";
import { OWNER } from "./household.js";
import { expect, expectNoSidewaysScroll, openPlace, showMenu, test, tooSmallToTap } from "./fixtures.js";
import { BASE_URL } from "../playwright.config.js";

// A passkey belongs to a name, never to a number, so these tests open the same server as localhost.
const SITE = BASE_URL.replace("127.0.0.1", "localhost");
test.describe.configure({ mode: "serial" });
test.use({ baseURL: SITE });

const isChromium = (page) => page.context().browser().browserType().name() === "chromium";

/** Safari's and Firefox's engines have no pretend device of their own: Playwright's answers in the page instead. */
function playwrightDevice(page) {
  const { credentials } = page.context();
  return {
    // Playwright's always says yes. A browser tells the page about a no with this error.
    person: (agrees) => page.evaluate((yes) => {
      const real = (window.realCredentials ||= { create: navigator.credentials.create, get: navigator.credentials.get });
      const no = () => Promise.reject(new DOMException("The person did not confirm", "NotAllowedError"));
      Object.assign(navigator.credentials, yes ? real : { create: no, get: no });
    }, agrees),
    kept: () => credentials.get(),
  };
}

/** @returns the pretend device: `person(false)` is a finger that does not match. */
async function pretendDevice(page) {
  if (!isChromium(page)) return playwrightDevice(page);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable", { enableUI: false });
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "internal", hasResidentKey: true, hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  return {
    person: (isUserVerified) => cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified }),
    kept: async () => (await cdp.send("WebAuthn.getCredentials", { authenticatorId })).credentials,
  };
}

async function open(page, theme = "light", { suggestions = false } = {}) {
  await page.route((url) => url.origin === SITE, (route) => route.continue());
  await page.addInitScript((t) => localStorage.setItem("family-ledger-theme", t), theme);
  // Playwright's pretend device has to be there before the page opens.
  if (!isChromium(page)) await page.context().credentials.install();
  // A pretend device answers a suggestion by itself. Tests of the button switch suggestions off.
  if (!suggestions) await page.addInitScript(() => { window.PublicKeyCredential.isConditionalMediationAvailable = async () => false; });
  await page.goto(`${SITE}/`);
}
async function toSignIn(page) {
  const link = page.locator('[data-lp="login"]:visible').first();
  await expect(page.locator("h1").first()).toBeVisible();
  if (!(await link.isVisible())) await page.locator(".lp-nav-toggle").click();
  await link.click();
  await expect(page.locator('[data-lp-form="login"]')).toBeVisible();
}
async function withPassword(page) {
  await toSignIn(page);
  const form = page.locator('[data-lp-form="login"]');
  await form.locator('[name="email"]').fill(OWNER.email);
  await form.locator('[name="password"]').fill(OWNER.password);
  await form.locator('[name="password"]').press("Enter");
  await expect(page.locator(".tabs")).toBeVisible();
}
async function signOut(page) {
  await showMenu(page);
  await page.locator('[data-action="logout"]:visible').first().click();
  await expect(page.locator("h1").first()).toBeVisible();
  await expect(page.locator(".tabs")).toHaveCount(0);
}
const dialog = (page) => page.locator("dialog.secure-share");
async function add(page, name) {
  await page.getByRole("button", { name: "Add a passkey" }).click();
  if (name) await dialog(page).getByLabel("Name").fill(name);
  await dialog(page).getByLabel("Your password").fill(OWNER.password);
  await dialog(page).getByRole("button", { name: "Continue" }).click();
}
async function accessible(page, where) {
  await page.evaluate(() => Promise.all(document.getAnimations().map((x) => x.finished.catch(() => {}))));
  const { violations } = await new AxeBuilder({ page }).include(where).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message || ""}`))).toEqual([]);
}
const row = (page, name) => page.locator(".pk-list li", { hasText: name });
async function removeAll(page) {
  await expect(page.getByRole("button", { name: "Add a passkey" })).toBeVisible();
  while (await page.locator("[data-remove]").count()) {
    const before = await page.locator("[data-remove]").count();
    await page.locator("[data-remove]").first().click();
    await dialog(page).getByLabel("Your password").fill(OWNER.password);
    await dialog(page).getByRole("button", { name: "Remove" }).click();
    await expect(page.locator("[data-remove]")).toHaveCount(before - 1);
  }
}

for (const theme of ["light", "dark"]) {
  test(`add a passkey, sign out, sign in with it, remove it (${theme})`, async ({ page, browserName }) => {
    await open(page, theme);
    const device = await pretendDevice(page);
    await withPassword(page);
    await openPlace(page, "settings/security/passkeys");
    await removeAll(page); // One that a failed try left behind.
    await expect(page.getByText("No passkeys yet")).toBeVisible();
    await accessible(page, ".s-page");

    // A wrong password adds nothing.
    await page.getByRole("button", { name: "Add a passkey" }).click();
    await accessible(page, "dialog.secure-share");
    await expect(dialog(page).getByLabel("Name")).not.toHaveValue("");
    await dialog(page).getByLabel("Your password").fill("not-the-password");
    await dialog(page).getByRole("button", { name: "Continue" }).click();
    await expect(dialog(page).getByRole("alert")).not.toBeEmpty();
    expect(await device.kept()).toHaveLength(0);
    await dialog(page).getByRole("button", { name: "Cancel" }).click();

    await add(page, "Made-up laptop");
    await expect(row(page, "Made-up laptop")).toContainText("Not used yet.");
    const [kept] = await device.kept();
    expect(kept.rpId).toBe("localhost");
    if (browserName === "chromium") expect(kept.isResidentCredential).toBe(true);
    await accessible(page, ".s-page");
    await expectNoSidewaysScroll(page);
    expect(await tooSmallToTap(page, ".pk-actions button, [data-add]")).toEqual([]);

    await signOut(page);
    await toSignIn(page);
    await accessible(page, ".lp-auth-card");
    expect(await tooSmallToTap(page, ".pk-sign-in")).toEqual([]);
    await page.getByRole("button", { name: "Sign in with a passkey" }).click();
    await expect(page.locator(".tabs")).toBeVisible();

    await openPlace(page, "settings/security/passkeys");
    await expect(row(page, "Made-up laptop")).toContainText("Last used");
    await page.getByRole("button", { name: "Rename Made-up laptop" }).click();
    await dialog(page).getByLabel("Name").fill("<b>Kitchen</b> laptop");
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(row(page, "<b>Kitchen</b> laptop")).toBeVisible();

    await page.locator("[data-remove]").click();
    await accessible(page, "dialog.secure-share");
    await dialog(page).getByLabel("Your password").fill(OWNER.password);
    await dialog(page).getByRole("button", { name: "Remove" }).click();
    await expect(page.getByText("No passkeys yet")).toBeVisible();

    // The device still holds it, and the server no longer takes it.
    await signOut(page);
    await toSignIn(page);
    await page.getByRole("button", { name: "Sign in with a passkey" }).click();
    await expect(page.locator(".lp-auth-card").getByRole("alert")).toHaveText("That passkey does not work here. Sign in with your password.");
    await expect(page.locator(".tabs")).toHaveCount(0);
  });
}

test("the same device is not added twice, and closing the device's window says nothing", async ({ page }) => {
  await open(page);
  const device = await pretendDevice(page);
  await withPassword(page);
  await openPlace(page, "settings/security/passkeys");

  // The person does not confirm: the form stays as it was, with no complaint, and a second try works.
  const asked = [];
  page.on("request", (request) => request.url().endsWith("/passkeys/add") && asked.push(request));
  await device.person(false);
  await add(page, "Tablet");
  await expect.poll(() => asked.length).toBe(1);
  await expect(dialog(page).getByRole("button", { name: "Continue" })).toBeEnabled();
  await expect(dialog(page).locator("[data-share-problem]")).toBeEmpty();
  await expect(dialog(page).getByLabel("Name")).toHaveValue("Tablet");
  await device.person(true);
  await dialog(page).getByRole("button", { name: "Continue" }).click();
  await expect(row(page, "Tablet")).toBeVisible();
  expect(asked, "one question serves both tries").toHaveLength(1);

  await add(page);
  await expect(dialog(page).getByRole("alert")).toHaveText("This device already has a passkey for your account.");
  await dialog(page).getByRole("button", { name: "Cancel" }).click();

  // On the sign-in page a cancelled passkey is silent too, and the password still works.
  await signOut(page);
  await toSignIn(page);
  await device.person(false);
  await page.getByRole("button", { name: "Sign in with a passkey" }).click();
  await expect(page.getByRole("button", { name: "Sign in with a passkey" })).toBeEnabled();
  await page.waitForTimeout(500);
  await expect(page.locator(".lp-auth-card").getByRole("alert")).toHaveCount(0);
  const form = page.locator('[data-lp-form="login"]');
  await form.locator('[name="email"]').fill(OWNER.email);
  await form.locator('[name="password"]').fill(OWNER.password);
  await form.locator('[name="password"]').press("Enter");
  await expect(page.locator(".tabs")).toBeVisible();
  await openPlace(page, "settings/security/passkeys");
  await removeAll(page);
});

test("a passkey suggested in the email box signs in by itself", async ({ page }) => {
  await open(page, "light", { suggestions: true });
  await pretendDevice(page);
  await withPassword(page);
  await openPlace(page, "settings/security/passkeys");
  await add(page, "Suggested");
  await expect(row(page, "Suggested")).toBeVisible();
  await signOut(page);
  // Nothing is offered on the home page. On the sign-in page the pretend device picks the suggestion at once.
  await page.waitForTimeout(500);
  await expect(page.locator(".tabs")).toHaveCount(0);
  const link = page.locator('[data-lp="login"]:visible').first();
  if (!(await link.isVisible())) await page.locator(".lp-nav-toggle").click();
  await link.click();
  await expect(page.locator(".tabs")).toBeVisible();
  await openPlace(page, "settings/security/passkeys");
  await removeAll(page);
});

/** Small phones to a 4K television, upright and on their side. */
const SCREENS = [[320, 568], [375, 812], [430, 932], [844, 390], [600, 960], [820, 1180], [1180, 820], [1366, 768], [1920, 1080], [2560, 1440], [3840, 2160]];

/** Everything named is on the screen, in full, and nothing makes the page scroll sideways. */
async function fits(page, locator) {
  await locator.scrollIntoViewIfNeeded();
  await expect(locator).toBeInViewport({ ratio: 0.99 });
  await expectNoSidewaysScroll(page);
}

for (const [width, height] of SCREENS) {
  test(`the whole passkey process works on a ${width} by ${height} screen`, async ({ page }, info) => {
    test.skip(info.project.name !== "desktop", "sets its own screen sizes");
    await page.setViewportSize({ width, height });
    await open(page, width % 20 ? "dark" : "light");
    await pretendDevice(page);
    await withPassword(page);
    await openPlace(page, "settings/security/passkeys");
    const shot = async (name) => process.env.PASSKEY_SHOTS && page.screenshot({ path: `${process.env.PASSKEY_SHOTS}/${width}x${height}-${name}.png` });

    await fits(page, page.getByRole("button", { name: "Add a passkey" }));
    await shot("1-empty");
    await page.getByRole("button", { name: "Add a passkey" }).click();
    for (const field of ["Name", "Your password"]) await fits(page, dialog(page).getByLabel(field));
    await fits(page, dialog(page).getByRole("button", { name: "Continue" }));
    await fits(page, dialog(page).getByRole("button", { name: "Cancel" }));
    await shot("2-add");
    // The longest name there can be.
    await dialog(page).getByLabel("Name").fill("Grandmotherslongestpossiblecomputername1");
    await dialog(page).getByLabel("Your password").fill(OWNER.password);
    await dialog(page).getByRole("button", { name: "Continue" }).click();
    await fits(page, page.getByRole("button", { name: /^Rename / }));
    await fits(page, page.getByRole("button", { name: /^Remove / }));
    expect(await tooSmallToTap(page, ".pk-actions button, [data-add]")).toEqual([]);
    await expect(page.locator(".toast.show")).toHaveCount(0);
    await shot("3-list");

    await signOut(page);
    await toSignIn(page);
    const button = page.getByRole("button", { name: "Sign in with a passkey" });
    await fits(page, button);
    // Its words stay on one line, and on a television the form is large enough to read from the sofa.
    const box = await button.boundingBox();
    // The zoom is read from the styles: Safari's engine on Linux applies it but has no currentCSSZoom.
    const text = await button.evaluate((el) => {
      let zoom = 1;
      for (let at = el; at; at = at.parentElement) zoom *= parseFloat(getComputedStyle(at).zoom) || 1;
      return parseFloat(getComputedStyle(el).fontSize) * zoom;
    });
    expect(box.height).toBeLessThan(text * 4);
    expect(await button.evaluate((el) => el.scrollWidth - el.clientWidth), "words stay inside the button").toBeLessThanOrEqual(0);
    const card = await page.locator(".lp-auth-card").boundingBox();
    expect(card.width).toBeGreaterThan(Math.min(width * 0.8, text * 20));
    if (width >= 3400) expect(text).toBeGreaterThan(28);
    expect(await tooSmallToTap(page, ".pk-sign-in")).toEqual([]);
    await shot("4-sign-in");
    await button.click();
    await expect(page.locator(".tabs")).toBeVisible();

    await openPlace(page, "settings/security/passkeys");
    await expect(row(page, "Grandmothers")).toContainText("Last used");
    await removeAll(page);
    await expect(page.getByText("No passkeys yet")).toBeVisible();
  });
}

test("a browser without passkeys shows no button, and says so in Settings", async ({ page }) => {
  await page.addInitScript(() => { delete window.PublicKeyCredential; });
  await page.route((url) => url.origin === SITE, (route) => route.continue());
  await page.goto(`${SITE}/`);
  await toSignIn(page);
  await expect(page.locator(".pk-sign-in")).toHaveCount(0);
  await expect(page.locator('[data-lp-form="login"] [name="email"]')).toHaveAttribute("autocomplete", "username");
  await page.goto(`${SITE}/`);
  await withPassword(page);
  await openPlace(page, "settings/security/passkeys");
  await expect(page.getByText("This browser does not support passkeys.", { exact: false })).toBeVisible();
  await expect(page.getByRole("button", { name: "Add a passkey" })).toHaveCount(0);
});
