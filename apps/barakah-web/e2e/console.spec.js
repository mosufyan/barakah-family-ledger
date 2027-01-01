import AxeBuilder from "@axe-core/playwright";
import { APP_PASSWORD, signInToConsole } from "./appOwner.js";
import { expect, expectNoSidewaysScroll, test } from "./fixtures.js";

/** WCAG A/AA rules, including text contrast. */
async function expectAccessible(page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

for (const theme of ["light", "dark"]) {
  test(`the Barakah admin sees each household's facts, never its money (${theme})`, async ({ page }, testInfo) => {
    await page.addInitScript((t) => localStorage.setItem("family-ledger-theme", t), theme);
    await page.goto("/console.html");
    await expect(page.getByRole("heading", { name: "Admin console" })).toBeVisible();
    await expectAccessible(page);

    await signInToConsole(page);
    // The console opens on its overview: counts for every household, never money.
    await expect(page.getByRole("heading", { name: "Overview", level: 1 })).toBeVisible();
    await expect(page.locator(".c-stats")).toContainText("households");
    await expectAccessible(page);
    await page.locator('.c-nav [data-go="health"]').click();
    await expect(page.getByRole("heading", { name: "Health", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send a test alert" })).toBeVisible();
    await expectAccessible(page);
    await page.locator('.c-nav [data-go="households"]').click();
    await expect(page.getByRole("heading", { name: "Households", level: 1 })).toBeVisible();
    await expect(page.locator(".c-session-left")).toHaveText(/^1[45]:\d\d$/);
    await page.getByRole("button", { name: /Our household/ }).click();
    await expect(page.getByRole("heading", { name: "Our household", level: 2 })).toBeVisible();
    await expect(page.locator(".c-money")).toContainText("Locked");
    await expect(page.locator(".c-people")).toContainText("Test Owner");
    // The household's own ledger, emails and amounts never reach this page.
    const text = await page.locator("body").innerText();
    expect(text).not.toMatch(/School fees|Rent received|318,400/);
    await expectAccessible(page);
    await expectNoSidewaysScroll(page);

    // What this household may have: a lower limit sets it apart from the defaults, and the defaults come back.
    // Every screen size shares one test household, so only one run changes it; the rest only look.
    const allow = page.locator("[data-allowance]");
    await expect(allow.getByLabel("Questions", { exact: true })).toBeVisible();
    if (testInfo.project.name === "desktop" && theme === "light") {
    await expect(page.getByText("Follows the defaults for every household")).toBeVisible();
    await allow.getByLabel("Questions", { exact: true }).fill("999");
    await allow.getByRole("button", { name: "Save" }).click();
    await expect(allow.locator("[data-problem]")).toContainText("choose a whole number from 0 to 200");
    await allow.getByLabel("Questions", { exact: true }).fill("7");
    await allow.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Set apart from the defaults")).toBeVisible();
    await expect(page.locator("[data-allowance]").getByLabel("Questions", { exact: true })).toHaveValue("7");
    await expectAccessible(page);
    await page.getByRole("button", { name: "Use the defaults again" }).click();
    await page.getByRole("button", { name: "Use the defaults", exact: true }).click();
    await expect(page.getByText("Follows the defaults for every household")).toBeVisible();
    }

    // Until the console has an authenticator of its own, every page but its own says so.
    await expect(page.locator(".c-enrol")).toContainText("Give the console its own authenticator");
    await expect(page.locator(".c-enrol").getByRole("button", { name: "Set it up" })).toBeVisible();

    for (const name of ["Start links", "Requests", "Assistant", "Log", "Ask", "Sign-in"]) {
      await page.locator(".c-nav").getByRole("button", { name }).click();
      await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
      await expect(page.locator(".c-content")).not.toContainText("Loading…");
      await expectNoSidewaysScroll(page);
      if (name === "Start links") {
        await page.getByLabel("Their email").fill(`okafor-${theme}-${test.info().project.name}@example.test`);
        await page.getByLabel("Household name").fill("Made-up Okafor");
        await page.getByRole("button", { name: "Make the link" }).click();
        await expect(page.getByLabel("Start link")).toHaveValue(/#start=[0-9a-f]{48}$/);
        await expect(page.locator(".c-list")).toContainText("Made-up Okafor");
        await expect(page.locator(".c-list")).toContainText("Waiting");
      }
      if (name === "Assistant") {
        await expect(page.getByRole("heading", { name: "The assistant for every household" })).toBeVisible();
        await expect(page.getByLabel("Ask first")).toBeVisible();
        // The keys themselves are never on the page.
        expect(await page.locator("body").innerText()).not.toMatch(/local-only-not-a-secret|e2e-only/);
        const defaults = page.locator("[data-defaults]");
        await expect(defaults.getByRole("switch", { name: /Live talk/ })).toBeVisible();
      }
      if (name === "Assistant" && testInfo.project.name === "desktop" && theme === "light") {
        // Tests share one household and run at once, so this changes only what no other test can feel:
        // the questions limit set to the most allowed, which is what an empty limit already means.
        const questions = () => page.locator('[data-defaults] input[name="limit-questions"]');
        // Each save redraws the form, so wait for it before typing again.
        const save = async () => {
          const saved = page.waitForResponse((r) => r.url().includes("/api/console/assistant") && r.request().method() === "PUT");
          await page.locator("[data-defaults]").getByRole("button", { name: "Save the defaults" }).click();
          expect((await saved).status()).toBe(200);
        };
        await questions().fill("200");
        await save();
        await expect(questions()).toHaveValue("200");
        await questions().fill("");
        await save();
        await expect(questions()).toHaveValue("");
      }
      if (name === "Sign-in") {
        // The first step only: confirming it would end the shared sign-in every other test uses.
        await expect(page.getByText("Shared with your household sign-in")).toBeVisible();
        await expect(page.locator(".c-enrol")).toHaveCount(0);
        // Every screen size shares one console and its limits, so only the desktop runs press the buttons.
        if (testInfo.project.name === "desktop" && theme === "light") {
          await page.getByLabel("Console password").fill("not the console password");
          await page.getByRole("button", { name: "Set up the authenticator" }).click();
          await expect(page.locator(".c-own .c-problem")).toHaveText("Incorrect console password");
        }
        if (testInfo.project.name === "desktop") {
          await page.getByLabel("Console password").fill(APP_PASSWORD);
          await page.getByRole("button", { name: "Set up the authenticator" }).click();
          await expect(page.getByRole("heading", { name: "Add it to your authenticator app" })).toBeVisible();
          await expect(page.getByAltText("QR code for the console's authenticator")).toBeVisible();
          await expect(page.locator(".c-own-secret")).toHaveText(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/);
          await page.getByLabel("Code from the new authenticator").fill("000000");
          await page.getByRole("button", { name: "Confirm" }).click();
          await expect(page.locator(".c-own .c-problem")).toContainText("That code is not right");
          await expectAccessible(page);
          await expectNoSidewaysScroll(page);
          await page.getByRole("button", { name: "Cancel" }).click();
          await expect(page.getByRole("button", { name: "Set up the authenticator" })).toBeVisible();
        }
      }
      if (name === "Log") await expect(page.locator(".c-table")).toContainText("Signed in");
      await expectAccessible(page);
    }

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page.getByText("You signed out.")).toBeVisible();
    expect((await page.request.get("/api/console/me")).status()).toBe(401);
  });
}

test("a household sign-in does not open the console", async ({ page, request }) => {
  await page.goto("/console.html");
  await expect(page.getByRole("heading", { name: "Admin console" })).toBeVisible();
  expect((await request.get("/api/console/households")).status()).toBe(401);
});
