import { expect, openApp, openTab, signedIn } from "./fixtures.js";
import { freshBook } from "../src/daily/book.js";

signedIn.setTimeout(60_000);
/** A made-up Daily of this page's own, so no other test's book is touched. */
async function start(page, { rates = { INR: 93.5, JPY: 160 }, theme = "light" } = {}) {
  const wallet = (id, name, currency, color, icon) => ({ id, name, kind: "spending", icon, color, currency, opening: 5000, inNetWorth: true, archived: false });
  const kept = { book: freshBook(), saves: 0 };
  kept.book.wallets = [wallet("us", "Everyday bank", "USD", "#3D7A9A", "creditcard.fill"), wallet("in", "India bank", "INR", "#C8793A", "building.columns.fill"), wallet("us2", "Cash", "USD", "#5F9A46", "banknote.fill")];
  await page.route("**/api/rates", (route) => (rates ? route.fulfill({ json: { ok: true, rates, months: {} } }) : route.fulfill({ status: 503, json: { ok: false, error: "No rates" } })));
  await page.route((url) => url.pathname === "/api/daily", async (route) => {
    if (route.request().method() === "PUT") {
      kept.book = route.request().postDataJSON().book;
      kept.saves += 1;
      return route.fulfill({ json: { ok: true, updatedAt: `2026-12-31T00:00:${String(kept.saves).padStart(2, "0")}.000Z` } });
    }
    return route.fulfill({ json: { ok: true, book: kept.book, updatedAt: "2026-12-31T00:00:00.000Z", people: [], others: [] } });
  });
  await openApp(page, theme);
  await openTab(page, "daily");
  await expect(page.locator(".d-hero")).toBeVisible();
  return kept;
}
const openNew = async (page) => {
  await page.getByRole("button", { name: "Add a transaction" }).click();
  const form = page.getByRole("dialog");
  await form.getByText("Transfer", { exact: true }).click();
  if (!(await form.locator('[data-go="to"]').textContent()).includes("India bank")) {
    await form.locator('[data-go="to"]').click();
    await page.getByRole("dialog").last().getByText("India bank").first().click();
  }
  return form;
};
const save = async (page) => {
  await page.getByRole("dialog").locator('[type="submit"]').click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
};
const shot = (page, name, project) => process.env.LOOK ? page.screenshot({ path: `${process.env.LOOK}/web-${project}-${name}.png` }) : null;

signedIn("a transfer between currencies takes today's rate or one's own, with a fee, and keeps it", async ({ page }, { project }) => {
  const kept = await start(page);
  let form = await openNew(page);
  await form.locator('[name="amount"]').fill("1000");
  await expect(form.getByRole("radio", { name: "Today's rate" })).toBeChecked();
  await expect(form.locator("#d-rate-words")).toHaveText("1 USD = ₹93.50 today");
  await expect(form.locator("#d-arrives")).toHaveText("₹93,500.00");
  await shot(page, "today", project.name);

  await form.getByText("My rate", { exact: true }).click();
  const [rate, arrives, words] = [form.getByLabel("1 US Dollar in Indian Rupee"), form.getByLabel("Amount that arrives in Indian Rupee"), form.locator("#d-rate-words")];
  await expect(rate).toHaveValue("93.5");
  await expect(words).toHaveText("Same as today's rate");
  await rate.fill("");
  await rate.pressSequentially("93.1");
  await expect(rate).toBeFocused();
  await expect(arrives).toHaveValue("93100");
  await expect(words).toHaveText("₹0.40 less per dollar than today's ₹93.50");
  await arrives.fill("93,000");
  await expect(rate).toHaveValue("93");
  await form.locator('[name="amount"]').fill("2000");
  await expect(arrives).toHaveValue("186000");
  await rate.fill("0");
  await expect(words).toHaveText("Use a number above 0.");
  await expect(form.locator('[type="submit"]')).toBeDisabled();
  await rate.fill("93");
  await form.getByLabel("Fee in US Dollar").fill("3.99");
  await shot(page, "mine", project.name);
  // Nothing is wider than the page, and every target is tall enough.
  expect(await form.evaluate((x) => x.scrollWidth <= x.clientWidth)).toBe(true);
  for (const box of [rate, arrives]) expect((await box.boundingBox()).height).toBeGreaterThanOrEqual(43.5);
  await save(page);
  expect(kept.saves).toBe(1);
  expect(kept.book.entries).toHaveLength(2);
  const [sent, fee] = kept.book.entries;
  expect(sent).toMatchObject({ type: "transfer", amount: 2000, toAmount: 186000, wallet: "us", to: "in" });
  expect(fee).toMatchObject({ type: "expense", amount: 3.99, wallet: "us", category: "fees", note: "Transfer fee", date: sent.date });

  // The next one opens on one's own rate, with the last one filled in. A repeating one has no fee.
  form = await openNew(page);
  await expect(form.getByRole("radio", { name: "My rate" })).toBeChecked();
  await expect(form.getByLabel("1 US Dollar in Indian Rupee")).toHaveValue("93");
  await form.getByRole("button", { name: "Swap the two wallets" }).click();
  await form.locator('[name="amount"]').fill("9300");
  await expect(form.getByLabel("Amount that arrives in US Dollar")).toHaveValue("100");
  await form.locator('[data-go="to"]').click();
  await page.getByRole("dialog").last().getByText("Cash", { exact: true }).first().click();
  await expect(form.getByLabel("Amount that arrives in US Dollar")).toHaveValue("100");
  await form.locator('[data-go="wallet"]').click();
  await page.getByRole("dialog").last().getByText("Everyday bank").first().click();
  await expect(form.locator(".d-rate")).toHaveCount(0);
});

signedIn("a saved transfer stays as it was unless its money is changed", async ({ page }) => {
  const kept = await start(page);
  const date = new Date().toISOString().slice(0, 10);
  const move = (id, note, more) => ({ id, type: "transfer", amount: 1000, wallet: "us", to: "in", category: "transfer", note, date, ...more });
  kept.book.entries = [move("new", "With an amount", { toAmount: 93123.456789 }), move("old", "From long ago")];
  await page.reload();
  await openTab(page, "daily");
  const edit = async (note) => {
    await page.locator('.daily [data-d="entry"]', { hasText: note }).first().click();
    return page.getByRole("dialog");
  };
  let form = await edit("With an amount");
  await expect(form.getByLabel("1 US Dollar in Indian Rupee")).toHaveValue("93.1235");
  await expect(form.locator('[name="fee"]')).toHaveCount(0);
  await form.getByLabel("Note").fill("With an amount, seen");
  await save(page);
  expect(kept.book.entries.find((x) => x.id === "new")).toMatchObject({ note: "With an amount, seen", toAmount: 93123.456789 });
  form = await edit("From long ago");
  await form.getByLabel("Note").fill("From long ago, seen");
  await save(page);
  expect(kept.book.entries.find((x) => x.id === "old")).not.toHaveProperty("toAmount");
  form = await edit("With an amount");
  await form.getByLabel("1 US Dollar in Indian Rupee").fill("90");
  await save(page);
  expect(kept.book.entries.find((x) => x.id === "new").toAmount).toBe(90000);
});

signedIn("without today's rate one's own still works, also on a narrow dark phone with large words", async ({ page }, { project }) => {
  if (project.name === "phone") await page.setViewportSize({ width: 320, height: 700 });
  const kept = await start(page, { rates: null, theme: "dark" });
  const form = await openNew(page);
  await form.locator('[name="amount"]').fill("1000");
  await expect(form.locator("#d-rate-words")).toHaveText("Today's rate is not available right now. Choose My rate and type it.");
  await expect(form.locator('[type="submit"]')).toBeDisabled();
  await form.getByText("My rate", { exact: true }).click();
  await form.getByLabel("1 US Dollar in Indian Rupee").fill("93.1");
  await page.evaluate(() => { document.documentElement.style.fontSize = "200%"; });
  await form.locator(".d-rate").scrollIntoViewIfNeeded();
  await shot(page, "offline-dark", project.name);
  expect(await form.evaluate((x) => x.scrollWidth <= x.clientWidth)).toBe(true);
  await page.evaluate(() => { document.documentElement.style.fontSize = ""; });
  await save(page);
  expect(kept.book.entries[0].toAmount).toBe(93100);
});
