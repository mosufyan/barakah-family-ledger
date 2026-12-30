import { expect, expectNoSidewaysScroll, openApp, openTab, signedIn } from "./fixtures.js";

signedIn.setTimeout(90_000);
// Light and dark one after the other; desktop and phone each use their own home, so runs never meet.
signedIn.describe.configure({ mode: "serial" });
const HOME = { desktop: { id: "US", type: "roth-ira", name: "Roth IRA", money: "$", never: "nps" }, phone: { id: "IN", type: "mutual-funds", name: "Mutual funds", money: "₹", never: "roth-ira" } };

/** One flow, start to finish, the way a person uses it: every add, edit and delete is checked on the page. */
for (const theme of ["light", "dark"]) {
  signedIn(`investments you choose: add, change, repeat and delete (${theme})`, async ({ page }, info) => {
    const home = HOME[info.project.name];
    signedIn.skip(!home, "Desktop and phone cover it");
    await openApp(page, theme);
    await openTab(page, "transactions");
    await page.locator('[data-action="txn-type"][data-value="invest"]').click();
    await page.locator(`[data-action="txn-country"][data-value="${home.id}"]`).click();
    const source = (value) => page.locator(`[data-action="invest-source"][data-value="${value}"]`);
    const confirm = () => page.locator('[data-action="invest-source-confirm"]').click();
    await source("chosen").click();
    await confirm();
    await expect(source("chosen")).toHaveAttribute("aria-pressed", "true");
    const add = page.locator('[data-action="add-txn"]:visible').first();
    await expect(page.locator('[data-action="invest-pick"]')).toBeVisible();
    await expect(add).toBeVisible();
    // Add and Pick sit side by side.
    await expect.poll(async () => {
      const [one, two] = [await add.boundingBox(), await page.locator('[data-action="invest-pick"]').boundingBox()];
      return one && two ? Math.abs(one.y - two.y) : 99;
    }).toBeLessThan(4);
    // Amounts only this run uses, so rows left by another run never match.
    const first = 200 + Math.floor(Math.random() * 700);
    const [said, changed] = [`${home.money}${first}`, `${home.money}${first + 1}`];
    const shares = `Monthly shares ${first}`;
    try {
      // No description needed: it is called by its type.
      await add.click();
      const form = page.locator("[data-txn-add-form]");
      await form.locator(`[data-pick-category="${home.type}"]`).click();
      await expect(form.locator(`[data-pick-category="${home.never}"]`)).toHaveCount(0);
      await expect(form.getByText("Category", { exact: true })).toBeHidden();
      await form.locator('[data-txn-add="amount"]').fill(String(first));
      await expectNoSidewaysScroll(page);
      await form.locator('button[type="submit"]').click();
      await expect(form).toHaveCount(0);
      const row = page.locator(".y-row").filter({ hasText: home.name }).filter({ hasText: said }).first();
      await expect(row).toBeVisible();

      // Change it.
      await row.click();
      await form.locator('[data-txn-add="amount"]').fill(String(first + 1));
      await form.locator('button[type="submit"]').click();
      const edited = page.locator(".y-row").filter({ hasText: home.name }).filter({ hasText: changed });
      await expect(edited).toHaveCount(1);

      // Delete it from its own form.
      await edited.click();
      await form.locator('[data-action="txn-delete"]').click();
      await page.locator('[data-txn-delete-confirm]').click();
      await expect(edited).toHaveCount(0);

      // Every month from January, then delete one.
      await add.click();
      await form.locator('[data-pick-category="stocks"]').click();
      await form.locator('[data-txn-add="label"]').fill(shares);
      await form.locator('[data-txn-add="amount"]').fill("100");
      await form.locator('[data-txn-add="month"]').selectOption("1");
      await form.locator('[data-txn-add="repeat"]').check();
      await form.locator('button[type="submit"]').click();
      const monthly = page.locator(".y-row").filter({ hasText: shares });
      const made = await monthly.count();
      expect(made).toBeGreaterThan(1);
      await monthly.first().click();
      await form.locator('[data-action="txn-delete"]').click();
      await page.locator('[data-txn-delete-confirm]').click();
      await expect(monthly).toHaveCount(made - 1);
    } finally {
      // Leave the shared household as other tests expect it.
      await source("daily").click();
      // Daily is read again right away, which fills Family in: nothing waits for Daily's next change.
      const refilled = page.waitForRequest((r) => r.method() === "GET" && r.url().includes("/api/daily?"));
      await confirm();
      await refilled;
      await expect(source("daily")).toHaveAttribute("aria-pressed", "true");
      // Wait until the server has it too.
      await expect.poll(async () => (await (await page.request.get("/api/ledger")).json()).ledger?.investChosen || [], { timeout: 15_000 }).not.toContain(home.id);
    }
  });
}

signedIn("a change made while the one before it is still being saved is saved too", async ({ page }, info) => {
  const home = HOME[info.project.name];
  signedIn.skip(!home, "Desktop and phone cover it");
  await openApp(page);
  await openTab(page, "transactions");
  await page.locator('[data-action="txn-type"][data-value="invest"]').click();
  await page.locator(`[data-action="txn-country"][data-value="${home.id}"]`).click();
  const source = (value) => page.locator(`[data-action="invest-source"][data-value="${value}"]`);
  const pick = async (value) => {
    await source(value).click();
    await page.locator('[data-action="invest-source-confirm"]').click();
    await expect(source(value)).toHaveAttribute("aria-pressed", "true");
  };
  const chosen = async () => (await (await page.request.get("/api/ledger")).json()).ledger.investChosen || [];
  // The server has the first save, but its answer is slow, as on a weak connection.
  let letGo;
  const held = new Promise((resolve) => (letGo = resolve));
  let saves = 0;
  await page.route("**/api/ledger", async (route) => {
    if (route.request().method() !== "PUT" || (saves += 1) > 1) return route.fallback();
    const answer = await route.fetch();
    await held;
    await route.fulfill({ response: answer });
  });
  await pick("chosen");
  await expect.poll(chosen).toContain(home.id);
  await pick("daily");
  letGo();
  await expect.poll(chosen, { timeout: 8000 }).not.toContain(home.id);
  await expect(source("daily")).toHaveAttribute("aria-pressed", "true");
});

signedIn("a change the server could not take is sent again by itself", async ({ page }, info) => {
  const home = HOME[info.project.name];
  signedIn.skip(!home, "Desktop and phone cover it");
  await openApp(page);
  await openTab(page, "transactions");
  await page.locator('[data-action="txn-type"][data-value="invest"]').click();
  await page.locator(`[data-action="txn-country"][data-value="${home.id}"]`).click();
  const source = (value) => page.locator(`[data-action="invest-source"][data-value="${value}"]`);
  const pick = async (value) => {
    await source(value).click();
    await page.locator('[data-action="invest-source-confirm"]').click();
    await expect(source(value)).toHaveAttribute("aria-pressed", "true");
  };
  const chosen = async () => (await (await page.request.get("/api/ledger")).json()).ledger.investChosen || [];
  let down = true, turnedAway = 0;
  await page.route("**/api/ledger", async (route) => {
    if (route.request().method() !== "PUT" || !down) return route.fallback();
    turnedAway += 1;
    await route.abort("connectionfailed");
  });
  await pick("chosen");
  await expect(page.locator(".toast")).toContainText("Not saved yet");
  // Leaving now would lose it, so the browser asks first.
  const asks = () => page.evaluate(() => { const leave = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(leave); return leave.defaultPrevented; });
  expect(await asks()).toBe(true);
  expect(await chosen()).not.toContain(home.id);
  // Nobody touches anything: the next try takes it.
  down = false;
  await expect.poll(chosen, { timeout: 12_000 }).toContain(home.id);
  await expect.poll(asks).toBe(false);
  expect(turnedAway).toBeLessThan(4);
  // Back online, it goes at once rather than at the next try.
  down = true;
  await pick("daily");
  await expect.poll(asks).toBe(true);
  await expect(page.locator(".toast")).toContainText("Not saved yet");
  down = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(chosen, { timeout: 3000 }).not.toContain(home.id);
});
