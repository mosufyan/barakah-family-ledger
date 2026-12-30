import { describe, expect, it } from "vitest";
import { GET as members } from "../api/members.js";
import { createSession, hashPassword, newId } from "../lib/auth.js";
import { sql } from "../lib/db.js";
import { createHousehold } from "../lib/households.js";

// Each request finds its household from the session, as the app does.
globalThis.ownHouseholds = true;

async function person(householdId, role = "owner") {
  const id = newId();
  await sql(
    `insert into household_members (id, email, name, password_hash, role, household_id) values ($1, $2, 'Made-up', $3, $4, $5)`,
    [id, `${id}@example.test`, hashPassword("made-up-password-1"), role, householdId]
  );
  return { id, cookie: (await createSession(id)).cookie };
}
const list = (cookie) => members(new Request("http://localhost/api/members", { headers: { cookie } }));

describe("paused households and people", () => {
  it("shows each household only its own people", async () => {
    const home = await createHousehold({ name: "Made-up Rivera" });
    const other = await createHousehold({ name: "Made-up Okafor" });
    const me = await person(home);
    const them = await person(other);
    const res = await list(me.cookie);
    expect(res.status).toBe(200);
    const ids = (await res.json()).members.map((m) => m.id);
    expect(ids).toContain(me.id);
    expect(ids).not.toContain(them.id);
  });

  it("stops everyone in a paused household", async () => {
    const home = await createHousehold({ name: "Made-up paused" });
    const me = await person(home);
    await sql(`update households set status = 'paused' where id = $1`, [home]);
    const res = await list(me.cookie);
    expect(res.status).toBe(423);
    expect((await res.json()).error).toMatch(/household is paused/);
  });

  it("stops a paused person but not the rest of the household", async () => {
    const home = await createHousehold({ name: "Made-up two people" });
    const owner = await person(home);
    const paused = await person(home, "editor");
    await sql(`update household_members set status = 'paused' where id = $1`, [paused.id]);
    expect((await list(paused.cookie)).status).toBe(423);
    expect((await list(owner.cookie)).status).toBe(200);
  });
});
