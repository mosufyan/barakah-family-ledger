/**
 * The live address goes through a pooler: two statements outside a transaction may run on two
 * connections, and a setting left on one belongs to somebody else. Each query must carry its own.
 */
import { readFile, readdir } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { beforeAll, describe, expect, it } from "vitest";
import { enterHouseholdForTests, runAlone, withHousehold } from "../lib/db.js";

let db, inside, log;
/** Another request's household is on the connection whenever a statement starts outside a transaction. */
const client = {
  escapeLiteral: (text) => `'${String(text).replaceAll("'", "''")}'`,
  async query(text, params) {
    log.push(text);
    if (!inside) await db.exec(`reset role; select set_config('app.household', 'somebody-else', false)`);
    if (/^begin/.test(text)) { inside = true; await db.exec(text); return { rows: [] }; }
    if (/^(?:commit|rollback)$/.test(text)) { inside = false; await db.exec(text); return { rows: [] }; }
    return db.query(text, params);
  },
};

beforeAll(async () => {
  db = new PGlite();
  const dir = new URL("../migrations/", import.meta.url);
  for (const file of (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort()) await db.exec(await readFile(new URL(file, dir), "utf8"));
  await db.exec(`
    insert into households (id, name) values ('home-one', 'Made up one'), ('home-two', 'Made up two');
    insert into household_members (id, email, name, password_hash, role, household_id) values
      ('one', 'one@example.test', 'One', 'x', 'owner', 'home-one'), ('two', 'two@example.test', 'Two', 'x', 'owner', 'home-two');
    insert into household_sessions (id, member_id, token_hash, expires_at) values ('s1', 'one', 't1', now() + interval '1 day'), ('s2', 'two', 't2', now() + interval '1 day');`);
  inside = false; log = [];
}, 60_000);

describe("one query through a pooler", () => {
  it("runs in its own household, whatever another request left on the connection", async () => {
    const rows = await withHousehold("home-one", () => runAlone(client, `select id, current_user as who from household_sessions where id in ($1, $2)`, ["s1", "s2"]));
    expect(rows).toEqual([{ id: "s1", who: "barakah_app" }]);
  });

  it("finds a session before anyone is known to be signed in", async () => {
    enterHouseholdForTests(null);
    expect((await runAlone(client, `select id from household_sessions where token_hash = $1`, ["t2"])).length).toBe(1);
  });

  it("ends the transaction when the query fails, so the connection is clean for the next one", async () => {
    log = [];
    await expect(runAlone(client, `select nothing from nowhere`)).rejects.toThrow();
    expect(log.at(-1)).toBe("rollback");
    expect(inside).toBe(false);
    expect((await runAlone(client, `select 1 as ok`))[0].ok).toBe(1);
    expect(log.at(-1)).toBe("commit");
  });
});
