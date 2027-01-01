import AxeBuilder from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { expect, expectNoSidewaysScroll, noShareSheet, openApp, openTab, signedIn } from "./fixtures.js";

signedIn.setTimeout(40_000);
signedIn.use({ actionTimeout: 6_000 });
const accessible = async (page, where) => {
  await expect(page.locator(where).first()).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include(where).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message || ""}`))).toEqual([]);
};
const place = (page, name) => openTab(page, `daily/${name.toLowerCase()}`);
const list = (page) => page.locator('.d-segments [data-v="list"]').click();
const openDaily = async (page) => {
  await openApp(page);
  await openTab(page, "daily");
  await expect(page.locator(".d-hero")).toBeVisible();
};
// The desktop, tablet and phone runs share one Daily, so each keeps to its own names.
const own = (word) => `${word} ${randomUUID().slice(0, 6)}`;

async function addWallet(page, name) {
  await place(page, "Wallets");
  await page.locator('.daily [data-d="wallet-new"]').first().click();
  const form = page.getByRole("dialog");
  await form.locator('[name="name"]').fill(name);
  await form.locator('[type="submit"]').click();
  await expect(form).toHaveCount(0);
  await expect(page.locator(".d-body").getByText(name)).toBeVisible();
}
async function addExpense(page, { amount, wallet, note }) {
  await page.getByRole("button", { name: "Add a transaction" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel(/^Amount in/).fill(amount);
  // The wallet opens a picker of tiles on top of the form, like the category.
  await form.locator('.d-pick[data-go="wallet"]').click();
  const picker = page.getByRole("dialog", { name: "Wallet" });
  await picker.locator('.d-chip[data-go="pick"]', { hasText: wallet }).first().click();
  await expect(picker).toHaveCount(0);
  await expect(form.locator('.d-pick[data-go="wallet"]')).toContainText(wallet);
  await form.getByLabel("Note").fill(note);
  await form.locator('[type="submit"]').click();
  await expect(form).toHaveCount(0);
}

for (const theme of ["light", "dark"]) {
  signedIn(`a transaction can be added, changed and deleted, and is still there after a reload (${theme})`, async ({ page }) => {
    const [wallet, note] = [own("Bank"), own("Lunch")];
    await openApp(page, theme);
    await openTab(page, "daily");
    await addWallet(page, wallet);
    await place(page, "Overview");
    await page.getByRole("button", { name: "Add a transaction" }).click();
    await accessible(page, "dialog");
    await expectNoSidewaysScroll(page);
    await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
    await addExpense(page, { amount: "12.50+3", wallet, note });

    await page.reload();
    await openTab(page, "daily");
    await list(page);
    const row = page.locator(".d-day .d-row", { hasText: note });
    await expect(row).toContainText("15.50");
    await accessible(page, ".daily");
    await expectNoSidewaysScroll(page);

    await row.click();
    const form = page.getByRole("dialog");
    await form.getByLabel(/^Amount in/).fill("20");
    await form.locator('[type="submit"]').click();
    await expect(row).toContainText("20.00");
    await row.click();
    await form.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
    await expect(row).toHaveCount(0);
    await page.reload();
    await openTab(page, "daily");
    await list(page);
    await expect(page.locator(".d-day")).not.toContainText([note]);
  });
}

signedIn("two devices at once both keep their change", async ({ page, context }) => {
  const [wallet, one, two] = [own("Cash"), own("Tea"), own("Bread")];
  await openDaily(page);
  await addWallet(page, wallet);
  const other = await context.newPage();
  await openDaily(other);
  await addExpense(page, { amount: "4", wallet, note: one });
  await addExpense(other, { amount: "6", wallet, note: two });
  await page.reload();
  await openTab(page, "daily");
  await list(page);
  await expect(page.locator(".d-row", { hasText: one })).toBeVisible();
  await expect(page.locator(".d-row", { hasText: two })).toBeVisible();
});

signedIn("a save that fails says so and keeps what was typed", async ({ page }) => {
  const wallet = own("Card");
  await openDaily(page);
  await addWallet(page, wallet);
  await page.route("**/api/daily", (route) => (route.request().method() === "PUT" ? route.abort() : route.continue()));
  await page.getByRole("button", { name: "Add a transaction" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel(/^Amount in/).fill("9");
  await form.locator('[type="submit"]').click();
  await expect(form.getByRole("alert")).toContainText("may not be saved yet");
  await expect(form.getByLabel(/^Amount in/)).toHaveValue("9");
});

signedIn("every Daily page opens, reads well and fits", async ({ page }) => {
  // Up to fourteen accessibility audits, each a few seconds of the browser's own work when the machine is busy:
  // the 40 seconds every other test here gets ran out inside an audit, not while waiting for the page.
  signedIn.setTimeout(150_000);
  await openDaily(page);
  await addWallet(page, own("Savings"));
  for (const [where, parts] of [["Overview", ["overview", "spending", "year", "list"]], ["Budget", ["plan", "remaining", "insights"]], ["Wallets", []], ["Tools", []]]) {
    await place(page, where);
    for (const part of parts.length ? parts : [null]) {
      if (part) await page.locator(`.d-segments [data-v="${part}"]`).first().click();
      await accessible(page, ".daily");
      await expectNoSidewaysScroll(page);
    }
  }
  for (const tool of ["Categories", "Repeating", "Settings", "Import", "Export"]) {
    await page.locator(".d-body .d-row", { hasText: tool }).first().click();
    const dialog = page.getByRole("dialog");
    const back = page.locator(".d-back");
    await expect(dialog.or(back).first()).toBeVisible();
    if (await dialog.count()) {
      await accessible(page, "dialog");
      await dialog.locator("[data-share-cancel]").first().click();
      await expect(dialog).toHaveCount(0);
      if (!(await back.count())) continue;
    } else await accessible(page, ".daily");
    await expectNoSidewaysScroll(page);
    await back.click();
  }
});

signedIn("Daily exports as a PDF, pictures, Excel and CSV", async ({ page }) => {
  await noShareSheet(page);
  await openDaily(page);
  const [wallet, note] = [own("Export bank"), own("Bookshop")];
  await addWallet(page, wallet);
  await place(page, "Overview");
  await addExpense(page, { amount: "42.5", wallet, note });
  await place(page, "Tools");
  const form = page.getByRole("dialog", { name: "Export", exact: true });
  const done = page.locator("dialog:has(.r-finished)");
  const part = (name) => form.getByRole("switch", { name, exact: true });
  const close = async () => {
    await done.getByRole("button", { name: "Done" }).click();
    await expect(done).toHaveCount(0);
  };
  await page.locator(".d-body").getByRole("button", { name: /^Export/ }).click();
  const pick = (kind) => form.locator(".r-tile", { hasText: kind }).click();
  const make = form.locator('[type="submit"]');
  await expect(make).toHaveText("Make the PDF");
  // What goes in is chosen here. Wallets and net worth stay out until they are asked for.
  for (const [name, on] of [["Rates and giving", true], ["Each country", true], ["Transactions", true], ["Wallets and balances", false], ["Net worth", false]]) await expect(part(name)).toBeChecked({ checked: on });
  const paper = done.frameLocator("iframe").locator("body");
  await make.click();
  await expect(paper).toContainText("Savings rate");
  await expect(paper).not.toContainText(/Net worth|Moved to savings/);
  await close();
  await part("Net worth").setChecked(true);
  await part("Rates and giving").setChecked(false);
  await part(wallet).setChecked(true);
  await accessible(page, "dialog.daily-sheet");
  await make.click();
  await expect(paper).toContainText("Net worth");
  await expect(paper).toContainText("1 wallet");
  await expect(paper).not.toContainText("Savings rate");
  await accessible(page, "dialog:has(.r-finished)");
  await expectNoSidewaysScroll(page);
  // The print window belongs to the browser, so this checks what it was given.
  await page.evaluate(() => {
    new MutationObserver(() => {
      const frame = document.querySelector('iframe[title="Barakah PDF print"]');
      frame?.addEventListener("load", () => (frame.contentWindow.print = () => (window.printed = frame.contentDocument.body.textContent)));
    }).observe(document.body, { childList: true });
  });
  await done.getByRole("button", { name: "Print or save as PDF" }).click();
  await expect.poll(() => page.evaluate(() => window.printed || "")).toContain(note);
  await close();
  // How each kind of file begins.
  await form.locator('[name="span"]').selectOption({ label: "This year" });
  for (const [kind, end, bytes] of [["Short photo", "png", "89504e47"], ["Full photo", "png", "89504e47"], ["Excel", "xlsx", "504b0304"], ["CSV", "csv", "efbbbf44"]]) {
    await pick(kind);
    await make.click();
    const [file] = await Promise.all([page.waitForEvent("download"), done.getByRole("button", { name: "Download" }).click()]);
    // Safari's engine on Linux, where GitHub runs this, reports the spaces as underscores.
    expect(file.suggestedFilename().replaceAll("_", " ")).toMatch(new RegExp(`^Barakah Daily 20.*[.]${end}$`));
    expect((await readFile(await file.path())).subarray(0, 4).toString("hex"), kind).toBe(bytes);
    await close();
  }
});

signedIn("typing in a transaction is not scrambled when its receipts arrive late", async ({ page }) => {
  const [wallet, note] = [own("Bank"), own("Tea")];
  await openApp(page);
  await openTab(page, "daily");
  await addWallet(page, wallet);
  await place(page, "Overview");
  await addExpense(page, { amount: "15.50", wallet, note });
  await list(page);
  // Hold the receipts answer back until the amount is being typed, as a slow connection would.
  let letGo;
  const held = new Promise((resolve) => (letGo = resolve));
  await page.route("**/api/receipts?entry=*", async (route) => { await held; await route.continue(); });
  await page.locator(".d-day .d-row", { hasText: note }).click();
  const form = page.getByRole("dialog");
  const amount = form.getByLabel(/^Amount in/);
  await amount.click();
  await amount.press("ControlOrMeta+a");
  await page.keyboard.type("2");
  await amount.evaluate((input) => (input.dataset.first = "1"));
  const landed = page.waitForResponse((r) => r.url().includes("/api/receipts?entry="));
  letGo();
  await landed;
  // The form is drawn again with the receipts; the caret must stay where it was.
  await expect.poll(() => amount.evaluate((input) => input.dataset.first ?? "")).toBe("");
  await page.keyboard.type("0");
  await expect(amount).toHaveValue("20");
  await form.locator('[type="submit"]').click();
  await expect(page.locator(".d-day .d-row", { hasText: note })).toContainText("20.00");
});

signedIn("the list shows what came in, went out and is left, with nothing covering the figures", async ({ page }) => {
  await openDaily(page);
  await list(page);
  const figures = page.locator(".d-hero .d-strip strong");
  await expect(figures).toHaveCount(3);
  for (const one of await figures.all()) {
    await expect(one).toHaveText(/\d/);
    await expect(one).toBeInViewport({ ratio: 1 });
  }
});

signedIn("a search stays in the month on screen, and every month is one tap away", async ({ page }) => {
  const [wallet, word] = [own("Bank"), own("Salary")];
  await openDaily(page);
  await addWallet(page, wallet);
  await place(page, "Overview");
  await addExpense(page, { amount: "31", wallet, note: `${word} now` });
  await page.getByRole("button", { name: "Add a transaction" }).click();
  const form = page.getByRole("dialog");
  await form.getByLabel(/^Amount in/).fill("32");
  await form.locator('.d-pick[data-go="wallet"]').click();
  await page.getByRole("dialog", { name: "Wallet" }).locator('.d-chip[data-go="pick"]', { hasText: wallet }).first().click();
  await form.locator('.d-pick[data-go="date"]').click();
  const days = page.getByRole("dialog", { name: "Date" });
  await days.getByRole("button", { name: "Month before" }).click();
  await days.locator(".d-calendar-grid").getByRole("button").nth(9).click();
  await expect(days).toHaveCount(0);
  await form.getByLabel("Note").fill(`${word} before`);
  await form.locator('[type="submit"]').click();
  await expect(form).toHaveCount(0);

  await list(page);
  const rows = page.locator(".d-day .d-row", { hasText: word });
  const search = page.locator('.daily [data-d="search"]');
  await search.fill(word);
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("now");
  await accessible(page, ".daily");
  await expectNoSidewaysScroll(page);
  const more = page.getByRole("button", { name: "Show 1 more from other months" });
  await more.click();
  await expect(rows).toHaveCount(2);
  await accessible(page, ".daily");
  // Another month is that month only again, and the words stay.
  await page.getByRole("button", { name: "Month before" }).click();
  await expect(rows).toHaveCount(1);
  await expect(rows).toContainText("before");
  await expect(search).toHaveValue(word);
  await page.getByRole("button", { name: "Month before" }).click();
  await expect(page.getByText(/^Nothing found in /)).toBeVisible();
  await expect(page.getByRole("button", { name: "Show 2 more from other months" })).toBeVisible();
});
