import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { signInToConsole } from "./appOwner.js";
import { expect, expectNoSidewaysScroll, openTab, test } from "./fixtures.js";
import { freshBook } from "../src/daily/book.js";

/** Zakat from 2027 on: what people have, less the new money of the year. All of it made up. */
const PICTURES = process.env.ZAKAT_PICTURES;
const wallet = (id, name, kind, opening, more = {}) => ({ id, name, kind, currency: "USD", country: "US", icon: "creditcard.fill", color: "#3D7A9A", opening, inNetWorth: true, archived: false, ...more });
const entry = (id, type, amount, date, from, more = {}) => ({ id, type, amount, date, wallet: from, note: "", category: type === "transfer" ? "transfer" : type === "income" ? "salary" : "groceries", ...more });
const madeUpBook = () => ({
  ...freshBook(),
  wallets: [
    wallet("bank", "Everyday bank", "savings", 60000, { icon: "building.columns.fill", color: "#3D8A5F" }),
    wallet("shares", "Blue Hill shares", "investing", 12000, { invest: "stocks", start: 9000, icon: "chart.line.uptrend.xyaxis", color: "#5B63A8" }),
    wallet("old-age", "Old age savings", "retirement", 5000), wallet("child", "School fund", "children", 1500),
    wallet("gift", "Gift cards", "spending", 200, { inNetWorth: false }),
    wallet("lotus", "Lotus bank", "savings", 500000, { country: "IN", currency: "INR", icon: "building.columns.fill", color: "#C4568F" }),
    wallet("card", "Green card", "debt", -900), wallet("car", "Car loan", "debt", -18000),
    wallet("sent", "Sent to India", "other", 0),
  ],
  entries: [
    entry("e1", "income", 40000, "2026-05-01", "bank"), entry("e2", "expense", 5000, "2026-06-10", "bank"), entry("e3", "transfer", 1000, "2026-06-01", "bank", { to: "shares" }),
    entry("e4", "transfer", 2000, "2026-07-01", "bank", { to: "old-age" }), entry("e5", "transfer", 1000, "2026-08-01", "bank", { to: "sent" }),
  ],
});
const LEDGER = {
  activeYear: "2027", onboardingDone: true, homes: ["US", "IN"],
  years: Object.fromEntries(["2026", "2027"].map((id) => [id, {
    id, label: id, summary: { fxRate: 100 }, fxFrozen: true, items: [], income: [], usaIncome: [], usaItems: [], usaInvestItems: [],
    zakatAssets: id === "2026" ? [{ id: "gold1", category: "gold", label: "Gold", manual: true, grams: 10, karat: "24", liveRatePerGram: 100, adjustedRatePerGram: 80, adjustPercent: 80, amount: 800, currency: "USD", country: "US" }] : [],
  }])),
};

test("2027 counts what people have: sharing, every line, choices, gold, debts and freezing", async ({ page, browser }, info) => {
  test.slow();
  const phone = info.project.name === "phone";
  const tag = `${info.project.name}-${randomUUID().slice(0, 8)}`, email = `amina-${tag}@example.test`;
  await signInToConsole(page);
  await page.locator(".c-nav").getByRole("button", { name: "Start links" }).click();
  await page.getByLabel("Their email").fill(email);
  await page.getByLabel("Household name").fill(`Made-up ${tag}`);
  await page.getByRole("button", { name: "Make the link" }).click();
  const link = await page.getByLabel("Start link").inputValue();

  const own = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { "x-real-ip": `test-${tag}` } });
  const her = await own.newPage();
  const faults = [];
  her.on("pageerror", (error) => faults.push(error.message));
  her.on("console", (m) => /content security policy/i.test(m.text()) && !/frame-ancestors/.test(m.text()) && faults.push(m.text()));
  let price = 120;
  await her.route(/xaus\.com/, (route) => (price ? route.fulfill({ json: { xau: { price }, silver_usd_oz: 31.1034768, fx_rate: 100 }, headers: { "access-control-allow-origin": "*" } }) : route.abort()));
  await her.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await her.getByLabel("Your email").fill(email);
  await her.getByLabel("Your name").fill("Amina Made-up");
  await her.getByLabel("Choose a password").fill(`e2e-only-${tag}`);
  await her.getByRole("button", { name: "Start the household" }).click();
  await expect.poll(async () => (await her.request.get("/api/auth/me")).json().then((m) => m.authenticated)).toBe(true);
  const headers = { origin: new URL(her.url()).origin };
  const ledger = async () => (await her.request.get("/api/ledger")).json();
  const before = await ledger();
  expect((await her.request.put("/api/ledger", { headers, data: { expectedUpdatedAt: before.updatedAt || "new", ledger: { ...before.ledger, ...LEDGER } } })).ok()).toBe(true);
  const daily = await (await her.request.get("/api/daily")).json();
  const put = await her.request.put("/api/daily", { headers, data: { book: madeUpBook(), expectedUpdatedAt: daily.updatedAt ?? null } });
  expect(put.ok(), await put.text()).toBe(true);

  const open = async (who = her, theme = "light") => {
    await who.evaluate((t) => localStorage.setItem("family-ledger-theme", t), theme);
    await who.reload();
    await expect(who.locator(".tabs")).toBeVisible();
    await openTab(who, "zakat");
  };
  const dialog = her.getByRole("dialog");
  const line = (name) => her.locator(".zk-lines .d-row", { hasText: name });
  const sum = (name) => her.locator(".zk-sums .d-pair", { hasText: name }).locator("strong");
  const go = async (name) => { await line(name).click(); await expect(her.locator("[data-zk-title]")).toBeFocused(); };
  const back = async () => { await her.getByRole("button", { name: "Back to Zakat" }).click(); await expect(her.locator(".zk-lines")).toBeVisible(); };
  const check = async (name, full = true) => {
    await expectNoSidewaysScroll(her);
    const { violations } = await new AxeBuilder({ page: her }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => `${name} ${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
    if (!PICTURES) return;
    mkdirSync(PICTURES, { recursive: true });
    if (full) await her.evaluate(() => window.scrollTo(0, 0));
    await expect(her.locator(".toast.show")).toHaveCount(0);
    await her.screenshot({ path: `${PICTURES}/${info.project.name}-${name}.png`, fullPage: full });
  };

  // Nothing is shared before the yes, and the window says what would be.
  await her.evaluate(() => localStorage.removeItem("family-ledger-v2"));
  await open();
  await expect(her.locator(".zk-lines")).toHaveCount(0);
  const offer = her.getByRole("button", { name: "Not now" });
  if (await offer.isVisible()) await offer.click();
  expect((await ledger()).ledger.zakatMoney).toBeUndefined();
  await her.getByRole("button", { name: "Count my money" }).click();
  await expect(dialog).toContainText("$91,000");
  await expect(dialog).toContainText("₹5,00,000");
  await expect(dialog).toContainText("kept apart from other people’s. The names of your accounts and your transactions stay with you.");
  await expect(dialog).not.toContainText("Everyday bank");
  const yes = dialog.getByRole("button", { name: "Count my money" });
  expect((await yes.boundingBox()).height, "the button is on one line").toBeLessThan(56);
  await check("consent", false);
  await dialog.getByRole("button", { name: "Count my money" }).click();
  await expect(line("Banks and cash")).toContainText("$96,000");
  const sharedNow = JSON.stringify((await ledger()).ledger.zakatMoney);
  for (const name of ["Everyday bank", "Blue Hill", "Green card", "Salary"]) expect(sharedNow).not.toContain(name);

  // 96,000 and 10,000 put in and 800 of gold, less 33,000 new and 900 on a card.
  await expect(line("Investments")).toContainText("$10,000");
  await expect(line("New this year")).toContainText("−$33,000");
  await expect(line("Gold and silver")).toContainText("$800");
  await expect(line("Debts")).toContainText("−$900");
  await expect(line("Debts")).toContainText("A loan needs its monthly payment");
  await expect(sum("Counts for Zakat")).toHaveText("$72,900");
  await expect(sum("Zakat at 2.5%")).toHaveText(/\$1,822\.50?/);
  await expect(her.locator(".zk-figure.is-counts li")).toHaveCount(6);
  await expect(her.locator(".zk-figure.is-year li")).toHaveCount(3);
  await check("main-light");

  await go("Banks and cash");
  await expect(her.locator(".zk-page")).toContainText("Everyday bank");
  await expect(her.locator(".zk-page")).toContainText("Lotus bank");
  await expect(her.locator(".zk-about")).toContainText("How this is worked out");
  await check("banks-light");
  await her.locator('[data-zk-fold="cash-US"] > summary').press("Enter");
  await expect(her.getByText("Everyday bank")).toBeHidden();
  await her.locator('[data-zk-fold="cash-US"] > summary').press("Enter");
  await back();
  await expect(line("Banks and cash")).toBeFocused();

  // What I put in, or worth now, with Zakat for each.
  await go("Investments");
  const worth = her.locator('[data-action="zakat-by"][data-value="worth"]');
  await expect(worth).toContainText(/\$1,897\.50?/);
  await check("investments-light");
  await worth.click();
  await expect(worth).toHaveAttribute("aria-pressed", "true");
  await expect(her.locator(".zk-top")).toContainText("$13,000");
  await her.locator('[data-action="zakat-by"][data-value="invested"]').click();
  await back();

  await go("New this year");
  for (const words of ["Money that came in", "Salary", "$40,000", "Groceries", "−$5,000", "Old age savings", "−$2,000", "You saved", "$35,000"]) await expect(her.locator(".zk-page")).toContainText(words);
  await expect(her.locator(".zk-figure.is-flow")).toBeVisible();
  await check("new-light");
  const sent = her.getByRole("switch", { name: /Sent to India/ });
  await expect(sent).toBeChecked();
  await sent.click();
  await expect(her.locator(".zk-top")).toContainText("$32,000");
  await expect(sent).not.toBeChecked();
  await expect(sent).toBeEnabled();
  await sent.click();
  await expect(her.locator(".zk-top")).toContainText("$33,000");
  await expect(sent).toBeEnabled();
  await back();

  // The switch for new money, both ways, and another rule changed between leaves it as it is.
  const count = her.locator('[data-action="zakat-new"][data-value="count"]'), leave = her.locator('[data-action="zakat-new"][data-value="out"]');
  await expect(leave).toHaveAttribute("aria-pressed", "true");
  await expect(count).toContainText(/\$2,647\.50?/);
  await count.click();
  await expect(count).toHaveAttribute("aria-pressed", "true");
  await expect(count).toBeFocused();
  await expect(sum("Counts for Zakat")).toHaveText("$105,900");
  await expect(line("New this year")).toContainText("You chose to count it");
  await expect(line("New this year").locator(".d-amount")).toHaveText("$33,000");
  await her.getByLabel("Weights for the nisab").selectOption("rounded");
  await expect.poll(async () => { const r = (await ledger()).ledger.years[2027].zakatRules; return [r.newMoney, r.investBy, r.standard]; }).toEqual(["count", "invested", "rounded"]);
  await expect(count).toHaveAttribute("aria-pressed", "true");
  await go("New this year");
  await expect(her.locator(".zk-top")).toContainText("Counted this year");
  await back();
  await leave.click();
  await expect(sum("Counts for Zakat")).toHaveText("$72,900");

  // A switch for each account, and all of them at once.
  await her.locator('.zk-card [data-action="zakat-open"][data-value="notCounted"]').first().click();
  const fund = her.getByRole("switch", { name: /School fund/ });
  await expect(fund).not.toBeChecked();
  await check("not-counted-light");
  await fund.click();
  await expect(fund).toBeChecked();
  await expect(fund).toBeEnabled();
  await back();
  await expect(line("Children’s accounts")).toContainText("$1,500");
  await expect(sum("Counts for Zakat")).toHaveText("$74,400");
  await expect(her.locator(".zk-figure.is-counts li")).toHaveCount(7);
  await expect(her.locator(".zk-figure.is-counts li", { hasText: "Accounts you included" })).toContainText("$1,500");
  await expect(her.locator(".zk-figure.is-counts li", { hasText: "Investments" })).toContainText("$10,000");
  await line("Children’s accounts").click();
  await fund.click();
  await expect(fund).not.toBeChecked();
  await expect(fund).toBeEnabled();
  await back();
  await expect(sum("Counts for Zakat")).toHaveText("$72,900");

  // A loan: twelve payments come off, or all of it.
  await go("Debts");
  await her.getByRole("button", { name: "Change Car loan" }).click();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("Type the monthly payment, such as 450.");
  await dialog.getByLabel("Monthly payment").fill("300");
  await check("debt-sheet", false);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(her.locator(".zk-top")).toContainText("−$4,500");
  await check("debts-light");
  await her.getByRole("button", { name: "Change Car loan" }).click();
  await dialog.getByRole("switch").check();
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(her.locator(".zk-top")).toContainText("−$18,900");
  await back();

  // Gold came from last year. The price is looked up, one's own is kept, and every wrong number says why.
  await go("Gold and silver");
  await expect(her.locator(".zk-page")).toContainText("From 2026");
  await expect(her.getByText("1 gram, 24 karat")).toBeVisible();
  await check("gold-light");
  await her.getByRole("button", { name: "Change gold" }).click();
  await expect(dialog.locator(".zk-metal-sum strong")).toHaveText("$800.00");
  await dialog.getByRole("button", { name: "Update the price" }).click();
  await expect(dialog.locator(".zk-metal-sum strong")).toHaveText("$960.00");
  await check("gold-form", false);
  await dialog.getByLabel(/Bought since last Zakat day/).fill("11");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("You can’t have bought more than the whole weight.");
  await dialog.getByLabel(/Bought since last Zakat day/).fill("4");
  await expect(dialog.locator(".zk-metal-sum strong")).toHaveText("$576.00");
  await dialog.getByLabel("My own price").check({ force: true });
  await dialog.getByLabel(/Your price/).fill("100");
  await dialog.getByLabel(/Your own percentage/).check();
  await dialog.getByLabel("Count", { exact: false }).last().fill("150");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.getByRole("alert")).toHaveText("How much to count is a number from 1 to 100.");
  await dialog.locator('[name="other"]').fill("62.5");
  await expect(dialog.locator(".zk-metal-sum strong")).toHaveText("$375.00");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(her.locator(".zk-top")).toContainText("$375");
  await expect(her.locator(".zk-metals")).toContainText("your own price");
  await expect.poll(async () => (await ledger()).ledger.years[2027].zakatAssets[0]).toMatchObject({ grams: 10, newGrams: 4, ownPrice: true, amount: 375, adjustPercent: 62.5 });
  expect((await ledger()).ledger.years[2026].zakatAssets[0]).toMatchObject({ grams: 10, amount: 800 });
  // Silver, with no price to be had and then one.
  price = 0;
  await her.getByRole("button", { name: "Add silver", exact: true }).click();
  await expect(dialog.getByText("Today’s price could not be looked up. Try again, or type your own.")).toBeVisible();
  await dialog.getByLabel("Weight").fill("50");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(dialog.locator(".d-problem")).toContainText("Look up today’s price of silver");
  price = 130;
  await dialog.getByRole("button", { name: "Look up today’s price" }).click();
  await expect(dialog.locator(".zk-metal-sum strong")).toHaveText("$50.00");
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(her.locator(".zk-top")).toContainText("$425");
  await her.getByRole("button", { name: "Update the price" }).click();
  await expect(her.getByText("$130", { exact: true })).toBeVisible();
  await expect(her.locator(".zk-top")).toContainText("$425");
  // Deleted gold stays deleted: last year's does not come back.
  await her.getByRole("button", { name: "Change gold" }).click();
  await dialog.getByRole("button", { name: "Delete this gold" }).click();
  await her.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
  await expect(her.locator(".zk-top")).toContainText("$50");
  await back();
  await expect(line("Gold and silver")).toContainText("$50");

  // Something that is not in Daily.
  await her.locator(".zk-adds").getByRole("button", { name: "Something else" }).click();
  await her.locator('[data-zakat-asset="amount"]').fill("700");
  await her.getByRole("button", { name: "Save", exact: true }).click();
  await expect(line("Other things you added")).toContainText("$700");
  await go("Other things you added");
  await check("more-light");
  await her.getByRole("button", { name: /^Delete Cash at home/ }).click();
  await her.locator('[data-action="zakat-delete-confirm"]').click();
  await expect(line("Other things you added").or(her.getByText("$0")).first()).toBeVisible();
  if (await her.getByRole("button", { name: "Back to Zakat" }).isVisible()) await back();
  await expect(line("Other things you added")).toHaveCount(0);

  // Dark, and every width.
  const usual = her.viewportSize();
  await open(her, "dark");
  await check("main-dark");
  for (const name of ["Banks and cash", "Investments", "New this year", "Gold and silver", "Debts"]) {
    await go(name);
    await check(`${name.split(" ")[0].toLowerCase()}-dark`);
    await back();
  }
  for (const width of [320, 390, 768, 1280]) {
    await her.setViewportSize({ width, height: 900 });
    await expectNoSidewaysScroll(her);
    if (PICTURES && !phone) await her.screenshot({ path: `${PICTURES}/width-${width}-main.png`, fullPage: true });
    for (const name of ["Investments", "New this year", "Gold and silver", "Debts"]) {
      await go(name);
      await expectNoSidewaysScroll(her);
      if (PICTURES && !phone) await her.screenshot({ path: `${PICTURES}/width-${width}-${name.split(" ")[0].toLowerCase()}.png`, fullPage: true });
      await back();
    }
    await her.locator('.zk-card [data-action="zakat-open"][data-value="notCounted"]').first().click();
    await expectNoSidewaysScroll(her);
    await back();
  }
  await her.setViewportSize(usual);

  // A Viewer sees totals: no account of anyone's, and nothing to change.
  const invited = await her.request.post("/api/invites", { headers, data: { email: `omar-${tag}@example.test`, name: "Omar Made-up", role: "viewer" } });
  const inviteToken = decodeURIComponent((await invited.text()).match(/#invite=([^"\\&]+)/)[1]);
  const two = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { "x-real-ip": `test-omar-${tag}` } });
  const his = await two.newPage();
  await his.goto("/");
  expect((await his.request.post("/api/auth/register", { headers, data: { email: `omar-${tag}@example.test`, name: "Omar Made-up", password: `e2e-only-${tag}`, inviteToken } })).ok()).toBe(true);
  await open(his);
  await his.locator(".zk-lines .d-row", { hasText: "Banks and cash" }).click();
  await expect(his.locator(".zk-page")).toContainText("$91,000");
  await expect(his.locator(".zk-page")).not.toContainText("Everyday bank");
  await his.getByRole("button", { name: "Back to Zakat" }).click();
  await his.locator(".zk-lines .d-row", { hasText: "Debts" }).click();
  await expect(his.locator(".zk-page")).not.toContainText("Green card");
  await expect(his.locator('.zk [data-action="zakat-debt"], .zk [data-action="zakat-add"], .zk [data-action="zakat-mine"]')).toHaveCount(0);
  await his.getByRole("button", { name: "Back to Zakat" }).click();
  for (const button of await his.locator('[data-action="zakat-by"], [data-action="zakat-new"], [data-action="zakat-add"]').all()) await expect(button).toBeDisabled();
  expect((await his.request.post("/api/daily", { headers, data: { zakat: { year: 2027 }, today: "2027-01-15" } })).status()).toBe(403);
  await two.close();

  // Frozen: the totals can be read, and nothing can change.
  await open();
  const due = await her.locator(".zk-due strong").innerText();
  await her.locator('[data-action="zakat-freeze"]').click();
  await dialog.getByRole("button", { name: "Freeze", exact: true }).click();
  await expect(her.locator(".zakat-frozen")).toContainText("by Amina Made-up");
  await expect(her.locator(".zk-due strong")).toHaveText(due);
  await expect(her.locator('.zk :is([data-action="zakat-by"], [data-action="zakat-new"], [data-action="zakat-add"], [data-action="zakat-mine"], [data-action="add-zakat-asset"])')).toHaveCount(0);
  for (const name of ["Banks and cash", "Investments", "New this year", "Gold and silver", "Debts"]) {
    await go(name);
    await expect(her.locator('.zk-page :is(input, [data-action^="zakat-"])')).toHaveCount(0);
    await back();
  }
  await check("frozen-light");

  // Out again: the totals go with it.
  await her.locator('[data-action="zakat-unfreeze"]').click();
  await her.getByRole("button", { name: "Unfreeze", exact: true }).last().click();
  await her.getByRole("button", { name: /Your Daily counts here/ }).click();
  await dialog.getByRole("button", { name: "Take mine out" }).click();
  await expect(her.locator(".zk-lines")).toHaveCount(0);
  await expect.poll(async () => (await ledger()).ledger.zakatMoney?.[2027] ?? null).toBeNull();
  expect(faults).toEqual([]);
  await own.close();
});
