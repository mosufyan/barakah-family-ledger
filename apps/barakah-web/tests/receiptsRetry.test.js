/**
 * Adding a receipt again after an error. The database can keep a receipt and still fail to say so,
 * and then the person chooses the same file once more: it must be there once. The files are made up.
 */
import { randomBytes } from "node:crypto";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

const fault = vi.hoisted(() => ({ next: "" }));
vi.mock("../lib/db.js", async (original) => {
  const real = await original();
  return {
    ...real,
    withTransaction: async (fn, options) => {
      const now = fault.next;
      fault.next = "";
      const result = await real.withTransaction(async (query) => {
        const made = await fn(query);
        if (now === "before commit") throw new Error("Query read timeout");
        return made;
      }, options);
      if (now === "after commit") throw new Error("Query read timeout");
      return result;
    },
  };
});

const { GET, POST } = await import("../api/receipts.js");
const { sql, withHousehold } = await import("../lib/db.js");
const { addReceipt, RECEIPTS_PER_ENTRY, RECEIPTS_PER_MEMBER } = await import("../lib/receipts.js");
const { makeTwoHouseholds } = await import("./helpers/households.js");

globalThis.ownHouseholds = true;

const ORIGIN = "http://localhost";
let a;
let b;
const png = (size = 48) => Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), randomBytes(size)]);

async function call(method, home, role, { query = "", body } = {}) {
  const headers = { "content-type": "application/json", origin: ORIGIN, "x-real-ip": randomBytes(4).join("."), cookie: await home.cookie(role) };
  const res = await (method === "GET" ? GET : POST)(new Request(`${ORIGIN}/api/receipts${query}`, { method, headers, ...(body ? { body: JSON.stringify(body) } : {}) }));
  return { ...(await res.json()), status: res.status };
}
const entryOf = (home, role) => `e-${home.mark}${role}`;
const add = (home, role, bytes, name = "Gift.png") => call("POST", home, role, { body: { entry: entryOf(home, role), name, data: bytes.toString("base64") } });
const listed = async (home, role) => (await call("GET", home, role, { query: `?entry=${entryOf(home, role)}` })).receipts;
const fileOf = async (home, role, id) => Buffer.from((await call("GET", home, role, { query: `?id=${id}` })).data || "", "base64");

beforeAll(async () => {
  ({ a, b } = await makeTwoHouseholds());
}, 120_000);
beforeEach(async () => {
  fault.next = "";
  for (const home of [a, b]) await withHousehold(home.id, () => sql(`delete from daily_receipts`));
  await sql(`delete from rate_limit_buckets`);
});

describe("adding the same file again", () => {
  it("finds the receipt that was saved although the first try failed", async () => {
    const bytes = png();
    fault.next = "after commit";
    expect((await add(a, "owner", bytes)).status).toBeGreaterThanOrEqual(500);
    const [saved] = await listed(a, "owner");
    const again = await add(a, "owner", bytes);
    expect(again).toMatchObject({ status: 200, ok: true, receipt: { id: saved.id, name: "Gift.png", kind: "image/png", size: bytes.length } });
    expect(again.receipt).toEqual(saved);
    expect(await listed(a, "owner")).toHaveLength(1);
  });

  it("adds it when the first try saved nothing", async () => {
    const bytes = png();
    fault.next = "before commit";
    expect((await add(a, "owner", bytes)).status).toBeGreaterThanOrEqual(500);
    expect(await listed(a, "owner")).toEqual([]);
    expect((await add(a, "owner", bytes)).status).toBe(201);
    expect(await listed(a, "owner")).toHaveLength(1);
  });

  it("gives one receipt for tries sent at the same moment", async () => {
    const bytes = png();
    const tries = await Promise.all([1, 2, 3, 4].map(() => add(a, "owner", bytes)));
    expect(tries.map((t) => t.status).sort()).toEqual([200, 200, 200, 201]);
    expect(new Set(tries.map((t) => t.receipt.id)).size).toBe(1);
    expect(await listed(a, "owner")).toHaveLength(1);
  });

  it("still finds it when the transaction or the member has no room left", async () => {
    const files = Array.from({ length: RECEIPTS_PER_ENTRY }, () => png());
    for (const bytes of files) expect((await add(a, "owner", bytes)).status).toBe(201);
    expect((await add(a, "owner", files[4])).status).toBe(200);
    expect((await add(a, "owner", png())).status).toBe(409);

    const bytes = png();
    const { receipt } = await add(a, "editor", bytes);
    await withHousehold(a.id, () => sql(
      `insert into daily_receipts (id, household_id, member_id, entry_id, kind, size, body)
       select 'full-' || n, household_id, member_id, 'other', kind, size, body from daily_receipts, generate_series(2, $2::int) n where id = $1`,
      [receipt.id, RECEIPTS_PER_MEMBER]
    ));
    expect((await add(a, "editor", bytes)).receipt.id).toBe(receipt.id);
    expect((await add(a, "editor", png())).status).toBe(409);
  });

  it("adds it anew once it was deleted", async () => {
    const bytes = png();
    const first = await add(a, "owner", bytes);
    await call("POST", a, "owner", { body: { action: "remove", id: first.receipt.id } });
    const again = await add(a, "owner", bytes);
    expect(again.status).toBe(201);
    expect(again.receipt.id).not.toBe(first.receipt.id);
  });
});

describe("what is not the same receipt", () => {
  it("different bytes, even with the same name and size", async () => {
    const [one, two] = [png(), png()];
    const first = await add(a, "owner", one);
    const second = await add(a, "owner", two);
    expect(second.status).toBe(201);
    expect((await fileOf(a, "owner", first.receipt.id)).equals(one)).toBe(true);
    expect((await fileOf(a, "owner", second.receipt.id)).equals(two)).toBe(true);
  });

  it("another transaction of the same member", async () => {
    const receipt = { name: "Gift.png", kind: "image/png", bytes: png() };
    const made = await withHousehold(a.id, async () => {
      const [{ member_id: member }] = await sql(`select member_id from daily_books limit 1`);
      return [await addReceipt(member, { ...receipt, entry: "one" }), await addReceipt(member, { ...receipt, entry: "two" })];
    });
    expect(made.map((m) => m.again)).toEqual([undefined, undefined]);
    expect(made[0].receipt.id).not.toBe(made[1].receipt.id);
  });

  it("another member's, in this household or another, and the answer does not tell that they have it", async () => {
    const bytes = png();
    const first = await add(a, "owner", bytes, "Private name.png");
    const seen = new Set([first.receipt.id]);
    for (const [home, role] of [[a, "editor"], [b, "owner"]]) {
      const theirs = await add(home, role, bytes, "Mine.png");
      expect(theirs).toMatchObject({ status: 201, receipt: { name: "Mine.png" } });
      seen.add(theirs.receipt.id);
    }
    expect(seen.size).toBe(3);
    // Even when both members' transactions carry the same id.
    const receipt = { entry: "same", name: "x.png", kind: "image/png", bytes: png() };
    const made = await withHousehold(a.id, async () => {
      const members = await sql(`select id from household_members where household_id = $1 order by id limit 2`, [a.id]);
      return [await addReceipt(members[0].id, receipt), await addReceipt(members[1].id, receipt)];
    });
    expect(made[1].again).toBeUndefined();
    expect(made[0].receipt.id).not.toBe(made[1].receipt.id);
  });
});
