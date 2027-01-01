import { readFileSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { expect, expectNoSidewaysScroll, makeReport, noShareSheet, openApp, signedIn, test } from "./fixtures.js";
import { first, makePdf } from "./pdfMake.js";
import { makeWorkbook, XLSX } from "../src/workbook.js";
import { lockFile, shareLink } from "../src/share/crypto.js";
import { BASE_URL } from "../playwright.config.js";

const PDF = "application/pdf";
const GOOGLE_APP = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/380.0.1 Mobile/15E148 Safari/604.1";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const made = (name) => new Uint8Array(readFileSync(new URL(`./files/${name}`, import.meta.url)));
const bytes = (text) => new TextEncoder().encode(text);
const CSV = { name: "Year 2026.csv", type: "text/csv", data: bytes("What,Amount\nSalary,2400\n\"Rent, flat\",900") };

/** Opens a made-up shared file as the other person does. The server's part is stood in for; the lock is the real one. */
async function open(page, { name, type, data }, theme = "light") {
  const locked = await lockFile({ name, type, data });
  await page.addInitScript((t) => location.protocol !== "about:" && localStorage.setItem("family-ledger-theme", t), theme);
  await page.route("**/api/share", (route) => route.fulfill({
    json: route.request().postDataJSON().action === "open" ? { ok: true, body: locked.body, salt: locked.salt, hasPassword: false } : { ok: true, message: "We sent a code." },
  }));
  const link = shareLink(BASE_URL, locked);
  // A second link in the same tab makes the app load again: start from nothing, so typing never races that.
  // Error and speed reports are answered here, so a test never reaches the real service.
  await page.route(/\.ingest\.us\.sentry\.io\//, (route) => route.fulfill({ status: 200, headers: { "access-control-allow-origin": "*" }, body: "{}" }));
  await page.goto("about:blank");
  await page.goto(link);
  await page.getByLabel("Email").fill("friend@test.example");
  await page.getByRole("button", { name: "Send me a code" }).click();
  await page.getByLabel("6-digit code").fill("123456");
  await page.getByRole("button", { name: "Open the file" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page.getByText("Only on this device. Closing this page removes it.")).toBeVisible();
  return { link, locked };
}

const canvases = (page) => page.locator(".pdf-page canvas");
/** How many different colours a page shows: a blank one has a single colour. */
const colours = (page, at = 0) => canvases(page).nth(at).evaluate((canvas) => {
  const { data } = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height);
  const seen = new Set();
  for (let i = 0; i < data.length; i += 4 * 97) seen.add((data[i] << 16) | (data[i + 1] << 8) | data[i + 2]);
  return seen.size;
});
const accessible = async (page) => {
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} ${n.any[0]?.message || ""}`))).toEqual([]);
};

for (const theme of ["light", "dark"]) {
  test(`a PDF from the iPhone is drawn, page by page, in ${theme}`, async ({ page }, info) => {
    await open(page, { name: "Barakah Daily 2026.pdf", type: PDF, data: made("iphone-daily.pdf") }, theme);
    await expect(canvases(page).first()).toBeVisible();
    expect(await colours(page)).toBeGreaterThan(5);
    await expect(page.locator("[data-pdf-count]")).toHaveText("Page 1 of 13");
    // Sharp: as many dots as the screen has, and as wide as the page allows.
    const sharp = await canvases(page).first().evaluate((c) => c.width / c.clientWidth / Math.min(devicePixelRatio, 3));
    expect(sharp).toBeGreaterThan(0.95);
    await expect(page.locator(".pdf-page").first()).toContainText("Barakah Daily");
    await expectNoSidewaysScroll(page);
    await accessible(page);
    // One row, also on a phone, so the file keeps the screen.
    expect((await page.locator(".shared-bar").boundingBox()).height).toBeLessThan(75);
    await page.screenshot({ path: info.outputPath("top.png") });
    await page.locator(".pdf-page").nth(6).evaluate((x) => x.scrollIntoView({ behavior: "instant" }));
    await expect(page.locator("[data-pdf-count]")).toHaveText("Page 7 of 13");
    await expect(page.locator(".pdf-page").nth(6).locator("canvas")).toBeVisible();
    await expect(page.getByRole("button", { name: "Save", exact: true })).toBeInViewport();
    await page.screenshot({ path: info.outputPath("middle.png") });
    await page.getByRole("heading", { name: "Do you want to save this file?" }).scrollIntoViewIfNeeded();
    await expect(page.getByRole("button", { name: "Save the file" })).toBeVisible();
    await page.screenshot({ path: info.outputPath("end.png") });
  });
}

test("a long PDF keeps only the pages near the screen", async ({ page }) => {
  await open(page, { name: "Long.pdf", type: PDF, data: makePdf({ pages: 300 }) });
  await expect(page.locator("[data-pdf-count]")).toHaveText("Page 1 of 300");
  for (const n of [40, 150, 299]) {
    const at = page.locator(".pdf-page").nth(n);
    await at.evaluate((x) => x.scrollIntoView({ behavior: "instant" }));
    await expect(at.locator("canvas")).toBeVisible();
    await expect(at).toContainText(`Made-up page ${n + 1}`);
    await expect.poll(() => canvases(page).count()).toBeLessThan(9);
  }
});

test("a landscape PDF fits the width, and zoom works by button and keyboard", async ({ page }) => {
  await open(page, { name: "Wide.pdf", type: PDF, data: makePdf({ pages: 3, size: [842, 595] }) });
  const box = page.locator(".pdf-page").first();
  await expect(canvases(page).first()).toBeVisible();
  const width = async () => (await box.boundingBox()).width;
  const fitted = await width();
  expect(fitted).toBeLessThanOrEqual(page.viewportSize().width);
  expect((await box.boundingBox()).height / fitted).toBeCloseTo(595 / 842, 1);
  await page.getByRole("button", { name: "Zoom in" }).click();
  expect((await width()) / fitted).toBeCloseTo(1.25, 1);
  await page.getByRole("region", { name: "Wide.pdf, 3 pages" }).focus();
  await page.keyboard.press("+");
  await expect(page.locator('[data-zoom="fit"]')).toHaveText("150%");
  // Drawn again for the new size, so it stays sharp.
  await expect.poll(() => canvases(page).first().evaluate((c) => c.width / c.clientWidth / Math.min(devicePixelRatio, 3))).toBeGreaterThan(0.95);
  await expectNoSidewaysScroll(page);
  await page.keyboard.press("-");
  await page.keyboard.press("0");
  expect(await width()).toBeCloseTo(fitted, 0);
});

test("two fingers zoom the pages", async ({ page, browserName, hasTouch }) => {
  test.skip(browserName !== "chromium" || !hasTouch, "Playwright can send two fingers only to Chromium with touch");
  await open(page, { name: "Pinch.pdf", type: PDF, data: makePdf({ pages: 2 }) });
  await expect(canvases(page).first()).toBeVisible();
  const { x, y, width } = await page.locator(".pdf-page").first().boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const [cx, cy] = [x + width / 2, y + 120];
  const fingers = (apart) => [{ x: cx - apart, y: cy, id: 0 }, { x: cx + apart, y: cy, id: 1 }];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: fingers(40) });
  for (const apart of [50, 60, 70, 80]) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: fingers(apart) });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect(page.locator('[data-zoom="fit"]')).toHaveText("200%");
});

test("a broken PDF says so and can still be saved", async ({ page }) => {
  await open(page, { name: "Broken.pdf", type: PDF, data: bytes("%PDF-1.7\nnothing useful") });
  await expect(page.getByText("This PDF is damaged, so it cannot be shown. Ask for it to be sent again.")).toBeVisible();
  await expect(page.getByText("Broken.pdf, 1 KB")).toBeVisible();
  await expect(page.locator(".shared-view canvas")).toHaveCount(0);
  await accessible(page);
});

test("a PDF with its own password asks for it here", async ({ page }) => {
  await open(page, { name: "Locked.pdf", type: PDF, data: made("iphone-password.pdf") });
  const sent = [];
  page.on("request", (r) => sent.push(r.url() + (r.postData() || "")));
  const password = page.getByLabel("Password for this PDF");
  await password.fill("wrong");
  await page.getByRole("button", { name: "Show the PDF" }).click();
  await expect(page.getByRole("alert")).toHaveText("That password does not open this PDF.");
  await accessible(page);
  await password.fill("amber kite");
  await password.press("Enter");
  await expect(canvases(page).first()).toBeVisible();
  expect(await colours(page)).toBeGreaterThan(5);
  expect(sent.join("\n")).not.toMatch(/amber|kite|wrong/);
});

test("a script, a link and a form inside a PDF do nothing", async ({ page, context }) => {
  const n = first(1);
  const data = makePdf({
    extra: `/OpenAction << /S /JavaScript /JS (app.alert\\("ran"\\); this.submitForm\\("https://evil.example/"\\)) >> /AcroForm << /Fields [${n + 1} 0 R] >>`,
    pageExtra: `/Annots [${n} 0 R ${n + 1} 0 R]`,
    objects: [
      "<< /Type /Annot /Subtype /Link /Rect [0 0 595 842] /A << /S /URI /URI (https://evil.example/) >> >>",
      "<< /Type /Annot /Subtype /Widget /FT /Tx /T (name) /V (Made up) /Rect [60 400 300 430] >>",
    ],
  });
  const [asked, opened, dialogs] = [[], [], []];
  context.on("page", (x) => opened.push(x.url()));
  page.on("dialog", (x) => dialogs.push(x.message()) && x.dismiss());
  await open(page, { name: "Tricky.pdf", type: PDF, data });
  await expect(canvases(page).first()).toBeVisible();
  // The app's own speed report may leave at any moment. It has nothing to do with the PDF.
  page.on("request", (r) => /\.ingest\.us\.sentry\.io$/.test(new URL(r.url()).hostname) || asked.push(r.url()));
  const at = page.url();
  await canvases(page).first().click({ position: { x: 100, y: 200 } });
  await page.waitForTimeout(500);
  expect({ asked, opened, dialogs }).toEqual({ asked: [], opened: [], dialogs: [] });
  expect(page.url()).toBe(at);
  await expect(page.locator(".shared-view").locator("a, input, textarea")).toHaveCount(0);
});

test("when the PDF part does not load, it says so and tries again", async ({ page }) => {
  let cut = true;
  await page.route(/assets\/pdf\.worker-.*\.js/, (route) => (cut ? route.abort() : route.continue()));
  await open(page, { name: "Later.pdf", type: PDF, data: makePdf() });
  await expect(page.getByText("This file could not be shown. Check your connection and try again")).toBeVisible();
  cut = false;
  await page.getByRole("button", { name: "Try again" }).click();
  await expect(canvases(page).first()).toBeVisible();
});

test("an Excel file shows its sheets, values only", async ({ page }, info) => {
  const data = makeWorkbook([["Summary", [["What", "Amount ($)"], ["Salary", 2400.5], ["<img src=x onerror=alert(1)>", 0.1 + 0.2], ["=1+1", 2]]], ["India", [["City"], ["Pune"]]], ["Long list", Array.from({ length: 700 }, (_, i) => [`Row ${i + 1}`, i])], ["Barakah data", [["{}"]]]]);
  await open(page, { name: "Barakah 2026.xlsx", type: XLSX, data });
  const table = page.locator(".shared-table");
  await expect(table.getByText("2400.5")).toBeVisible();
  await expect(table.getByText("<img src=x onerror=alert(1)>")).toBeVisible();
  await expect(table.getByText("=1+1")).toBeVisible();
  await expect(table.getByText("0.3", { exact: true })).toBeVisible();
  await expect(table.locator("img")).toHaveCount(0);
  await accessible(page);
  await page.screenshot({ path: info.outputPath("excel.png") });
  const sheet = page.getByLabel("Sheet");
  await sheet.selectOption("India");
  await expect(table.getByText("Pune")).toBeVisible();
  await sheet.selectOption("Long list");
  await expect(table.locator("tr")).toHaveCount(300);
  await page.getByRole("button", { name: "Show more rows" }).click();
  await page.getByRole("button", { name: "Show more rows" }).click();
  await expect(table.locator("tr")).toHaveCount(700);
  await expect(page.getByRole("button", { name: "Show more rows" })).toBeHidden();
  await sheet.selectOption("Barakah data");
  await expect(page.getByText("This sheet is not for reading.")).toBeVisible();
  await expectNoSidewaysScroll(page);
});

const PICTURE = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
test("tables, pictures and web reports show", async ({ page }) => {
  await open(page, CSV);
  await expect(page.locator(".shared-table").getByText("Rent, flat")).toBeVisible();
  await open(page, { name: "Card.png", type: "image/png", data: new Uint8Array(PICTURE) });
  await expect(page.getByRole("img", { name: "Card.png" })).toBeVisible();
  await open(page, { name: "Report.html", type: "text/html", data: bytes("<!doctype html><html><head><style>h1{color:#145c5f}</style></head><body><h1>Made-up report</h1><script>parent.ran = true</script></body></html>") });
  await expect(page.frameLocator(".shared-view iframe").getByText("Made-up report")).toBeVisible();
  expect(await page.evaluate(() => window.ran)).toBeUndefined();
  await expect(page.getByRole("button", { name: "Print or save as PDF" })).toHaveCount(2);
});

test("a file that cannot be shown says so, with its name and size", async ({ page }) => {
  await open(page, { name: "Old.xls", type: "application/vnd.ms-excel", data: new Uint8Array(24_000) });
  await expect(page.getByText("Old.xls, 24 KB")).toBeVisible();
  await expect(page.getByText("Barakah cannot show this kind of file. Save it, then open it on your device.")).toBeVisible();
  await open(page, { name: "Bad.png", type: "image/png", data: bytes("not a picture") });
  await expect(page.getByText("This picture is damaged, so it cannot be shown.")).toBeVisible();
  await open(page, { name: "Bad.xlsx", type: XLSX, data: bytes("not a workbook") });
  await expect(page.getByText("This Excel file cannot be shown here.")).toBeVisible();
});

test("the largest file allowed, 3 MB, opens and saves whole", async ({ page }) => {
  await noShareSheet(page);
  const small = makePdf({ pages: 2 });
  // Anything after the end of a PDF is not read, so this is a real one of the largest size.
  const data = new Uint8Array(3_000_000).fill(32);
  data.set(small, data.length - small.length);
  const text = Buffer.from(small).toString("latin1");
  const shift = data.length - small.length;
  data.set(Buffer.from(text.replace(/(\d{10}) 00000 n/g, (_, at) => `${String(Number(at) + shift).padStart(10, "0")} 00000 n`).replace(/startxref\n(\d+)/, (_, at) => `startxref\n${Number(at) + shift}`).slice(0, small.length), "latin1"), shift);
  await open(page, { name: "Big.pdf", type: PDF, data });
  await expect(canvases(page).first()).toBeVisible();
  await expect(page.locator("[data-pdf-count]")).toHaveText("Page 1 of 2");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save the file" }).click()]);
  expect(readFileSync(await file.path()).length).toBe(3_000_000);
  await expect(page.getByText("Check your downloads.")).toBeVisible();
});

test("opening, showing and saving send nothing of the file or its key", async ({ page }) => {
  await noShareSheet(page);
  // Speed reports go out for one visit in five. Here, for every one, so they are always looked through.
  await page.addInitScript(() => { Math.random = () => 0.01; });
  const sent = [];
  page.on("request", (r) => sent.push({ method: r.method(), url: r.url(), body: r.postData() || "", headers: JSON.stringify(r.headers()) }));
  const { locked } = await open(page, { name: "Secret name.pdf", type: PDF, data: makePdf({ pages: 2 }) });
  await expect(canvases(page).first()).toBeVisible();
  await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save the file" }).click()]);
  // Long enough for a report to leave.
  await page.waitForTimeout(4000);
  await page.evaluate(() => dispatchEvent(new Event("pagehide")));
  const asked = sent.filter((x) => !x.url.startsWith("blob:"));
  // Error reports may leave too. They are looked through like everything else.
  const ours = asked.filter((x) => new URL(x.url).origin === BASE_URL);
  for (const x of asked) if (!ours.includes(x)) expect(new URL(x.url).hostname).toMatch(/\.ingest\.us\.sentry\.io$/);
  expect(ours.filter((x) => x.method !== "GET").map((x) => JSON.parse(x.body).action)).toEqual(["code", "open"]);
  expect(asked.length, "a report did leave, so this looked at one").toBeGreaterThan(ours.length);
  for (const x of asked) for (const secret of [locked.key, "Secret name", "Secret%20name", "Made-up page", ...(ours.includes(x) ? [] : [locked.token])]) expect(x.url + x.body + x.headers).not.toContain(secret);
  expect(page.url()).toBe(`${BASE_URL}/`);
  const kept = await page.evaluate(async () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, document.cookie, history.state, await indexedDB.databases?.() ?? [], await caches.keys(), document.documentElement.outerHTML]));
  expect(kept).not.toContain(locked.key);
});

test.describe("on an iPhone", () => {
  test.use({ userAgent: IPHONE });
  const sheet = (how) => {
    window.given = [];
    navigator.canShare = ({ files }) => files.length === 1;
    navigator.share = async ({ files }) => {
      // Only a call made straight from the tap is allowed.
      window.given.push({ name: files[0].name, type: files[0].type, size: files[0].size, tapped: navigator.userActivation?.isActive ?? true });
      if (how) throw new DOMException("no", how);
    };
  };

  test("Save opens the share sheet with the file", async ({ page }) => {
    await page.addInitScript(sheet, "");
    await open(page, CSV);
    await page.getByRole("button", { name: "Save", exact: true }).click();
    expect(await page.evaluate(() => window.given)).toEqual([{ name: CSV.name, type: CSV.type, size: CSV.data.length, tapped: true }]);
    await expect(page.locator("[data-shared-said]")).toHaveText("Done. The file is where you sent it.");
  });

  test("closing the sheet shows no error", async ({ page }) => {
    await page.addInitScript(sheet, "AbortError");
    await open(page, CSV);
    await page.getByRole("button", { name: "Save the file" }).click();
    await expect.poll(() => page.evaluate(() => window.given.length)).toBe(1);
    await expect(page.locator("[data-shared-said]")).toHaveText("");
  });

  test("when the sheet fails, it is downloaded", async ({ page }) => {
    await page.addInitScript(sheet, "NotAllowedError");
    await open(page, CSV);
    const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "Save the file" }).click()]);
    // WebKit for Linux writes the space as "_".
    expect(file.suggestedFilename().replace("_", " ")).toBe(CSV.name);
    await expect(page.getByText("Check your downloads.")).toBeVisible();
  });
});

const noSheet = () => {
  navigator.canShare = undefined;
  Object.defineProperty(navigator, "clipboard", { value: { writeText: async (text) => { window.copied = text; } } });
};
test.describe("in an app's own browser that cannot save", () => {
  test.use({ userAgent: GOOGLE_APP });
  test("Save says so, and gives the link back", async ({ page }, info) => {
    await page.addInitScript(noSheet);
    const { link, locked } = await open(page, CSV);
    let downloads = 0;
    page.on("download", () => (downloads += 1));
    await page.getByRole("button", { name: "Save the file" }).click();
    await expect(page.getByText("This app's browser can't save files. Open the link in Safari or Chrome.")).toBeInViewport();
    await expect(page.getByText("Opening it again uses one of the times you are allowed.")).toBeVisible();
    expect(await page.content()).not.toContain(locked.key);
    await accessible(page);
    await page.screenshot({ path: info.outputPath("blocked.png") });
    await page.getByRole("button", { name: "Copy link" }).click();
    await expect(page.getByText("Copied. Paste it in Safari or Chrome.")).toBeVisible();
    expect(await page.evaluate(() => window.copied)).toBe(link);
    expect(page.url()).toBe(`${BASE_URL}/`);
    expect(await page.content()).not.toContain(locked.key);
    expect(downloads).toBe(0);
  });
});

signedIn.describe("the app's own exports, in an app's own browser", () => {
  signedIn.use({ userAgent: GOOGLE_APP });
  signedIn("say when they cannot be saved", async ({ page }) => {
    await page.addInitScript(noSheet);
    await openApp(page);
    await (await makeReport(page, "csv")).getByRole("button", { name: "Download" }).click();
    const dialog = page.getByRole("dialog", { name: "Save the file" });
    await expect(dialog.getByText("This app's browser can't save files. Open the link in Safari or Chrome.")).toBeVisible();
    await dialog.getByRole("button", { name: "Copy link" }).click();
    expect(await page.evaluate(() => window.copied)).toBe(`${BASE_URL}/`);
  });
});

test("the largest text on a small phone still fits", async ({ page }, info) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.addInitScript(() => addEventListener("DOMContentLoaded", () => document.documentElement.style.setProperty("font-size", "200%")));
  await open(page, { name: "Barakah Daily 2026.pdf", type: PDF, data: made("iphone-daily.pdf") });
  await expect(canvases(page).first()).toBeVisible();
  await expectNoSidewaysScroll(page);
  const save = await page.getByRole("button", { name: "Save", exact: true }).boundingBox();
  for (const part of ["[data-pdf-count]", ".pdf-zoom"]) {
    const { x, width } = await page.locator(part).evaluate((el) => { const range = document.createRange(); range.selectNodeContents(el); const box = range.getBoundingClientRect(); return { x: box.x, width: box.width }; });
    expect(x + width, `${part} keeps clear of Save`).toBeLessThanOrEqual(save.x);
  }
  await page.locator(".shared-bar").evaluate((el) => el.scrollIntoView({ behavior: "instant" }));
  await page.screenshot({ path: info.outputPath("large-text.png") });
});
