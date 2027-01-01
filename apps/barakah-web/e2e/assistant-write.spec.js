import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { freshBook } from "../src/daily/book.js";
import { expect, expectNoSidewaysScroll, openApp, openTab, signedIn, openAssistant as tapAssistant } from "./fixtures.js";

/** Letters only, so a name is never read as an amount. */
const uniqueName = (word) =>
  `${word} ${randomUUID().replace(/[^a-f]/g, "").padEnd(6, "x").slice(0, 6)}${"ghijklmnop"[Math.floor(Math.random() * 10)]}`;

async function savedLine(page, name) {
  const res = await page.request.get("/api/ledger");
  const { ledger } = await res.json();
  return Object.entries(ledger.years[2026])
    .filter(([, list]) => Array.isArray(list))
    .flatMap(([list, rows]) => rows.map((r) => ({ list, ...r })))
    .find((r) => r.label?.toLowerCase() === name.toLowerCase());
}

/** Other tests share this household: confirm again if one of them saved first. */
async function confirm(scope, saved) {
  await expect(async () => {
    const button = scope.getByRole("button", { name: "Confirm" });
    if (await button.isVisible()) await button.click();
    await expect(saved).toBeVisible({ timeout: 3000 });
  }).toPass();
  // The card's own words can be the ones looked for. The next message waits until the saving is over.
  await expect(scope.getByText("Saving…")).toHaveCount(0);
}

async function shot(page, info, name) {
  const panel = page.locator("[data-assistant-panel]");
  await info.attach(name, { body: await panel.screenshot(), contentType: "image/png" });
  if (process.env.SHOTS) await panel.screenshot({ path: `${process.env.SHOTS}/${name}-${info.project.name}.png` });
}

async function openAssistant(page, theme) {
  await openApp(page, theme);
  await tapAssistant(page);
  await expect(page.locator("[data-assistant-panel]")).toBeVisible();
}

/** Add (with a correction on the card), then edit, then delete: each only after Confirm. */
async function addEditDelete({ page, info, mode, say, cards, replies }) {
  const name = uniqueName("Groceries");
  const card = cards.locator("[data-assistant-confirm-card]").last();

  // Income and expenses belong in Daily, so what is typed into Family is an investment.
  await say(`Add an investment of 500 rupees in ${name}`, { action: "add", type: "investment", amount: 500, country: "india", description: name });
  await expect(card).toContainText("Add transaction");
  await expect(card).toContainText("₹500");
  await expect(card).toContainText("India investments, 2026");
  await expect(card.getByRole("button")).toHaveText(["Cancel", "Change", "Confirm"]);
  await shot(page, info, `${mode}-card`);
  expect(await savedLine(page, name), "nothing is saved before Confirm").toBeUndefined();

  await card.getByRole("button", { name: "Change" }).click();
  await expect(card.getByLabel("Description")).toBeFocused();
  await shot(page, info, `${mode}-edit`);
  await card.getByLabel("Amount").fill("650");
  await card.getByLabel("Category").selectOption("gold");
  await card.getByRole("button", { name: "Update" }).click();
  await expect(card).toContainText("₹650");
  await expect(card).toContainText("Gold");
  expect(await savedLine(page, name), "an edited card is still not saved").toBeUndefined();

  await confirm(cards, replies.getByText(`Saved. Added ${name}, ₹650.`));
  expect(await savedLine(page, name)).toMatchObject({ list: "indiaInvestItems", amount: 650, category: "gold" });

  await say(`Change ${name} to 700 rupees`, { action: "edit", amount: 700, description: name });
  await expect(card).toContainText("Change transaction");
  await expect(card.locator("del")).toHaveText("₹650");
  await confirm(cards, replies.getByText(`Saved. Updated ${name}, ₹700.`));
  expect(await savedLine(page, name)).toMatchObject({ amount: 700, category: "gold" });

  // A change that is hard to undo turns the whole panel red until it is answered.
  const panel = page.locator("[data-assistant-panel]");
  const header = panel.locator(".assistant-widget-header");
  const calm = await header.evaluate((el) => getComputedStyle(el).backgroundColor);
  await say(`Delete ${name}`, { action: "delete", description: name });
  await expect(card).toContainText("Delete transaction");
  await expect(card).toHaveAttribute("data-assistant-risk", "high");
  await expect(header).toHaveCSS("background-color", "rgb(168, 38, 28)");
  await card.getByRole("button", { name: "Cancel" }).click();
  await expect(replies.getByText("Cancelled. Nothing was saved.").last()).toBeVisible();
  await expect(header).toHaveCSS("background-color", calm);
  expect(await savedLine(page, name), "Cancel keeps it").toBeTruthy();

  await say(`Delete ${name}`, { action: "delete", description: name });
  await expect(card).toContainText("Delete transaction");
  await confirm(cards, replies.getByText(`Saved. Deleted ${name}, ₹700.`));
  expect(await savedLine(page, name)).toBeUndefined();
  await expectNoSidewaysScroll(page);
}

/** A wallet of their own for this test, so that Daily can be used. The runs share one Daily, so it tries again. */
async function dailyWallet(page) {
  await expect(async () => {
    const { book, updatedAt } = await (await page.request.get("/api/daily")).json();
    if (book?.wallets.length) return;
    const wallet = { id: "e2e-wallet", name: "Everyday bank", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 100, inNetWorth: true, archived: false };
    const saved = await page.request.put("/api/daily", { data: { book: { ...freshBook(), ...book, wallets: [wallet] }, expectedUpdatedAt: updatedAt ?? null }, headers: { origin: new URL(page.url()).origin } });
    expect(saved.ok()).toBe(true);
  }).toPass();
}

/** Their own Daily: ask, add with a correction, change and delete. */
async function dailyActions({ page, info, mode, say, cards, replies }) {
  await dailyWallet(page);
  const name = uniqueName("Picnic");
  const card = cards.locator("[data-assistant-confirm-card]").last();
  const mine = async () => (await (await page.request.get("/api/daily")).json()).book.entries.find((e) => e.note === name);

  await say(`Add 12 dollars for ${name} to Daily yesterday`, { tool: "daily_change" });
  await expect(card).toContainText("Add to your Daily");
  await expect(card).toContainText("$12.00");
  await shot(page, info, `${mode}-daily`);
  expect(await mine(), "nothing is saved before Confirm").toBeUndefined();
  await card.getByRole("button", { name: "Change" }).click();
  await card.getByLabel("Amount").fill("14.5");
  await card.getByLabel("Category").selectOption({ label: "Coffee" });
  await card.getByLabel("Date").fill("2026-02-03");
  await shot(page, info, `${mode}-daily-edit`);
  await card.getByRole("button", { name: "Update" }).click();
  await expect(card).toContainText("Feb 3, 2026");
  await confirm(cards, replies.getByText(`Added ${name}, $14.50, in your Daily.`));
  expect(await mine()).toMatchObject({ amount: 14.5, category: "coffee", date: "2026-02-03" });
  expect(await savedLine(page, name), "the family's ledger is left alone").toBeUndefined();

  await say(`Change ${name} in Daily to 16 dollars`, { tool: "daily_change" });
  await expect(card.locator("del")).toHaveText("$14.50");
  await confirm(cards, replies.getByText(`Updated ${name}, $16.00, in your Daily.`));
  await say(`Delete ${name} from Daily`, { tool: "daily_change" });
  await expect(card).toContainText("Delete from your Daily");
  await confirm(cards, replies.getByText(`Deleted ${name}, $16.00, in your Daily.`));
  expect(await mine()).toBeUndefined();
}

/** Each mode has two tests, so that one is not waiting for the other. */
const PARTS = {
  "the ledger and the household": async (given) => {
    await addEditDelete(given);
    await ownerActions(given);
  },
  "their own Daily": dailyActions,
};

/** Categories, exchange rate, people, backup and export, each only after Confirm. */
async function ownerActions({ page, info, mode, say, cards, replies }) {
  const card = cards.locator("[data-assistant-confirm-card]").last();
  const ledger = async () => (await (await page.request.get("/api/ledger")).json()).ledger;
  const customs = async () => (await ledger()).customCategories.expense.map((c) => c.label);

  const category = uniqueName("Hobby");
  await say(`Add a category called ${category}`, { action: "add_category", category });
  await expect(card).toContainText("Add category");
  expect(await customs()).not.toContain(category);
  await confirm(cards, replies.getByText(`Added category: ${category}`));
  expect(await customs()).toContain(category);
  await say(`Remove the ${category} category`, { action: "remove_category", category });
  await expect(card).toContainText("Delete category");
  await confirm(cards, replies.getByText(/^Deleted category/).last());
  expect(await customs()).not.toContain(category);

  const rate = Number(`${80 + Math.floor(Math.random() * 10)}.${1000 + Math.floor(Math.random() * 899)}1`.slice(0, 7));
  await say(`Set the 2024 exchange rate to ${rate}`, { action: "set_rate", rate, year: "2024" });
  await expect(card).toContainText("Set exchange rate");
  await confirm(cards, replies.getByText(`Set the 2024 exchange rate to ₹${rate} for $1`));

  const person = uniqueName("Zoya");
  const email = `${person.replace(" ", ".").toLowerCase()}@example.test`;
  await say(`Invite ${person} at wrong@example.test`, { action: "invite", person, email: "wrong@example.test" });
  await expect(card).toContainText("wrong@example.test");
  await card.getByRole("button", { name: "Change" }).click();
  await card.getByLabel("Email").fill(email);
  await card.getByLabel("Role").selectOption("editor");
  await card.getByRole("button", { name: "Update" }).click();
  await expect(card).toContainText(email);
  await shot(page, info, `${mode}-invite`);
  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(replies.getByText(/#invite=/).last()).toBeVisible();
  const { invites } = await (await page.request.get("/api/invites")).json();
  expect(invites.find((i) => i.email === email)).toMatchObject({ role: "editor" });

  for (const [words, args, file] of [
    ["Download a backup", { action: "backup" }, /^barakah-backup-.*\.json$/],
    ["Export 2025 as Excel", { action: "export", format: "excel", year: "2025" }, /^barakah-2025\.xlsx$/],
  ]) {
    await say(words, args);
    await expect(card).toContainText(/Download backup|Save a report/);
    const download = page.waitForEvent("download");
    await card.getByRole("button", { name: "Confirm" }).click();
    expect((await download).suggestedFilename()).toMatch(file);
    await expect(replies.getByText(/^Downloaded barakah/).last()).toBeVisible();
  }
  await expectNoSidewaysScroll(page);
}

for (const theme of ["light", "dark"]) {
  signedIn(`text chat makes changes after Confirm (${theme})`, async ({ page }, info) => {
    await openAssistant(page, theme);
    const chat = page.locator("[data-assistant-messages]");
    const field = page.locator("[data-assistant-composer] textarea");
    const say = async (text) => {
      await field.fill(text);
      await page.locator("[data-assistant-send]").click();
    };
    // A short answer continues our own question.
    const coffee = uniqueName("Coffee");
    await say(`add an investment of 50 in ${coffee}`);
    await expect(chat).toContainText("rupees (India) or dollars (USA)?");
    await say("dollars");
    const card = chat.locator("[data-assistant-confirm-card]");
    await expect(card).toContainText("$50");
    const { violations } = await new AxeBuilder({ page })
      .include("[data-assistant-confirm-card]").withTags(["wcag2a", "wcag2aa"]).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
    await card.getByRole("button", { name: "Cancel" }).click();
    await expect(card).toHaveCount(0);

    await addEditDelete({ page, info, mode: `text-${theme}`, say, cards: chat, replies: chat });
    await ownerActions({ page, info, mode: `text-${theme}`, say, cards: chat, replies: chat });
  });

  signedIn(`text chat changes their own Daily after Confirm (${theme})`, async ({ page }, info) => {
    await openAssistant(page, theme);
    const chat = page.locator("[data-assistant-messages]");
    const say = async (text) => {
      await page.locator("[data-assistant-composer] textarea").fill(text);
      await page.locator("[data-assistant-send]").click();
    };
    await dailyActions({ page, info, mode: `text-${theme}`, say, cards: chat, replies: chat });
    await say("How much did I spend this year in Daily?");
    await expect(chat).toContainText(/in (your )?Daily this year/);
  });
}

for (const [what, act] of Object.entries(PARTS)) {
  signedIn(`push-to-talk changes ${what} after Confirm`, async ({ page }, info) => {
    await page.addInitScript(() => {
      // The fake speech service reads the words straight from the "recording".
      navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
      window.MediaRecorder = class {
        static isTypeSupported = () => true;
        state = "inactive";
        mimeType = "audio/webm";
        listeners = {};
        addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
        emit(type, event) {
          this[`on${type}`]?.(event);
          this.listeners[type]?.forEach((fn) => fn(event));
        }
        start() { this.state = "recording"; }
        stop() {
          this.state = "inactive";
          const payload = new TextEncoder().encode(`«${window.__say}»`.padEnd(2000));
          const bytes = new Uint8Array(4 + payload.length);
          bytes.set([0x1a, 0x45, 0xdf, 0xa3]);
          bytes.set(payload, 4);
          this.emit("dataavailable", { data: new Blob([bytes], { type: "audio/webm" }) });
          this.emit("stop", {});
        }
      };
      window.speechSynthesis.speak = () => {};
    });
    await openAssistant(page);
    await page.locator("[data-assistant-talk]").click();
    const stage = page.locator("[data-assistant-voice-stage]");
    const mic = stage.locator("[data-assistant-ptt-mic]");
    const say = async (text) => {
      await page.evaluate((t) => (window.__say = t), text);
      await expect(mic).toBeEnabled();
      const answered = page.waitForResponse("**/api/assistant/voice/turn");
      await mic.dispatchEvent("pointerdown", { button: 0, pointerId: 1 });
      await expect(stage).toContainText(/release|listening|recording/i);
      await page.waitForTimeout(600); // A shorter press is treated as a slip.
      await mic.dispatchEvent("pointerup", { button: 0, pointerId: 1 });
      expect((await answered).ok()).toBe(true);
    };
    await act({
      page, info, mode: "ptt", say,
      cards: stage.locator("[data-assistant-voice-confirm]"), replies: stage,
    });
  });
}


for (const [what, act] of Object.entries(PARTS)) {
  signedIn(`live call changes ${what} after Confirm, and stays connected`, async ({ page }, info) => {
    await page.addInitScript(() => {
      navigator.mediaDevices.getUserMedia = async () => new AudioContext().createMediaStreamDestination().stream;
    });
    let call;
    let closed = false;
    let turn = 0;
    const toolResults = [];
    let session;
    await page.routeWebSocket(/api\.x\.ai/, (ws) => {
      call = ws;
      ws.onMessage((raw) => {
        const event = JSON.parse(raw);
        if (event.type === "session.update") {
          session = event.session;
          ws.send(JSON.stringify({ type: "session.updated" }));
        }
        if (event.type === "conversation.item.create") toolResults.push(event.item.output);
      });
      ws.onClose(() => (closed = true));
    });
    await openAssistant(page);
    await page.locator("[data-assistant-talk]").click();
    await page.locator('[data-assistant-voice-path="live"]').click();
    const stage = page.locator("[data-assistant-voice-stage]");
    await stage.locator("[data-assistant-s2s-toggle]").click();
    await expect.poll(() => session?.tools?.map((t) => t.name)).toContain("ledger_propose_write");
    await expect(stage.locator('[data-live-active="1"]')).toBeVisible();

    const send = (event) => call.send(JSON.stringify(event));
    const say = async (text, { tool = "ledger_propose_write", ...args }) => {
      const id = `r${++turn}`;
      const before = toolResults.length;
      send({ type: "conversation.item.input_audio_transcription.completed", transcript: text });
      send({ type: "response.created", response: { id } });
      send({
        type: "response.function_call_arguments.done", response_id: id, call_id: `c${turn}`,
        name: tool, arguments: JSON.stringify({ message: text, ...args }),
      });
      await expect.poll(() => toolResults.length).toBe(before + 1);
      expect(toolResults.at(-1)).toContain("tap Confirm");
      expect(toolResults.at(-1)).not.toMatch(/permission/i);
      send({ type: "response.done", response_id: id });
    };
    await act({
      page, info, mode: "live", say,
      cards: stage.locator("[data-assistant-voice-confirm]"), replies: stage,
    });

    // Talking does not wipe a half-made correction.
    await say("Add an investment of 90 rupees in tea", { action: "add", type: "investment", amount: 90, country: "india", description: "tea" });
    await stage.getByRole("button", { name: "Change" }).click();
    await stage.getByLabel("Amount").fill("95");
    send({ type: "conversation.item.input_audio_transcription.completed", transcript: "I am changing it" });
    await expect(stage).toContainText("I am changing it");
    await expect(stage.getByLabel("Amount")).toHaveValue("95");
    await expect(stage.getByLabel("Amount")).toBeFocused();
    expect(closed, "saving must not hang up").toBe(false);
    await stage.locator("[data-assistant-s2s-toggle]").click();
    await expect.poll(() => closed).toBe(true);
  });
}

// The page used to call itself up to date before it had what the assistant saved, and the next edit then wrote over it.
for (const slow of [true, false]) {
  signedIn(`an edit made right after confirming keeps what the assistant saved (${slow ? "slow" : "failed"} loading)`, async ({ page }, info) => {
    signedIn.skip(info.project.name !== "desktop", "The page and the assistant are side by side only here");
    // The two run at once, in one household: each adds a line to its own country.
    const country = slow ? "IN" : "US";
    await openApp(page);
    await openTab(page, "transactions");
    await page.locator('[data-action="txn-type"][data-value="fixed"]').click();
    await page.locator(`[data-action="txn-country"][data-value="${country}"]`).click();
    await tapAssistant(page);
    const panel = page.locator("[data-assistant-panel]");
    const name = uniqueName("Parking");
    await panel.getByRole("textbox").first().fill(`Add an investment of 320 rupees in ${name}`);
    await panel.getByRole("textbox").first().press("Enter");
    const card = panel.locator("[data-assistant-confirm-card]").last();
    await expect(card).toContainText("₹320");
    let letGo, asked = 0, saved = false;
    const held = new Promise((resolve) => (letGo = resolve));
    await page.route("**/api/ledger", async (route) => {
      // Only the loading after the save: if the last test's page saved late, the card is asked about again and needs a load first.
      if (!saved || route.request().method() !== "GET") return route.fallback();
      asked += 1;
      if (!slow) return route.abort("connectionfailed");
      await held;
      await route.fallback();
    });
    await page.route("**/api/assistant/draft/confirm", async (route) => {
      const response = await route.fetch();
      saved ||= response.ok();
      await route.fulfill({ response });
    });
    await confirm(card, panel.getByText(`Saved. Added ${name}, ₹320.`));
    await expect.poll(() => asked).toBeGreaterThan(0);
    const mine = uniqueName("Typed");
    const form = page.locator("[data-txn-add-form]");
    await page.locator('[data-action="add-txn"]:visible').first().click();
    await form.locator('[data-txn-add="label"]').fill(mine);
    await form.locator('[data-txn-add="amount"]').fill("45");
    await form.locator('button[type="submit"]').click();
    await expect.poll(() => savedLine(page, mine)).toMatchObject({ amount: 45 });
    expect(await savedLine(page, name), "what the assistant saved is still there").toMatchObject({ amount: 320 });
    letGo();
    await expect(page.locator(".y-row").filter({ hasText: mine })).toHaveCount(1);
    expect(await savedLine(page, name)).toMatchObject({ amount: 320 });
  });
}
