import { expect } from "@playwright/test";
import { openApp, openTab, signedIn } from "./fixtures.js";

signedIn.use({ actionTimeout: 6000 });

// A browser prompt box is not the app's own dialog: any one that opens fails the test.
const noBrowserBoxes = (page) => {
  const seen = [];
  page.on("dialog", (box) => { seen.push(`${box.type()}: ${box.message()}`); box.dismiss().catch(() => {}); });
  return seen;
};
const menu = async (page, name) => {
  await page.locator(".b-menu summary").click();
  await page.locator(".b-menu-list").getByRole("button", { name }).click();
};

signedIn("Add a year asks in the app's own dialog, and checks what is typed", async ({ page }) => {
  const boxes = noBrowserBoxes(page);
  await openApp(page);
  await openTab(page, "dashboard");
  await menu(page, "Add a year");
  const ask = page.getByRole("alertdialog");
  await expect(ask.getByRole("heading", { name: "Add a year" })).toBeVisible();
  const year = ask.getByLabel("Year");
  await expect(year).toBeFocused();
  await year.fill("20x7");
  await ask.getByRole("button", { name: "Add year" }).click();
  await expect(ask.getByRole("alert")).toHaveText("Enter a year from 2000 to 2100, such as 2027.");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(ask).toBeHidden();
  expect(boxes).toEqual([]);
});

signedIn("Start over asks in the app's own dialog and does nothing unless RESET is typed", async ({ page }) => {
  const boxes = noBrowserBoxes(page);
  await openApp(page);
  await openTab(page, "dashboard");
  const before = await page.locator(".b-hero .d-big strong").first().textContent();
  await menu(page, "Start over");
  const ask = page.getByRole("alertdialog");
  await expect(ask.getByRole("heading", { name: "Start over?" })).toBeVisible();
  await ask.getByLabel("Type RESET").fill("reset please");
  await ask.getByRole("button", { name: "Start over" }).click();
  await expect(ask.getByRole("alert")).toHaveText("Type RESET in capital letters to confirm.");
  await ask.getByRole("button", { name: "Cancel" }).click();
  await expect(ask).toBeHidden();
  expect(await page.locator(".b-hero .d-big strong").first().textContent()).toBe(before);
  expect(boxes).toEqual([]);
});

signedIn("from All countries, a Dashboard row opens every country's transactions", async ({ page }) => {
  await openApp(page);
  await openTab(page, "transactions");
  // Leave Transactions on the last country, so the Dashboard has something to get wrong.
  const countries = page.locator('[data-action="txn-country"]');
  await countries.last().click();
  await openTab(page, "dashboard");
  await page.locator('[data-action="dash-home"][data-value="both"]').click();
  await page.locator('[data-action="open-entries"][data-type="expense"]').click();
  await expect(page.locator('[data-action="txn-country"][data-value="both"]')).toHaveAttribute("aria-pressed", "true");
});

signedIn("the photo preview never shows a broken picture while it is being made", async ({ page }) => {
  await openApp(page);
  await openTab(page, "dashboard");
  await page.locator('[data-action="export-menu"]').click();
  const frame = page.locator("[data-photo-frame]");
  await page.locator('input[name="export-format"][value="card-summary"]').check({ force: true });
  // Until the picture exists, the empty frame is not on show; once it does, it is a real picture.
  expect(await frame.evaluate((img) => img.hidden || (img.complete && img.naturalWidth > 0))).toBe(true);
  await expect.poll(() => frame.evaluate((img) => !img.hidden && img.complete && img.naturalWidth > 0), { timeout: 15_000 }).toBe(true);
});
