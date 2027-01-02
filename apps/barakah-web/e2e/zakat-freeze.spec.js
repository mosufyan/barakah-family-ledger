import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import AxeBuilder from "@axe-core/playwright";
import { signInToConsole } from "./appOwner.js";
import { expect, expectNoSidewaysScroll, openTab, test } from "./fixtures.js";

/** Pictures to look at, only when a place for them is given. */
const PICTURES = process.env.ZAKAT_PICTURES;
const line = (id, category, amount) => ({ id, label: category, category, amount });
const LEDGER = {
  activeYear: "2026", onboardingDone: true, homes: ["US", "IN"],
  years: Object.fromEntries(["2024", "2025", "2026", "2027"].map((id) => [id, {
    id, label: id, summary: { fxRate: 83 }, fxFrozen: true, items: id === "2026" ? [line("zk", "zakat", 41500)] : [], income: [],
    usaIncome: id === "2027" ? [] : [line(`i${id}`, "salary", 24000)], usaItems: id === "2027" ? [] : [line(`e${id}`, "groceries", 14000)],
    usaInvestItems: id === "2027" ? [] : [line(`v${id}`, "stocks", 2000), line(`o${id}`, "529-plan", 500)],
    zakatAssets: id === "2026" ? [{ id: "gold1", category: "gold", label: "Gold", manual: true, grams: 20, karat: "22", liveRatePerGram: 75, amount: 1500, currency: "USD", country: "US" }, { id: "lent", category: "loans-given", label: "Money you lent", manual: true, amount: 400, currency: "USD", country: "US" }] : [],
  }])),
};

test("a year's Zakat is frozen, stays as it is, and is unfrozen by the owner", async ({ page, browser }, info) => {
  test.slow();
  const tag = `${info.project.name}-${randomUUID().slice(0, 8)}`, email = `amina-${tag}@example.test`;
  await signInToConsole(page);
  await page.locator(".c-nav").getByRole("button", { name: "Start links" }).click();
  await page.getByLabel("Their email").fill(email);
  await page.getByLabel("Household name").fill(`Made-up ${tag}`);
  await page.getByRole("button", { name: "Make the link" }).click();
  const link = await page.getByLabel("Start link").inputValue();

  const own = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { "x-real-ip": `test-${tag}` } });
  const her = await own.newPage();
  await her.route(/xaus\.com/, (route) => route.fulfill({ json: { xau: { price: 120 }, silver_usd_oz: 30, fx_rate: 83 }, headers: { "access-control-allow-origin": "*" } }));
  await her.goto(link.replace(/^https?:\/\/[^/]+/, ""));
  await her.getByLabel("Your email").fill(email);
  await her.getByLabel("Your name").fill("Amina Made-up");
  await her.getByLabel("Choose a password").fill(`e2e-only-${tag}`);
  await her.getByRole("button", { name: "Start the household" }).click();
  await expect.poll(async () => (await her.request.get("/api/auth/me")).json().then((m) => m.authenticated)).toBe(true);
  const ledger = async () => (await her.request.get("/api/ledger")).json();
  const headers = { origin: new URL(her.url()).origin };
  const put = async (change) => {
    const now = await ledger();
    const next = now.ledger;
    change(next);
    const r = await her.request.put("/api/ledger", { headers, data: { expectedUpdatedAt: now.updatedAt || "new", ledger: next } });
    expect(r.ok()).toBe(true);
  };
  await put((l) => Object.assign(l, LEDGER));
  const open = async (theme = "light") => {
    await her.evaluate((t) => localStorage.setItem("family-ledger-theme", t), theme);
    await her.reload();
    await expect(her.locator(".tabs")).toBeVisible();
    await openTab(her, "zakat");
  };
  const picture = async (name) => {
    if (!PICTURES) return;
    mkdirSync(PICTURES, { recursive: true });
    await her.screenshot({ path: `${PICTURES}/${info.project.name}-${name}.png`, fullPage: !/sheet/.test(name) });
  };
  const accessible = async () => {
    const { violations } = await new AxeBuilder({ page: her }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
  };
  const due = her.locator(".zakat-due-row .num");

  for (const theme of ["light", "dark"]) {
    await open(theme);
    await picture(`open-${theme}`);
    await accessible();
  }
  await expect(her.locator(".zakat-years-note")).toHaveText("Counts 2024 and 2025.");
  await her.getByLabel("Investments count as").selectOption("worth");
  await expect(her.locator(".zakat-rules")).toContainText("so what was invested counts there");
  await her.getByLabel("Investments count as").selectOption("invested");
  const before = await due.innerText();

  await her.locator('[data-action="zakat-freeze"]').click();
  const dialog = her.getByRole("dialog");
  await expect(dialog).toContainText("₹41,500 given in India counts as $500, at ₹83 for $1.");
  await picture("freeze-sheet-dark");
  await accessible();
  await dialog.getByRole("switch", { name: "Count as fully given" }).check();
  await dialog.getByRole("button", { name: "Freeze", exact: true }).click();
  await expect(her.locator(".zakat-frozen")).toContainText("by Amina Made-up");
  await expect(her.locator(".zakat-frozen")).toContainText(/Settled, \$[\d.,]+ apart/);
  await expect(her.locator('[data-action="add-zakat-asset"]')).toHaveCount(0);
  await expect(her.getByLabel("Investments count as")).toBeDisabled();

  // Earlier years and an old app's save change, and the frozen figure does not.
  await put((l) => {
    l.years[2025].usaIncome[0].amount = 90000;
    delete l.years[2026].zakatFrozen;
    l.years[2026].zakatAssets = [];
  });
  for (const theme of ["light", "dark"]) {
    await open(theme);
    await expect(due).toHaveText(before);
    await expect(her.locator(".zakat-moved")).toContainText("Your records have changed since you froze this. The frozen figures stay.");
    await picture(`frozen-${theme}`);
    await accessible();
    await expectNoSidewaysScroll(her);
  }
  await her.getByRole("button", { name: "See what changed" }).click();
  await expect(dialog).toContainText("Cash (savings account)");
  await picture("changes-sheet-dark");
  await accessible();
  await dialog.getByRole("button", { name: "Close" }).click();

  // An editor sees that it is frozen and by whom, and can neither change nor unfreeze it.
  const invited = await her.request.post("/api/invites", { headers, data: { email: `omar-${tag}@example.test`, name: "Omar Made-up", role: "editor" } });
  const inviteToken = decodeURIComponent((await invited.text()).match(/#invite=([^"\\&]+)/)[1]);
  const two = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { "x-real-ip": `test-omar-${tag}` } });
  const his = await two.newPage();
  await his.goto("/");
  expect((await his.request.post("/api/auth/register", { headers, data: { email: `omar-${tag}@example.test`, name: "Omar Made-up", password: `e2e-only-${tag}`, inviteToken } })).ok()).toBe(true);
  await his.reload();
  await expect(his.locator(".tabs")).toBeVisible();
  await openTab(his, "zakat");
  await expect(his.locator(".zakat-frozen")).toContainText("Only the household owner can unfreeze it.");
  await expect(his.locator('[data-action="zakat-unfreeze"], [data-action="add-zakat-asset"], [data-action="zakat-freeze"]')).toHaveCount(0);
  await two.close();

  await her.locator('[data-action="zakat-unfreeze"]').click();
  await her.getByRole("button", { name: "Unfreeze", exact: true }).last().click();
  await expect(due).not.toHaveText(before);
  await expect.poll(async () => (await ledger()).ledger.years[2026].zakatFrozen ?? null).toBeNull();

  // A new year skips the one before, and copies what is ticked.
  await put((l) => { l.activeYear = "2027"; });
  await her.evaluate(() => localStorage.removeItem("family-ledger-v2"));
  await open("light");
  if (!(await her.locator(".zakat-years-note").innerText()).includes("2026 is skipped")) await her.locator("select[data-action=\"year\"], [data-action=\"year\"]").first().selectOption("2027").catch(() => {});
  await expect(her.locator(".zakat-years-note")).toHaveText("Counts 2024 and 2025. 2026 is skipped: it has not been a full year.");
  await her.locator('[data-action="zakat-copy"]').click();
  await dialog.locator('input[name="row"]').first().check();
  await dialog.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(dialog).toContainText("Today’s price must be looked up first.");
  await dialog.getByRole("button", { name: "Look up today’s price" }).click();
  await expect(dialog).toContainText("Priced again with today’s price");
  await picture("copy-sheet-light");
  await accessible();
  await dialog.getByRole("button", { name: "Copy", exact: true }).click();
  await expect(her.locator('[data-zakat-category="gold"]')).toContainText("$2,200");
  await expect(her.locator('[data-action="zakat-copy"]')).toHaveCount(0);
  await picture("new-year-light");
  await own.close();
});
