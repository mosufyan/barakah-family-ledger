import AxeBuilder from "@axe-core/playwright";
import { signInToConsole } from "./appOwner.js";
import { expect, expectNoSidewaysScroll, openPlace, test } from "./fixtures.js";

/** A made-up household, started from a start link. Never real data. */
const NEW_OWNER = { email: "rivera-e2e@example.test", name: "Ana Rivera", password: "e2e-only-not-a-secret-2" };
const SOFA = { id: "s1", label: "Made-up sofa", amount: 4321, category: "shopping", date: "2026-03-01" };

async function expectAccessible(page) {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

test("a new household starts from a link, can be paused, and can let the Barakah admin help", async ({ page, browser }, info) => {
  test.slow();
  const household = `Made-up Rivera ${info.project.name}`;
  // A second try needs an address of its own: the first may have started the household already.
  const email = NEW_OWNER.email.replace("@", `-${info.project.name}-${info.retry}@`);
  await signInToConsole(page);
  await page.locator(".c-nav").getByRole("button", { name: "Start links" }).click();
  await page.getByLabel("Their email").fill(email);
  await page.getByLabel("Household name").fill(household);
  await page.getByRole("button", { name: "Make the link" }).click();
  const link = await page.getByLabel("Start link").inputValue();
  expect(link).toMatch(/#start=/);

  // The new owner, in a browser of their own.
  const theirs = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { "x-real-ip": `test-${info.project.name}-rivera` } });
  const them = await theirs.newPage();
  await them.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await expect(them.getByRole("heading", { name: `Start ${household}` })).toBeVisible();
  await expectAccessible(them);
  await them.getByLabel("Your email").fill(email);
  await them.getByLabel("Your name").fill(NEW_OWNER.name);
  await them.getByLabel("Choose a password").fill(NEW_OWNER.password);
  await them.getByRole("button", { name: "Start the household" }).click();
  await expect.poll(async () => (await them.request.get("/api/auth/me")).json().then((m) => m.authenticated)).toBe(true);
  // The page starts again by itself once they are in. Reloading it before that is done can hang WebKit on Linux.
  await expect(them.locator(".tabs")).toBeVisible();
  const { updatedAt } = await (await them.request.get("/api/ledger")).json();
  const saved = await them.request.put("/api/ledger", { headers: { origin: new URL(them.url()).origin }, data: { expectedUpdatedAt: updatedAt || "new", ledger: {
    activeYear: "2026", onboardingDone: true,
    years: { 2026: { id: "2026", label: "2026", items: [SOFA], income: [{ id: "n1", label: "Pay", amount: 93000, category: "income", date: "2026-01-01" }], usaItems: [], usaIncome: [], fxFrozen: true, summary: { fxRate: 93 } } },
  } } });
  expect(saved.ok()).toBe(true);
  await them.reload();
  await expect(them.locator(".tabs")).toBeVisible();

  // The Barakah admin sees facts, not the sofa.
  await page.locator(".c-nav").getByRole("button", { name: "Households" }).click();
  await page.getByRole("button", { name: new RegExp(household) }).click();
  await expect(page.getByRole("heading", { name: household, level: 2 })).toBeVisible();
  await expect(page.locator(".c-people")).toContainText("Ana Rivera");
  await expect(page.locator(".c-money")).toContainText("Locked");
  expect(await page.locator("body").innerText()).not.toMatch(/sofa|4,321|4321|rivera-e2e/i);

  // Paused: the household sees why, and nothing is lost.
  await page.getByRole("button", { name: "Pause the household" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Pause" }).click();
  await expect(page.getByRole("button", { name: "Resume the household" })).toBeVisible();
  await them.reload();
  await expect(them.getByRole("heading", { name: "This household is paused" })).toBeVisible();
  await expectAccessible(them);
  await expectNoSidewaysScroll(them);
  await page.getByRole("button", { name: "Resume the household" }).click();
  await expect(page.getByRole("button", { name: "Pause the household" })).toBeVisible();

  // The owner lets the Barakah admin help for an hour; everyone sees the banner.
  await them.reload();
  await expect(them.locator(".tabs")).toBeVisible();
  await openPlace(them, "owner/apphelp");
  await them.locator('[data-help-part="family"]').getByRole("button", { name: "Give access" }).click();
  await expectAccessible(them);
  await them.getByRole("button", { name: "Next" }).click();
  await them.getByText("1 hour", { exact: true }).click();
  await expectAccessible(them);
  await them.getByRole("button", { name: "Allow" }).click();
  await expect(them.getByText(/On: they can look at Family and Zakat/)).toBeVisible();
  await expect(them.locator("[data-help-banner]")).toBeVisible();
  await expectAccessible(them);

  await openHousehold(page, household);
  await expect(page.locator(".c-money table")).toContainText("2026");
  await expect(page.locator(".c-money")).toContainText("$1,000.00");
  expect(await page.locator("body").innerText()).not.toMatch(/sofa/i);
  await expectNoSidewaysScroll(page);

  // Looking opens one part at a time, and gives nothing to change.
  const access = page.locator("[data-access]");
  await access.getByRole("button", { name: "Open Family" }).click();
  await expect(access.locator(".c-look")).toContainText("Made-up sofa");
  await expect(access.locator("[data-change], [data-add]")).toHaveCount(0);
  await expectAccessible(page);
  await expectNoSidewaysScroll(page);

  // The Barakah admin asks to change; the owner is asked, and chooses an hour.
  await access.locator('[data-ask="edit"][data-what="family"]').click();
  await page.getByRole("dialog").getByRole("button", { name: "Ask" }).click();
  await expect(page.locator("[data-access]")).toContainText("No answer yet");
  await them.reload();
  await expect(them.locator('[data-help-ask="family"]')).toContainText("asks to look at and change Family and Zakat");
  await expectAccessible(them);
  await expectNoSidewaysScroll(them);
  await them.locator('[data-help-ask="family"]').getByRole("button", { name: "Choose" }).click();
  await expect(them.getByRole("radio", { name: /View and edit/ })).toBeChecked();
  await them.getByRole("button", { name: "Next" }).click();
  await expect(them.getByRole("radio", { name: "Until I turn it off" })).toHaveCount(0);
  await expect(them.locator("[data-end]")).toContainText("Ends by itself on");
  await them.getByRole("button", { name: "Allow" }).click();
  await expect(them.locator("[data-help-banner]")).toContainText("can look at and change Family and Zakat");

  await openHousehold(page, household);
  await page.locator("[data-access]").getByRole("button", { name: "Open Family" }).click();
  await page.getByRole("button", { name: "Change Made-up sofa" }).click();
  await expectAccessible(page);
  await page.getByRole("dialog").getByLabel("Amount").fill("55");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.locator(".c-look")).toContainText("55.00");
  await expect.poll(async () => (await (await them.request.get("/api/ledger")).json()).ledger.years[2026].items[0].amount).toBe(55);

  // Stopping it works at once.
  await them.locator("[data-help-banner]").getByRole("button", { name: /^Stop/ }).click();
  await expect(them.locator("[data-help-banner]")).toHaveCount(0);
  const home = encodeURIComponent(await householdId(page, household));
  for (const path of ["money", "family", "family?page=zakat"]) expect((await page.request.get(`/api/console/${path}${path.includes("?") ? "&" : "?"}household=${home}`)).status()).toBe(403);
  await page.getByRole("button", { name: "Change Made-up sofa" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toContainText("You have no access to this now");
  await theirs.close();
});

/** Smaller screens show one household at a time: go back to the list first. */
async function openHousehold(page, name) {
  const back = page.locator("[data-back]");
  if (await back.isVisible()) await back.click();
  await page.getByRole("button", { name: new RegExp(name) }).click();
}

async function householdId(page, name) {
  const { households } = await (await page.request.get("/api/console/households")).json();
  return households.find((h) => h.name === name).id;
}
