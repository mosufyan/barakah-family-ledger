/** Categories live in Daily only, Zakat keeps its own, and each page ends with the chosen year's exchange rate. */
import AxeBuilder from "@axe-core/playwright";
import { freshBook } from "../src/daily/book.js";
import { expect, expectNoSidewaysScroll, openApp, openTab, signedIn } from "./fixtures.js";

signedIn.setTimeout(90_000);

const wallet = (id, name, currency, country) => ({ id, name, kind: "spending", currency, country, icon: "creditcard.fill", color: "#3D7A9A", opening: 1000, inNetWorth: true, archived: false });
/** A Daily and categories of this page's own, so that runs sharing one household never meet. */
async function own(page, wallets, custom = {}) {
  const kept = { book: { ...freshBook(), wallets }, saves: 0 };
  await page.route("**/api/daily**", async (route) => {
    const method = route.request().method(), url = new URL(route.request().url());
    if (url.pathname !== "/api/daily" || url.searchParams.has("of") || !["GET", "PUT"].includes(method)) return route.fallback();
    if (method === "PUT") { kept.book = route.request().postDataJSON().book; kept.saves += 1; return route.fulfill({ json: { ok: true, updatedAt: new Date().toISOString() } }); }
    const res = await route.fetch(), body = await res.json();
    return route.fulfill({ response: res, json: { ...body, book: kept.book, updatedAt: body.updatedAt ?? "2026-12-01T00:00:00.000Z" } });
  });
  await page.route("**/api/ledger", async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const res = await route.fetch(), body = await res.json();
    if (body.ledger) body.ledger.customCategories = { ...body.ledger.customCategories, ...custom };
    return route.fulfill({ response: res, json: body });
  });
  return kept;
}
const openCategories = async (page) => {
  await openTab(page, "daily/tools");
  await page.locator('.daily [data-d="open"][data-v="categories"]').click();
};
const picture = (page, info, name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${name}.png` });
const end = (page) => page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));

// A page can still be asking for its Daily when a test ends; that answer is not waited for.
signedIn.afterEach(({ page }) => page.unrouteAll({ behavior: "ignoreErrors" }));

for (const theme of ["light", "dark"]) {
  signedIn(`Family's own categories come into Daily with one tap (${theme})`, async ({ page }, info) => {
    const kept = await own(page, [wallet("w-us", "Everyday bank", "USD", "US")], { expense: [{ id: "custom-pet-care", label: "Pet care" }, { id: "custom-groceries", label: "Groceries" }], income: [{ id: "custom-tutoring", label: "Tutoring" }] });
    await openApp(page, theme);
    await openCategories(page);
    const offer = page.locator(".d-old-fixed");
    await expect(offer).toContainText("Pet care and Tutoring");
    await expectNoSidewaysScroll(page);
    await picture(page, info, `${theme}-categories`);
    const { violations } = await new AxeBuilder({ page }).include(".d-old-fixed").withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
    const before = structuredClone(kept.book.categories);
    await offer.getByRole("button", { name: "Add all 2 to Daily" }).click();
    await expect(page.getByText("2 categories added to Daily")).toBeVisible();
    await expect(offer).toHaveCount(0);
    await expect.poll(() => kept.book.categories.length).toBe(before.length + 2);
    expect(kept.book.categories.slice(0, before.length)).toEqual(before);
    await expect(page.locator(".daily .d-row", { hasText: "Pet care" })).toBeVisible();
  });
}

signedIn("the offer can be hidden on this device", async ({ page }) => {
  await own(page, [], { expense: [{ id: "custom-pet-care", label: "Pet care" }] });
  await openApp(page);
  await openCategories(page);
  await page.getByRole("button", { name: "Hide this: categories from Family, on this device" }).click();
  await expect(page.locator(".d-old-fixed")).toHaveCount(0);
  await page.reload();
  await openCategories(page);
  await expect(page.locator(".daily .d-row", { hasText: "Groceries" })).toBeVisible();
  await expect(page.locator(".d-old-fixed")).toHaveCount(0);
});

signedIn("Family's Transactions has no categories of its own to make, and Zakat has", async ({ page }, info) => {
  await openApp(page);
  await openTab(page, "transactions");
  await expect(page.locator('[data-action="txn-type"]').first()).toBeVisible();
  await expect(page.locator('[data-action="add-category"]')).toHaveCount(0);
  await openTab(page, "zakat");
  await page.locator('[data-action="add-category"]').first().click();
  const form = page.getByRole("dialog");
  await expect(form.locator("select")).toHaveCount(0);
  await picture(page, info, "zakat-category");
  const name = `Coins ${info.project.name} ${Date.now()}`;
  await form.getByLabel("Category name").fill(name);
  await form.getByRole("button", { name: "Add category" }).click();
  await expect(form).toHaveCount(0);
  await expect.poll(async () => (await (await page.request.get("/api/ledger")).json()).ledger.customCategories.zakat.map((c) => c.label)).toContain(name);
});

for (const theme of ["light", "dark"]) {
  signedIn(`each page ends with the chosen year's rate only (${theme})`, async ({ page }, info) => {
    await own(page, [wallet("w-us", "Everyday bank", "USD", "US"), wallet("w-in", "Hyderabad", "INR", "IN")]);
    await openApp(page, theme);
    const line = page.locator(".d-rates");
    for (const place of ["daily", "daily/budget", "dashboard", "transactions", "zakat"]) {
      await openTab(page, place);
      await expect(line, place).toHaveCount(1);
      await expect(line, place).toContainText("1 USD = ₹");
      // One year, never a list of them.
      expect(new Set((await line.textContent()).match(/\b20\d\d\b/g) ?? []).size, place).toBeLessThanOrEqual(1);
      await end(page);
      await picture(page, info, `${theme}-rate-${place.replace("/", "-")}`);
      await expectNoSidewaysScroll(page);
    }
    for (const place of ["daily/wallets", "daily/tools"]) {
      await openTab(page, place);
      await expect(page.locator(".daily .d-body")).toBeVisible();
      await expect(line, place).toHaveCount(0);
    }
  });
}

signedIn("What counts for Zakat is never cut off beside Your rules", async ({ page }, info) => {
  signedIn.skip(info.project.name !== "desktop", "The widths are its own");
  await openApp(page, "light");
  await openTab(page, "zakat");
  for (const width of [1024, 1180, 1280, 1440]) {
    await page.setViewportSize({ width, height: 874 });
    const wrap = page.locator(".zakat-table-wrap");
    await expect(wrap.locator('[data-action="zakat-delete"]').first()).toBeVisible();
    expect(await wrap.evaluate((el) => el.scrollWidth - el.clientWidth), String(width)).toBeLessThanOrEqual(1);
    await wrap.scrollIntoViewIfNeeded();
    await picture(page, info, `zakat-table-${width}`);
  }
});
