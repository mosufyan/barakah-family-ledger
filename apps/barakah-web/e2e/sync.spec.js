import { randomUUID } from "node:crypto";
import { expect, openApp, openTab, signedIn, openAssistant } from "./fixtures.js";

const name = (word) => `${word} ${randomUUID().slice(0, 8)}`;
const load = async (page) => (await page.request.get("/api/ledger")).json();

// Family lists entries as rows like Daily's, so an entry is found by its own words.
// The year's dashboard above the list names it too, so only the list counts.
const line = (page, label) => page.locator("#app").getByText(label, { exact: true }).and(page.locator(":not(.y-dash *)"));

/** What another phone or computer does: save one more expense for the India home. */
async function saveElsewhere(page, baseURL, label) {
  await expect(async () => {
    const { ledger, updatedAt } = await load(page);
    ledger.years[2026].items.push({ id: randomUUID(), label, amount: 12, category: "food" });
    const res = await page.request.put("/api/ledger", { headers: { origin: baseURL }, data: { ledger, expectedUpdatedAt: updatedAt } });
    expect(res.status()).toBe(200);
  }).toPass();
}

const lookAgain = (page) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

signedIn("an open page shows what another device saved", async ({ page, baseURL }) => {
  const label = name("Elsewhere");
  await openApp(page);
  await openTab(page, "transactions");
  await saveElsewhere(page, baseURL, label);
  await expect(async () => {
    await lookAgain(page);
    await expect(line(page, label)).toHaveCount(1, { timeout: 1500 });
  }).toPass();
});

signedIn("a change by someone else never closes a form, and both are kept", async ({ page, baseURL }) => {
  const [mine, theirs] = [name("Mine"), name("Theirs")];
  await openApp(page);
  // Expenses come from Daily; Zakat is where someone still adds by hand.
  await openTab(page, "zakat");
  await page.locator('[data-action="add-zakat-asset"]:visible').first().click();
  const form = page.locator("[data-zakat-asset-form]");
  await form.locator('[data-zakat-asset="category"]').selectOption("cash");
  await form.locator('[data-zakat-asset="notes"]').fill(mine);
  await form.locator('[data-zakat-asset="amount"]').fill("7");
  await saveElsewhere(page, baseURL, theirs);
  await lookAgain(page);
  await page.waitForTimeout(500);
  await expect(form.locator('[data-zakat-asset="notes"]')).toHaveValue(mine);
  await form.locator('button[type="submit"]').click();
  await expect(async () => {
    const all = JSON.stringify((await load(page)).ledger.years[2026]);
    expect(all).toContain(mine);
    expect(all).toContain(theirs);
  }).toPass();
  await expect(line(page, mine)).toHaveCount(1);
  await openTab(page, "transactions");
  await expect(line(page, theirs)).toHaveCount(1);
});

signedIn("a line added in a form that was open while a save met someone else's change is kept", async ({ page, baseURL }) => {
  const [first, second, theirs] = [name("First"), name("Second"), name("Theirs")];
  await openApp(page);
  await openTab(page, "zakat");
  const add = page.locator('[data-action="add-zakat-asset"]:visible').first();
  const form = page.locator("[data-zakat-asset-form]");
  // This page's save waits, as on a slow connection, until someone else has saved first.
  let letGo;
  const held = new Promise((resolve) => (letGo = resolve));
  let saves = 0;
  await page.route("**/api/ledger", async (route) => {
    if (route.request().method() === "PUT" && (saves += 1) === 1) await held;
    await route.fallback();
  });
  await add.click();
  await form.locator('[data-zakat-asset="category"]').selectOption("cash");
  await form.locator('[data-zakat-asset="notes"]').fill(first);
  await form.locator('[data-zakat-asset="amount"]').fill("5");
  const sent = page.waitForRequest((r) => r.url().endsWith("/api/ledger") && r.method() === "PUT");
  await form.locator('button[type="submit"]').click();
  await expect(form).toHaveCount(0);
  // The next form opens while that save is still on its way.
  await add.click();
  await form.locator('[data-zakat-asset="category"]').selectOption("cash");
  await form.locator('[data-zakat-asset="notes"]').fill(second);
  await form.locator('[data-zakat-asset="amount"]').fill("6");
  await sent;
  await saveElsewhere(page, baseURL, theirs);
  // The held save is refused, joined with their change, and sent again.
  const joined = page.waitForResponse((r) => r.url().endsWith("/api/ledger") && r.request().method() === "PUT" && r.status() === 200);
  letGo();
  await joined;
  await form.locator('button[type="submit"]').click();
  await expect(form).toHaveCount(0);
  await expect(line(page, second)).toHaveCount(1);
  await expect(line(page, first)).toHaveCount(1);
  await expect(async () => {
    const all = JSON.stringify((await load(page)).ledger.years[2026]);
    for (const label of [first, second, theirs]) expect(all).toContain(label);
  }).toPass();
});

signedIn("the assistant already knows an edit made a moment ago", async ({ page }) => {
  // An amount only this run uses, so nothing left by another one matches.
  const label = name("Kite"), worth = 3000 + Math.floor(Math.random() * 6000);
  await openApp(page);
  // Expenses come from Daily; Zakat is where someone still adds by hand.
  await openTab(page, "zakat");
  await page.locator('[data-action="add-zakat-asset"]:visible').first().click();
  const form = page.locator("[data-zakat-asset-form]");
  await form.locator('[data-zakat-asset="category"]').selectOption("cash");
  await form.locator('[data-zakat-asset="notes"]').fill(label);
  await form.locator('[data-zakat-asset="amount"]').fill(String(worth));
  // A slow connection: the save takes longer than typing a question.
  await page.route("**/api/ledger", async (route) => {
    if (route.request().method() === "PUT") await new Promise((done) => setTimeout(done, 600));
    await route.fallback();
  });
  await form.locator('button[type="submit"]').click();
  await openAssistant(page);
  await page.getByLabel("Message", { exact: true }).fill("What zakat assets do we have in 2026?");
  await page.locator('[data-assistant-send="1"]').click();
  await expect(page.locator(".assistant-msg--assistant").last()).toContainText(`$${worth.toLocaleString("en-US")}`, { timeout: 15_000 });
});

signedIn("someone else opening another year does not move this device, or an open form, to it", async ({ page, baseURL }) => {
  const mine = name("Kept year");
  await openApp(page);
  await openTab(page, "zakat");
  const here = (await load(page)).ledger.activeYear;
  // Hold this device's next save, so it meets the other device's.
  await page.locator('[data-action="add-zakat-asset"]:visible').first().click();
  const form = page.locator("[data-zakat-asset-form]");
  await form.locator('[data-zakat-asset="category"]').selectOption("cash");
  await form.locator('[data-zakat-asset="notes"]').fill(mine);
  await form.locator('[data-zakat-asset="amount"]').fill("12");
  const added = "2031";
  try {
    await expect(async () => {
      const { ledger, updatedAt } = await load(page);
      ledger.years[added] ??= { ...structuredClone(ledger.years[here]), id: added, items: [], usaItems: [] };
      ledger.activeYear = added;
      const res = await page.request.put("/api/ledger", { headers: { origin: baseURL }, data: { ledger, expectedUpdatedAt: updatedAt } });
      expect(res.status()).toBe(200);
    }).toPass();
    await form.locator('button[type="submit"]').click();
    await expect(async () => {
      const { ledger } = await load(page);
      expect(JSON.stringify(ledger.years[here])).toContain(mine);
      expect(JSON.stringify(ledger.years[added])).not.toContain(mine);
    }).toPass();
    await expect(line(page, mine)).toHaveCount(1);
  } finally {
    await expect(async () => {
      const { ledger, updatedAt } = await load(page);
      delete ledger.years[added];
      ledger.activeYear = here;
      const res = await page.request.put("/api/ledger", { headers: { origin: baseURL }, data: { ledger, expectedUpdatedAt: updatedAt } });
      expect(res.status()).toBe(200);
    }).toPass();
  }
});
