import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { OWNER } from "./household.js";
import { expect, openApp, openTab, signedIn } from "./fixtures.js";
import { BASE_URL } from "../playwright.config.js";

/**
 * Bringing a file into Daily, and receipts on a transaction, with made-up files written here.
 * Every project shares one Daily, so each test keeps to names of its own and takes out what it added.
 */
signedIn.setTimeout(60_000);
signedIn.use({ actionTimeout: 8_000 });
const own = (word) => `${word} ${randomUUID().slice(0, 6)}`;
const place = (page, name) => openTab(page, `daily/${name.toLowerCase()}`);
const dollars = (cents) => (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });

signedIn.beforeEach(async ({ page }) => {
  // Nothing from a file may ever run: a script that did would open this.
  page.on("dialog", (dialog) => { throw new Error(`A dialog opened: ${dialog.message()}`); });
  await openApp(page);
  await openTab(page, "daily");
  await expect(page.locator(".d-hero")).toBeVisible();
});

const openImport = async (page) => {
  await place(page, "Tools");
  await page.locator('.daily [data-d="import"]').first().click();
  await expect(page.getByRole("dialog", { name: "Import" })).toBeVisible();
};
const choose = (page, name, buffer) => page.getByRole("dialog", { name: "Import" }).locator('[type="file"]').setInputFiles({ name, mimeType: "text/csv", buffer: Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer) });
const myBook = (page) => page.evaluate(async () => (await (await fetch("./api/daily", { credentials: "same-origin", cache: "no-store" })).json()).book);

signedIn("a file's rows arrive once, the wallet holds the file's own sum, and removing the import takes exactly them out", async ({ page }) => {
  const [wallet, category, mark, name] = [own("Imported bank"), own("Kind"), randomUUID().slice(0, 8), `${own("made-up")}.csv`];
  const nasty = ['=HYPERLINK("http://evil.test","x")', "+cmd", "@SUM(1+1)", "<script>window.ranFromFile=1</script>", '<img src=x onerror="window.ranFromFile=1">'];
  const quote = (text) => `"${text.replaceAll('"', '""')}"`;
  const lines = ["Date,Type,Amount,Currency,Category,Wallet,Note", `2026-03-01,Income,5000.00,USD,${category},${wallet},pay ${mark}`];
  let balance = 500_000;
  for (let i = 0; i < 30; i++) {
    const cents = ((i * 7919) % 9_999) + 1;
    balance -= cents;
    lines.push(`2026-03-${String(1 + (i % 28)).padStart(2, "0")},Expense,-${(cents / 100).toFixed(2)},USD,${category},${wallet},${quote(`${nasty[i % nasty.length]} ${mark} ${i}`)}`);
  }
  // Left out, each with its line: not an amount, a day that does not exist, and no amount at all.
  lines.push(`2026-03-02,Expense,1e12,USD,${category},${wallet},bad ${mark}`, `2026-02-30,Expense,5,USD,${category},${wallet},bad ${mark}`, `2026-03-03,Expense,1.2.3,USD,${category},${wallet},bad ${mark}`);
  const csv = `${lines.join("\n")}\n`;
  const form = page.getByRole("dialog", { name: "Import" });

  await openImport(page);
  await choose(page, name, csv);
  await expect(form.locator(".d-pair", { hasText: "Will be added" })).toContainText("31");
  await expect(form).toContainText("3 left out");
  await form.locator("summary", { hasText: "left out" }).click();
  for (const line of ['Row 33. Amount: "1e12" is not an amount', 'Row 34. Date: "2026-02-30" is not a day', 'Row 35. Amount: "1.2.3" is not an amount']) await expect(form).toContainText(line);
  await form.locator('[type="submit"]').click();
  await expect(form).toHaveCount(0);

  // The wallet shows the file's sum to the cent.
  await place(page, "Wallets");
  const row = page.locator(".d-body .d-row", { hasText: wallet });
  await expect(row.locator(".d-amount")).toHaveText(dollars(balance));
  // Text from the file is shown as the words it is.
  await row.click();
  await expect(page.locator(".d-body")).toContainText(`<script>window.ranFromFile=1</script> ${mark}`);
  await expect(page.locator(".d-body")).toContainText(`=HYPERLINK("http://evil.test","x") ${mark}`);
  expect(await page.evaluate(() => window.ranFromFile)).toBeUndefined();
  expect(await page.locator(".d-body script, .d-body img[src='x']").count()).toBe(0);

  // The same file again adds nothing.
  await page.locator(".d-back").click();
  await openImport(page);
  await choose(page, name, csv);
  await expect(form.locator(".d-pair", { hasText: "Already here" })).toContainText("31");
  await expect(form.locator(".d-pair", { hasText: "Will be added" })).toContainText("0");
  await expect(form.locator('[type="submit"]')).toBeDisabled();
  await form.getByRole("button", { name: "Cancel" }).click();
  const withIt = await myBook(page);
  expect(withIt.entries.filter((e) => e.note.includes(mark))).toHaveLength(31);

  // Removing the import: its 31 rows, its wallet and its category go; nothing else does.
  const others = withIt.entries.filter((e) => !e.note.includes(mark)).map((e) => e.id);
  await openImport(page);
  await form.getByRole("button", { name: `Remove ${name}` }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Remove" }).click();
  const prove = page.locator("form.d-ask");
  await prove.locator('[name="password"]').fill(OWNER.password);
  await prove.locator('[type="submit"]').click();
  await expect(form.getByRole("button", { name: `Remove ${name}` })).toHaveCount(0);
  await expect.poll(async () => (await myBook(page)).entries.filter((e) => e.note.includes(mark)).length).toBe(0);
  const after = await myBook(page);
  expect(after.wallets.some((w) => w.name === wallet)).toBe(false);
  expect(after.categories.some((c) => c.name === category)).toBe(false);
  const left = new Set(after.entries.map((e) => e.id));
  // Other tests add to this Daily meanwhile; none of what was there may be gone.
  expect(others.filter((id) => !left.has(id) && !withIt.entries.find((e) => e.id === id)?.imp)).toEqual([]);
});

signedIn("files that are not a table say so, other encodings are read, and 5,000 rows are counted quickly", async ({ page }) => {
  const form = page.getByRole("dialog", { name: "Import" });
  await openImport(page);
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  const none = "no table of transactions";
  for (const [name, bytes, words] of [["empty.csv", "", none], ["photo-renamed.csv", png, "A photo is for looking at only"], ["names-only.csv", "Date,Amount,Note\n", none], ["words.csv", "nothing here but words\n", none]]) {
    await choose(page, name, bytes);
    await expect(form.locator(".d-problem:visible"), name).toContainText(words);
    await expect(form.locator('[type="submit"]')).toBeDisabled();
  }
  // Names Barakah does not know: nothing is added until the columns are chosen by hand.
  await choose(page, "other-names.csv", "Quando,Quanto,Cosa\n2026-03-02,-42.50,Libri\n");
  await expect(form.locator(".d-pair", { hasText: "Will be added" })).toContainText("0");
  await expect(form.locator('[type="submit"]')).toBeDisabled();
  await form.locator('[name="column-date"]').selectOption({ label: "Quando" });
  await form.locator('[name="column-amount"]').selectOption({ label: "Quanto" });
  await expect(form.locator(".d-pair", { hasText: "Will be added" })).toContainText("1");
  await form.getByRole("button", { name: "Cancel" }).click();

  // Excel's "Unicode text": UTF-16 with tabs, here without its mark at the start.
  await openImport(page);
  await choose(page, "unicode.txt", Buffer.from("Date\tAmount\tNote\n2026-03-02\t-42.50\tCafé ₹\n", "utf16le"));
  await expect(form.locator(".d-pair", { hasText: "Will be added" })).toContainText("1");
  await expect(form).toContainText("Café ₹");
  await form.getByRole("button", { name: "Cancel" }).click();

  // Only counted here: importing this many into the Daily every project shares would fill it.
  const lines = ["Date,Type,Amount,Currency,Category,Wallet,Note"];
  for (let i = 0; i < 5000; i++) lines.push(`2026-${String(1 + (i % 12)).padStart(2, "0")}-${String(1 + (i % 28)).padStart(2, "0")},Expense,-${(((i * 37) % 9999) / 100 + 0.01).toFixed(2)},USD,Kind ${i % 40},Big ${i % 5},row ${i}`);
  await openImport(page);
  const began = Date.now();
  await choose(page, "five-thousand.csv", `${lines.join("\n")}\n`);
  await expect(form.locator(".d-pair", { hasText: "Will be added" })).toContainText("5000", { timeout: 20_000 });
  // The page still answers: a choice is taken and the count drawn again.
  await form.locator('[name="column-note"]').selectOption({ label: "Not in the file" });
  await expect(form.locator('[name="column-note"]')).toHaveValue("");
  await expect(form.locator(".d-pair", { hasText: "Will be added" })).toContainText("5000", { timeout: 20_000 });
  expect(Date.now() - began, "reading and counting 5,000 rows twice").toBeLessThan(30_000);
  await form.getByRole("button", { name: "Cancel" }).click();
});

signedIn("a receipt is added, opened and deleted, and only real photos or PDFs are kept", async ({ page }) => {
  const [wallet, note] = [own("Receipt bank"), own("Gift")];
  const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==", "base64");
  await place(page, "Wallets");
  await page.locator('.daily [data-d="wallet-new"]').first().click();
  const form = page.getByRole("dialog");
  await form.locator('[name="name"]').fill(wallet);
  await form.locator('[type="submit"]').click();
  await expect(form).toHaveCount(0);
  await place(page, "Overview");
  await page.getByRole("button", { name: "Add a transaction" }).click();
  await form.getByLabel(/^Amount in/).fill("25");
  await form.locator('.d-pick[data-go="wallet"]').click();
  await page.getByRole("dialog", { name: "Wallet" }).locator('.d-chip[data-go="pick"]', { hasText: wallet }).first().click();
  await form.getByLabel("Note").fill(note);
  await form.locator('[type="submit"]').click();
  await expect(form).toHaveCount(0);
  await page.locator('.d-segments [data-v="list"]').click();
  await page.locator(".d-day .d-row", { hasText: note }).click();

  const part = form.locator(".d-receipts");
  const send = (name, mimeType, buffer) => part.locator('[name="receipt-file"]').setInputFiles({ name, mimeType, buffer });
  await expect(part.locator(".d-receipt-add")).toBeVisible();
  // The server looks at the bytes: a name or type that says "photo" is not enough.
  for (const [name, type, bytes] of [
    ["words.png", "image/png", Buffer.from("only words, no picture")],
    ["drawing.svg", "image/svg+xml", Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="window.ranFromFile=1"><script>window.ranFromFile=1</script></svg>')],
    ["page.jpg", "image/jpeg", Buffer.from("<!doctype html><script>window.ranFromFile=1</script>")],
  ]) {
    await send(name, type, bytes);
    await expect(part.getByRole("status"), name).toContainText("Choose a photo (JPEG, PNG or WebP) or a PDF.");
    await expect(part.locator(".d-receipt")).toHaveCount(0);
  }
  // A PDF over the limit is refused before it is sent; nothing over 1.4 MB reaches the server from here.
  await send("big.pdf", "application/pdf", Buffer.concat([Buffer.from("%PDF-1.7\n"), Buffer.alloc(1_500_000)]));
  await expect(part.getByRole("status")).toContainText("over 1.4 MB");
  await expect(part.locator(".d-receipt")).toHaveCount(0);

  await send("Made-up receipt.png", "image/png", png);
  await expect(part.getByRole("status")).toContainText("Receipt added.");
  const row = part.locator(".d-receipt");
  await expect(row).toHaveCount(1);
  const id = await row.locator('[data-go="receipt-open"]').getAttribute("data-id");

  // It opens inside the app, as a picture made from data.
  await row.locator('[data-go="receipt-open"]').click();
  const viewer = page.locator(".d-receipt-view");
  await expect(viewer.locator("img")).toHaveAttribute("src", /^blob:/);
  await expect.poll(() => viewer.locator("img").evaluate((img) => img.naturalWidth)).toBe(1);
  await viewer.locator("[data-share-cancel]").click();

  // Its address, without a sign-in, gives nothing.
  const stranger = await request.newContext({ baseURL: BASE_URL, storageState: { cookies: [], origins: [] } });
  expect((await stranger.storageState()).cookies).toEqual([]);
  for (const path of [`/api/receipts?id=${id}`, "/api/receipts"]) {
    const answer = await stranger.get(path);
    expect(answer.status(), path).toBe(401);
    expect(await answer.text()).not.toContain("iVBOR");
  }
  await stranger.dispose();
  const mine = await page.evaluate(async (which) => (await fetch(`./api/receipts?id=${which}`, { credentials: "same-origin" })).json(), id);
  expect(Buffer.from(mine.data, "base64").equals(png)).toBe(true);

  // Deleted for good.
  await row.locator('[data-go="receipt-remove"]').click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(part.getByRole("status")).toContainText("Receipt deleted.");
  await expect(row).toHaveCount(0);
  expect(await page.evaluate(async (which) => (await fetch(`./api/receipts?id=${which}`, { credentials: "same-origin" })).status, id)).toBe(404);
  expect(await page.evaluate(() => window.ranFromFile)).toBeUndefined();
  // Leave the shared Daily without this test's transaction.
  await form.getByRole("button", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(form).toHaveCount(0);
});
