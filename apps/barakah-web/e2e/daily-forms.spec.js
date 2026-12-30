import { randomUUID } from "node:crypto";
import { expect, openApp, openTab, signedIn, startDaily } from "./fixtures.js";

signedIn.setTimeout(40_000);
signedIn.use({ actionTimeout: 6_000 });
const own = (word) => `${word} ${randomUUID().slice(0, 6)}`;
const place = (page, name) => openTab(page, `daily/${name.toLowerCase()}`);
const saved = async (page) => {
  await page.getByRole("dialog").locator('[type="submit"]').click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
};
const removed = async (page, name) => {
  await page.getByRole("dialog").getByRole("button", { name }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
};

signedIn.beforeEach(async ({ page }) => {
  await openApp(page);
  await openTab(page, "daily");
  await expect(page.locator(".d-hero")).toBeVisible();
});

signedIn("a file is checked, imported once, and its totals reach the family ledger once", async ({ page }, { project }) => {
  // Each run has a month of its own, in a year no other test looks at.
  const month = { desktop: "03", tablet: "04", phone: "05" }[project.name];
  const [wallet, category] = [own("Card"), own("Hobby")];
  const csv = `Date,Amount,Type,Category,Account,Note,Currency\n2024-${month}-09,40.25,Expense,${category},${wallet},"Paint, brushes",USD\n2024-${month}-17,9.75,Expense,${category},${wallet},Paper,USD\nnot a day,5,Expense,${category},${wallet},Bad line,USD\n`;
  const choose = async () => {
    await place(page, "Tools");
    await page.locator('.daily [data-d="import"]').first().click();
    await page.getByRole("dialog").locator('[type="file"]').setInputFiles({ name: "other-app.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
  };
  const form = page.getByRole("dialog");
  await choose();
  await expect(form.locator(".d-pair", { hasText: "Will be added" })).toContainText("2");
  await expect(form).toContainText("1 left out");
  await expect(form).toContainText(wallet);
  await saved(page);
  await choose();
  await expect(form.locator(".d-pair", { hasText: "Already here" })).toContainText("2");
  await expect(form.locator('[type="submit"]')).toBeDisabled();
  await form.getByRole("button", { name: "Cancel" }).click();

  // Daily's totals reach Year by themselves once a month is saved: one line for the month, counted once.
  const lines = async () => {
    const got = await page.evaluate(async () => (await fetch("./api/ledger", { credentials: "same-origin", cache: "no-store" })).json());
    const found = [];
    const walk = (x) => {
      if (Array.isArray(x)) x.forEach(walk);
      else if (x && typeof x === "object") {
        if (typeof x.label === "string" && x.label.startsWith(`${category},`) && x.period === `2024-${month}`) found.push(x.amount);
        Object.values(x).forEach(walk);
      }
    };
    walk(got);
    return found;
  };
  await expect.poll(lines, { timeout: 15_000 }).toEqual([50]);
  await page.reload();
  await expect.poll(lines, { timeout: 5_000 }).toEqual([50]);
});

signedIn("groups, categories, budget sections and wallets can be made, changed and deleted", async ({ page }) => {
  const [group, category, section, wallet] = [own("Group"), own("Category"), own("Section"), own("Wallet")];
  const form = page.getByRole("dialog");
  await place(page, "Tools");
  await page.locator('.daily [data-d="open"][data-v="categories"]').click();
  await page.locator('.daily [data-d="group"][data-v=""]').click();
  await form.locator('[name="name"]').fill(group);
  await saved(page);
  await page.locator('.daily [data-d="category-new"], .daily [data-d="category"][data-v=""]').first().click();
  await form.locator('[name="name"]').fill(category);
  await form.getByLabel("Group").selectOption({ label: group });
  await saved(page);
  await page.reload();
  await openTab(page, "daily");
  await place(page, "Tools");
  await page.locator('.daily [data-d="open"][data-v="categories"]').click();
  await page.locator(".daily .d-row", { hasText: category }).click();
  await form.locator('[name="name"]').fill(`${category} two`);
  await saved(page);
  await expect(page.locator(".daily .d-row", { hasText: `${category} two` })).toBeVisible();
  await page.locator('.daily [data-d="back"]').click();

  await place(page, "Budget");
  await page.locator('.daily [data-d="part"][data-v="plan"]').first().click();
  await page.locator('.daily [data-d="section"][data-v=""]').click();
  await form.locator('[name="name"]').fill(section);
  await saved(page);
  await page.getByRole("button", { name: `Edit ${section}` }).click();
  await removed(page, "Delete section");
  await expect(page.getByRole("button", { name: `Edit ${section}` })).toHaveCount(0);

  await place(page, "Wallets");
  await page.locator('.daily [data-d="wallet-new"]').first().click();
  await form.locator('[name="name"]').fill(wallet);
  await saved(page);
  await page.locator(".daily .d-row", { hasText: wallet }).click();
  await page.locator('.daily [data-d="wallet"], .daily [data-d="wallet-edit"]').first().click();
  await removed(page, "Delete wallet");
  await expect(page.locator(".daily .d-row", { hasText: wallet })).toHaveCount(0);
});

signedIn("a note says how much room is left near its limit, and when a paste did not all fit", async ({ page }) => {
  await startDaily(page);
  await openTab(page, "daily");
  await page.getByRole("button", { name: "Add a transaction" }).click();
  const form = page.getByRole("dialog");
  const note = form.getByLabel("Note");
  const count = form.locator(".d-count");
  await expect(note).toHaveAttribute("maxlength", "200");
  await note.fill("a".repeat(100));
  await expect(count).toBeHidden();
  await note.fill("a".repeat(185));
  await expect(count).toHaveText("15 characters left");
  await expect(count).toBeVisible();
  await note.fill("a".repeat(199));
  await expect(count).toHaveText("1 character left");
  // The browser stops typing at 200; the words say why nothing more goes in.
  await note.pressSequentially("bcd");
  await expect(note).toHaveValue(`${"a".repeat(199)}b`);
  await expect(count).toHaveText("200 of 200 characters. A note can't be longer.");
  // A paste longer than the room left is cut by the browser: the person is told.
  await note.fill("Paid to ");
  // A real copy and paste, through the browser's own clipboard.
  await form.evaluate((dialog, text) => {
    const box = Object.assign(document.createElement("textarea"), { value: text, id: "copy-from" });
    dialog.append(box);
    box.select();
  }, "x".repeat(260));
  await page.keyboard.press("ControlOrMeta+C");
  await form.evaluate(() => document.getElementById("copy-from").remove());
  await note.focus();
  await page.keyboard.press("End");
  await page.keyboard.press("ControlOrMeta+V");
  await expect(note).toHaveValue(`Paid to ${"x".repeat(192)}`);
  await expect(count).toHaveText("Only the first 200 characters fit. The rest was left out.");
  // Making it shorter clears the warning.
  await note.fill("Lunch");
  await expect(count).toBeHidden();
  await form.getByRole("button", { name: "Cancel" }).click();
});
