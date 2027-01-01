import { expect, expectNoSidewaysScroll, openApp, openTab, signedIn, startDaily } from "./fixtures.js";

signedIn.setTimeout(90_000);
// Light and dark one after the other; desktop and phone each use their own home, so runs never meet.
signedIn.describe.configure({ mode: "serial" });
const HOME = { desktop: { id: "US", type: "roth-ira", name: "Roth IRA", money: "$", never: "nps" }, phone: { id: "IN", type: "mutual-funds", name: "Mutual funds", money: "₹", never: "roth-ira" } };

const openInvest = async (page, home) => {
  await openTab(page, "transactions");
  await page.locator('[data-action="txn-type"][data-value="invest"]').click();
  await page.locator(`[data-action="txn-country"][data-value="${home.id}"]`).click();
  await expect(page.locator(".y-count").filter({ hasText: "How your investments count" }).locator(".d-rows, p").first()).toBeVisible();
};
const choices = async (page, home) => ((await (await page.request.get("/api/daily")).json()).book?.settings?.invest ?? []).filter((x) => x.country === home.id);
/** Says how one kind counts, and yes to the change when a figure moves. */
const count = async (page, home, kind, value) => {
  const row = page.locator(`[data-action="invest-count"][data-value="${kind}"]`);
  // Without a wallet, the kind is in the menu below the list until it is picked.
  if (await row.count()) {
    await row.click();
    await page.locator(`input[name="count"][value="${value}"]`).check();
  } else await page.locator("[data-invest-more]").selectOption(kind);
  const yes = page.locator('[data-action="invest-count-yes"]');
  await expect.poll(async () => {
    if (await yes.isVisible()) await yes.click().catch(() => {});
    return (await choices(page, home)).some((x) => x.kind === kind && x.count === value);
  }).toBe(true);
  await expect(yes).toHaveCount(0);
  // A kind without a wallet leaves the list, and its form with it, once nothing is picked.
  const done = page.locator('.y-count-form [data-action="invest-close"]');
  if (await done.count()) await done.click();
  await expect(page.locator(".y-count-form, .y-count-change")).toHaveCount(0);
};

/** One flow, start to finish, the way a person uses it: every add, edit and delete is checked on the page. */
for (const theme of ["light", "dark"]) {
  signedIn(`investments you choose: add, change, repeat and delete (${theme})`, async ({ page }, info) => {
    const home = HOME[info.project.name];
    signedIn.skip(!home, "Desktop and phone cover it");
    await openApp(page, theme);
    await startDaily(page);
    await openInvest(page, home);
    // Typed by hand: this kind has no wallet in Daily, or had its turn in the run before.
    await count(page, home, home.type, "pick");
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
      await form.locator(`[data-pick-category="${home.type}"]`).click();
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
      // Leave the shared household as other tests expect it: nothing typed here counts any more.
      await page.keyboard.press("Escape");
      await count(page, home, home.type, "all");
      await expect(page.locator(".y-row").filter({ hasText: shares })).toHaveCount(0);
    }
  });
}

/** Something the whole household keeps: one line typed under Fixed. */
const fixedLine = async (page, home) => {
  await openApp(page);
  await openTab(page, "transactions");
  await page.locator('[data-action="txn-type"][data-value="fixed"]').click();
  await page.locator(`[data-action="txn-country"][data-value="${home.id}"]`).click();
  const label = `Waits ${Math.floor(Math.random() * 1e6)}`;
  const row = page.locator(".y-row").filter({ hasText: label });
  const form = page.locator("[data-txn-add-form]");
  return {
    add: async () => {
      await page.locator('[data-action="add-txn"]:visible').first().click();
      await form.locator('[data-txn-add="label"]').fill(label);
      await form.locator('[data-txn-add="amount"]').fill("12");
      await form.locator('button[type="submit"]').click();
      await expect(row).toHaveCount(1);
    },
    remove: async () => {
      await row.click();
      await form.locator('[data-action="txn-delete"]').click();
      await page.locator("[data-txn-delete-confirm]").click();
      await expect(row).toHaveCount(0);
    },
    kept: async () => JSON.stringify((await (await page.request.get("/api/ledger")).json()).ledger.years).includes(label),
  };
};

signedIn("a change made while the one before it is still being saved is saved too", async ({ page }, info) => {
  const home = HOME[info.project.name];
  signedIn.skip(!home, "Desktop and phone cover it");
  const line = await fixedLine(page, home);
  // The server has the first save, but its answer is slow, as on a weak connection.
  let letGo;
  const held = new Promise((resolve) => (letGo = resolve));
  let holding = false;
  await page.route("**/api/ledger", async (route) => {
    if (route.request().method() !== "PUT" || holding) return route.fallback();
    const answer = await route.fetch();
    // Another screen size saving at the same moment has it asked for again: only the one that was kept is held.
    if (answer.ok()) { holding = true; await held; }
    await route.fulfill({ response: answer });
  });
  await line.add();
  await expect.poll(line.kept).toBe(true);
  await line.remove();
  letGo();
  await expect.poll(line.kept, { timeout: 8000 }).toBe(false);
});

signedIn("a change the server could not take is sent again by itself", async ({ page }, info) => {
  const home = HOME[info.project.name];
  signedIn.skip(!home, "Desktop and phone cover it");
  const line = await fixedLine(page, home);
  let down = true, turnedAway = 0;
  await page.route("**/api/ledger", async (route) => {
    if (route.request().method() !== "PUT" || !down) return route.fallback();
    turnedAway += 1;
    await route.abort("connectionfailed");
  });
  await line.add();
  await expect(page.locator(".toast")).toContainText("Not saved yet");
  // Leaving now would lose it, so the browser asks first.
  const asks = () => page.evaluate(() => { const leave = new Event("beforeunload", { cancelable: true }); window.dispatchEvent(leave); return leave.defaultPrevented; });
  expect(await asks()).toBe(true);
  expect(await line.kept()).toBe(false);
  // Nobody touches anything: the next try takes it.
  down = false;
  await expect.poll(line.kept, { timeout: 12_000 }).toBe(true);
  await expect.poll(asks).toBe(false);
  expect(turnedAway).toBeLessThan(4);
  // Back online, it goes at once rather than at the next try.
  down = true;
  await line.remove();
  await expect.poll(asks).toBe(true);
  await expect(page.locator(".toast")).toContainText("Not saved yet");
  down = false;
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect.poll(line.kept, { timeout: 3000 }).toBe(false);
});
