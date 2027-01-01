import AxeBuilder from "@axe-core/playwright";
import { readFile } from "node:fs/promises";
import { OWNER } from "./household.js";
import { expect, expectNoSidewaysScroll, openApp, openPlace, signedIn } from "./fixtures.js";

const accessible = async (page, where) => {
  await expect(page.locator(where)).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).include(where).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message || ""}`))).toEqual([]);
};
signedIn.setTimeout(20_000);
const PASSWORD = "a long pass phrase";

/** Every year comes back, and no other. The tests share one household, where entries of a new year may have added that year. */
async function expectFamilyYears(page, ledger) {
  const back = Object.keys(ledger.years), held = Object.keys((await (await page.request.get("/api/ledger")).json()).ledger.years);
  expect(back).toEqual(expect.arrayContaining(["2024", "2025", "2026"]));
  expect(held).toEqual(expect.arrayContaining(back));
}

/** Saves a backup for real and gives back the file. */
async function save(page, kind = "Locked Barakah file") {
  await page.getByRole("button", { name: "Export everything" }).click();
  const dialog = page.locator("dialog.secure-share");
  await accessible(page, "dialog.secure-share");
  await expect(dialog.getByRole("radio", { name: /Locked Excel/ })).toBeChecked();
  await dialog.getByRole("radio", { name: new RegExp(kind) }).check();
  await dialog.getByLabel("Password for this file").fill("short");
  await dialog.getByRole("button", { name: "Export" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Use at least 10 characters.");
  await dialog.getByLabel("Password for this file").fill(PASSWORD);
  await dialog.getByLabel("The same password again").fill("something else");
  await dialog.getByRole("button", { name: "Export" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("The two passwords are different.");
  await dialog.getByLabel("The same password again").fill(PASSWORD);
  const [download] = await Promise.all([page.waitForEvent("download"), dialog.getByRole("button", { name: "Export" }).click()]);
  await expect(dialog).toHaveCount(0);
  return { path: await download.path(), name: download.suggestedFilename() };
}

signedIn("a backup is locked, and only its password brings it back", async ({ page }) => {
  await openApp(page);
  await openPlace(page, "settings/backup");
  const { path, name } = await save(page);
  expect(name).toMatch(/^Barakah backup \d{4}-\d\d-\d\d\.json$/);
  const text = await readFile(path, "utf8");
  expect(Object.keys(JSON.parse(text)).sort()).toEqual(["data", "format", "salt"]);
  for (const word of ["Mutual fund", "years", "Salary"]) expect(text).not.toContain(word);

  const file = { name, mimeType: "application/json", buffer: Buffer.from(text) };
  const saved = [];
  await page.route("**/api/ledger", async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    saved.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true, updatedAt: new Date().toISOString() } });
  });
  await page.locator('[data-action="restore"]').setInputFiles(file);
  const dialog = page.locator("dialog.secure-share");
  await dialog.getByLabel("Password for this file").fill("not the password");
  await dialog.getByRole("button", { name: "Open" }).click();
  await expect(dialog.getByRole("alert")).toContainText("does not open this backup");
  await dialog.getByLabel("Password for this file").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Open" }).click();
  await expect(dialog.getByText("Family", { exact: true })).toBeVisible();
  await expect(dialog.getByText("2024, 2025, 2026", { exact: false })).toBeVisible();
  await accessible(page, "dialog.secure-share");
  expect(saved).toHaveLength(0);
  const box = dialog.locator('[name="ledger"]');
  if (!(await box.isChecked())) await box.check();
  await dialog.getByRole("button", { name: "Replace" }).click();
  // Asked once more, since what is there now goes.
  await page.getByRole("alertdialog").getByRole("button", { name: "Replace" }).click();
  await expect(dialog).toHaveCount(0);
  await expectFamilyYears(page, saved.at(-1).ledger);
  await expectNoSidewaysScroll(page);
});

signedIn("everything goes out as a locked Excel file, and comes back in by ticks", async ({ page }) => {
  const { freshBook } = await import("../src/daily/book.js");
  const book = freshBook();
  book.wallets.push({ id: "w1", name: "Cash", currency: "USD", opening: 0, kind: "spending", inNetWorth: true, archived: false, color: "#145C5F", icon: "cash" });
  book.entries.push({ id: "e1", date: "2026-12-01", type: "expense", amount: 12.5, wallet: "w1", category: book.categories[0].id, note: "Bread" });
  const dailySaved = [];
  let current = book;
  await page.route("**/api/daily**", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { ok: true, book: dailySaved.at(-1) ?? current, updatedAt: "2026-12-01T00:00:00.000Z" } });
    if (route.request().method() !== "PUT") return route.continue();
    dailySaved.push(route.request().postDataJSON().book);
    return route.fulfill({ json: { ok: true, updatedAt: new Date().toISOString() } });
  });
  await openApp(page);
  await openPlace(page, "settings/backup");
  const { path, name } = await save(page, "Locked Excel");
  expect(name).toMatch(/^Barakah locked \d{4}-\d\d-\d\d\.xlsx$/);
  const bytes = await readFile(path);
  expect([...bytes.subarray(0, 4)]).toEqual([0xd0, 0xcf, 0x11, 0xe0]);
  for (const word of ["Mutual fund", "Salary", "Barakah data"]) expect(bytes.includes(Buffer.from(word))).toBe(false);

  const saved = [];
  await page.route("**/api/ledger", async (route) => {
    if (route.request().method() !== "PUT") return route.continue();
    saved.push(route.request().postDataJSON());
    return route.fulfill({ json: { ok: true, updatedAt: new Date().toISOString() } });
  });
  await page.locator('[data-action="restore"]').setInputFiles({ name, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: bytes });
  const dialog = page.locator("dialog.secure-share");
  await dialog.getByLabel("Password for this file").fill("not the password");
  await dialog.getByRole("button", { name: "Open" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("That password is not right for this file.");
  await dialog.getByLabel("Password for this file").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Open" }).click();
  await expect(dialog.getByRole("checkbox", { name: /2026/ })).not.toBeChecked();
  await expect(dialog.getByText("Already here", { exact: false }).first()).toBeVisible();
  await expect(dialog.getByRole("radio", { name: "Leave it as it is" })).toBeChecked();
  await accessible(page, "dialog.secure-share");
  // Nothing is ticked yet, so there is nothing to bring in.
  await expect(dialog.getByRole("button", { name: "Bring in" })).toBeDisabled();
  expect(saved).toHaveLength(0);
  await dialog.getByRole("checkbox", { name: /2026/ }).check();
  await dialog.getByRole("radio", { name: /Add the file's transactions/ }).check();
  // The tick boxes are small, and their words fit beside them.
  expect(await dialog.locator("input[type=checkbox]:visible").evaluateAll((all) => Math.max(...all.map((x) => x.offsetWidth)))).toBeLessThan(30);
  await dialog.getByRole("button", { name: "Bring in" }).click();
  // 2026 is here already, so it asks once more. Cancel changes nothing.
  const ask = page.getByRole("alertdialog");
  await expect(ask).toContainText("2026 will be replaced for the whole household.");
  await ask.getByRole("button", { name: "Cancel" }).click();
  expect(saved).toHaveLength(0);
  await dialog.getByRole("button", { name: "Bring in" }).click();
  await ask.getByRole("button", { name: "Replace" }).click();
  await expect(dialog).toHaveCount(0);
  // The one transaction is already in Daily, so nothing is added twice.
  await expect(page.getByText("Daily already had every transaction, 1 year brought in")).toBeVisible();
  expect(dailySaved).toHaveLength(0);

  // Into a Daily that does not have it yet, the transaction and its wallet come in.
  current = { ...book, wallets: [], entries: [] };
  await page.locator('[data-action="restore"]').setInputFiles({ name, mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: bytes });
  await dialog.getByLabel("Password for this file").fill(PASSWORD);
  await dialog.getByRole("button", { name: "Open" }).click();
  await dialog.getByRole("radio", { name: /Add the file's transactions/ }).check();
  await dialog.getByRole("button", { name: "Bring in" }).click();
  await expect(page.getByText("1 Daily transaction added")).toBeVisible();
  expect(dailySaved.at(-1).entries.map((x) => [x.date, x.amount, x.note])).toEqual([["2026-12-01", 12.5, "Bread"]]);
  expect(dailySaved.at(-1).wallets.map((x) => x.name)).toEqual(["Cash"]);
  await expectFamilyYears(page, saved.at(-1).ledger);
  await expectNoSidewaysScroll(page);
});

signedIn("an Excel file from elsewhere opens in Daily's import", async ({ page }) => {
  const { makeWorkbook } = await import("../src/workbook.js");
  await openApp(page);
  await openPlace(page, "settings/backup");
  const book = Buffer.from(makeWorkbook([["Sheet1", [["Date", "Amount", "Note"], ["2026-12-01", -12.5, "Bread"]]]]));
  await page.locator('[data-action="restore"]').setInputFiles({ name: "bank.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer: book });
  const sheet = page.locator("dialog.daily-sheet");
  await expect(sheet.getByRole("heading", { name: "bank.csv" })).toBeVisible();
  await expect(sheet.getByText("Will be added")).toBeVisible();
});

signedIn("a file that is not a backup changes nothing", async ({ page }) => {
  // The household's people arrive while the file picker is open, which redraws the page.
  let arrive;
  const wait = new Promise((resolve) => (arrive = resolve));
  await page.route("**/api/members", async (route) => {
    await wait;
    await route.continue();
  });
  await openApp(page);
  await openPlace(page, "settings/backup");
  const [picker] = await Promise.all([page.waitForEvent("filechooser"), page.locator('[data-action="restore"]').click()]);
  // The page waits while a field of it has the focus.
  await page.evaluate(() => document.activeElement.blur());
  const before = await page.locator(".s-page").elementHandle();
  arrive();
  await expect.poll(() => before.evaluate((el) => el.isConnected)).toBe(false);
  await picker.setFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from('{"hello":1}') });
  const dialog = page.locator("dialog.secure-share");
  await expect(dialog.getByRole("alert")).toHaveText("That file is not a Barakah backup.");
  await expect(dialog.getByRole("button", { name: "Replace" })).toHaveCount(0);
});

signedIn("the owner makes a recovery key, shown once", async ({ page }) => {
  await openApp(page);
  await page.route("**/api/owner/recovery", async (route) => {
    if (route.request().method() === "GET") return route.fulfill({ json: { ok: true, locked: false, ready: false, createdAt: null } });
    const body = route.request().postDataJSON();
    return body.password === OWNER.password
      ? route.fulfill({ json: { ok: true, code: "ABCD-EFGH-JKLM-NPQR", ready: true, createdAt: "2026-12-21T08:00:00.000Z" } })
      : route.fulfill({ status: 401, json: { error: "Incorrect password" } });
  });
  await openPlace(page, "settings/recovery");
  const card = page.locator("[data-recovery]");
  await expect(card.getByText("Not made yet", { exact: false })).toBeVisible();
  await accessible(page, "[data-recovery]");
  await card.getByRole("button", { name: "Make the key" }).click();
  const dialog = page.locator("dialog.secure-share");
  await dialog.getByLabel("Your password").fill("wrong");
  await dialog.getByRole("button", { name: "Make the key" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Incorrect password");
  await dialog.getByLabel("Your password").fill(OWNER.password);
  await dialog.getByRole("button", { name: "Make the key" }).click();
  await expect(dialog.getByText("ABCD-EFGH-JKLM-NPQR")).toBeVisible();
  await accessible(page, "dialog.secure-share");
  await page.keyboard.press("Escape");
  await expect(dialog.getByText("ABCD-EFGH-JKLM-NPQR")).toBeVisible();
  await dialog.getByRole("button", { name: "I saved it" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(card.getByText("Made Dec 2", { exact: false })).toBeVisible();
  expect(await page.content()).not.toContain("ABCD-EFGH");
});

signedIn("locked data asks the owner for the recovery key, then opens", async ({ page }) => {
  let locked = true;
  await page.route("**/api/ledger", (route) => (locked ? route.fulfill({ status: 503, json: { error: "locked", code: "data_locked" } }) : route.continue()));
  await page.route("**/api/owner/recovery", async (route) => {
    if (route.request().postDataJSON()?.code !== "GOOD-KEY") return route.fulfill({ status: 400, json: { error: "That is not this household's recovery key. Check it for typing mistakes." } });
    locked = false;
    return route.fulfill({ json: { ok: true } });
  });
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Your data is locked, and safe" })).toBeVisible();
  await accessible(page, ".shared-page");
  await expectNoSidewaysScroll(page);
  await page.getByLabel("Recovery key").fill("BAD");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByRole("alert")).toContainText("not this household's recovery key");
  await page.getByLabel("Recovery key").fill("GOOD-KEY");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.locator(".app-bar")).toBeVisible();
});
