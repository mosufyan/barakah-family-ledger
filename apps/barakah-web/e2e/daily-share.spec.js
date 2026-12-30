import { randomUUID } from "node:crypto";
import { request } from "@playwright/test";
import { BASE_URL } from "../playwright.config.js";
import { freshBook } from "../src/daily/book.js";
import { expect, openApp, openTab, signedIn } from "./fixtures.js";

signedIn.setTimeout(60_000);

/** A made-up member of the test household, signed in on their own. */
async function join(ownerRequest, role) {
  const tag = randomUUID().slice(0, 8);
  const email = `${role}-${tag}@example.test`;
  const name = `${role === "editor" ? "Omar" : "Noor"} ${tag}`;
  const headers = { origin: BASE_URL, "x-real-ip": `share-${tag}` };
  const invited = await ownerRequest.post("/api/invites", { headers, data: { email, name, role } });
  expect(invited.ok(), await invited.text()).toBe(true);
  const inviteToken = decodeURIComponent((await invited.text()).match(/#invite=([^"\\&]+)/)[1]);
  const member = await request.newContext({ baseURL: BASE_URL, extraHTTPHeaders: headers });
  const joined = await member.post("/api/auth/register", { data: { email, name, password: `e2e-only-${tag}`, inviteToken } });
  expect(joined.ok(), await joined.text()).toBe(true);
  return member;
}

// Sharing belongs to the one test household, so only one run changes it.
signedIn("a shared Daily shows others only what they may see and change", async ({ page, browser }, info) => {
  signedIn.skip(info.project.name !== "desktop", "sharing is household-wide");
  const owner = page.request;
  const secretName = `Secret ${randomUUID().slice(0, 6)}`, openName = `Open ${randomUUID().slice(0, 6)}`;
  const base = { kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", inNetWorth: true, archived: false };
  const secret = { ...base, id: `s${randomUUID().slice(0, 8)}`, name: secretName, opening: 1 };
  const open = { ...base, id: `o${randomUUID().slice(0, 8)}`, name: openName, opening: 2 };
  // Other tests save the same test owner's Daily at the same time: on a clash, read again and add to that.
  let mine, book, put;
  for (let tries = 0; tries < 5; tries += 1) {
    mine = await (await owner.get("/api/daily")).json();
    book = mine.book ?? freshBook();
    book = { ...book, wallets: [...book.wallets, secret, open] };
    put = await owner.put("/api/daily", { headers: { origin: BASE_URL }, data: { book, expectedUpdatedAt: mine.updatedAt } });
    if (put.status() !== 409) break;
  }
  expect(put.ok(), await put.text()).toBe(true);

  const [editor, viewer] = [await join(owner, "editor"), await join(owner, "viewer")];
  const look = (who) => who.get(`/api/daily?of=${encodeURIComponent(mine.me)}`);
  try {
    // Off until the owner turns it on, and "not shared" looks like "nobody".
    await owner.post("/api/daily", { headers: { origin: BASE_URL }, data: { on: false, private: [] } });
    expect((await look(viewer)).status()).toBe(404);
    expect((await viewer.get("/api/daily?of=nobody")).status()).toBe(404);

    const on = await owner.post("/api/daily", { headers: { origin: BASE_URL }, data: { on: true, private: [secret.id] } });
    expect(on.ok(), await on.text()).toBe(true);
    const seen = await look(viewer);
    expect(seen.ok()).toBe(true);
    const text = await seen.text();
    expect(text).toContain(openName);
    expect(text).not.toContain(secretName);
    expect(text).not.toContain(secret.id);

    // A viewer cannot change it; an editor can, and the change carries their name.
    const shown = JSON.parse(text);
    const entry = { id: `e${randomUUID().slice(0, 8)}`, type: "expense", amount: 3, wallet: open.id, category: shown.book.categories.find((c) => c.id !== "transfer")?.id, date: new Date().toISOString().slice(0, 10), note: "from the editor" };
    const changed = { ...shown.book, entries: [...shown.book.entries, entry] };
    const asViewer = await viewer.put("/api/daily", { headers: { origin: BASE_URL }, data: { of: mine.me, book: changed, expectedUpdatedAt: shown.updatedAt } });
    expect(asViewer.status()).toBe(403);
    const forEditor = await (await look(editor)).json();
    const asEditor = await editor.put("/api/daily", { headers: { origin: BASE_URL }, data: { of: mine.me, book: { ...forEditor.book, entries: [...forEditor.book.entries, entry] }, expectedUpdatedAt: forEditor.updatedAt } });
    expect(asEditor.ok(), await asEditor.text()).toBe(true);
    const after = await (await owner.get("/api/daily")).json();
    expect(after.book.wallets.some((w) => w.id === secret.id), "the private wallet survives the editor's save").toBe(true);
    expect(after.book.entries.find((x) => x.id === entry.id)?.by).toBeTruthy();

    // On screen, the viewer sees the owner's Daily read-only, without the private wallet.
    const context = await browser.newContext({ storageState: await viewer.storageState() });
    const screen = await context.newPage();
    await openApp(screen);
    await openTab(screen, "daily");
    const whose = screen.getByRole("combobox", { name: "Whose Daily" });
    await whose.selectOption({ value: mine.me });
    await expect(screen.locator(".d-visit")).toBeVisible();
    await expect(screen.getByRole("button", { name: "Add a transaction" })).toBeHidden();
    await openTab(screen, "daily/wallets");
    await expect(screen.locator(".d-body").getByText(openName)).toBeVisible();
    await expect(screen.locator(".d-body").getByText(secretName)).toHaveCount(0);
    await context.close();
  } finally {
    await owner.post("/api/daily", { headers: { origin: BASE_URL }, data: { on: false, private: [] } });
    const now = await (await owner.get("/api/daily")).json();
    const tidy = { ...now.book, wallets: now.book.wallets.filter((w) => ![secret.id, open.id].includes(w.id)), entries: now.book.entries.filter((x) => ![secret.id, open.id].includes(x.wallet)) };
    await owner.put("/api/daily", { headers: { origin: BASE_URL }, data: { book: tidy, expectedUpdatedAt: now.updatedAt } });
    await Promise.all([editor.dispose(), viewer.dispose()]);
  }
});
