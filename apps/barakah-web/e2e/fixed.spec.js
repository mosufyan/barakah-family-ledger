import AxeBuilder from "@axe-core/playwright";
import { freshBook } from "../src/daily/book.js";
import { expect, expectNoSidewaysScroll, join, openApp, openTab, signedIn } from "./fixtures.js";

signedIn.setTimeout(90_000);
signedIn.describe.configure({ mode: "serial" });

const MONTHLY = "These become real expenses. Leave out anything you already record, or it counts twice.";
/** A Daily of this page's own, so that runs sharing one household never meet. Saves are kept here. */
async function ownDaily(page, wallets) {
  const kept = { book: { ...freshBook(), wallets }, saves: 0 };
  await page.route("**/api/daily**", async (route) => {
    const method = route.request().method(), url = new URL(route.request().url());
    if (url.pathname !== "/api/daily" || url.searchParams.has("of") || !["GET", "PUT"].includes(method)) return route.fallback();
    if (method === "PUT") { kept.book = route.request().postDataJSON().book; kept.saves += 1; return route.fulfill({ json: { ok: true, updatedAt: new Date().toISOString() } }); }
    const res = await route.fetch(), body = await res.json();
    return route.fulfill({ response: res, json: { ...body, book: kept.book, updatedAt: body.updatedAt ?? "2026-12-01T00:00:00.000Z" } });
  });
  return kept;
}
const wallet = (id, name, currency, country) => ({ id, name, kind: "spending", currency, country, icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false });
const openRepeating = async (page) => {
  await openTab(page, "daily/tools");
  await page.locator('.daily [data-d="open"][data-id="bills"], .daily [data-d="open:bills"]').or(page.locator(".daily .d-row", { hasText: "Repeating" })).first().click();
};
const picture = (page, info, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${name}.png` });

for (const theme of ["light", "dark"]) {
  signedIn(`old fixed costs become repeating transactions, and Family keeps its list (${theme})`, async ({ page }, info) => {
    const fixedOf = async () => Object.values((await (await page.request.get("/api/ledger")).json()).ledger.years).map((y) => [y.indiaFixed, y.usaFixed]);
    const was = await fixedOf();
    const kept = await ownDaily(page, [wallet("w-us", "Everyday bank", "USD", "US")]);
    await openApp(page, theme);
    await openRepeating(page);
    const row = page.locator(".d-old-fixed");
    await expect(row).toContainText("From your old fixed costs");
    await expect(row).toContainText("2 you can make repeating");
    await expectNoSidewaysScroll(page);
    await picture(page, info, `${theme}-row`);
    await row.locator(".d-row").click();
    const form = page.getByRole("dialog");
    await expect(form.getByText(MONTHLY)).toBeVisible();
    // Nothing is chosen at first, and rupees need a wallet that holds them.
    await expect(form.getByRole("switch", { checked: true })).toHaveCount(0);
    const add = form.locator('[type="submit"]');
    await expect(add).toBeDisabled();
    await expect(form.getByRole("switch", { name: /House maintenance/ })).toBeDisabled();
    await expect(form.getByText(/^Add a wallet in Indian rupees first\.$/)).toBeVisible();
    await picture(page, info, `${theme}-list`);
    const internet = form.getByRole("switch", { name: /Internet/ });
    await internet.check();
    await expect(add).toBeEnabled();
    const amount = form.getByLabel("Internet, amount a month");
    await amount.fill("");
    await expect(add).toBeDisabled();
    await amount.fill("65.50");
    await expect(add).toBeEnabled();
    await expect(amount).toBeFocused();
    await picture(page, info, `${theme}-chosen`);
    expect(await form.evaluate((el) => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).include("[role=dialog]").withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
    await add.click();
    await expect(form).toHaveCount(0);
    await expect(page.getByText("1 repeating transaction added")).toBeVisible();
    await expect.poll(() => kept.book.bills.length).toBe(1);
    expect(kept.book.bills[0]).toMatchObject({ type: "expense", amount: 65.5, note: "Internet", wallet: "w-us", repeats: "month" });
    // The first day is still to come, so nothing was added for the past.
    expect(kept.book.bills[0].next > new Date().toLocaleDateString("en-CA")).toBe(true);
    expect(kept.book.entries).toEqual([]);
    await expect(row).toContainText("1 you can make repeating");
    await row.getByRole("button", { name: "Hide this: your old fixed costs, on this device" }).click();
    await expect(row).toHaveCount(0);
    await page.reload();
    await openRepeating(page);
    await expect(page.getByText("Internet").first()).toBeVisible();
    await expect(row).toHaveCount(0);
    expect(await fixedOf()).toEqual(was);
  });
}

for (const role of ["editor", "contributor", "viewer"]) {
  signedIn(`${role === "editor" ? "an Editor is" : `a ${role} is not`} offered the old fixed costs`, async ({ page, browser }, info) => {
    const member = await join(page.request, role);
    const context = await browser.newContext({ ...info.project.use, storageState: await member.storageState(), serviceWorkers: "block" });
    try {
      const screen = await context.newPage();
      await ownDaily(screen, [wallet("w-us", "Everyday bank", "USD", "US")]);
      await openApp(screen);
      await openRepeating(screen);
      await expect(screen.getByText("Nothing repeats yet").first()).toBeVisible();
      await expect(screen.locator(".d-old-fixed")).toHaveCount(role === "editor" ? 1 : 0);
    } finally {
      await context.close();
      await member.dispose();
    }
  });
}

for (const theme of ["light", "dark"]) {
  signedIn(`Expenses, Income and Invest each show this year beside last year (${theme})`, async ({ page }) => {
    await openApp(page, theme);
    await openTab(page, "transactions");
    // Fixed costs left Family: three kinds, and nothing of the old list.
    await expect(page.locator('[data-action="txn-type"]')).toHaveText(["Expenses", "Income", "Invest"]);
    await expect(page.locator("#app")).not.toContainText("House maintenance");
    let seen = 0;
    for (const type of ["expense", "income", "invest"]) {
      await page.locator(`[data-action="txn-type"][data-value="${type}"]`).click();
      const dash = page.locator(".y-dash");
      // A list with nothing in either year has nothing to compare, and says so below instead.
      if (!(await dash.count())) { await expect(page.locator(".d-nothing")).toBeVisible(); continue; }
      seen += 1;
      await expect(dash.locator(".y-compare")).toHaveText(/ in \d{4}| \d{4}$/);
      await expect(dash.locator(".d-months, .y-pairs")).toBeVisible();
      await expectNoSidewaysScroll(page);
    }
    expect(seen).toBeGreaterThan(0);
  });
}

for (const theme of ["light", "dark"]) {
  signedIn(`All countries lists every country's transactions together (${theme})`, async ({ page }, info) => {
    await openApp(page, theme);
    await openTab(page, "transactions");
    const all = page.locator('[data-action="txn-country"][data-value="both"]');
    await all.click();
    await expect(all).toHaveAttribute("aria-pressed", "true");
    for (const type of ["expense", "income", "invest"]) {
      await page.locator(`[data-action="txn-type"][data-value="${type}"]`).click();
      await expect(all).toHaveAttribute("aria-pressed", "true");
      await expectNoSidewaysScroll(page);
    }
    await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${info.project.name}-${theme}-together.png` : undefined });
  });
}
