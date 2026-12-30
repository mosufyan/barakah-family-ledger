import { beforeAll, describe, expect, it } from "vitest";
import { currentHousehold, sql, withEveryHousehold, withHousehold, withTransaction } from "../lib/db.js";
import { createHousehold, FOUNDING } from "../lib/households.js";

let two;
beforeAll(async () => {
  two = await createHousehold({ name: "Made-up two" });
  await withHousehold(FOUNDING, () => sql(`update household_ledger set payload = '{"mine":"home-1"}' where household_id = $1`, [FOUNDING]));
});

// These tests choose their household themselves.
globalThis.ownHouseholds = true;

describe("each household's money rows", () => {
  it("reads no money rows outside a household", async () => {
    expect(currentHousehold()).toBeNull();
    expect(await sql(`select * from household_ledger`)).toEqual([]);
  });

  it("reads only its own household's money rows", async () => {
    expect(await withHousehold(two, () => sql(`select household_id from household_ledger`))).toEqual([{ household_id: two }]);
    expect(await withHousehold(FOUNDING, () => sql(`select household_id from household_ledger`))).toEqual([{ household_id: FOUNDING }]);
  });

  it("cannot change or add another household's money rows", async () => {
    expect(await withHousehold(two, () => sql(`update household_ledger set payload = '{}' where household_id = $1 returning id`, [FOUNDING]))).toEqual([]);
    await expect(withHousehold(two, () => sql(`insert into daily_books (member_id, payload, household_id) values ('x', '{}', $1)`, [FOUNDING]))).rejects.toThrow();
    expect(await withHousehold(FOUNDING, () => sql(`select payload from household_ledger`))).toEqual([{ payload: { mine: "home-1" } }]);
  });

  it("keeps each call's household, even when calls overlap", async () => {
    const seen = await Promise.all(
      Array.from({ length: 20 }, (_, i) => {
        const id = i % 2 ? two : FOUNDING;
        return withHousehold(id, async () => (await sql(`select household_id from household_ledger`))[0]?.household_id === id);
      })
    );
    expect(seen.every(Boolean)).toBe(true);
  });

  it("keeps the household inside a transaction", async () => {
    const got = await withHousehold(two, () => withTransaction((query) => query(`select household_id from household_ledger`)));
    expect(got).toEqual([{ household_id: two }]);
  });

  it("reads every household only when asked to", async () => {
    const all = await withEveryHousehold(() => sql(`select household_id from household_ledger order by household_id`));
    expect(all.map((r) => r.household_id).sort()).toEqual([FOUNDING, two].sort());
  });

  it("creates a household inside a transaction too", async () => {
    const id = await withTransaction((query) => createHousehold({ name: "Made-up three" }, query));
    expect(await withHousehold(id, () => sql(`select household_id from household_ledger`))).toEqual([{ household_id: id }]);
  });

  it("refuses a household id that is not one", async () => {
    await expect(withHousehold("x'; drop table households; --", () => sql(`select 1`))).rejects.toThrow(/household/);
  });
});

describe("a household's settings, grants, handovers, live chats and recovery key", () => {
  const TABLES = ["household_settings", "household_grants", "assistant_live_sessions", "ownership_handovers", "data_recovery"];
  it("are under the same rule as the money rows", async () => {
    const ruled = await withEveryHousehold(() => sql(
      `select c.relname from pg_class c where c.relrowsecurity and c.relforcerowsecurity and c.relname = any($1::text[]) order by 1`, [TABLES]
    ));
    expect(ruled.map((r) => r.relname)).toEqual([...TABLES].sort());
  });
  it("cannot be read or written from another household, or from none", async () => {
    await withHousehold("home-1", () => sql(
      `insert into household_settings (household_id, key, value) values ('home-1', 'rows-test', '{"made":"up"}'::jsonb)
       on conflict (household_id, key) do update set value = excluded.value`
    ));
    const read = () => sql(`select key from household_settings where key = 'rows-test'`);
    expect(await withHousehold("home-1", read)).toHaveLength(1);
    expect(await withHousehold("h-someone-else", read)).toEqual([]);
    expect(await read()).toEqual([]);
    await expect(withHousehold("h-someone-else", () => sql(
      `insert into household_settings (household_id, key, value) values ('home-1', 'rows-test-2', '{}'::jsonb)`
    ))).rejects.toThrow(/row-level security/);
    expect(await withHousehold("h-someone-else", () => sql(`delete from household_settings where key = 'rows-test' returning key`))).toEqual([]);
    await withHousehold("home-1", () => sql(`delete from household_settings where key = 'rows-test'`));
  });
});
