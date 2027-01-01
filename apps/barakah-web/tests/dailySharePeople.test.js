/** Sharing one's own Daily person by person: who sees it, who may change it, and what nobody else is ever told. */
import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST, PUT } from "../api/daily.js";
import { GET as GET_RECEIPTS, POST as POST_RECEIPTS } from "../api/receipts.js";
import { createSession } from "../lib/auth.js";
import { readShare, rightFor, storeShare } from "../lib/dailyShare.js";
import { sql, withHousehold } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";
import { opened, sealed } from "../lib/vault.js";
import { dailySums } from "../src/daily/book.js";

globalThis.ownHouseholds = true;
vi.stubGlobal("fetch", async () => { throw new Error("no network in tests"); });
const ORIGIN = "http://localhost", TODAY = "2026-12-21";
const wallet = (id, name) => ({ id, name, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 100, inNetWorth: true, archived: false });
const entry = (id, more) => ({ id, type: "expense", amount: 10, wallet: "bank", category: "food", note: id, date: "2026-12-01", ...more });
const book = () => ({
  version: 1, wallets: [wallet("bank", "Bank"), wallet("gift", "Surprise gift fund")],
  groups: [{ id: "all", name: "All", color: "#3D7A9A", type: "expense" }], categories: [{ id: "food", name: "Food", group: "all", icon: "cart.fill" }],
  entries: [entry("milk"), entry("ring", { wallet: "gift", amount: 60 }), entry("hide", { type: "transfer", to: "gift", amount: 40 })], bills: [],
  budget: { startDay: 1, other: true, savings: false, debt: false, plain: true, hidden: [], order: [], sections: [] },
  settings: { currency: "USD", overviewColor: "#145C5F", budgetColor: "#145C5F", walletsColor: "#145C5F", decimals: true, roundTotals: true, expenseCategory: "food", incomeCategory: "food", transferCategory: "food" },
});
const SECRETS = /"(gift|ring|hide)"|surprise/i;

let home, elsewhere, who;
const add = async (name, role, household = home) => {
  who[name] = { id: `${name}-${randomBytes(5).toString("hex")}` };
  await sql(`insert into household_members (id, email, name, role, household_id) values ($1, $2, $3, $4, $5)`, [who[name].id, `${who[name].id}@example.test`, name, role, household]);
  who[name].cookie = (await createSession(who[name].id)).cookie.split(";")[0];
};
const call = async (handler, method, name, body, path = "daily") => {
  const res = await handler(new Request(`${ORIGIN}/api/${path}`, { method, headers: { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: who[name].cookie, "x-real-ip": randomBytes(4).toString("hex") }, ...(body ? { body: JSON.stringify(body) } : {}) }));
  return { status: res.status, ...(await res.json()) };
};
const load = (name, of) => call(GET, "GET", name, null, `daily?today=${TODAY}${of ? `&of=${who[of]?.id ?? of}` : ""}`);
const post = (name, body) => call(POST, "POST", name, { on: true, private: [], ...body });
const start = (name) => call(PUT, "PUT", name, { book: book(), expectedUpdatedAt: null, today: TODAY });
const to = (...list) => ({ people: list.map(([name, edit = false]) => ({ id: who[name].id, edit })) });
const others = async (name) => (await load(name)).others.map((p) => p.name);
/** Someone adds an expense to another person's Daily, on the version given or the one there now. */
const spend = async (name, of, id, seen) => {
  const there = seen ?? (await load(name, of));
  return call(PUT, "PUT", name, { of: who[of].id, book: { ...there.book, entries: [...there.book.entries, entry(id)] }, expectedUpdatedAt: there.updatedAt, today: TODAY });
};

beforeEach(async () => {
  who = {};
  home = await createHousehold({ name: "Made-up home" });
  elsewhere = await createHousehold({ name: "Another made-up home" });
  await add("sara", "owner");
  await add("omar", "editor");
  await add("dana", "contributor");
  await add("noor", "viewer");
  await add("stranger", "owner", elsewhere);
  expect((await start("sara")).status).toBe(200);
});

describe("chosen people", () => {
  it("see it, and everyone else gets nothing at all", async () => {
    const said = await post("sara", { ...to(["dana"]), private: ["gift"] });
    expect(said.sharing).toMatchObject({ on: true, everyone: null, people: [{ id: who.dana.id, edit: false }], private: ["gift"] });
    expect(await others("dana")).toEqual(["sara"]);
    expect((await load("dana", "sara")).book.entries.map((x) => x.id)).toEqual(["milk"]);
    for (const name of ["omar", "noor", "stranger"]) {
      expect(await others(name)).toEqual([]);
      const closed = await load(name, "sara");
      expect(closed).toEqual(await load(name, "nobody"));
      expect(closed.status).toBe(404);
      expect((await spend(name, "sara", "sneak", { book: book(), updatedAt: said.updatedAt })).status).toBe(404);
    }
    expect((await load("sara")).book.entries).toHaveLength(3);
  });

  it("can view, or view and edit under their own name", async () => {
    await post("sara", to(["dana"], ["omar", true]));
    expect((await load("dana", "sara")).of.canEdit).toBe(false);
    expect((await spend("dana", "sara", "tea")).status).toBe(403);
    expect((await load("omar", "sara")).of.canEdit).toBe(true);
    expect((await spend("omar", "sara", "bread")).status).toBe(200);
    const mine = await load("sara");
    expect(mine.book.entries.map((x) => x.id)).not.toContain("tea");
    expect(mine.book.entries.find((x) => x.id === "bread").by).toBe(who.omar.id);
    expect(mine.sharing.people).toHaveLength(2);
  });

  it("are never told who else can see it", async () => {
    await post("sara", to(["dana"], ["omar", true]));
    await post("sara", to(["dana"], ["omar", true], ["noor"]));
    const seen = await load("dana", "sara");
    expect(seen).not.toHaveProperty("sharing");
    expect(seen.log.map((x) => x.kind)).toEqual(["sharing"]);
    const { log } = (await load("sara")).sharing;
    expect(log[0]).toMatchObject({ kind: "who", what: "changed", title: "who can see this Daily", by: who.sara.id });
    expect(JSON.stringify(log)).not.toContain(who.noor.id);
  });

  it("lose it the moment they are stopped, even with the page open", async () => {
    await post("sara", to(["dana"], ["omar", true]));
    const open = await load("omar", "sara");
    const after = await post("sara", to(["dana"]));
    expect(after.sharing.people.map((p) => p.id)).toEqual([who.dana.id]);
    expect((await load("omar", "sara")).status).toBe(404);
    expect(await others("omar")).toEqual([]);
    expect((await spend("omar", "sara", "late", open)).status).toBe(404);
    expect((await load("dana", "sara")).status).toBe(200);
    expect((await post("sara", { on: false, people: [] })).sharing).toMatchObject({ on: false, everyone: null, people: [] });
    expect((await load("dana", "sara")).status).toBe(404);
  });

  it("lose it when they leave, and nothing is served of someone who left", async () => {
    await post("sara", to(["dana", true]));
    await sql(`delete from household_members where id = $1`, [who.dana.id]);
    expect((await load("dana", "sara")).status).toBe(401);
    expect((await load("sara")).sharing).toMatchObject({ on: false, people: [] });
    await post("sara", to(["omar"]));
    await sql(`delete from household_members where id = $1`, [who.sara.id]);
    expect((await load("omar", "sara")).status).toBe(404);
    expect(await others("omar")).toEqual([]);
  });
});

describe("a Viewer", () => {
  it("never writes, even when given edit, and can share their own", async () => {
    expect((await post("sara", to(["noor", true]))).sharing.people).toEqual([{ id: who.noor.id, edit: false }]);
    expect((await load("noor", "sara")).of.canEdit).toBe(false);
    expect((await spend("noor", "sara", "tea")).status).toBe(403);
    await start("noor");
    expect((await post("noor", to(["sara", true]))).status).toBe(200);
    expect((await spend("sara", "noor", "helped")).status).toBe(200);
  });

  it("drops to viewing when their role becomes Viewer later", async () => {
    await post("sara", to(["omar", true]));
    await sql(`update household_members set role = 'viewer' where id = $1`, [who.omar.id]);
    expect((await load("omar", "sara")).of.canEdit).toBe(false);
    expect((await spend("omar", "sara", "tea")).status).toBe(403);
    expect((await load("sara")).sharing.people).toEqual([{ id: who.omar.id, edit: false }]);
  });
});

describe("everyone", () => {
  it("includes someone who joins later, and only views unless edit is given", async () => {
    expect((await post("sara", { everyone: { edit: false } })).sharing).toMatchObject({ on: true, everyone: { edit: false }, people: [] });
    expect((await spend("omar", "sara", "tea")).status).toBe(403);
    await add("late", "contributor");
    expect(await others("late")).toEqual(["sara"]);
    expect((await load("stranger", "sara")).status).toBe(404);
    await post("sara", { everyone: { edit: true } });
    expect((await spend("late", "sara", "bread")).status).toBe(200);
    expect((await spend("noor", "sara", "tea")).status).toBe(403);
  });

  it("is not the same as people chosen by name: a later joiner gets nothing", async () => {
    await post("sara", to(["omar"]));
    await add("late", "editor");
    expect(await others("late")).toEqual([]);
    expect((await load("late", "sara")).status).toBe(404);
  });
});

describe("a share saved before people could be chosen", () => {
  it("still lets everyone look and those who may edit change it, also after a save", async () => {
    await withHousehold(home, async () => {
      const place = `daily:${who.sara.id}`;
      const [{ payload }] = await sql(`select payload from daily_books where member_id = $1`, [who.sara.id]);
      const old = await sealed(place, { ...opened(place, payload), share: { on: true, private: ["gift"], log: [] } });
      await sql(`update daily_books set shared = true, updated_at = updated_at + interval '1 second', payload = $2::jsonb where member_id = $1`, [who.sara.id, JSON.stringify(old)]);
    });
    expect((await load("sara")).sharing).toMatchObject({ on: true, everyone: { edit: true }, people: [], private: ["gift"] });
    for (const name of ["dana", "omar"]) expect((await spend(name, "sara", `by-${name}`)).status).toBe(200);
    expect((await spend("noor", "sara", "tea")).status).toBe(403);
    expect(JSON.stringify(await load("noor", "sara"))).not.toMatch(SECRETS);
  });
  it("is not made wider by an app that knows only on and off", async () => {
    await post("sara", to(["dana"]));
    const said = await post("sara", { private: ["gift"] });
    expect(said.sharing).toMatchObject({ everyone: null, people: [{ id: who.dana.id, edit: false }], private: ["gift"] });
    expect((await load("omar", "sara")).status).toBe(404);
    await post("sara", { on: false });
    expect((await post("sara", {})).sharing.everyone).toEqual({ edit: true });
  });
  it("is not brought back by an old page that only changes a private wallet", async () => {
    const privately = (hidden) => call(POST, "POST", "sara", { private: hidden });
    await post("sara", to(["dana"], ["omar", true]));
    await post("sara", to(["omar", true]));
    expect((await privately(["gift"])).sharing).toMatchObject({ on: true, people: [{ id: who.omar.id, edit: true }], private: ["gift"] });
    await post("sara", { on: false });
    expect((await privately([])).sharing).toMatchObject({ on: false, everyone: null, people: [], private: [] });
    expect((await load("omar", "sara")).status).toBe(404);
    // Everyone chosen has left: still nobody, never everyone.
    await post("sara", to(["dana"]));
    await sql(`delete from household_members where id = $1`, [who.dana.id]);
    expect((await post("sara", {})).sharing.on).toBe(false);
    expect((await load("omar", "sara")).status).toBe(404);
  });
  it("reads anything unclear as less, not more", () => {
    const kept = { private: [], log: [] };
    for (const [share, shared] of [[undefined, true], [{ on: true }, true], [{ ...kept, on: true }, false], [{ ...kept, on: "yes" }, true], [{ ...kept, on: false }, true],
      [{ ...kept, only: { everyone: null, people: "all" } }, true], [{ ...kept, on: true, only: { everyone: null, people: [] } }, true], [{ on: false, only: { everyone: { edit: false }, people: [] } }, true]]) {
      expect(readShare(share, shared), JSON.stringify(share)).toMatchObject({ on: false, everyone: null, people: [] });
    }
    // Everyone with edit is never stored as `only`, so one that says so is not believed.
    expect(readShare({ ...kept, only: { everyone: { edit: true }, people: [] } }, false).everyone).toEqual({ edit: false });
    expect(storeShare({ on: true, everyone: { edit: false }, people: [], ...kept })).toMatchObject({ shared: false, share: { on: false } });
    expect(rightFor({ everyone: { edit: true }, people: [] }, { id: "x", role: "made-up" })).toEqual({ edit: false });
  });
});

describe("private wallets", () => {
  it("never show, in the book, its totals, the changes, a save or receipts", async () => {
    const kept = await call(POST_RECEIPTS, "POST", "sara", { entry: "ring", name: "ring.png", data: Buffer.concat([Buffer.from("89504e470d0a1a0a", "hex"), Buffer.alloc(40)]).toString("base64") }, "receipts");
    expect(kept.status).toBe(201);
    await post("sara", { ...to(["omar", true]), private: ["gift"] });
    const seen = await load("omar", "sara");
    expect(JSON.stringify(seen)).not.toMatch(SECRETS);
    const at = (b) => dailySums(b, {}, TODAY).balances();
    expect(at(seen.book).get("bank")).toBe(at(book()).get("bank"));
    expect(at(seen.book).has("gift")).toBe(false);
    expect((await call(GET_RECEIPTS, "GET", "omar", null, "receipts?entry=ring")).receipts).toEqual([]);
    expect((await call(GET_RECEIPTS, "GET", "omar", null, `receipts?id=${kept.receipt.id}`)).status).toBe(404);
    expect((await spend("omar", "sara", "bread", seen)).status).toBe(200);
    expect((await load("sara")).book.entries.map((x) => x.id).sort()).toEqual(["bread", "hide", "milk", "ring"]);
    expect((await call(GET_RECEIPTS, "GET", "sara", null, "receipts?entry=ring")).receipts).toHaveLength(1);
  });
});

describe("what is refused", () => {
  it("people from elsewhere, oneself, and anything that is not a clear choice, changing nothing", async () => {
    await post("sara", to(["dana"]));
    const id = who.omar.id;
    const far = await post("sara", to(["stranger"]));
    expect([far.status, far.error]).toEqual([400, (await post("sara", { people: [{ id: "made-up", edit: false }] })).error]);
    for (const bad of [
      to(["sara"]), { people: [] }, { people: "all" }, { people: [id] }, { people: [{ id }] }, { people: [{ id, edit: "yes" }] }, { people: [{ id: 5, edit: true }] }, { people: [null] },
      { people: [{ id, edit: true }, { id, edit: false }] }, { everyone: true }, { everyone: "edit" }, { everyone: {} }, { everyone: { edit: 1 } }, { everyone: null },
      { everyone: { edit: false }, ...to(["omar"]) }, { people: Array.from({ length: 101 }, (_, i) => ({ id: `p${i}`, edit: false })) }, { on: 1, ...to(["omar"]) },
    ]) {
      const said = await post("sara", bad);
      expect(said.status, JSON.stringify(bad).slice(0, 80)).toBe(400);
      expect(said.error).toMatch(/^[A-Z].*\.$/);
    }
    expect((await load("sara")).sharing.people).toEqual([{ id: who.dana.id, edit: false }]);
  });

  it("sharing someone else's Daily, or changing who sees it", async () => {
    await post("sara", to(["omar", true]));
    await start("omar");
    await call(POST, "POST", "omar", { on: true, private: [], ...to(["noor"]), of: who.sara.id, memberId: who.sara.id, id: who.sara.id });
    expect((await load("noor", "sara")).status).toBe(404);
    const seen = await load("omar", "sara");
    const wide = { on: true, everyone: { edit: true }, people: [], private: [], log: [] };
    await call(PUT, "PUT", "omar", { of: who.sara.id, book: { ...seen.book, entries: [], share: wide }, share: wide, expectedUpdatedAt: seen.updatedAt, today: TODAY });
    expect((await load("sara")).sharing.people).toEqual([{ id: who.omar.id, edit: true }]);
    expect((await load("noor", "sara")).status).toBe(404);
  });
});

it("keeps who it is shared with sealed", async () => {
  await post("sara", to(["dana"]));
  const [row] = await withHousehold(home, () => sql(`select * from daily_books where member_id = $1`, [who.sara.id]));
  expect(Object.keys(row).sort()).toEqual(["household_id", "member_id", "payload", "shared", "updated_at"]);
  expect(Object.keys(row.payload).sort()).toEqual(["data", "keys", "pq"]);
  expect(JSON.stringify(row)).not.toContain(who.dana.id);
});

it("a server from before people could be chosen reads anything narrower than everyone with edit as not shared", async () => {
  const stored = () => withHousehold(home, async () => {
    const [row] = await sql(`select payload, shared from daily_books where member_id = $1`, [who.sara.id]);
    const { share } = opened(`daily:${who.sara.id}`, row.payload);
    // The whole of that server's rule: this, or the column alone, let the household in.
    return { shared: row.shared, open: share.on === true && row.shared };
  });
  for (const narrow of [to(["dana"]), to(["omar", true]), { everyone: { edit: false } }]) {
    await post("sara", narrow);
    expect(await stored()).toEqual({ shared: false, open: false });
    // Also after an ordinary save.
    const mine = await load("sara");
    await call(PUT, "PUT", "sara", { book: mine.book, expectedUpdatedAt: mine.updatedAt, today: TODAY });
    expect(await stored()).toEqual({ shared: false, open: false });
    expect((await load("dana", "sara")).status).toBe(narrow.people?.[0].id === who.omar.id ? 404 : 200);
  }
  await post("sara", { everyone: { edit: true } });
  expect(await stored()).toEqual({ shared: true, open: true });
});

it("one Daily that cannot be opened is not listed, and does not stop the others", async () => {
  await start("omar");
  await post("omar", to(["dana"]));
  await post("sara", to(["dana"]));
  await withHousehold(home, () => sql(`update daily_books set updated_at = now() + interval '1 second', payload = '{"pq":1,"keys":[]}'::jsonb where member_id = $1`, [who.omar.id]));
  expect(await others("dana")).toEqual(["sara"]);
});

it("works with 100 people who all share", async () => {
  const names = Array.from({ length: 96 }, (_, i) => `p${i}`);
  for (const name of names) await add(name, "contributor");
  await withHousehold(home, async () => {
    for (const [i, name] of names.entries()) {
      const { share, shared } = storeShare({ on: true, everyone: null, people: [{ id: who[i % 2 ? "dana" : "omar"].id, edit: false }], private: [], log: [] });
      await sql(`insert into daily_books (member_id, payload, shared, household_id) values ($1, $2::jsonb, $3, $4)`, [who[name].id, JSON.stringify(await sealed(`daily:${who[name].id}`, { ...book(), share })), shared, home]);
    }
  });
  const timed = async () => { const from = performance.now(); const list = await others("dana"); return [list, Math.round(performance.now() - from)]; };
  const [first, cold] = await timed();
  const all = Object.keys(who).filter((name) => !["sara", "stranger"].includes(name)).map((name) => [name, true]);
  expect((await post("sara", to(...all))).sharing.people).toHaveLength(99);
  const [again, warm] = await timed();
  console.log(`100 people: ${cold} ms the first time, ${warm} ms after`);
  // sara began to share after the first look.
  expect(first).toHaveLength(48);
  expect(first).not.toContain("p0");
  expect([...again].sort()).toEqual(["sara", ...first].sort());
  // Stopping is seen at once, not the answer kept from before.
  await call(POST, "POST", "p1", { on: false, private: [] });
  expect(await others("dana")).toHaveLength(48);
});
