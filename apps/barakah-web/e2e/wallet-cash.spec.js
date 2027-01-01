/** Wallets: cash that waits in a brokerage is never called invested. On the page, in a wallet and at the top, in every size. */
import AxeBuilder from "@axe-core/playwright";
import { expect, expectNoSidewaysScroll, openApp, openTab, signedIn } from "./fixtures.js";

const base = { currency: "USD", country: "US", icon: "building.columns.fill", color: "#3B8EA5", inNetWorth: true, archived: false };
const wallets = [
  { ...base, id: "mostly", name: "Long named everyday brokerage", kind: "investing", opening: 11000, start: 11600, cash: 8000 },
  { ...base, id: "allcash", name: "New brokerage", kind: "investing", opening: 4200, start: 4200, cash: 4200 },
  { ...base, id: "unsaid", name: "Fund", kind: "investing", opening: 900, start: 750 },
  { ...base, id: "till", name: "Purse", kind: "cash", opening: 70 },
];

for (const theme of ["light", "dark"]) signedIn(`cash in an investment wallet is not called invested (${theme})`, async ({ page }, info) => {
  await page.route("**/api/daily*", async (route) => {
    // Nothing is saved: these wallets are only shown.
    if (route.request().method() !== "GET") return route.abort();
    const body = await (await page.request.get(route.request().url())).json();
    const book = body.book ?? {};
    return route.fulfill({ json: { ...body, book: { version: 1, groups: [], categories: [], bills: [], budget: { sections: [] }, ...book, settings: { ...book.settings, currency: "USD", decimals: true, roundTotals: false }, wallets, entries: [] } } });
  });
  await openApp(page, theme);
  await openTab(page, "daily/wallets");
  const card = page.locator(".d-panel").filter({ has: page.locator(".d-invest-top") });
  await expect(card.locator(".d-invest-top")).toContainText("Invested now$3,900.00");
  await expect(card.locator(".d-invest-top")).toContainText("Cash, not invested$12,200.00");
  await expect(card.locator(".d-invest-top")).toContainText("Account total $16,100.00");
  const mostly = card.locator(".d-row").filter({ hasText: "Long named everyday brokerage" });
  await expect(mostly.locator(".d-amount")).toHaveText("$3,000.00");
  // $600 of the $3,600 that was invested, not of the $11,600 put in.
  await expect(mostly).toContainText("Loss $600.00 (16.7%)");
  await expect(card.locator(".d-row").filter({ hasText: "New brokerage" }).locator(".d-amount")).toHaveText("$0.00");
  const top = page.locator(".d-worth");
  await expect(top).toContainText("Cash$12,270.00$12,200.00 waits in Investments");
  await expect(top).toContainText("Investments$3,900.00and $12,200.00 in cash");
  await expectNoSidewaysScroll(page);
  const shot = async (name) => process.env.SHOTS && page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-${name}-${theme}.png`, fullPage: true });
  await shot("wallets");
  const { violations } = await new AxeBuilder({ page }).include(".d-invest-top").withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
  await mostly.click();
  await expect(page.locator(".d-invest-card")).toContainText("Invested now$3,000.00");
  await expect(page.locator(".d-invest-card")).toContainText("You put in $11,600.00, cash included.");
  await shot("wallet");
});
