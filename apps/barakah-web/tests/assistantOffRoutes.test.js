/** With changes off, the two routes that make and save a card refuse, even for a card that was already waiting. Made-up households. */
import { randomBytes } from "node:crypto";
import { afterEach, expect, it, vi } from "vitest";
import { POST as make } from "../api/assistant/draft.js";
import { POST as confirm } from "../api/assistant/draft/confirm.js";
import { readDailyBook, writeDailyBook } from "../lib/dailyBook.js";
import { withHousehold } from "../lib/db.js";
import { CHANGES_OFF } from "../src/assistant/changes.js";
import { madeUpDaily, makeTwoHouseholds } from "./helpers/households.js";

globalThis.ownHouseholds = true;
afterEach(() => vi.unstubAllEnvs());
const call = async (route, cookie, body) => {
  const headers = { "content-type": "application/json", "x-real-ip": randomBytes(4).join("."), origin: "http://localhost", cookie };
  const res = await route(new Request("http://localhost/api/x", { method: "POST", headers, body: JSON.stringify(body) }));
  return { status: res.status, ...(await res.json()) };
};

it("refuses a new card and one made before the switch, and saves nothing", async () => {
  const { a } = await makeTwoHouseholds(), cookie = await a.cookie("editor"), id = a.people.editor;
  await withHousehold(a.id, () => writeDailyBook({ memberId: id, book: madeUpDaily(`${a.mark}editor`) }));
  const read = () => withHousehold(a.id, async () => (await readDailyBook(id)).book);
  const before = await read(), body = { intent: { action: "daily_txn_add", payload: { ...before.entries[0], id: "made-up-card-1", note: "Flibberts" } } };
  vi.stubEnv("ASSISTANT_CHANGES", "on");
  const card = await call(make, cookie, body);
  expect(card.draft?.id, JSON.stringify(card)).toBeTruthy();
  vi.stubEnv("ASSISTANT_CHANGES", "off");
  const words = CHANGES_OFF.replace(/\*\*/g, "");
  for (const [route, sent] of [[make, body], [confirm, { id: card.draft.id, checksum: card.draft.checksum }]]) {
    const said = await call(route, cookie, sent);
    expect(said.status).toBe(403);
    expect(said.error).toBe(words);
  }
  expect(await read()).toEqual(before);
  // The card itself was a good one: with changes on it is saved.
  vi.stubEnv("ASSISTANT_CHANGES", "on");
  expect((await call(confirm, cookie, { id: card.draft.id, checksum: card.draft.checksum })).status).toBe(200);
  expect((await read()).entries).toHaveLength(before.entries.length + 1);
});
