// What each clip does (scripts/web-films.mjs records them). Each does its guide's steps as the guide words them,
// with film.step() where the next one begins. `from` is the page it starts on, `before` prepares it off camera,
// `zakatDay` films it in January 2027, when Zakat counts what people have,
// and `after` puts back what the recorder does not put back by itself (the Daily and the family's years it does).
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FILES = fileURLToPath(new URL("../../barakah-ios/Films/server/", import.meta.url));
const TAB = { daily: '.tabs [data-tab="daily"][data-place="overview"]', budget: '.tabs [data-place="budget"]', wallets: '.tabs [data-place="wallets"]', zakat: '.tabs [data-tab="zakat"]' };
const FAMILY = ".tabs .pill:has-text('Family')";
const act = (name, value) => `[data-action="${name}"]${value === undefined ? "" : `[data-value="${value}"]`}`;
const d = (name, value) => `[data-d="${name}"]${value === undefined ? "" : `[data-v="${value}"]`}`;
const part = (name) => `[aria-pressed]${d("part", name)}`;
const go = (name, id) => `dialog[open] [data-go="${name}"]${id === undefined ? "" : `[data-id="${id}"]`}`;
/** The window in front. */
const TOP = ':is(dialog[open], [role="dialog"])';
const SAVE = "dialog[open] button.primary";
const field = (name) => `${TOP} [name="${name}"]`;
/** A choice, switch or tick: the words around it are what a person clicks. */
const label = (name, value) => `${TOP} label:has([name="${name}"]${value === undefined ? "" : `[value="${value}"]`})`;
const words = (f, text, exact = true) => f.page.getByText(text, { exact });
const button = (f, name) => f.page.getByRole("button", { name });

/** Settings, Manage household, Activity or Daily tools: each is under More at this size. */
async function menu(f, tab, page, tabOf) {
  await f.tap(".b-more", { then: 0.45 });
  await f.tap(tab === "tools" ? '.tabs [data-place="tools"]' : `.tabs [data-tab="${tab}"]`, { then: 0.6 });
  if (page) await f.tap(`.s-menu [data-page="${page}"]`, { then: 0.6, top: 20, bottom: 40 });
  if (tabOf) await f.tap(`.s-tabs [data-part="${tabOf}"]`, { then: 0.6 });
}
async function save(f, then = 0.9) { await f.tap(SAVE, { then, top: 10 }); }
const chat = "textarea[name=message]:visible";
async function say(f, text, then = 1.8) {
  await f.type(chat, text, { delay: 42, top: 0, bottom: 20 });
  await f.tap("[data-assistant-send]", { then, top: 0, bottom: 10 });
}
/** The assistant, with its offer to understand better put away. */
const quietly = async (f) => {
  await f.page.locator("[data-assistant-fab]").click();
  const no = f.page.locator("[data-assistant-understand-no]");
  if (await no.waitFor({ timeout: 1500 }).then(() => true, () => false)) await no.click();
  await f.page.locator("[data-assistant-close]:visible").click();
};
const openChat = async (f) => { await f.tap("[data-assistant-fab]", { then: 0.7, bottom: 0 }); await f.tap("[data-assistant-expand]:visible", { then: 0.7, top: 0 }); };
/** Moves the chat a little, as a reader would. */
const readChat = async (f, by) => { await f.move(590, 520); await f.scroll(by); };

/* ---------- Zakat is filmed on a day of its own, in January 2027 ---------- */
const ZAKAT_TODAY = "2027-01-28";
/** What the family has done before that day: Amina counts her money, gave a part, and knows what the house loan takes each month. @param {(method: string, path: string, data?: object) => Promise<any>} api */
export async function zakatFamily(api) {
  const { book, updatedAt } = await api("GET", `/api/daily?today=${ZAKAT_TODAY}`);
  // The two years of made-up shopping leave some accounts far too full and others below nothing.
  const change = { checking: -55000, card: 16188, cashus: 500, inbank: 250000, incash: 20000 };
  for (const wallet of book.wallets) wallet.opening += change[wallet.id] ?? 0;
  // Almost all of 2026's Zakat was given, so that a little is left when the year is frozen.
  book.entries = book.entries.filter((x) => !(x.category === "zakat" && x.date.startsWith("2026")));
  book.entries.push({ id: "zk-2026", type: "expense", amount: 1780, wallet: "checking", category: "zakat", note: "Zakat for the year", date: "2026-03-12" });
  book.entries.push({ id: "zk-given", type: "expense", amount: 400, wallet: "checking", category: "zakat", note: "Zakat, first part", date: "2027-01-15" });
  await api("PUT", "/api/daily", { book, expectedUpdatedAt: updatedAt, today: ZAKAT_TODAY });
  await countMoney({ api }, true);
  await api("POST", "/api/daily", { zakat: { year: 2027, change: { debt: { wallet: "homeloan", type: "loan", monthly: 18000 } } }, today: ZAKAT_TODAY });
}
/** Whether Amina's own money counts in Zakat. */
const countMoney = (f, share) => f.api("POST", "/api/daily", { zakat: { year: 2027, change: { share } }, today: ZAKAT_TODAY });
/** Zakat again, with what was changed off camera. */
const zakatAgain = async (f) => { await f.page.reload(); await f.page.locator(TAB.zakat).click(); };
/** A line of Zakat's main page, and the way back from its page. */
const line = (f, id) => f.tap(`.zk-lines ${act("zakat-open", id)}`, { then: 1 });
const back = (f) => f.tap(act("zakat-back"), { then: 0.7 });

export const films = {
  /* ---------- Family ---------- */
  dashboard: { play: async (f) => {
    await f.tap(FAMILY); await f.pause(0.6);
    await f.step(); await f.tap(act("dash-home", "US")); await f.pause(0.4); await f.tap(act("dash-home", "both"));
    await f.step(); await f.tap('[data-action="year-step"][data-step="-1"]'); await f.pause(0.4); await f.tap('[data-action="year-step"][data-step="1"]');
    await f.step(); await f.tap('[data-action="open-entries"][data-type="income"]'); await f.pause(1);
  } },
  years: { from: "dashboard", play: async (f) => {
    await f.tap('summary[aria-label="More actions"]');
    await f.step(); await f.tap(act("add-year")); await f.type(field("answer"), "2027", { clear: true }); await save(f, 1.4);
    await f.step(); await f.tap('[data-action="year-step"][data-step="-1"]', { then: 1.2 }); await f.tap('[data-action="year-step"][data-step="1"]');
  } },
  "find-entry": { from: "dashboard", play: async (f) => {
    await f.tap('.b-switch [data-tab="transactions"]'); await f.tap(act("txn-country", "US")); await f.tap(act("txn-type", "expense"));
    await f.step(); await f.over(act("txn-view", "month"), { top: 60, bottom: 560 }); await f.pause(1.2);
    await f.step(); await f.tap(act("txn-view", "category")); await f.tap("summary.d-row.is-tall:has-text('Food and drinks')", { bottom: 400 }); await f.tap("summary.d-row:not(.is-tall):has-text('Groceries')", { bottom: 330 }); await f.pause(0.6);
    await f.step(); await f.tap('[data-action="year-step"][data-step="-1"]', { top: 200 }); await f.pause(0.6);
  } },
  "change-entry": { from: "daily/overview/list", play: async (f) => {
    await f.tap(`${d("entry")}:has-text('Fresh Basket')`);
    await f.step(); await f.type(field("amount"), "92.10", { clear: true, top: 10 }); await save(f, 1.3);
    await f.step(); await f.tap(`${d("entry")}:has-text('Fresh Basket')`); await f.tap(go("remove"), { then: 0.9, bottom: 20 });
    const sure = f.page.locator("dialog[open]").last().locator("button", { hasText: /^Delete/ }); if (await sure.count()) await f.tap(sure.last());
    await f.pause(0.8);
  } },
  "year-invest": { from: "dashboard", play: async (f) => {
    await f.tap('.b-switch [data-tab="transactions"]', { then: 0.5 }); await f.tap(act("txn-country", "US"), { then: 0.5 }); await f.tap(act("txn-type", "invest"));
    await f.step(); await f.tap(act("invest-count", "etf"), { bottom: 320 }); await f.tap(label("count", "invested"), { then: 1.2 });
    await f.step(); await f.pause(1.6); f.saved = true; await f.tap(f.page.locator("dialog[open], [role=dialog]").last().locator("button.primary"), { then: 1.3 });
    await f.step(); if (!(await f.page.locator(label("show", "worth")).isVisible())) await f.tap(act("invest-count", "etf"), { bottom: 320 }); await f.tap(label("show", "worth"), { then: 1.6 });
  } },
  "exchange-rate": { play: async (f) => {
    await menu(f, "settings", "rates");
    await f.step(); await f.type("#fx-rate", "94.5", { clear: true }); await f.page.keyboard.press("Tab"); await f.pause(1);
    await f.step(); await f.choose("#rates-year", "2025"); await f.tap(act("freeze-fx"), { then: 1.4 });
  } },
  activity: { play: async (f) => {
    await menu(f, "activity");
    await f.step(); await f.move(560, 560); await f.pause(0.5); await f.scroll(260); await f.pause(0.5);
    await f.step(); await f.tap(act("activity-kind", "sharing")); await f.pause(0.5);
    await f.step(); await f.tap(act("activity-who", "me")); await f.pause(0.5); await f.tap(act("activity-who", "others"));
  } },
  reports: { play: async (f) => {
    await menu(f, "settings", "backup");
    await f.step(); const kind = (v) => `label:has([name="format"][value="${v}"])`; await f.tap(kind("excel")); await f.tap(kind("pdf")); await f.tap('label:has([name="part-rates"])', { bottom: 220 });
    await f.step(); await f.tap("[data-reports-make]", { bottom: 0 }); await f.see("dialog:has(.r-finished)"); await f.pause(1); await f.over("[data-way=print]", { bottom: 20 }); await f.pause(0.6);
  } },

  /* ---------- Zakat ---------- */
  zakat: { zakatDay: true, play: async (f) => {
    await f.tap(TAB.zakat); await f.pause(0.8);
    await f.step(); await f.over(`.zk-lines ${act("zakat-open", "invest")}`, { bottom: 330 }); await f.pause(0.8); await line(f, "cash"); await f.pause(0.8); await back(f); await f.over(".zk-figure.is-counts", { top: 120, bottom: 200 }); await f.pause(1);
    await f.step(); await f.over(".zk-sums .d-pair:last-child", { top: 330 }); await f.pause(1.6);
    await f.step(); await f.tap(act("zakat-currency", "INR"), { then: 1.2 }); await f.tap(act("zakat-currency", "USD"));
  } },
  "zakat-mine": { zakatDay: true, from: "zakat", before: async (f) => { await countMoney(f, false); await zakatAgain(f); }, play: async (f) => {
    await f.tap(act("zakat-mine"), { then: 1, bottom: 300 }); await f.move(590, 480); await f.scroll(420); await f.pause(0.6); await save(f, 1);
    await f.step(); await line(f, "cash"); await f.pause(0.4); await f.tap(".zk-about > summary", { bottom: 330, then: 1.2 });
    await f.step(); await back(f); await line(f, "fresh"); await f.over(".zk-figure.is-flow", { bottom: 200 }); await f.pause(1.6);
    await f.step(); await back(f); await f.tap(`.zk-card:not(.zk-lines) ${act("zakat-open", "notCounted")}`, { bottom: 300, then: 1 }); await f.tap(`label:has(${act("zakat-include", "k401")})`, { then: 1.4 });
    await f.step(); await back(f); await line(f, "debts"); await f.tap(act("zakat-debt", "carloan"), { then: 0.8 }); await f.type(field("monthly"), "250"); await save(f, 1.6);
  }, after: async (f) => { await countMoney(f, true); } },
  categories: { zakatDay: true, from: "zakat", play: async (f) => {
    await f.tap(act("add-category"));
    await f.step(); await f.type('[data-category-add="label"]', "Rare coins"); await f.tap(button(f, "Add category")); await f.pause(0.8);
  } },
  "zakat-assets": { zakatDay: true, from: "zakat", before: async (f) => {
    // Nobody counts their wallets here, so the new year can be filled from the one before.
    await countMoney(f, false); await zakatAgain(f); await f.page.locator('[data-action="year-step"][data-step="-1"]').click(); await f.page.waitForTimeout(500);
  }, play: async (f) => {
    const z = (name) => `[data-zakat-asset="${name}"]`;
    await f.tap(act("add-zakat-asset"));
    await f.step(); await f.choose(z("category"), { label: "Cash at home" });
    await f.step(); await f.type(`${z("amount")}:visible`, "850", { clear: true }); await f.tap(button(f, /^Save$/), { then: 1, bottom: 20 });
    await f.step(); await f.tap('[data-action="year-step"][data-step="1"]', { top: 180 }); await f.tap(act("zakat-copy")); await f.tap(f.page.locator("dialog[open] label.zakat-copy", { hasText: "Cash at home" })); await f.tap(f.page.locator("dialog[open] label.zakat-copy", { hasText: "Gold" }).first()); await f.tap(go("price"), { then: 1 }); await save(f, 1.2);
    await f.step(); await f.tap(act("add-zakat-asset")); await f.choose(z("category"), { label: "401(k) or 403(b)" }); await f.type(`${z("amount")}:visible`, "96400", { clear: true }); await f.type(z("tax"), "22", { top: 200, bottom: 250 }); await f.type(z("penalty"), "10"); await f.pause(0.8);
  }, after: async (f) => { await countMoney(f, true); } },
  gold: { zakatDay: true, from: "zakat", play: async (f) => {
    await f.tap(act("zakat-add", "gold"), { then: 1 });
    await f.step(); await f.type(field("grams"), "50"); await f.choose(field("karat"), "22"); await f.type(field("fresh"), "8");
    await f.step(); await f.tap(go("price"), { then: 1 }); await f.tap(label("by", "own"), { then: 0.5 }); await f.type(field("own"), "120"); await f.pause(0.5); await f.tap(label("by", "live"), { then: 0.6 }); await f.tap(label("percent", "90"), { then: 0.9 }); await save(f, 1); await line(f, "metals"); await f.pause(1);
  } },
  "zakat-rules": { zakatDay: true, from: "zakat", play: async (f) => {
    const rule = (name) => `[data-rule="${name}"]`;
    await f.over(rule("nisab"), { bottom: 560 }); await f.pause(0.5);
    await f.step(); await f.choose(rule("nisab"), "silver"); await f.choose(rule("longTerm"), "30"); await f.choose(rule("solar"), "1");
    await f.step(); await f.choose(rule("standard"), "rounded"); await f.pause(0.4);
    await f.step(); await f.tap(act("zakat-by", "worth"), { top: 240, then: 1 }); await f.tap(act("zakat-new", "count"), { bottom: 260, then: 1 });
    await f.step(); await f.over(".b-moon", { top: 200 }); await f.pause(1.6);
  } },
  "zakat-freeze": { zakatDay: true, from: "zakat", play: async (f) => {
    await f.tap('[data-action="year-step"][data-step="-1"]', { then: 1 }); await f.tap(act("zakat-freeze"));
    await f.step(); await f.pause(0.8); await f.tap(label("settled")); await save(f, 1.2);
    await f.step(); await f.over("#zakat-frozen-title", { bottom: 300 }); await f.pause(1.8);
    await f.step(); await f.tap(act("zakat-unfreeze")); await f.tap(f.page.locator("dialog[open] button", { hasText: /^Unfreeze$/ }).last(), { then: 1.4 });
  } },
  "zakat-date": { zakatDay: true, from: "zakat", play: async (f) => {
    const rule = (name) => `[data-rule="${name}"]`;
    await f.over(rule("dueCalendar"), { bottom: 460 });
    await f.step(); await f.choose(rule("dueCalendar"), "islamic"); await f.choose(rule("dueMonth"), "9"); await f.choose(rule("dueDay"), "1");
    await f.step(); await f.over(rule("dueCalendar"), { x: 0.5, y: 1.5, bottom: 460 }); await f.pause(1.6);
  } },

  /* ---------- Daily ---------- */
  "daily-start": { role: "viewer", from: "dashboard", play: async (f) => {
    await f.tap(TAB.wallets); await f.tap(d("wallet-new"));
    await f.step(); await f.type(field("name"), "Everyday Checking", { clear: true }); await f.type(field("balance"), "2400", { clear: true }); await save(f, 1.2);
    await f.step(); await f.tap(d("wallet-new")); await f.tap(go("start", "3")); await f.type(field("balance"), "5000", { clear: true }); await save(f, 1.4);
  } },
  "daily-add": { play: async (f) => {
    await f.tap(`.d-add${d("add")}`, { bottom: 0 });
    await f.step(); await f.tap(label("type", "income"), { then: 0.5 }); await f.tap(label("type", "expense"), { then: 0.4 }); await f.type(field("amount"), "24.50");
    await f.step(); await f.tap(go("category")); await f.tap(go("pick", "groceries")); await save(f, 1.2);
    await f.step(); await f.tap(`.d-add${d("add")}`, { bottom: 0, then: 0.5 }); await f.type(field("amount"), "60"); await f.tap(go("date")); await f.tap(go("pick", "2026-12-31")); await f.tap(label("when", "later"), { then: 1 }); await save(f, 1);
  } },
  "daily-overview": { from: "dashboard", play: async (f) => {
    await f.tap(TAB.daily); await f.pause(0.8);
    await f.step(); await f.tap(part("spending")); await f.tap('[data-slice="food"]', { bottom: 330 }); await f.pause(0.6);
    await f.step(); await f.tap(d("month", "-1"), { top: 200 }); await f.tap(d("month", "1"));
  } },
  "daily-year": { play: async (f) => {
    await f.tap(part("year")); await f.tap(d("open", "category:groceries"), { bottom: 250 });
    await f.step(); await f.move(590, 430); await f.pause(1.6);
    await f.step(); await f.tap(d("year", "-1"), { then: 1.2 });
  } },
  "daily-saved": { play: async (f) => {
    await f.tap(part("year")); await f.tap(d("flow", "savings"), { bottom: 300 });
    await f.step(); await f.over(d("year", "-1"), { top: 300, y: 1 }); await f.pause(1.4);
    await f.step(); await f.tap(`.d-add${d("add")}`, { bottom: 0, then: 0.5 }); await f.tap(label("type", "transfer"), { then: 0.5 }); await f.type(field("amount"), "200"); await save(f, 1.6);
  } },
  "daily-share": { play: async (f) => {
    await menu(f, "tools"); await f.tap(`.d-row${d("share")}`);
    await f.step(); await f.tap(label("sees", "people")); await f.tap('dialog[open] [aria-label="Add Yusuf Rahman"]'); await f.tap(f.page.locator('dialog[open] label:has([value="edit"])'));
    await f.step(); await f.tap(label("private-rainy"), { bottom: 260 }); await save(f, 1.2); await f.tap(`.d-row${d("share")}`); await f.tap(f.page.locator("dialog[open] button", { hasText: /^Stop$/ }), { then: 0.9 }); await save(f, 1);
    await f.step(); await f.tap(TAB.daily); await f.choose(d("whose"), { label: "Yusuf Rahman's Daily" }); await f.pause(1);
  }, after: async (f) => { await f.api("POST", "/api/daily", { on: false, private: [] }); } },
  "daily-budget": { play: async (f) => {
    await f.tap(TAB.budget); await f.pause(0.5);
    await f.step(); await f.move(590, 470); await f.pause(1.4);
    await f.step(); await f.tap(part("plan")); await f.tap(`.d-new${d("section")}`, { bottom: 120 }); await f.type(field("name"), "Trips"); await f.tap(go("add")); await f.tap(go("pick", "travel")); await f.type('dialog[open] input[inputmode="decimal"]', "150"); await save(f, 1.2);
  } },
  "giving-goal": { from: "daily/budget", play: async (f) => {
    await f.tap(d("giving-goal"));
    await f.step(); await f.type(field("goal"), "400", { clear: true }); await save(f, 1);
    await f.step(); await f.over(d("giving-goal"), { bottom: 300 }); await f.pause(1.6);
  } },
  receipts: { from: "daily/overview/list", play: async (f) => {
    await f.tap(`${d("entry")}:has-text('Winter relief')`, { bottom: 250 });
    await f.step(); await f.file(label("receipt-file"), `${FILES}new-receipt.jpg`); await f.pause(0.8);
    await f.step(); await f.tap(f.page.locator("dialog[open] .d-receipt, dialog[open] [data-go^='receipt'], dialog[open] [data-receipt]").first(), { then: 1.8, bottom: 60 });
  } },
  "daily-wallets": { play: async (f) => {
    await f.tap(TAB.wallets); await f.pause(0.4);
    await f.step(); await f.tap(d("open", "wallet:broker"), { bottom: 250 }); await f.tap(`.d-action${d("wallet", "broker")}`); await f.choose(field("kind"), { label: "Retirement" }); await f.tap(label("inNetWorth"), { bottom: 120, then: 0.8 }); await f.tap(label("inNetWorth"), { bottom: 120, then: 0.5 });
    await f.step(); await f.type(field("cash"), "900", { clear: true }); await save(f, 1.2); await f.tap(d("back"), { then: 0.4 });
    await f.step(); await f.tap(d("transfer"), { top: 200 }); await f.type(field("amount"), "200"); await f.tap(go("to")); await f.tap(go("pick", "inbank"), { bottom: 60 }); await f.pause(1.4);
  } },
  "daily-invest": { from: "daily/wallets", play: async (f) => {
    await f.tap(d("open", "wallet:k401"), { bottom: 250 }); await f.tap(d("put-in")); await f.type(field("putIn"), "78000", { clear: true }); await save(f, 1);
    await f.step(); await f.tap(d("value")); await f.type(field("worth"), "98200", { clear: true }); await f.type(field("cash"), "1500", { clear: true }); await save(f, 1);
    await f.step(); await f.move(590, 420); await f.pause(1.8);
  } },
  "daily-everything": { from: "daily/wallets", play: async (f) => {
    await f.tap(d("everything")); await f.pause(0.8); await f.tap(d("everything"));
    await f.step(); await f.tap(".d-currency", { then: 1.2 }); await f.tap(TAB.budget, { then: 0.5 }); await f.move(590, 560); await f.scroll(2600); await f.pause(1.2);
  }, after: async (f) => { await f.page.locator(TAB.daily).click(); const back = f.page.locator('.d-currency[data-v="USD"]'); if (await back.count()) await back.first().click(); } },
  "daily-repeat": { play: async (f) => {
    await f.tap(`.d-add${d("add")}`, { bottom: 0, then: 0.5 }); await f.type(field("amount"), "35"); await f.type(field("note"), "Gym"); await f.tap(go("date"), { then: 0.4 }); await f.tap(go("pick", "2026-12-29"), { then: 0.4 }); await f.tap(go("repeats"), { then: 0.5 }); await f.tap(go("pick", "month")); await save(f, 1);
    await f.step(); await f.over(words(f, "Coming up"), { bottom: 420 }); await f.pause(1.2);
    await f.step(); await menu(f, "tools"); await f.tap(d("open", "bills")); await f.tap(`${d("bill")}:has-text('Gym')`, { bottom: 120 }); await f.tap(go("remove"), { bottom: 60 }); await f.pause(0.8);
  } },
  "daily-categories": { play: async (f) => {
    await menu(f, "tools");
    await f.step(); await f.tap(d("open", "categories")); await f.tap(d("category-new")); await f.type(field("name"), "Garden"); await f.tap(label("icon", "leaf.fill"), { then: 0.5 }); await save(f, 1); await f.tap(d("back"), { then: 0.5, top: 200 });
    await f.step(); await f.tap(d("open", "settings")); await f.choose('[name="expenseCategory"]', { label: "Groceries" });
    await f.step(); await f.tap(d("colour-page", "budget"), { bottom: 420 }); await f.tap('label:has([name="budgetColor"][value="#3B4A8A"])'); await f.tap('label:has([name="budgetBody-match"])', { then: 1.2 });
  } },
  "daily-export": { play: async (f) => {
    await menu(f, "tools"); await f.tap(d("export"));
    await f.step(); await f.tap(label("format", "full"), { then: 0.5 }); await f.tap(label("format", "pdf"), { then: 0.4 }); await f.choose(field("span"), { label: "Last month" }); await f.tap(label("wallets"), { bottom: 200 });
    await f.step(); await f.tap(SAVE, { bottom: 0 }); await f.see("dialog:has(.r-finished)"); await f.pause(1); await f.over("[data-way=print]", { bottom: 20 }); await f.pause(0.6);
  } },
  "daily-import": { from: "daily/tools", play: async (f) => {
    await f.tap(d("export"), { then: 0.5 }); await f.tap(label("format", "csv"), { then: 0.5 }); await f.choose(field("span"), { label: "Everything" }); await f.tap("dialog[open] [data-share-cancel]", { then: 0.5, top: 10 });
    await f.step(); await f.tap(d("import")); await f.file(label("file"), `${FILES}budget-app.csv`);
    await f.step(); await f.move(590, 400); await f.pause(1.2); await save(f, 1.6);
    await f.step(); await f.closeTop(); await f.tap(d("import"), { then: 0.5 }); await f.tap(f.page.locator("dialog[open] button", { hasText: /^Remove/ }).or(f.page.getByRole("button", { name: /Remove budget-app/ })).first(), { bottom: 100 }); await f.pause(0.5);
    await f.confirmTop(/^Remove/); await f.type('dialog[open] input[type="password"]', f.people.owner.password, { delay: 30 }); await f.pause(0.8);
  } },

  /* ---------- The assistant ---------- */
  ask: { before: quietly, play: async (f) => {
    await openChat(f);
    await f.step(); await say(f, "How much did we spend this year?"); await f.pause(1);
    await f.step(); await say(f, "Where could I spend less?", 2.2); await say(f, "Yes", 2); await f.pause(0.5);
  } },
  "plan-ahead": { before: async (f) => { await quietly(f); }, play: async (f) => {
    await openChat(f); await say(f, "How am I doing with my money?", 2.2);
    await f.step(); await say(f, "I want to save 12000 for Hajj in 2 years", 1.6); await readChat(f, 900); await f.pause(1.6);
    await f.step(); await say(f, "Suggest a budget for me", 2.4); await f.tap("[data-assistant-close]:visible", { top: 0 }); await f.tap(TAB.budget); await f.tap(part("plan"), { then: 1.2 });
  } },
  understand: { play: async (f) => {
    await menu(f, "settings", "understand");
    await f.step(); await f.move(740, 520); await f.scroll(240); await f.pause(1);
    await f.step(); await f.tap("label:has([data-u-switch])", { bottom: 200, then: 1.4 });
    await f.step(); await f.tap("label:has([data-u-switch])", { bottom: 200, then: 1.2 });
  } },
  "ask-person": { role: "editor", before: quietly, play: async (f) => {
    await openChat(f); await f.tap("[data-assistant-live-request]:visible", { bottom: 0, then: 1 });
    await f.step(); await f.type(chat, "Can you add the school fees?", { top: 0, bottom: 20 }); await f.tap("[data-assistant-live-send]:visible", { top: 0, bottom: 0 });
    await f.step(); await f.answer("Yes, I will add them tonight."); await f.see(words(f, "Yes, I will add them tonight.")); await f.pause(1.6);
  } },

  /* ---------- Your account ---------- */
  roles: { role: "viewer", before: quietly, play: async (f) => {
    await menu(f, "settings", "profile");
    await f.step(); await f.over(words(f, "What you can do"), { bottom: 620 }); await f.pause(0.5); await f.move(700, 560); await f.pause(1.2);
    await f.step(); await f.tap("[data-assistant-fab]", { then: 0.6, bottom: 0 }); await f.tap("[data-assistant-live-request]:visible", { bottom: 0, then: 1 }); await f.type(chat, "Could you make me an Editor?", { top: 0, bottom: 20 }); await f.tap("[data-assistant-live-send]:visible", { top: 0, bottom: 0, then: 1.2 });
  } },
  photo: { play: async (f) => {
    await menu(f, "settings", "profile");
    await f.step(); await f.file(words(f, "Upload photo"), await f.portrait()); await f.pause(1.6);
  } },
  look: { play: async (f) => {
    const toggle = ".s-page [data-action=toggle-theme]";
    await menu(f, "settings", "device");
    await f.step(); await f.tap(toggle, { then: 1.8 }); await f.tap(toggle, { then: 1.2 });
  } },
  alerts: { before: async (f) => { await f.pushes(); }, from: null, play: async (f) => {
    await menu(f, "settings", "alerts");
    await f.step(); await f.tap(button(f, "Turn on notifications"), { then: 1.4 });
    await f.step(); await f.over(words(f, "Changes to Family"), { bottom: 300 }); await f.pause(0.4); await f.tap(button(f, "Send a test"), { then: 1.4 });
  } },
  "two-step": { play: async (f) => {
    await menu(f, "settings", "security"); await f.type("[data-mfa-setup-password]", f.people.owner.password, { delay: 30 }); await f.tap(act("mfa-setup"), { then: 1 });
    await f.step(); const qr = f.page.locator(".s-page img, .s-page svg.qr, .s-page canvas, .s-page [data-qr]").first(); await f.over(qr, { bottom: 260 }); await f.pause(1.6);
    f.key = (await f.page.locator(".s-page input").evaluateAll((all) => all.map((x) => x.value))).find((x) => /^[A-Z2-7]{16,}$/.test(x)) || "";
    await f.step(); await f.type("[data-mfa-enable-code], .s-page input[inputmode=numeric]", await f.nextCode());
    await f.tap(act("mfa-enable"), { then: 1.6 }); await f.see("dialog[open] .recovery-codes"); await f.pause(1.8);
  }, after: async (f) => { await f.mfaOff(); } },
  recovery: { before: async (f) => { await f.mfaOn(); await f.page.reload(); await f.page.locator(".tabs").waitFor(); }, play: async (f) => {
    await menu(f, "settings", "recovery"); await f.tap(button(f, "Make new backup codes")); await f.type('input[type="password"]:visible', f.people.owner.password, { delay: 30 }); await f.type("input[inputmode=numeric]:visible, input[autocomplete=one-time-code]:visible", await f.nextCode()); await f.confirmTop(/^(Make|Continue|Next|Confirm)/);
    await f.step(); await f.tap(button(f, /^Copy/), { then: 1.2 });
    await f.step(); await f.pause(2);
  }, after: async (f) => { await f.mfaOff(); } },
  passkeys: { host: "localhost", before: async (f) => { await f.device(); }, play: async (f) => {
    await menu(f, "settings", "security", "passkeys"); await f.tap(".s-page [data-add]");
    await f.step(); await f.type("dialog.secure-share input:not([type=password])", "My laptop", { clear: true }); await f.type("dialog.secure-share input[type=password]", f.people.owner.password, { delay: 30 }); await f.tap(f.page.locator("dialog.secure-share button", { hasText: "Continue" }), { then: 1.4 });
    await f.step(); await f.tap(".b-more", { then: 0.45 }); await f.tap('.tabs [data-action="logout"]', { then: 1.2 }); await f.tap(f.page.locator('[data-lp="login"]').first()); await f.tap(button(f, /passkey/i), { then: 0.5 }); await f.see(".tabs"); await f.pause(1);
    await f.step(); await menu(f, "settings", "security", "passkeys"); await f.tap(f.page.locator(".s-page button", { hasText: /Remove/ }).first()); await f.type('input[type="password"]:visible', f.people.owner.password, { delay: 20 }); await f.confirmTop(/^Remove/);
  }, after: async (f) => { f.forget(); } },
  devices: { role: "viewer", play: async (f) => {
    await menu(f, "settings", "security", "devices");
    await f.step(); await f.tap(act("logout-all"), { then: 1.4 }); await f.confirmTop(/^Sign out/, true);
    await f.step(); await f.tap(f.page.locator('[data-lp="login"]')); await f.type('[data-lp-form="login"] [name="email"]', f.people.viewer.email, { delay: 30 }); await f.type('[data-lp-form="login"] [name="password"]', f.people.viewer.password, { delay: 30 }); await f.page.keyboard.press("Enter"); await f.see(".tabs"); await f.pause(1);
  }, after: async (f) => { f.forget(); } },
  backup: { play: async (f) => {
    const secret = "olive-river-lamp-27";
    await menu(f, "settings", "backup"); await f.tap(act("backup"));
    await f.step(); await f.type("#whole-password", secret, { delay: 40 }); await f.type("#whole-again", secret, { delay: 30 }); const made = f.page.waitForEvent("download"); await f.tap(button(f, /^Export$/), { then: 1.2 }); f.copy = await (await made).path(); f.copyName = (await made).suggestedFilename();
    await f.step(); await f.closeTop(); await f.file('label:has([data-action="restore"])', { name: f.copyName, mimeType: "application/octet-stream", buffer: readFileSync(f.copy) }); await f.type('input[type="password"]:visible', secret, { delay: 40 }); await f.confirmTop(/^(Open|Next|Continue|Unlock)/); await f.pause(1.4);
  } },

  /* ---------- Manage household ---------- */
  "owner-overview": { play: async (f) => {
    await menu(f, "owner", "overview"); await f.pause(0.4);
    await f.step(); await f.tap(f.page.locator(".s-page .s-link", { hasText: "waits for your reply" }), { then: 1.6 });
  } },
  // Only what the assistant does today: it cannot add, change or delete anything yet (src/assistant/changes.js).
  "assistant-controls": { play: async (f) => {
    const can = (role, cap) => `[data-assistant-role="${role}"][data-assistant-cap="${cap}"]`;
    await menu(f, "owner", "assistant");
    await f.step(); await f.tap(can("viewer", "ask")); await f.tap(can("viewer", "ask")); await f.tap(can("contributor", "escalate")); await f.tap(can("viewer", "escalate"));
    await f.step(); await f.tap(f.page.locator(".s-page button.primary", { hasText: /Save/ }), { bottom: 60, then: 1.6 });
  } },
  "owner-emails": { play: async (f) => {
    await menu(f, "owner", "safety");
    await f.step(); await f.tap('label:has([data-assistant-alert="alertEmailQuotaHit"])'); await f.tap('label:has([data-assistant-alert="alertEmailFailedWrite"])');
    await f.step(); await f.tap(f.page.locator(".s-page button.primary", { hasText: /Save/ }), { bottom: 60, then: 1.6 });
  } },
  health: { play: async (f) => {
    await menu(f, "owner", "safety", "sign-ins");
    await f.step(); await f.over(words(f, "Failed sign-in")); await f.pause(1.8);
  } },
  invite: { play: async (f) => {
    await menu(f, "owner", "people", "invites");
    await f.step(); await f.type("#invite-email", "bilal@example.test"); await f.type("#invite-name", "Bilal"); await f.tap('label:has([name="invite-role"][value="editor"])', { then: 1, bottom: 260 });
    await f.step(); await f.tap(act("create-invite"), { then: 1.8 });
  }, after: async (f) => { await f.withdraw("bilal@example.test"); } },
  "manage-people": { play: async (f) => {
    await menu(f, "owner", "people");
    await f.step(); await f.choose('[aria-label="Role for yusuf@example.test"]', "contributor"); await f.tap(f.page.locator('[data-action="set-member-role"]').first(), { then: 1.2 }); await f.confirmTop(/^Make/, true); await f.pause(0.8);
    await f.step(); await f.over(f.page.locator('[data-action="revoke-member-sessions"]', { hasText: /^Sign out devices$/ }).first()); await f.pause(0.8); await f.over(f.page.locator('[data-action="remove-member"]').first()); await f.pause(1);
  }, after: async (f) => { await f.role("yusuf@example.test", "editor"); f.forget("editor"); } },
  "secure-share": { from: "settings/backup", play: async (f) => {
    await f.tap("[data-reports-make]", { bottom: 0 }); await f.see("[data-way=lock]"); await f.tap("[data-way=lock]", { bottom: 20 });
    await f.step(); await f.type("#share-emails", "teacher@example.test"); await f.choose("#share-hours", { label: "7 days" }); await f.tap(button(f, "Send link by email"), { bottom: 60, then: 1.6 });
    await f.step(); await f.page.goto((await f.mail("teacher@example.test", /(https?:\/\/[^\s"<]+#[^\s"<]+)/)).replace(/^https?:\/\/[^/]+/, "")); await f.pause(1);
    await f.type(f.page.getByLabel("Email"), "teacher@example.test", { delay: 30 }); await f.tap(button(f, "Send me a code")); await f.type(f.page.getByLabel("6-digit code"), await f.mail("teacher@example.test", /\b(\d{6})\b/)); await f.tap(button(f, "Open the file"), { then: 2 });
  } },
  "shared-files": { play: async (f) => {
    await menu(f, "owner", "shares"); await f.pause(0.4);
    await f.step(); await f.tap(f.page.locator(".s-page button", { hasText: /Stop sharing/ }).first(), { then: 1 }); await f.confirmTop(/^Stop/, true); await f.pause(1);
  } },
  "app-owner-help": { role: "editor", play: async (f) => {
    await menu(f, "settings", "apphelp"); await f.tap('[data-help-give="daily"]');
    await f.step(); await f.tap(label("can", "edit"), { then: 0.5 }); await f.tap(label("can", "view"), { then: 0.5 }); await f.tap(button(f, /^Next$/)); await f.tap(f.page.locator("dialog[open] label", { hasText: "24 hours" })); await f.tap(f.page.locator("dialog[open] button.primary"), { then: 1.4 });
    await f.step(); await f.tap(button(f, /^Stop/).first(), { then: 1 }); await f.confirmTop(/^Stop/, true); await f.pause(0.8);
  } },
  messages: { play: async (f) => {
    await menu(f, "owner", "messages"); await f.tap("[data-owner-live-session-id]");
    await f.step(); await f.type('.s-page textarea[name="message"]', "Yes, I will add it tonight.", { bottom: 60 }); await f.tap("[data-owner-live-reply]", { bottom: 30, then: 1.2 });
    await f.step(); await f.tap("[data-owner-live-close]", { then: 1.6 });
  }, after: async (f) => { await f.askAgain(); } },
  "recovery-key": { play: async (f) => {
    await menu(f, "settings", "recovery");
    await f.step(); await f.tap("[data-new-key]"); await f.type('input[type="password"]:visible', f.people.owner.password, { delay: 30 }); await f.confirmTop(/^(Make|Continue|Next|Confirm)/); await f.pause(0.5);
    await f.step(); await f.pause(2.4);
  } },

  /* ---------- Last: a household of its own ---------- */
  "start-household": { out: true, from: null, start: (f) => readFileSync(`${f.work}/start.link`, "utf8").trim().replace(/^https?:\/\/[^/]+/, ""), play: async (f) => {
    await f.pause(1.4);
    await f.step(); await f.type(f.page.getByLabel("Your email"), "karim@example.test"); await f.type(f.page.getByLabel("Your name"), "Karim Aziz"); await f.type(f.page.getByLabel("Choose a password"), "made-up-family-only-4", { delay: 30 }); await f.tap(button(f, "Start the household"), { then: 0.5 }); await f.see(".tabs"); await f.pause(1.2);
    await f.step(); await f.confirmTop(/^Start$/, true); await menu(f, "settings", "recovery"); await f.over("[data-new-key]"); await f.pause(0.6); await menu(f, "owner", "people", "invites"); await f.pause(0.8);
  } },
};

/** These are filmed first: later ones add questions to the same chat. */
export const FIRST = ["owner-overview", "messages"];
/** And these last: they change how someone signs in, or what their picture is. */
export const LAST = ["photo", "recovery-key", "devices", "passkeys", "two-step", "recovery", "start-household"];

/** Guides with no clip, and why: the still picture stays there. */
export const STILL = {
  talk: "It is spoken: it needs a microphone and a voice service.",
  install: "The browser's own window and the Home Screen do it, outside the page.",
};
