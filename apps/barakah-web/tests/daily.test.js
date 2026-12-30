import { randomBytes } from "node:crypto";
import { beforeEach, describe, expect, it } from "vitest";
import { GET, PUT } from "../api/daily.js";
import { createSession } from "../lib/auth.js";
import { checkDailyBook } from "../lib/dailyBook.js";
import { sql } from "../lib/db.js";

const ORIGIN = "http://localhost";
const people = {
  owner: { id: "d-owner", role: "owner" },
  editor: { id: "d-editor", role: "editor" },
  viewer: { id: "d-viewer", role: "viewer" },
};

const book = (extra = {}) => ({
  version: 1,
  wallets: [{ id: "w1", name: "Checking", kind: "spending", icon: "creditcard.fill", color: "#3D7A9A", currency: "USD", opening: 100, inNetWorth: true, archived: false }],
  groups: [{ id: "food", name: "Food", color: "#3D7A9A", type: "expense" }, { id: "savings", name: "Savings and transfers", color: "#3D7A9A", type: "savings" }],
  categories: [{ id: "groceries", name: "Groceries", group: "food", icon: "cart.fill" }, { id: "transfer", name: "Transfer", group: "savings", icon: "arrow.left.arrow.right" }],
  entries: [{ id: "e1", type: "expense", amount: 12.5, wallet: "w1", category: "groceries", note: "Milk", date: "2026-12-20" }],
  bills: [{ id: "b1", type: "expense", amount: 60, wallet: "w1", category: "groceries", note: "Box", repeats: "month", start: "2026-12-06", next: "2027-01-06" }],
  budget: { startDay: 1, other: true, savings: false, debt: false, plain: true, hidden: [], order: [], sections: [{ id: "s1", name: "Home", fixed: true, lines: [{ category: "groceries", amount: 300 }] }] },
  settings: { currency: "USD", overviewColor: "#145C5F", budgetColor: "#145C5F", walletsColor: "#145C5F", decimals: true, roundTotals: true, expenseCategory: "groceries", incomeCategory: "groceries", transferCategory: "transfer" },
  ...extra,
});

const cookies = {};
const headers = (who) => ({ origin: ORIGIN, host: "localhost", "content-type": "application/json", cookie: cookies[who] || "", "x-real-ip": randomBytes(4).toString("hex") });
const load = async (who, query = "") => {
  const res = await GET(new Request(`${ORIGIN}/api/daily${query}`, { headers: headers(who) }));
  return { status: res.status, ...(await res.json()) };
};
const save = async (who, value, expectedUpdatedAt = null, more = {}) => {
  const res = await PUT(new Request(`${ORIGIN}/api/daily`, {
    method: "PUT", headers: { ...headers(who), ...more.headers }, body: JSON.stringify({ book: value, expectedUpdatedAt, ...more.body }),
  }));
  return { status: res.status, ...(await res.json()) };
};

beforeEach(async () => {
  await sql(`delete from household_members`);
  await sql(`delete from rate_limit_buckets`);
  for (const [name, { id, role }] of Object.entries(people)) {
    await sql(
      `insert into household_members (id, email, name, password_hash, role, totp_enabled_at) values ($1, $2, $3, 'x', $4, now())`,
      [id, `${id}@test.local`, name, role]
    );
    cookies[name] = (await createSession(id)).cookie.split(";")[0];
  }
});

describe("whose book it is", () => {
  it("needs a sign-in and a same-site save", async () => {
    expect((await load("nobody")).status).toBe(401);
    expect((await save("nobody", book())).status).toBe(401);
    expect((await save("owner", book(), null, { headers: { origin: "https://evil.test" } })).status).toBe(403);
  });

  it("starts empty and gives back what was saved, for every role", async () => {
    for (const who of Object.keys(people)) {
      expect(await load(who)).toMatchObject({ status: 200, book: null, updatedAt: null });
      expect((await save(who, book())).status).toBe(200);
      expect((await load(who)).book).toEqual(book());
    }
  });

  it("never shows or changes anyone else's, even for the owner or a made-up member id", async () => {
    await save("viewer", book({ entries: [] }));
    for (const who of ["owner", "editor"]) {
      const seen = await load(who, `?memberId=${people.viewer.id}&member_id=${people.viewer.id}`);
      expect(seen.book).toBeNull();
    }
    await save("owner", book(), null, { body: { memberId: people.viewer.id, member_id: people.viewer.id } });
    expect((await load("viewer")).book.entries).toEqual([]);
    expect((await load("owner")).book.entries).toHaveLength(1);
  });

  it("goes when the person is removed", async () => {
    await save("editor", book());
    await sql(`delete from household_members where id = $1`, [people.editor.id]);
    expect(await sql(`select 1 from daily_books where member_id = $1`, [people.editor.id])).toHaveLength(0);
  });
});

describe("two phones", () => {
  it("lets one of two saves through and hands the other the newer book", async () => {
    const first = await save("owner", book());
    const both = await Promise.all([
      save("owner", book({ entries: [] }), first.updatedAt),
      save("owner", book({ bills: [] }), first.updatedAt),
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([200, 409]);
    const lost = both.find((r) => r.status === 409);
    expect(lost).toMatchObject({ conflict: true, updatedAt: (await load("owner")).updatedAt });
    expect(lost.book).toEqual((await load("owner")).book);
  });

  it("does not let a first save replace a book that is already there", async () => {
    await save("owner", book());
    expect((await save("owner", book({ entries: [] }))).status).toBe(409);
    expect((await load("owner")).book.entries).toHaveLength(1);
  });

  it("gives every save its own version", async () => {
    let { updatedAt } = await save("owner", book());
    for (let i = 0; i < 5; i += 1) {
      const next = await save("owner", book(), updatedAt);
      expect(next.status).toBe(200);
      expect(next.updatedAt).not.toBe(updatedAt);
      updatedAt = next.updatedAt;
    }
  });

  it("asks which version a save was made from", async () => {
    expect((await save("owner", book(), null, { body: { expectedUpdatedAt: undefined } })).status).toBe(400);
    expect((await save("owner", book(), "yesterday")).status).toBe(400);
  });
});

describe("what a book may hold", () => {
  const entry = book().entries[0];
  const wallet = book().wallets[0];
  it.each([
    ["no book", undefined],
    ["a list", []],
    ["an amount in words", book({ entries: [{ ...entry, amount: "12" }] })],
    ["a negative amount", book({ entries: [{ ...entry, amount: -1 }] })],
    ["an impossible day", book({ entries: [{ ...entry, date: "2026-02-30" }] })],
    // The iPhone reads years 1900 to 2200 only; one mistyped year must not stop Daily opening there.
    ["a year the iPhone cannot read", book({ entries: [{ ...entry, date: "0025-03-01" }] })],
    ["a year far ahead", book({ entries: [{ ...entry, date: "2201-01-01" }] })],
    ["a missing field", book({ entries: [{ ...entry, wallet: undefined }] })],
    ["an unknown type", book({ entries: [{ ...entry, type: "gift" }] })],
    ["the same id twice", book({ entries: [entry, entry] })],
    ["an odd id", book({ wallets: [{ ...wallet, id: "<b>" }] })],
    ["another currency", book({ wallets: [{ ...wallet, currency: "XXX" }] })],
    ["a very long note", book({ entries: [{ ...entry, note: "x".repeat(201) }] })],
    ["a colour that is not one", book({ wallets: [{ ...wallet, color: "url(x)" }] })],
  ])("refuses %s and keeps the old book", async (_name, value) => {
    const { updatedAt } = await save("owner", book());
    expect((await save("owner", value, updatedAt)).status).toBe(400);
    expect((await load("owner")).book).toEqual(book());
  });

  it("drops fields it does not know", () => {
    const { book: clean } = checkDailyBook({ ...book(), extra: 1, entries: [{ ...entry, html: "<script>" }] });
    expect(clean).toEqual(book());
  });

  it("holds ten years of entries, and says when it is full", () => {
    const many = (count) => Array.from({ length: count }, (_, i) => ({ ...entry, id: `entry${i}` }));
    expect(checkDailyBook(book({ entries: many(8_000) })).problem).toBeUndefined();
    expect(checkDailyBook(book({ entries: many(20_000).map((e) => ({ ...e, note: "x".repeat(200) })) }))).toMatchObject({ tooLarge: true });
  });
});
