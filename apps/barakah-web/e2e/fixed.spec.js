import { expect, expectNoSidewaysScroll, openApp, openTab, signedIn } from "./fixtures.js";

signedIn.setTimeout(90_000);
signedIn.describe.configure({ mode: "serial" });

for (const theme of ["light", "dark"]) {
  signedIn(`a fixed cost can be changed and deleted by month and by category (${theme})`, async ({ page }, info) => {
    await openApp(page, theme);
    await openTab(page, "transactions");
    await page.locator('[data-action="txn-type"][data-value="fixed"]').click();
    await page.locator('[data-action="txn-country"][data-value="US"]').click();
    const view = (value) => page.locator(`[data-action="txn-view"][data-value="${value}"]`).click();
    const form = page.locator("[data-txn-add-form]");
    const name = `Water ${theme} ${Math.floor(Math.random() * 1e6)}`;
    const add = async (amount) => {
      await page.locator('[data-action="add-txn"]:visible').first().click();
      await form.locator('[data-txn-add="label"]').fill(name);
      await form.locator('[data-txn-add="amount"]').fill(String(amount));
      await form.locator('button[type="submit"]').click();
      await expect(form).toHaveCount(0);
    };
    const confirm = page.locator("[data-txn-delete-confirm]");
    // As in Daily: click the line, and Delete is at the end of its form.
    const remove = async (line) => {
      await line.click();
      await form.getByRole("button", { name: "Delete" }).click();
    };
    await view("month");
    await add(41);
    const rows = page.locator(".y-row").filter({ hasText: name });
    await expect(rows).toHaveCount(1);
    await expectNoSidewaysScroll(page);
    await info.attach("month", { body: await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${info.project.name}-${theme}-month.png` : undefined }), contentType: "image/png" });

    // By category: one line is changed right there, and its group stays open afterwards.
    await view("category");
    const group = page.locator(".y-group").filter({ hasText: name });
    await group.locator("summary").first().click();
    await rows.click();
    await form.locator('[data-txn-add="amount"]').fill("42");
    await form.locator('button[type="submit"]').click();
    await expect(rows).toContainText("$42");
    await expect(rows).toBeVisible();

    // Two of the same name open to one line each, so the right one is deleted.
    await add(77);
    const cat = page.locator(".y-cat").filter({ hasText: name });
    await expect(cat.locator("summary")).toContainText("2 transactions");
    await cat.locator("summary").click();
    const lines = cat.locator(".y-row");
    await expect(lines).toHaveCount(2);
    await expectNoSidewaysScroll(page);
    await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${info.project.name}-${theme}-category.png` : undefined });
    const seventySeven = lines.filter({ hasText: "$77" });
    await remove(seventySeven);
    await page.locator("[data-txn-delete-modal]").getByRole("button", { name: "Cancel" }).click();
    await expect(lines).toHaveCount(2);
    await remove(seventySeven);
    await confirm.click();
    await expect(rows).toHaveCount(1);
    await expect(rows).toContainText("$42");
    await remove(rows);
    await confirm.click();
    await expect(rows).toHaveCount(0);
  });
}

for (const theme of ["light", "dark"]) {
  signedIn(`Expenses, Income, Invest and Fixed each show this year beside last year (${theme})`, async ({ page }) => {
    await openApp(page, theme);
    await openTab(page, "transactions");
    let seen = 0;
    for (const type of ["expense", "income", "invest", "fixed"]) {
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
    for (const type of ["expense", "income", "invest", "fixed"]) {
      await page.locator(`[data-action="txn-type"][data-value="${type}"]`).click();
      await expect(all).toHaveAttribute("aria-pressed", "true");
      await expectNoSidewaysScroll(page);
    }
    // A line is changed in its own country and money, from the list of all of them.
    const name = `Together ${theme} ${Math.floor(Math.random() * 1e6)}`;
    const form = page.locator("[data-txn-add-form]");
    await page.locator('[data-action="add-txn"][data-home="IN"]').click();
    await form.locator('[data-txn-add="label"]').fill(name);
    await form.locator('[data-txn-add="amount"]').fill("900");
    await form.locator('button[type="submit"]').click();
    await expect(form).toHaveCount(0);
    await page.locator('[data-action="txn-view"][data-value="month"]').click();
    const row = page.locator(".y-row").filter({ hasText: name });
    await expect(row).toContainText("₹900 a month");
    await page.screenshot({ path: process.env.SHOTS ? `${process.env.SHOTS}/${info.project.name}-${theme}-together.png` : undefined });
    await row.click();
    await expect(form.locator('[data-txn-add="amount"]')).toHaveValue("900");
    await form.getByRole("button", { name: "Delete" }).click();
    await page.locator("[data-txn-delete-confirm]").click();
    await expect(row).toHaveCount(0);
    await expect(all).toHaveAttribute("aria-pressed", "true");
  });
}
