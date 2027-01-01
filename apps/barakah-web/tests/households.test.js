import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { describe, expect, it } from "vitest";
import { sql, withHousehold } from "../lib/db.js";
import { FOUNDING, createHousehold, getHousehold, placeFor } from "../lib/households.js";

const dir = join(import.meta.dirname, "..", "migrations");

/** A database with every migration before `last`, made-up data in it, then `last` and later. */
async function database({ before = async () => {} } = {}) {
  const db = new PGlite();
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const at = files.indexOf("025_households.sql");
  expect(at, "migration 025_households.sql exists").toBeGreaterThan(0);
  for (const file of files.slice(0, at)) await db.exec(await readFile(join(dir, file), "utf8"));
  await before(db);
  for (const file of files.slice(at)) await db.exec(await readFile(join(dir, file), "utf8"));
  return db;
}
const rows = async (db, text, params) => (await db.query(text, params)).rows;

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

describe("households", () => {
  it("moves today's household into home-1 without touching its data", async () => {
    const payload = { years: { 2026: { note: "made up" } } };
    const book = { wallets: [{ name: "Made-up wallet" }] };
    const db = await database({
      before: async (db) => {
        await db.query(`insert into household_members (id, email, name, password_hash, role) values ('m1', 'owner@example.test', 'Pat', 'x', 'owner')`);
        await db.query(`update household_ledger set payload = $1 where id = 1`, [payload]);
        await db.query(`insert into daily_books (member_id, payload) values ('m1', $1)`, [book]);
      },
    });
    expect(await rows(db, `select household_id from household_members`)).toEqual([{ household_id: FOUNDING }]);
    expect((await rows(db, `select payload from household_ledger where household_id = $1`, [FOUNDING]))[0].payload).toEqual(payload);
    expect((await rows(db, `select payload, household_id from daily_books`))[0]).toEqual({ payload: book, household_id: FOUNDING });
    expect(await rows(db, `select id, status from households`)).toEqual([{ id: FOUNDING, status: "active" }]);
    expect(await rows(db, `select key from household_settings where household_id = $1`, [FOUNDING])).toContainEqual({ key: "assistant_policy" });
  });

  it("allows one owner per household, and owners in two households", async () => {
    const db = await database();
    await db.query(`insert into households (id, name) values ('home-2', 'Made-up two')`);
    await db.query(`insert into household_members (id, email, name, password_hash, role, household_id) values ('a', 'a@example.test', 'A', 'x', 'owner', 'home-1')`);
    await db.query(`insert into household_members (id, email, name, password_hash, role, household_id) values ('b', 'b@example.test', 'B', 'x', 'owner', 'home-2')`);
    await expect(
      db.query(`insert into household_members (id, email, name, password_hash, role, household_id) values ('c', 'c@example.test', 'C', 'x', 'owner', 'home-1')`)
    ).rejects.toThrow();
  });

  it("keeps one ledger and one recovery key per household", async () => {
    const db = await database();
    await db.query(`insert into households (id, name) values ('home-2', 'Made-up two')`);
    await db.query(`insert into household_ledger (household_id) values ('home-2')`);
    await expect(db.query(`insert into household_ledger (household_id) values ('home-2')`)).rejects.toThrow();
    await db.query(`insert into data_recovery (household_id, key_id, public_key, mark) values ('home-2', 'k', 'p', 'm')`);
    await expect(db.query(`insert into data_recovery (household_id, key_id, public_key, mark) values ('home-2', 'k', 'p', 'm')`)).rejects.toThrow();
  });

  it("never lets the console log change", async () => {
    const db = await database();
    await db.query(`insert into app_console_log (id, action) values ('l1', 'paused')`);
    await expect(db.query(`update app_console_log set action = 'x'`)).rejects.toThrow(/cannot be changed/);
    await expect(db.query(`delete from app_console_log`)).rejects.toThrow(/cannot be changed/);
    expect(await rows(db, `select action from app_console_log`)).toEqual([{ action: "paused" }]);
  });

  it("allows only one Barakah admin", async () => {
    const db = await database();
    await db.query(`insert into app_owners (id, email, password_hash, totp_secret) values (1, 'me@example.test', 'x', 's')`);
    await expect(db.query(`insert into app_owners (id, email, password_hash, totp_secret) values (2, 'me@example.test', 'x', 's')`)).rejects.toThrow();
  });

  it("keeps home-1's encryption places and prefixes the others", () => {
    expect(placeFor(FOUNDING, "ledger")).toBe("ledger");
    expect(placeFor("h-7f3", "daily:m1")).toBe("h-7f3:daily:m1");
    expect(() => placeFor("", "ledger")).toThrow();
  });

  it("creates an empty household with its own ledger and assistant settings", async () => {
    const id = await createHousehold({ name: "  Made-up family  " });
    expect(id).toMatch(/^h-[\w-]{12}$/);
    expect(await getHousehold(id)).toMatchObject({ id, name: "Made-up family", status: "active" });
    expect(await withHousehold(id, () => sql(`select payload from household_ledger where household_id = $1`, [id]))).toEqual([{ payload: {} }]);
    expect(await withHousehold(id, () => sql(`select key from household_settings where household_id = $1`, [id]))).toEqual([{ key: "assistant_policy" }]);
    // From outside the household its settings cannot be seen at all.
    expect(await sql(`select key from household_settings where household_id = $1`, [id])).toEqual([]);
    expect(await getHousehold("nope")).toBeNull();
  });
});
