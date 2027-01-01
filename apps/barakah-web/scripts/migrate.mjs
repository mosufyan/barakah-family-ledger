import { readdir, readFile } from "node:fs/promises";
import pg from "pg";

const url = process.env.DATABASE_URL?.trim() ?? "";
const files = (await readdir("migrations").catch(() => []))
  .filter((f) => f.endsWith(".sql"))
  .sort();
if (url === "" || files.length === 0) {
  console.log("migrate: nothing to do");
  process.exit(0);
}
const client = new pg.Client({
  connectionString: process.env.DATABASE_URL_UNPOOLED?.trim() || url,
});
await client.connect();
try {
  await client.query("set lock_timeout = '60s'");
  await client.query("select pg_advisory_lock(7272741)");
  await client.query(
    "create table if not exists schema_migrations (name text primary key, applied_at timestamptz not null default now())"
  );
  const done = new Set(
    (await client.query("select name from schema_migrations")).rows.map((r) => r.name)
  );
  for (const file of files.filter((f) => !done.has(f))) {
    await client.query("begin");
    try {
      await client.query(await readFile(`migrations/${file}`, "utf8"));
      await client.query("insert into schema_migrations (name) values ($1)", [file]);
      await client.query("commit");
      console.log(`migrate: applied ${file}`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
  // Once: the assistant's features, limits and languages became the Barakah admin's alone.
  const upgrade = "029_assistant_owner_upgrade";
  const upgraded = (await client.query("select 1 from schema_migrations where name = $1", [upgrade])).rows.length > 0;
  if (!upgraded) {
    const { upgradedAllowances } = await import("../lib/assistantUpgrade.js");
    await client.query("begin");
    try {
      const value = async (sql, params) => (await client.query(sql, params)).rows[0]?.value ?? {};
      const homes = (await client.query("select id from households order by id")).rows;
      const households = [];
      for (const { id } of homes) {
        households.push({
          id,
          own: await value("select value from household_settings where household_id = $1 and key = 'app_owner'", [id]),
          stored: await value("select value from household_settings where household_id = $1 and key = 'assistant_policy'", [id]),
        });
      }
      const next = upgradedAllowances({ defaults: await value("select value from app_settings where key = 'household_defaults'", []), households });
      await client.query(
        `insert into app_settings (key, value, updated_at) values ('household_defaults', $1::jsonb, now())
         on conflict (key) do update set value = excluded.value, updated_at = now()`,
        [JSON.stringify(next.defaults)]
      );
      for (const [id, own] of Object.entries(next.own)) {
        await client.query(
          `insert into household_settings (household_id, key, value, updated_at) values ($1, 'app_owner', $2::jsonb, now())
           on conflict (household_id, key) do update set value = excluded.value, updated_at = now()`,
          [id, JSON.stringify(own)]
        );
      }
      await client.query("insert into schema_migrations (name) values ($1)", [upgrade]);
      await client.query("commit");
      console.log(`migrate: applied ${upgrade} for ${households.length} households`);
    } catch (error) {
      await client.query("rollback");
      throw error;
    }
  }
} finally {
  await client.end();
}
