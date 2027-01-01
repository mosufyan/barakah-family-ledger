/** "Only what's invested": a wallet new in the year is known to have begun with no cash, and a figure that still includes cash says so. */
import AxeBuilder from "@axe-core/playwright";
import { expect, expectNoSidewaysScroll, openApp, openTab, signedIn } from "./fixtures.js";

const list = (known) => ({ country: "US", name: "USA", year: 2026, current: true, currency: "USD", canPick: true, total: 1, totalText: known ? "$3,610.50" : "$9,510.50", more: [], groups: [{
  kind: "stocks", name: "Stocks / shares", count: "invested", countText: "Only what’s invested", mixed: false, show: "invested", canShow: true, choices: ["all", "invested", "none"],
  big: { label: "Still includes cash", amount: 1, text: known ? "$3,610.50" : "$9,510.50" }, under: null, gain: null, notes: [], waiting: { label: "Cash waiting to be invested", amount: 5900, text: "$5,900" }, suggest: "invested",
  wallets: [
    { id: "a", name: "Everyday brokerage with a long name", currency: "USD", count: "invested", own: false, private: false, amount: 1, text: "$3,610.50", unsure: true, label: "Moved in, cash included", notes: ["This still counts everything moved in. Type the cash it held on 1 Jan 2026 to leave it out."], cash: [{ year: 2026, label: "Cash in it on 1 Jan 2026", amount: null }] },
    { id: "b", name: "New brokerage", currency: "USD", count: "invested", own: false, private: false, amount: 1, text: known ? "$0" : "$5,900", unsure: !known, label: known ? "Invested" : "Moved in, cash included", notes: known ? [] : ["This still counts everything moved in. The wallet was new in 2026, so it held no cash on 1 Jan: use $0."], cash: [{ year: 2026, label: "Cash in it on 1 Jan 2026", amount: known ? 0 : null, ...(known ? {} : { suggest: 0, suggestText: "Use $0" }) }] },
  ] }] });

for (const theme of ["light", "dark"]) signedIn(`the cash a new wallet began with takes one tap (${theme})`, async ({ page }, info) => {
  let known = false; const sent = [];
  await page.route("**/api/daily", async (route) => {
    const body = route.request().method() === "POST" ? route.request().postDataJSON() : null;
    if (!body?.invest) return route.fallback();
    if (body.invest.change) sent.push(body.invest);
    if (body.invest.save) known = true;
    return route.fulfill({ json: { updatedAt: "2026-12-01T00:00:00.000Z", saved: body.invest.save, invest: list(known), change: body.invest.change ? { asks: true, before: 9510.5, after: 3610.5, beforeText: "$9,510.50", afterText: "$3,610.50", years: [], notes: [] } : null } });
  });
  await openApp(page, theme);
  await openTab(page, "transactions");
  await page.locator('[data-action="txn-type"][data-value="invest"]').click();
  await page.locator('[data-action="txn-country"][data-value="US"]').click();
  await page.locator('[data-action="invest-count"][data-value="stocks"]').click();
  await expect(page.locator(".y-count-now")).toContainText("Still includes cash");
  await expect(page.locator(".y-count-now")).toContainText("Cash waiting to be invested $5,900");
  await expect(page.locator(".y-count-tip")).toHaveText("Suggested");
  const use = page.locator("[data-count-use]");
  await expect(use).toHaveCount(1);
  await use.scrollIntoViewIfNeeded();
  await expectNoSidewaysScroll(page);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${info.project.name}-invest-cash-${theme}.png` });
  const { violations } = await new AxeBuilder({ page }).include(".y-count-form").withTags(["wcag2a", "wcag2aa"]).analyze();
  expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
  await use.click();
  await page.locator('[data-action="invest-count-yes"]').click();
  await expect.poll(() => sent.at(-1)?.save).toBe(true);
  expect(sent[0].change).toEqual({ cash: [{ id: "b", year: 2026, amount: 0 }] });
});
