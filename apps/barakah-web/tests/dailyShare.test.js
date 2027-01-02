import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { GET, POST, PUT } from "../api/daily.js";
import { createSession } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { dailySums } from "../src/daily/book.js";

const ORIGIN = "http://localhost";
const people = { sara: { id: "s-sara", role: "owner" }, omar: { id: "s-omar", role: "editor" }, noor: { id: "s-noor", role: "viewer" } };
const wallet = (id, name, more) => ({ id, name, kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 100, inNetWorth: true, archived: false, ...more });
const entry = (id, more) => ({ id, type: "expense", amount: 10, wallet: "bank", category: "food", note: id, date: "2026-12-01", ...more });
const book = (extra = {}) => ({
  version: 1,
  wallets: [wallet("bank", "Bank"), wallet("cash", "Cash"), wallet("gift", "Surprise gift fund")],
  groups: [{ id: "all", name: "All", color: "#3D7A9A", type: "expense" }],
  categories: [{ id: "food", name: "Food", group: "all", icon: "cart.fill" }],
  entries: [
    entry("milk"), entry("ring", { wallet: "gift", amount: 60 }),
    entry("hide", { type: "transfer", wallet: "bank", to: "gift", amount: 40 }),
    entry("back", { type: "transfer", wallet: "gift", to: "cash", amount: 5 }),
    entry("later", { type: "transfer", wallet: "bank", to: "gift", amount: 7, date: "2099-02-01" }),
  ],
  bills: [{ id: "rent", type: "expense", amount: 60, wallet: "bank", category: "food", note: "Rent", repeats: "month", start: "2026-12-06", next: "2027-01-06" }, { id: "club", type: "expense", amount: 9, wallet: "gift", category: "food", note: "Secret club", repeats: "month", start: "2026-12-06", next: "2027-01-06" }],
  budget: { startDay: 1, other: true, savings: false, debt: false, plain: true, hidden: [], order: [], sections: [] },
  settings: { currency: "USD", overviewColor: "#145C5F", budgetColor: "#145C5F", walletsColor: "#145C5F", decimals: true, roundTotals: true, expenseCategory: "food", incomeCategory: "food", transferCategory: "food", wallet: "gift" },
  ...extra,
});

const cookies = {};
const call = async (handler, method, who, body, query = "", more = {}) => {
  const headers = { origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who] || "", "x-real-ip": randomBytes(4).toString("hex"), ...more };
  const res = await handler(new Request(`${ORIGIN}/api/daily${query}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) }));
  return { status: res.status, ...(await res.json()) };
};
const load = (who, of) => call(GET, "GET", who, null, of ? `?of=${people[of]?.id ?? of}&today=${new Date().toISOString().slice(0, 10)}` : "");
const save = (who, value, expectedUpdatedAt, of) => call(PUT, "PUT", who, { book: value, expectedUpdatedAt, ...(of ? { of: people[of].id } : {}) });
const share = (who, on, hidden = [], more) => call(POST, "POST", who, { on, private: hidden }, "", more);
const edit = (seen, change) => {
  const next = structuredClone(seen.book);
  change(next);
  return next;
};
const SECRETS = /"(gift|ring|hide|back|later|club)"|surprise|secret/i;

beforeEach(async () => {
  await sql(`delete from household_members`);
  await sql(`delete from rate_limit_buckets`);
  for (const [name, { id, role }] of Object.entries(people)) {
    await sql(`insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`, [id, `${id}@test.local`, name, role]);
    cookies[name] = (await createSession(id)).cookie.split(";")[0];
  }
  await save("sara", book(), null);
});

describe("who may open a Daily", () => {
  it("is nobody else until it is shared, and nobody again once that is turned off", async () => {
    const closed = await load("omar", "sara");
    expect(closed).toEqual(await load("omar", "nobody"));
    expect(closed.status).toBe(404);
    expect((await load("omar")).others).toEqual([]);
    expect((await save("omar", book(), (await load("sara")).updatedAt, "sara")).status).toBe(404);

    expect((await share("sara", true)).sharing.on).toBe(true);
    expect((await load("omar")).others).toEqual([{ id: people.sara.id, name: "sara" }]);
    expect((await load("noor", "sara")).book.wallets).toHaveLength(3);

    await share("sara", false);
    expect((await load("omar", "sara")).status).toBe(404);
    expect((await load("omar")).others).toEqual([]);
  });

  it("does not make sharing go both ways", async () => {
    await save("omar", book(), null);
    await share("sara", true);
    expect((await load("sara", "omar")).status).toBe(404);
  });

  it("changes sharing only for the person signed in, from this site", async () => {
    expect((await share("nobody", true)).status).toBe(401);
    expect((await share("sara", true, [], { origin: "https://evil.test" })).status).toBe(403);
    await save("omar", book(), null);
    await call(POST, "POST", "omar", { on: true, private: [], of: people.sara.id, memberId: people.sara.id });
    expect((await load("noor", "sara")).status).toBe(404);
    expect((await call(POST, "POST", "sara", { on: "yes", private: [] })).status).toBe(400);
    expect((await call(POST, "POST", "sara", { on: true })).status).toBe(400);
  });

  it("stays closed when the list of private wallets is missing", async () => {
    await sql(`update daily_books set shared = true where member_id = $1`, [people.sara.id]);
    expect((await load("omar", "sara")).status).toBe(404);
  });

  it("closes for someone who was removed", async () => {
    await share("sara", true);
    await sql(`delete from household_members where id = $1`, [people.omar.id]);
    expect((await load("omar", "sara")).status).toBe(401);
  });
});

describe("a private wallet", () => {
  it("never leaves the server, and balances others see are still right", async () => {
    await share("sara", true, ["gift"]);
    for (const who of ["omar", "noor"]) {
      const seen = await load(who, "sara");
      expect(JSON.stringify(seen)).not.toMatch(SECRETS);
      expect(seen.book.entries.map((x) => x.id)).toEqual(["milk"]);
      expect(seen.book.bills.map((x) => x.id)).toEqual(["rent"]);
      const real = dailySums(book(), {}, "2026-12-21").balances();
      const theirs = dailySums(seen.book, {}, "2026-12-21").balances();
      for (const id of ["bank", "cash"]) expect(theirs.get(id)).toBe(real.get(id));
    }
  });

  it("stays private when an app that knows nothing of sharing saves", async () => {
    await share("sara", true, ["gift"]);
    await save("sara", book({ entries: [...book().entries, entry("ring2", { wallet: "gift" })] }), (await load("sara")).updatedAt);
    expect(JSON.stringify(await load("omar", "sara"))).not.toMatch(SECRETS);
  });

  it("is kept whole when someone else changes what they can see", async () => {
    await share("sara", true, ["gift"]);
    const seen = await load("omar", "sara");
    const saved = await save("omar", edit(seen, (b) => {
      b.entries = [entry("bread", { amount: 3 })];
    }), seen.updatedAt, "sara");
    expect(saved.status).toBe(200);
    const mine = (await load("sara")).book;
    expect(mine.entries.map((x) => x.id).sort()).toEqual(["back", "bread", "hide", "later", "ring"]);
    expect(mine.wallets).toEqual(book().wallets);
    expect(mine.bills.map((x) => x.id).sort()).toEqual(["club", "rent"]);
    expect(mine.settings.wallet).toBe("gift");
  });

  it("cannot be written to, or found by guessing", async () => {
    await share("sara", true, ["gift"]);
    const seen = await load("omar", "sara");
    const into = (item) => save("omar", edit(seen, (b) => b.entries.push(item)), seen.updatedAt, "sara");
    const real = await into(entry("x", { wallet: "gift" }));
    const made = await into(entry("x", { wallet: "no-such" }));
    expect([real.status, real.error]).toEqual([made.status, made.error]);
    expect(real.status).toBe(400);
    const guess = await into(entry("ring", { amount: 1 }));
    expect(guess.status).toBe(409);
    expect(JSON.stringify(guess)).not.toMatch(SECRETS);
  });

  it("made private meanwhile, does not lose what was in it", async () => {
    await share("sara", true);
    const seen = await load("omar", "sara");
    await share("sara", true, ["gift"]);
    const late = await save("omar", edit(seen, (b) => b.entries.push(entry("bread"))), seen.updatedAt, "sara");
    expect(late.status).toBe(409);
    expect(JSON.stringify(late)).not.toMatch(SECRETS);
    const open = await load("omar", "sara");
    await share("sara", true, []);
    expect((await save("omar", edit(open, () => {}), open.updatedAt, "sara")).status).toBe(409);
    expect((await load("sara")).book.entries).toHaveLength(5);
  });
});

describe("what a private wallet leaves behind", () => {
  const RING = /\bring\b|diamond|wedding|"AE"/i;
  /** A private wallet in a country, category and group of its own. */
  const secretBook = () => {
    const b = book();
    b.wallets = [wallet("bank", "Bank", { country: "US" }), wallet("rfund", "Ring for Sara", { currency: "AED", country: "AE" })];
    b.groups.push({ id: "wed", name: "Wedding", color: "#3D7A9A", type: "expense" });
    b.categories.push({ id: "engage", name: "Engagement ring", group: "wed", icon: "star.fill" }, { id: "flight", name: "Flights", group: "all", icon: "airplane" }, { id: "spare", name: "Not used yet", group: "all", icon: "tag.fill" });
    b.entries = [entry("milk"), entry("dep", { wallet: "rfund", category: "engage", note: "Diamond deposit", amount: 4000 }), entry("fly", { wallet: "rfund", category: "flight" })];
    b.bills = [];
    b.budget.sections = [
      { id: "s1", name: "Plan", fixed: false, country: "US", lines: [{ category: "food", amount: 5 }, { category: "engage", amount: 4000 }] },
      { id: "s2", name: "There", fixed: false, country: "AE", lines: [{ category: "engage", amount: 4000 }] },
    ];
    b.settings = { ...b.settings, countries: ["US", "AE"], wallet: "bank" };
    return b;
  };
  const start = async () => {
    await save("sara", secretBook(), (await load("sara")).updatedAt);
    await share("sara", true, ["rfund"]);
  };

  it("is not in the household's list of changes after the wallet is deleted and sharing is saved again", async () => {
    await start();
    const mine = await load("sara");
    await save("sara", edit(mine, (b) => (b.entries.find((x) => x.id === "dep").amount = 4100)), mine.updatedAt);
    await save("sara", edit(await load("sara"), (b) => {
      b.wallets = b.wallets.filter((w) => w.id !== "rfund");
      b.entries = b.entries.filter((x) => x.wallet !== "rfund");
    }), (await load("sara")).updatedAt);
    // The iPhone sends only wallets that are still there.
    await share("sara", true, []);
    const seen = await load("omar", "sara");
    expect(JSON.stringify(seen.log)).not.toMatch(RING);
    expect(seen.log.length).toBeGreaterThan(0);
    await share("sara", false, []);
    await share("sara", true, []);
    expect(JSON.stringify((await load("noor", "sara")).log)).not.toMatch(RING);
    // Its own person still sees all of it.
    expect(JSON.stringify((await load("sara")).sharing.log)).toMatch(/Ring for Sara/);
  });

  it("shows a wallet that its person makes public again while it is there", async () => {
    await start();
    await share("sara", true, []);
    expect((await load("omar", "sara")).book.wallets).toHaveLength(2);
    expect((await load("sara")).sharing.private).toEqual([]);
  });

  it("does not show a country, category, group or limit that only it uses", async () => {
    await start();
    const { book: seen } = await load("omar", "sara");
    expect(JSON.stringify(seen)).not.toMatch(RING);
    expect(seen.settings.countries).toEqual(["US"]);
    expect(seen.budget.sections).toEqual([{ id: "s1", name: "Plan", fixed: false, country: "US", lines: [{ category: "food", amount: 5 }] }]);
    // Everyday categories say nothing about anyone, and one not used at all is no secret.
    expect(seen.categories.map((c) => c.id).filter((id) => id !== "transfer")).toEqual(["food", "flight", "spare"]);
  });

  it("keeps a category that others can see used, and everything of its person's own", async () => {
    await start();
    await save("sara", edit(await load("sara"), (b) => b.entries.push(entry("cake", { category: "engage" }))), (await load("sara")).updatedAt);
    const seen = await load("omar", "sara");
    expect(seen.book.categories.map((c) => c.id)).toContain("engage");
    const saved = await save("omar", edit(seen, (b) => b.entries.push(entry("tea"))), seen.updatedAt, "sara");
    expect(saved.status).toBe(200);
    const mine = (await load("sara")).book;
    expect(mine.categories.map((c) => c.id)).toEqual(expect.arrayContaining(["food", "engage", "flight", "spare"]));
    expect(mine.budget.sections).toHaveLength(2);
    expect(mine.settings.countries).toEqual(["US", "AE"]);
  });

  it("cannot be found by guessing a hidden category", async () => {
    await start();
    const seen = await load("omar", "sara");
    const tried = async (category) => save("omar", edit(seen, (b) => b.entries.push(entry("x", { category }))), seen.updatedAt, "sara");
    const [real, made] = [await tried("engage"), await tried("no-such")];
    expect([real.status, real.error]).toEqual([made.status, made.error]);
    expect(real.status).toBe(400);
  });
});

describe("what each role may do", () => {
  it("lets a viewer only look", async () => {
    await share("sara", true);
    const seen = await load("noor", "sara");
    expect(seen.of).toEqual({ id: people.sara.id, name: "sara", canEdit: false });
    expect((await save("noor", edit(seen, (b) => b.entries.pop()), seen.updatedAt, "sara")).status).toBe(403);
    expect((await load("sara")).book.entries).toHaveLength(5);
  });

  it("keeps wallets, categories, the budget and settings with the person", async () => {
    await share("sara", true);
    const seen = await load("omar", "sara");
    expect(seen.of.canEdit).toBe(true);
    for (const change of [
      (b) => (b.wallets[0].name = "Mine"), (b) => b.wallets.pop(), (b) => (b.categories[0].name = "Mine"),
      (b) => (b.budget.startDay = 5), (b) => (b.settings.currency = "INR"),
      (b) => (b.settings.sends = [{ country: "US", from: 2026 }]),
    ]) expect((await save("omar", edit(seen, change), seen.updatedAt, "sara")).status).toBe(403);
  });

  it("says who changed what, whatever the device claims", async () => {
    await share("sara", true, ["gift"]);
    const seen = await load("omar", "sara");
    await save("omar", edit(seen, (b) => {
      b.entries[0].amount = 11;
      b.entries.push(entry("bread", { by: people.sara.id, at: 5 }));
    }), seen.updatedAt, "sara");
    const mine = await load("sara");
    const by = Object.fromEntries(mine.book.entries.map((x) => [x.id, x.by]));
    expect(by).toMatchObject({ milk: people.omar.id, bread: people.omar.id });
    expect(by.ring).toBeUndefined();
    expect(mine.book.entries.find((x) => x.id === "bread").at).toBeGreaterThan(1.7e9);
    expect(mine.sharing.log.map((x) => [x.what, x.kind, x.title, x.by])).toEqual([
      ["changed", "entry", "milk", people.omar.id], ["added", "entry", "bread", people.omar.id], ["on", "sharing", "", people.sara.id],
    ]);
    // An untouched entry keeps its mark, and a deletion is on the list.
    await save("sara", { ...mine.book, entries: mine.book.entries.filter((x) => !["milk", "ring"].includes(x.id)) }, mine.updatedAt);
    const after = await load("sara");
    expect(after.book.entries.find((x) => x.id === "bread").by).toBe(people.omar.id);
    expect(after.sharing.log.slice(0, 2).map((x) => [x.what, x.title])).toEqual([["deleted", "milk"], ["deleted", "ring"]]);
    expect((await load("noor", "sara")).log.map((x) => x.title)).not.toContain("ring");
  });

  it("makes one line of a big import", async () => {
    await share("sara", true);
    const { updatedAt } = await load("sara");
    await save("sara", book({ entries: Array.from({ length: 300 }, (_, i) => entry(`many-${i}`)) }), updatedAt);
    expect((await load("omar", "sara")).log[0]).toMatchObject({ kind: "many", count: 305 });
  });

  it("lets one of two people saving together through", async () => {
    await share("sara", true);
    const seen = await load("omar", "sara");
    const both = await Promise.all([
      save("omar", edit(seen, (b) => b.entries.push(entry("one"))), seen.updatedAt, "sara"),
      save("sara", edit(seen, (b) => b.entries.push(entry("two"))), seen.updatedAt),
    ]);
    expect(both.map((x) => x.status).sort()).toEqual([200, 409]);
    expect((await load("sara")).book.entries).toHaveLength(6);
  });
});

it("keeps everything about sharing encrypted", async () => {
  await share("sara", true, ["gift"]);
  const [row] = await sql(`select * from daily_books where member_id = $1`, [people.sara.id]);
  expect(row.shared).toBe(true);
  // Read as the bytes they are: their letters in base64 can spell a short word by chance.
  const sealed = row.payload;
  expect(Object.keys(sealed).sort()).toEqual(["data", "keys", "pq"]);
  const parts = [sealed.data, ...sealed.keys.flatMap((key) => Object.values(key))].map(String);
  for (const part of parts) expect(Buffer.from(part, "base64").toString("latin1")).not.toMatch(/gift|private|milk|bank/i);
});

describe("imports and sharing", () => {
  it("never shows others which files were imported, and an editor's change keeps the import label", async () => {
    const { seenByOthers, mergeFromOthers } = await import("../lib/dailyShare.js");
    const book = {
      wallets: [{ id: "w1", name: "Bank" }], groups: [], categories: [{ id: "c1" }], budget: {}, settings: { currency: "USD" },
      entries: [{ id: "i1-1", type: "expense", amount: 5, wallet: "w1", category: "c1", note: "a", date: "2026-01-01", imp: "tag1" }],
      bills: [], imports: [{ id: "tag1", name: "secret-bank.csv", at: 1, added: 1, wallets: [], categories: [] }],
    };
    const seen = seenByOthers(book, { private: [] }, "2026-12-31");
    expect(JSON.stringify(seen)).not.toMatch(/secret-bank|tag1/);
    const next = { ...seen, entries: [{ ...seen.entries[0], note: "changed" }] };
    const merged = mergeFromOthers(book, seen, next, "Owner");
    expect(merged.book.entries[0]).toMatchObject({ note: "changed", imp: "tag1" });
    expect(merged.book.imports).toEqual(book.imports);
  });
});
